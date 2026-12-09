// カメラで バーコード（JANコード）を よむ
// ──────────────────────────────────────────────
// ・Android の Chrome などは ブラウザの 読み取り機能（BarcodeDetector）を つかう
// ・iPhone（Safari）には それが ないので、zxing-wasm（vendor/zxing-wasm）で 読む
// ・カメラが つかえない ときは、しゃしんを とって 読む（decodeFile）
import {checkJAN} from './trains.js';

const VENDOR = new URL('../vendor/zxing-wasm/', import.meta.url).href;
const FORMATS = ['EAN13', 'EAN8', 'UPCA'];

let readerPromise = null;
function loadReader() {
  if (!readerPromise) {
    readerPromise = new Promise((ok, ng) => {
      const ready = () => {
        window.ZXingWASM.prepareZXingModule({
          overrides: {locateFile: (path, prefix) => (path.endsWith('.wasm') ? VENDOR + path : prefix + path)},
          fireImmediately: true,
        }).then(() => ok(window.ZXingWASM), ng);
      };
      if (window.ZXingWASM) return ready();
      const s = document.createElement('script');
      s.src = VENDOR + 'zxing-reader.js';
      s.onload = ready;
      s.onerror = () => ng(new Error('reader load failed'));
      document.head.appendChild(s);
    });
    readerPromise.catch(() => { readerPromise = null; });
  }
  return readerPromise;
}
// 先に よみこんで おく（カメラが ひらく 前に）
export function warmUp() { loadReader().catch(() => {}); }

// UPC-A（12けた）は 先頭に 0 を つけると JAN（13けた）と 同じ
function normalize(text) {
  const s = String(text || '').trim();
  if (/^\d{12}$/.test(s)) return '0' + s;
  return s;
}

let native; // ブラウザの 読み取り機能（なければ null）
async function getNative() {
  if (native !== undefined) return native;
  native = null;
  try {
    if ('BarcodeDetector' in window) {
      const ok = await window.BarcodeDetector.getSupportedFormats();
      if (ok.includes('ean_13')) native = new window.BarcodeDetector({formats: ['ean_13', 'ean_8', 'upc_a'].filter(f => ok.includes(f))});
    }
  } catch (e) { native = null; }
  return native;
}

async function detectCanvas(canvas, ctx, {hard = false} = {}) {
  const nd = await getNative();
  if (nd) {
    try {
      const r = await nd.detect(canvas);
      for (const x of r) { const s = normalize(x.rawValue); if (checkJAN(s)) return s; }
      if (!hard) return null;
    } catch (e) { native = null; }
  }
  const Z = await loadReader();
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const res = await Z.readBarcodes(img, {formats: FORMATS, tryHarder: true, tryRotate: hard, tryInvert: false, maxNumberOfSymbols: 1});
  for (const x of res) { const s = normalize(x.text); if (x.isValid && checkJAN(s)) return s; }
  return null;
}

// カメラの エラー → 画面に だす りゆう
export function cameraErrorKind(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'denied';
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'nocamera';
  if (n === 'NotReadableError' || n === 'AbortError' || n === 'TrackStartError') return 'busy';
  return 'unsupported';
}

// カメラを ひらいて、video に うつす
export async function openCamera(video) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const e = new Error('no camera api'); e.name = 'NotSupportedError'; throw e;
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}},
  });
  video.setAttribute('playsinline', '');
  video.muted = true;
  video.srcObject = stream;
  try { await video.play(); } catch (e) { /* iOS で まれに おきるが、うつって いれば もんだいない */ }
  return stream;
}

export function closeCamera(video, stream) {
  try { (stream || video.srcObject)?.getTracks().forEach(t => t.stop()); } catch (e) {}
  video.srcObject = null;
}

// うつって いる えの まんなかを くりかえし 読む。2回 つづけて 同じ 番号なら OK
export function scanLoop(video, onCode) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  let stopped = false, last = null, count = 0;
  const tick = async () => {
    if (stopped) return;
    try {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (video.readyState >= 2 && vw && vh) {
        // 画面の わく（よこ長）に あたる、まんなかの はんいだけ 読む
        const cw = Math.round(vw * 0.92), ch = Math.round(vh * (vw >= vh ? 0.62 : 0.36));
        const scale = Math.min(1, 1280 / cw);
        canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
        ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
        const code = await detectCanvas(canvas, ctx);
        if (stopped) return;
        if (code) {
          count = code === last ? count + 1 : 1; last = code;
          if (count >= 2) { stopped = true; onCode(code); return; }
        }
      }
    } catch (e) { console.warn('scan', e); }
    setTimeout(tick, 60);
  };
  tick();
  return () => { stopped = true; };
}

// しゃしん（ファイル）から 読む
export async function decodeFile(file) {
  let src;
  try { src = await createImageBitmap(file); } catch (e) {
    src = await new Promise((ok, ng) => {
      const img = new Image();
      img.onload = () => ok(img); img.onerror = ng;
      img.src = URL.createObjectURL(file);
    });
  }
  const W = src.width, H = src.height;
  for (const max of [1600, 1000, 2400]) {
    const sc = Math.min(1, max / Math.max(W, H));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * sc); canvas.height = Math.round(H * sc);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    const code = await detectCanvas(canvas, ctx, {hard: true});
    if (code) return code;
  }
  return null;
}
