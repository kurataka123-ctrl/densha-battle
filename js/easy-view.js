// 「じゃんけん レース」と「ふたりで どんじゃんけん」の 道と くるまを canvas に かく（けいさんは easy-rules.js）
import {HANDS} from './trains.js';
import {frontSVG, trainSVG} from './art.js';
import {SHOT_LEN} from './easy-rules.js';

const SKY = {field: ['#4db4f0', '#c9ecfb'], sea: ['#2f9fe6', '#bfeaf6'], night: ['#0b1640', '#3b3f86']};
const LAND = {field: ['#7cc142', '#6fb338'], sea: ['#f0d998', '#e8ce86'], night: ['#26345c', '#222e53']};
const CAM = 6;                 // カメラの たかさ。小さいほど おくが はやく 小さく なる
const FAR = .3, NEAR = .8;     // あいての 見かけの 大きさ：でて きた とき と ぶつかる とき
// スーパーダッシュの いろ（くるまの こうかごと）
const GLOW = {turbo: '#ff9a1f', guard: '#3fe0ff', siren: '#ff4a5e', heal: '#4df08a', link: '#ffe14d'};
const FLY_SEC = .8;            // あいてが とんで いく 時間

const images = new Map();
function carImage(t, back) {
  const key = t.name + back;
  if (!images.has(key)) {
    images.set(key, svgImage(frontSVG(t, back)));
  }
  return images.get(key);
}
function svgImage(svg) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return img;
}
// よこから 見た え（カード用の じめんは けす）。side 1 は 左むき
function sideImage(t, side) {
  const key = t.name + ':side' + side;
  if (!images.has(key)) {
    const svg = trainSVG(t, (side === 1) !== (t.sh === 'sl'));
    images.set(key, svgImage('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="184" viewBox="0 0 240 92">' + svg.slice(svg.indexOf('<g'))));
  }
  return images.get(key);
}

export class RaceView {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.flying = []; this.bend = 0; }

  // はじまる 前に、つかう くるまの えを よみこんで おく
  start(car) { this.car = car; this.flying = []; this.push = 0; this.last = 0; this.flashAt = -1e9; carImage(car, true); this.resize(); }
  resize() {
    const r = Math.min(2, devicePixelRatio || 1);
    this.W = this.cv.clientWidth; this.H = this.cv.clientHeight;
    this.cv.width = this.W * r; this.cv.height = this.H * r;
    this.g.setTransform(r, 0, 0, r, 0, 0);
  }
  // あいてを ふきとばす（dir：-1=ひだり 1=みぎ）。pass=true なら よこを すりぬけて いく
  fly(foe, dir, now, pass = false) { this.flying.push({foe, dir, now, pass, y: foe.y}); }

  // こうかを つかった しゅんかん、画面を 光らせる
  flash(now) { this.flashAt = now; }

  // s：見かけの 大きさ（じぶんの いち＝1）、x：道の よこ（-1〜1）
  at(s, x) {
    const {W, H} = this, hz = H * .27, base = H * .95, lw = Math.min(W * .27, H * .3);
    const bend = (1 - s) * (1 - s) * this.bend * W * .3;
    return {x: W / 2 + bend + x * lw * s, y: hz + (base - hz) * s, u: lw * s};
  }
  poly(color, pts) { const g = this.g; g.fillStyle = color; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }
  circle(x, y, r, color) { const g = this.g; g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  rect(x, y, w, h, color) { this.g.fillStyle = color; this.g.fillRect(x, y, w, h); }

  sky(scene, t) {
    const {g, W, H} = this, hz = H * .27, shift = -this.bend * W * .12;
    const grad = g.createLinearGradient(0, 0, 0, hz);
    grad.addColorStop(0, SKY[scene][0]); grad.addColorStop(1, SKY[scene][1]);
    g.fillStyle = grad; g.fillRect(0, 0, W, hz + 2);
    if (scene === 'night') {
      for (let i = 0; i < 40; i++) this.circle((i * 137.5) % W, (i * 61.7) % (hz * .8), i % 7 ? 1.2 : 2.2, '#fff');
      for (let i = -1; i < 14; i++) this.rect(W / 2 + (i - 6) * W * .11 + shift, hz - 12 - ((i * 53) % 37 + 37) % 37 * .7, W * .1, 60, '#1a2450');
    } else {
      for (let i = 0; i < 4; i++) {
        const x = ((i * W * .37 + t * 5 + shift) % (W * 1.4)) - W * .2, y = hz * (.3 + (i % 3) * .2), r = 9 + i * 2;
        this.circle(x, y, r, '#fff'); this.circle(x + r, y - r * .4, r * 1.1, '#fff'); this.circle(x + r * 2.1, y, r * .9, '#fff');
      }
      if (scene === 'field') for (let i = -1; i < 6; i++) {
        g.fillStyle = i % 2 ? '#5a9f5a' : '#6bb06a';
        g.beginPath(); g.ellipse(W * i * .22 + shift, hz + 6, W * .2, hz * .3, 0, Math.PI, 0); g.fill();
      } else this.rect(0, hz * .85, W, hz * .15 + 2, '#1577bd');
    }
    this.rect(0, hz, W, H - hz, LAND[scene][0]);
  }

  road(scene, z) {
    const seg = 5, first = Math.floor(z / seg) - 1, pts = [];
    for (let i = 0; i < 40; i++) pts.push([this.at(CAM / (CAM + Math.max(-1.2, (first + i) * seg - z)), 0), first + i]);
    for (let i = 38; i >= 0; i--) {
      const [a, n] = pts[i], [b] = pts[i + 1], odd = n & 1;
      const band = (k, color, up = 0) => this.poly(color, [[a.x - a.u * k, a.y + .6], [a.x + a.u * k, a.y + .6], [b.x + b.u * k, b.y - up], [b.x - b.u * k, b.y - up]]);
      if (odd) this.rect(0, b.y, this.W, a.y - b.y + .6, LAND[scene][1]);
      band(1.72, odd ? '#fff' : '#d8262c');
      band(1.58, scene === 'night' ? '#3a4058' : '#6b727b', .8);   // つぎめに ふちの いろが 見えない ように
      if (odd) for (const l of [-.55, .55]) this.poly('#fff', [[a.x + (l - .03) * a.u, a.y], [a.x + (l + .03) * a.u, a.y], [b.x + (l + .03) * b.u, b.y], [b.x + (l - .03) * b.u, b.y]]);
    }
  }

  // 道ばたの 木・ヤシ・ビル
  prop(scene, i, p) {
    const {g} = this, {x, y, u} = p, k = i % 3;
    if (scene === 'field') {
      if (!k) { this.rect(x - u * .6, y - u * .8, u * 1.2, u * .8, '#fff3dc'); this.poly('#d8452f', [[x - u * .8, y - u * .78], [x, y - u * 1.4], [x + u * .8, y - u * .78]]); this.rect(x - u * .15, y - u * .5, u * .3, u * .5, '#7a4d2b'); }
      else { this.rect(x - u * .1, y - u * .7, u * .2, u * .7, '#7a5230'); this.circle(x - u * .3, y - u * .9, u * .4, '#3f9a37'); this.circle(x + u * .3, y - u * .9, u * .4, '#38902f'); this.circle(x, y - u * 1.3, u * .45, '#4fae42'); }
    } else if (scene === 'sea') {
      g.lineCap = 'round';
      g.strokeStyle = '#946238'; g.lineWidth = u * .15; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - u, x + u * .2, y - u * 1.6); g.stroke();
      g.strokeStyle = '#2c9a4b'; g.lineWidth = u * .17;
      for (const a of [-1, -.5, .5, 1]) { g.beginPath(); g.moveTo(x + u * .2, y - u * 1.6); g.quadraticCurveTo(x + u * (.2 + a * .45), y - u * 2, x + u * (.2 + a * .8), y - u * 1.5); g.stroke(); }
    } else {
      const h = u * (1.5 + k * .5);
      this.rect(x - u * .55, y - h, u * 1.1, h, ['#48548f', '#5a4a86', '#3c5a86'][k]);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) this.rect(x - u * .42 + a * u * .31, y - h + u * .16 + b * u * .36, u * .2, u * .2, (a * 3 + b + i) % 3 ? '#ffdf73' : '#2a3464');
    }
  }

  goal(p) {
    const {g} = this, {x, y, u} = p;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) this.rect(x - u * 1.6 + i * u * .2, y - (j + 1) * u * .1, u * .2, u * .1, (i + j) % 2 ? '#fff' : '#14213a');
    for (const s of [-1.75, 1.62]) this.rect(x + u * s, y - u * 2.2, u * .13, u * 2.2, '#fff');
    this.rect(x - u * 1.75, y - u * 2.4, u * 3.5, u * .66, '#e8413c');
    g.fillStyle = '#fff'; g.font = `800 ${u * .46}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ゴール', x, y - u * 2.06);
  }

  // くるま。hand が あれば、うえに 手の かんばんを だす。next=true は いま たおす あいて（きいろい わくで 大きく）
  vehicle(t, back, p, {hand = null, angle = 0, size = 1, next = true} = {}) {
    const {g} = this, w = p.u * 1.02 * size, h = w * .9, img = carImage(t, back);
    g.save();
    g.translate(p.x, p.y - h / 2); g.rotate(angle);
    if (img.complete && img.naturalWidth) g.drawImage(img, -w / 2, -h / 2, w, h);
    if (hand !== null) {
      // おくに いても 手が 見える ように、かんばんは あまり 小さく しない
      const r = Math.max(this.H * .075, w * .42) * size * (next ? 1 : .72), y = -h / 2 - r * .8;
      this.circle(0, y, r * (next ? 1.08 : 1), next ? '#ffb800' : '#8a93a6'); this.circle(0, y, r * .9, next ? '#fff' : '#d9deea');
      g.font = `${r * 1.25}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
      g.fillText(HANDS[hand].e, 0, y + r * .08);
    }
    g.restore();
  }

  draw(m, now) {
    const {g, W, H} = this, scene = m.c.scene, t = now / 1000;
    // push：0=ふつう 1=スーパーダッシュ。すこしずつ かえて、くるまが ぐんと まえに でる ように 見せる
    const dt = Math.min(.05, Math.max(0, now - this.last) / 1000);
    this.last = now;
    this.push += ((m.boost > 0 && m.spin <= 0 ? 1 : 0) - this.push) * Math.min(1, dt * 7);
    this.bend = Math.sin(m.z / 95) * .9 + Math.sin(m.z / 41) * .35;
    this.sky(scene, t);
    this.road(scene, m.z);
    const size = d => CAM / (CAM + d);
    for (let i = Math.floor(m.z / 14) + 10; i >= m.z / 14; i--) for (const s of [-1, 1]) this.prop(scene, i * 2 + (s > 0), this.at(size(i * 14 - m.z), s * 2.7));
    const left = m.c.length - m.z;
    if (left > 0 && left < 160) this.goal(this.at(size(left), 0));
    for (const f of [...m.foes].reverse()) this.vehicle(f, false, this.at(FAR + (NEAR - FAR) * f.y, f.lane * .95), {hand: f.hand, next: f === m.foes[0]});
    this.me(m, t);
    this.flying = this.flying.filter(f => now - f.now < FLY_SEC * 1000);
    for (const f of this.flying) {
      const a = Math.max(0, now - f.now) / 1000 / FLY_SEC;
      if (f.pass) {
        g.globalAlpha = 1 - a;
        this.vehicle(f.foe, false, this.at(FAR + (NEAR - FAR) * (f.y + a), f.foe.lane * .95 + f.dir * a * 2), {hand: f.foe.hand});
        g.globalAlpha = 1;
        continue;
      }
      const p = this.at(FAR + (NEAR - FAR) * f.y, f.foe.lane * .95);
      p.x += f.dir * a * W * .7; p.y -= Math.sin(a * 2) * H * .5;
      this.vehicle(f.foe, false, p, {hand: f.foe.hand, angle: f.dir * a * 9, size: 1 - a * .5});
    }
    if (this.push > .02) this.aura(m, t);
    if (m.v > 30) {   // スピードせん。スーパーダッシュでは ふとく、おおく、いろつき
      const big = m.boost > 0;
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = big ? 6 : 3;
      for (let i = 0; i < (big ? 34 : 14); i++) {
        if (big) g.strokeStyle = i % 2 ? '#fff' : GLOW[m.skill];
        const k = t * 3 + i * .37, a = i * 2.4 + Math.floor(k) * 1.7, r = Math.max(W, H) * ((big ? .28 : .36) + (k % 1) * .3);   // なかから そとへ ながれる
        g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * r, H * .5 + Math.sin(a) * r); g.lineTo(W / 2 + Math.cos(a) * r * 1.25, H * .5 + Math.sin(a) * r * 1.25); g.stroke();
      }
    }
  }

  // 画面の ふちを くるまの いろで 光らせる。つかった しゅんかんは ぜんたいを ぱっと 白く
  aura(m, t) {
    const {g, W, H} = this, r = Math.max(W, H);
    const color = m.skill === 'siren' && Math.floor(t * 4) % 2 ? '#3a7bff' : GLOW[m.skill];   // パトカーは あかと あお
    const grad = g.createRadialGradient(W / 2, H * .55, r * .22, W / 2, H * .55, r * .62);
    grad.addColorStop(0, color + '00'); grad.addColorStop(1, color + 'cc');
    g.globalAlpha = this.push; g.fillStyle = grad; g.fillRect(0, 0, W, H);
    const f = 1 - (t * 1000 - this.flashAt) / 250;
    if (f > 0 && f <= 1) { g.globalAlpha = f * .55; this.rect(0, 0, W, H, '#fff'); }
    g.globalAlpha = 1;
  }

  me(m, t) {
    const {g, push} = this, base = this.at(1, 0);
    // スーパーダッシュでは まえに でて、すこし 大きく なる
    const p = {x: base.x, y: base.y - this.H * .07 * push, u: base.u * (1 + .1 * push)}, fast = (m.dash > 0 || m.boost > 0) && m.spin <= 0;
    p.y += Math.sin(t * 24) * m.v / 25;
    if (fast) for (const k of [-.28, .28]) {   // ほのお
      const f = p.u * (.3 + Math.random() * .18) * (1 + 1.6 * push), x = p.x + k * p.u, y = p.y - p.u * .12;
      this.poly(m.boost > 0 ? GLOW[m.skill] : '#ff7a1a', [[x - p.u * .1, y], [x + p.u * .1, y], [x, y + f]]);
      this.poly('#ffe14d', [[x - p.u * .05, y], [x + p.u * .05, y], [x, y + f * .6]]);
    }
    for (let i = m.cars; i > 0; i--) this.vehicle(this.car, true, {...p, y: p.y - p.u * .24 * i, u: p.u * (1 - .12 * i)});   // れんけつ
    this.vehicle(this.car, true, p, {angle: m.spin > 0 ? Math.sin(t * 40) * .16 : 0});
    if (m.stock && (m.skill === 'guard' || m.skill === 'heal')) {   // バリア（みずいろ）と、あいこも かち（みどり）
      g.lineWidth = 5; g.strokeStyle = m.skill === 'heal' ? '#5fe37a' : '#5fe3f0'; g.fillStyle = m.skill === 'heal' ? 'rgba(95,227,122,.25)' : 'rgba(95,227,240,.22)';
      g.beginPath(); g.ellipse(p.x, p.y - p.u * .45, p.u * .78, p.u * .68, 0, 0, 7); g.fill(); g.stroke();
    }
    if (m.spin > 0) { g.font = `${p.u * .5}px sans-serif`; g.textAlign = 'center'; g.fillText('💫', p.x, p.y - p.u * 1.05); }
  }
}

// ───────── ふたりで どんじゃんけん ─────────
const DROP_SEC = .7, CRASH_SEC = 1, ENTER_SEC = .8;   // まけた 手が とぶ・まけた くるまが とぶ・つぎの くるまが でて くる 時間
const TEAM = ['#e8413c', '#1f6fe0'];

export class DuelView {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); }
  // cars[side]：つかう じゅんの くるま
  start(cars) {
    this.cars = cars; this.drops = []; this.crashed = [null, null];
    cars.forEach((c, side) => c.forEach(t => sideImage(t, side)));
    this.resize();
  }
  resize() {
    const r = Math.min(2, devicePixelRatio || 1), {cv} = this;
    this.W = cv.clientWidth; this.H = cv.clientHeight;
    cv.width = this.W * r; cv.height = this.H * r;
    this.g.setTransform(r, 0, 0, r, 0, 0);
    const stage = cv.parentElement;
    stage.style.setProperty('--h', Math.min(this.H, this.W * .56) / 100 + 'px');
    // ボタンの うちがわ。まんなかの 道だけを つかう
    this.x0 = stage.querySelector('.p0').offsetWidth; this.x1 = this.W - stage.querySelector('.p1').offsetWidth;
    this.car = Math.min((this.x1 - this.x0) * .23, this.H * .5);
  }
  drop(out, now) { for (const s of out) this.drops.push({...s, now}); }
  crash(side, index, now) { this.crashed[side] = {t: this.cars[side][index], now}; }

  // 手の いち。x：じぶんの くるまからの きょり
  px(side, x) { const a = this.x0 + this.car * .8, b = this.x1 - this.car * .8, k = side ? 1 - x : x; return a + (b - a) * k; }

  sign(x, y, r, side, hand, angle = 0) {
    const {g} = this;
    g.save(); g.translate(x, y); g.rotate(angle);
    g.fillStyle = TEAM[side]; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * .84, 0, 7); g.fill();
    g.fillStyle = '#000'; g.font = `${r * 1.2}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(HANDS[hand].e, 0, r * .08);
    g.restore();
  }
  body(t, side, x, y, angle = 0, size = 1) {
    const {g} = this, img = sideImage(t, side), w = this.car * size, h = w * 92 / 240;
    if (!img.complete || !img.naturalWidth) return;
    g.save(); g.translate(x, y - h / 2); g.rotate(angle); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
  }

  draw(m, now) {
    const {g, W, H} = this, road = H * .7;
    const sky = g.createLinearGradient(0, 0, 0, H * .5);
    sky.addColorStop(0, '#4db4f0'); sky.addColorStop(1, '#c9ecfb');
    g.fillStyle = sky; g.fillRect(0, 0, W, H * .52);
    for (let i = -1; i < 6; i++) { g.fillStyle = i % 2 ? '#5a9f5a' : '#6bb06a'; g.beginPath(); g.ellipse(W * i * .22, H * .52, W * .2, H * .13, 0, Math.PI, 0); g.fill(); }
    g.fillStyle = '#7cc142'; g.fillRect(0, H * .5, W, H * .5);
    g.fillStyle = '#6b727b'; g.fillRect(0, road - H * .14, W, H * .22);
    g.fillStyle = '#fff'; g.fillRect(0, road - H * .14, W, 3); g.fillRect(0, road + H * .08 - 3, W, 3);
    for (let x = this.x0; x < this.x1; x += H * .16) g.fillRect(x, road - H * .035, H * .08, 4);
    for (const side of [0, 1]) {
      const c = this.crashed[side], age = c ? (now - c.now) / 1000 : 99, home = side ? this.x1 - this.car / 2 : this.x0 + this.car / 2, out = side ? 1 : -1;
      if (age < CRASH_SEC) {   // まけた くるまは まわりながら とんで いく
        const a = age / CRASH_SEC;
        this.body(c.t, side, home + out * a * this.car * 1.4, road - Math.sin(a * 2.4) * H * .5, out * a * 8, 1 - a * .4);
      } else if (m.cars[side]) {
        const a = Math.min(1, (age - CRASH_SEC) / ENTER_SEC), hop = m.wait[side] > 1.7 ? Math.sin((2 - m.wait[side]) * 10) * H * .02 : 0;
        this.body(this.cars[side][this.cars[side].length - m.cars[side]], side, home + out * (1 - a) * this.car * 1.5, road - hop);
      }
    }
    // 手の かんばん。大きさは、ならんでも かさならない ように 道の ながさから きめる
    const r = Math.min(H * .13, (this.px(0, 1) - this.px(0, 0)) * SHOT_LEN * .5), y = road - this.car * .2;
    for (const side of [0, 1]) for (const [i, s] of [...m.shots[side].entries()].reverse()) {
      const hit = m.clash > 0 && !i;
      this.sign(this.px(side, s.x), y + (hit ? -Math.abs(Math.sin(now / 60)) * r * .25 : Math.sin(now / 120 + i) * r * .08), r * (hit ? 1.35 : 1), side, s.hand, hit ? Math.sin(now / 50) * .15 : 0);
    }
    if (m.clash > 0) {
      g.font = `${r * 1.3}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('💥', (this.px(0, m.shots[0][0].x) + this.px(1, m.shots[1][0].x)) / 2, y - r * 1.7);
    }
    this.drops = this.drops.filter(d => now - d.now < DROP_SEC * 1000);
    for (const d of this.drops) {
      const a = Math.max(0, now - d.now) / 1000 / DROP_SEC;
      g.globalAlpha = 1 - a;
      this.sign(this.px(d.side, d.x) + (d.side ? 1 : -1) * a * H * .4, y - Math.sin(a * 2.4) * H * .4, r * (1.35 - a * .7), d.side, d.hand, (d.side ? 1 : -1) * a * 7);
    }
    g.globalAlpha = 1;
  }
}
