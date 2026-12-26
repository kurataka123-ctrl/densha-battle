// おと（こうかおんと BGM）
// こうかおんは その場で つくる（音の ファイルは つかわない）。でんしゃらしい 音に して いる。
// BGM は audio/ の mp3 を Web Audio で ループ再生する（iPhone では さいしょの タップの あとで ないと ならせない）。
const SE_KEY = 'densha-mute';   // '1' = こうかおん なし
const BGM_KEY = 'densha-bgm';   // '0' = BGM なし（さいしょは あり）
let ac = null;
let master = null;   // こうかおん
let muted = false;
let bgmOn = true;
try { muted = localStorage.getItem(SE_KEY) === '1'; bgmOn = localStorage.getItem(BGM_KEY) !== '0'; } catch (e) {}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = !!v;
  try { localStorage.setItem(SE_KEY, muted ? '1' : '0'); } catch (e) {}
}

function ctx() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination);
  }
  return ac;
}

// iPhone では、さいしょに 画面を タップした ときに 音の じゅんびを する ひつようが ある
export function unlock() {
  try {
    ctx();
    if (ac.state !== 'running') ac.resume().then(kickBgm).catch(() => {});
    else kickBgm();
  } catch (e) {}
}
const kickBgm = () => { if (bgmOn && BGM.want && !BGM.src && !BGM.pending && Date.now() >= BGM.next) BGM.start(); };

// ───────── こうかおんの ぶひん ─────────
let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
// 音を 1つ：f=高さ（f2 で すべらせる）、d=長さ、vib=ゆれ
function tone(at, f, d, {type = 'square', vol = .07, f2 = 0, attack = .005, vib = 0, vibHz = 7} = {}) {
  const t = ac.currentTime + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  if (vib) {
    const l = ac.createOscillator(), lg = ac.createGain();
    l.frequency.value = vibHz; lg.gain.value = vib;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + .05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + d + .05);
}
// ザーッ・シュー・ガタン などの 音
function hiss(at, d, {vol = .2, type = 'bandpass', f = 1000, f2 = 0, q = 1, attack = .005} = {}) {
  const t = ac.currentTime + at;
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise(); s.loop = true;
  fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl).connect(g).connect(master);
  s.start(t); s.stop(t + d + .05);
}
// ガタン（線路の つなぎめ）
const clack = (at, vol = .35) => { hiss(at, .09, {vol, type: 'lowpass', f: 900, q: 2}); tone(at, 90, .12, {type: 'sine', vol: vol * .7, f2: 55}); };
// プァーン（けいてき）：2つの 高さを かさねる
function horn(at, d = .55, vol = .05) {
  for (const f of [311, 370]) {
    tone(at, f, d, {type: 'sawtooth', vol, attack: .04});
    tone(at, f * 1.004, d, {type: 'sawtooth', vol: vol * .6, attack: .04});
  }
}
// チーン・ピンポーン の ような ベル
const bell = (at, f, d = .6, vol = .12) => { tone(at, f, d, {type: 'sine', vol}); tone(at, f * 2.76, d * .4, {type: 'sine', vol: vol * .25}); };

function play(fn) {
  if (muted) return;
  try {
    unlock();
    fn();
  } catch (e) {}
}

export const SE = {
  // でんしゃ ゲット：はっしゃベル ふうの メロディ
  get: () => play(() => { [523, 659, 784, 1047].forEach((f, i) => bell(i * .1, f, i === 3 ? .7 : .25, .1)); }),
  // ひみつキャラ：きらきら
  rare: () => play(() => { [784, 988, 1175, 1568, 1175, 1568, 2093].forEach((f, i) => bell(i * .08, f, i === 6 ? .9 : .2, .09)); }),
  // だめ：ブブー
  bad: () => play(() => { tone(0, 180, .18, {type: 'square', vol: .05}); tone(.2, 180, .28, {type: 'square', vol: .05}); }),
  // でんしゃを えらんだ：IC カードの ピッ
  pick: () => play(() => tone(0, 2000, .11, {type: 'sine', vol: .12})),
  // ボタン：コトッ
  tap: () => play(() => tone(0, 880, .05, {type: 'triangle', vol: .08, f2: 600})),
  // しょうぶ！：ガタン ゴトン
  clash: () => play(() => { clack(0); clack(.12, .25); clack(.34); clack(.46, .25); }),
  // こうげきが あたった：ドン
  hit: () => play(() => { tone(0, 160, .25, {type: 'sine', vol: .3, f2: 50}); hiss(0, .18, {vol: .25, type: 'lowpass', f: 1200}); }),
  // かった でんしゃ：ピッ ピッ
  hitWin: () => play(() => { tone(0, 1320, .08, {type: 'square', vol: .05}); tone(.1, 1760, .14, {type: 'square', vol: .05}); }),
  // うごけなく なった：キキーッ と ブレーキ、プシュー
  ko: () => play(() => { tone(0, 2600, .55, {type: 'sine', vol: .05, f2: 2300, vib: 60, vibHz: 23}); hiss(.45, .7, {vol: .12, type: 'highpass', f: 3000}); }),
  // あいてが えらんだ：ふみきりの カン
  ready: () => play(() => { tone(0, 740, .22, {type: 'square', vol: .035}); tone(0, 1110, .22, {type: 'square', vol: .02}); }),
  // しゅっぱつ しんこう：けいてき
  start: () => play(() => { horn(0, .32); horn(.4, .7); }),
  // かち：ファンファーレ と けいてき
  win: () => play(() => {
    [[523, .15], [659, .15], [784, .15], [1047, .15], [784, .12], [1047, .5]].reduce((t, [f, d]) => { tone(t, f, d + .05, {vol: .06}); return t + d * .9; }, 0);
    horn(1.15, .8, .04);
  }),
  // まけ：さがる 音と プシュー
  lose: () => play(() => {
    [[392, .22], [330, .22], [262, .5]].reduce((t, [f, d]) => { tone(t, f, d + .05, {type: 'triangle', vol: .12}); return t + d * .9; }, 0);
    hiss(.9, .9, {vol: .1, type: 'highpass', f: 2500});
  }),
  // じゃーん・けーん：ドラムロールの かわりに 2つの 音
  jan: () => play(() => { tone(0, 523, .32, {type: 'triangle', vol: .12}); }),
  ken: () => play(() => { tone(0, 659, .32, {type: 'triangle', vol: .12}); }),
  // ぽん！
  pon: () => play(() => { tone(0, 1047, .2, {type: 'square', vol: .06}); clack(0); }),
  // はしりだす：ブーン
  dash: () => play(() => { tone(0, 220, .45, {type: 'sawtooth', vol: .04, f2: 660}); }),
  // スーパーダッシュ：ゴォーッ と あがって いく 音
  boost: () => play(() => { hiss(0, 1.1, {vol: .16, f: 400, f2: 4500, attack: .05}); tone(0, 160, 1, {type: 'sawtooth', vol: .045, f2: 1100}); tone(0, 90, .3, {type: 'sine', vol: .25, f2: 45}); }),
  // ガード（シエンタ・フィット）：キーン
  guard: () => play(() => { bell(0, 1568, .5, .08); bell(.06, 2093, .6, .06); }),
  // きゅうきゅうしゃ：ピーポー
  heal: () => play(() => { tone(0, 960, .32, {type: 'square', vol: .035}); tone(.34, 770, .32, {type: 'square', vol: .035}); }),
  // パトカー：ウー
  siren: () => play(() => { tone(0, 600, .7, {type: 'sawtooth', vol: .03, f2: 1100}); }),
  // れんしょう：つづけて かつほど 高い 音に なる（n：なんかいめ）
  combo: (n = 1) => play(() => {
    const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(n, 6) - 1] / 12);
    tone(0, 170, .22, {type: 'sine', vol: .32, f2: 45}); hiss(0, .22, {vol: .28, type: 'lowpass', f: 1800, f2: 300});
    bell(.03, f, .3, .1); bell(.11, f * 1.5, .45, .09);
  }),
  // フィーバーで つぎつぎ ふきとばす
  blast: (n = 0) => play(() => { tone(0, 190, .16, {type: 'sine', vol: .26, f2: 50}); bell(0, 784 * 2 ** ([0, 4, 7, 12][n % 4] / 12), .22, .08); }),
  // フィーバー：かけあがる ファンファーレ
  fever: () => play(() => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(i * .07, f, i === 5 ? .5 : .12, {vol: .055})); hiss(0, 1, {vol: .16, f: 500, f2: 6000, attack: .1}); }),
  // ひっさつわざ：しんかんせんが 走りぬける
  special: () => play(() => { horn(0, .5, .06); hiss(.1, 1, {vol: .3, f: 300, f2: 3500, attack: .3}); for (let i = 0; i < 6; i++) clack(.2 + i * .13, .22); }),
  // 花火：ヒュー、ドン、パラパラ
  firework: (at = 0) => play(() => { tone(at, 700, .4, {type: 'sine', vol: .05, f2: 1700}); tone(at + .42, 120, .5, {type: 'sine', vol: .32, f2: 40}); hiss(at + .42, .5, {vol: .2, type: 'lowpass', f: 1600}); for (let i = 0; i < 5; i++) hiss(at + .7 + i * .07, .05, {vol: .1, type: 'highpass', f: 4000}); }),
  // あいてが へやに はいった：ドアの ピンポーン
  join: () => play(() => { bell(0, 659, .5); bell(.35, 523, .8); }),
};

// ───────── BGM ─────────
// audio/ に ファイルが ない ときは、BGM の ボタンを かくして なにも しない
export const BGM_TRACKS = {menu: 'audio/bgm-menu.mp3', battle: 'audio/bgm-battle.mp3'};
const BGM_VOL = 0.1;   // 2026-12-10 実機で大きすぎた ため 0.35 → 0.1
const BGM = {
  want: '', vol: BGM_VOL, pending: '', since: 0, next: 0, src: null, gain: null, cur: '', bufs: {}, loading: {}, missing: {}, token: 0, retry: 0,
  async load(name) {
    if (this.bufs[name]) return this.bufs[name];
    if (!this.loading[name]) {
      this.loading[name] = (async () => {
        const r = await fetch(BGM_TRACKS[name]);
        if (r.status === 404) this.missing[name] = true;
        if (!r.ok) throw new Error('nofile');
        const data = await r.arrayBuffer();
        // Safari の ふるい ものは Promise を かえさない ので コールバックも つかう
        // 音が とめられて いる あいだに よみこむと、へんじが こない ことが あるので、8秒で あきらめて やりなおす
        const buf = await new Promise((ok, ng) => { setTimeout(() => ng(new Error('decode')), 8000); const p = ctx().decodeAudioData(data, ok, ng); if (p && p.catch) p.catch(ng); });
        this.bufs[name] = buf;
        return buf;
      })().catch(e => {
        // つうしんの しっぱいなら、すこし まって もういちど（みはりの watchBgm が やりなおす。だんだん あいだを あける）
        if (this.missing[name]) onAvail(); else this.next = Date.now() + 2000 * ++this.retry;
        throw e;
      }).finally(() => { delete this.loading[name]; });
    }
    return this.loading[name];
  },
  async start() {
    const name = this.want;
    if (!name || !bgmOn || this.missing[name] || !ac || ac.state !== 'running') return;
    if (this.src && this.cur === name) return;
    const token = ++this.token;
    let buf;
    this.pending = name; this.since = Date.now();
    try { buf = await this.load(name); } catch (e) { return; } finally { if (this.pending === name) this.pending = ''; }
    if (token !== this.token || this.want !== name || !bgmOn || ac.state !== 'running') return;
    this.stop(.6);
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf; s.loop = true;
    const t = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(this.vol, t + .8);
    s.connect(g).connect(ac.destination);
    s.start(t);
    this.src = s; this.gain = g; this.cur = name;
  },
  stop(fade = .3) {
    if (!this.src) return;
    const s = this.src, g = this.gain, t = ac.currentTime;
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      s.stop(t + fade + .05);
    } catch (e) {}
    this.src = null; this.gain = null; this.cur = '';
  },
};

export const isBgmOn = () => bgmOn;
export function setBgm(v) {
  bgmOn = !!v;
  try { localStorage.setItem(BGM_KEY, bgmOn ? '1' : '0'); } catch (e) {}
  if (bgmOn) { unlock(); BGM.start(); } else { BGM.token++; BGM.stop(); }
}
// 画面に あわせて 曲を きりかえる（'menu' / 'battle' / ''=とめる）。k：いつもの なんばいの 大きさで ならすか
export function bgm(name, k = 1) {
  BGM.vol = BGM_VOL * k;
  if (BGM.gain) { BGM.gain.gain.cancelScheduledValues(ac.currentTime); BGM.gain.gain.setTargetAtTime(BGM.vol, ac.currentTime, .3); }
  if (BGM.want === name) return;
  BGM.want = name;
  BGM.token++;
  if (!name) { BGM.stop(); return; }
  if (BGM.cur !== name) { BGM.stop(.6); if (bgmOn) BGM.start(); }
}
// さきに よみこんで おく。あそびが はじまってから よみこむと、しばらく 曲が ながれない
export function preloadBgm() {
  (async () => { for (const k of Object.keys(BGM_TRACKS)) if (!BGM.missing[k]) await BGM.load(k); })().catch(() => {});
}
// 曲の はやさ（フィーバーの あいだだけ すこし はやく する）
export function bgmRate(r) { if (BGM.src) try { BGM.src.playbackRate.setTargetAtTime(r, ac.currentTime, .1); } catch (e) {} }

// BGM の みはり：ながれて いる はずなのに とまって いたら、ならしなおす
// （スマホでは、よみあげや つうちで 音が とめられたり、よみこみの へんじが こなかったり する ことが ある）
let lastTime = -1, stuck = 0;
function watchBgm() {
  if (!ac || !bgmOn || !BGM.want || document.visibilityState === 'hidden') { stuck = 0; return; }
  try {
    if (ac.state !== 'running') { ac.resume().then(kickBgm).catch(() => {}); return; }
    // うごいて いる ことに なって いるのに、音の 時計が すすまない
    stuck = ac.currentTime === lastTime ? stuck + 1 : 0;
    lastTime = ac.currentTime;
    if (stuck >= 2) { stuck = 0; ac.suspend().then(() => ac.resume()).then(kickBgm).catch(() => {}); return; }
    if (BGM.pending && Date.now() - BGM.since > 20000) { delete BGM.loading[BGM.pending]; BGM.pending = ''; }
    kickBgm();
  } catch (e) {}
}
setInterval(watchBgm, 1500);

// かったとき・まけたときの 音が きこえる ように、BGM を すこし 小さく する
export function duck(sec = 2.2) {
  if (!BGM.gain) return;
  const g = BGM.gain.gain, t = ac.currentTime;
  try {
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.linearRampToValueAtTime(BGM.vol * .25, t + .15);
    g.setValueAtTime(BGM.vol * .25, t + sec);
    g.linearRampToValueAtTime(BGM.vol, t + sec + 1);
  } catch (e) {}
}
// BGM が つかえるか（ファイルが あるか）を しらせる
let availCb = () => {};
const onAvail = () => availCb(!BGM.missing.menu || !BGM.missing.battle);
export function onBgmAvail(cb) { availCb = cb; }
// ファイルが あるかだけ さきに たしかめる（よみこみは しない）。「ない」（404）と 言われた ときだけ、ない ことに する。
// この しらべかたを うけつけない サーバーでも、よみこみは できる ことが ある
export async function checkBgmFiles() {
  await Promise.all(Object.entries(BGM_TRACKS).map(async ([k, u]) => {
    try { const r = await fetch(u, {method: 'HEAD'}); if (r.status === 404) BGM.missing[k] = true; } catch (e) {}
  }));
  onAvail();
}

// ほかの アプリに うつったら 音を とめる
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  try {
    if (document.visibilityState === 'hidden') ac.suspend();
    else ac.resume().then(kickBgm).catch(() => {});
  } catch (e) {}
});

// テスト用：BGM の ようす
export const bgmState = () => ({want: BGM.want, cur: BGM.cur, playing: !!BGM.src, vol: BGM.vol, state: ac ? ac.state : 'none', loaded: Object.keys(BGM.bufs), missing: {...BGM.missing}, on: bgmOn});
