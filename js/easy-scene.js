// かんたんモードの けしき（空・とおくの けしき・道ばたの もの・花火）と、星の つぶ
// ──────────────────────────────────────────────
// 「じゃんけん レース」と「ふたりで どんじゃんけん」の 両方で つかう。
// おもく ならない ように、うごかない 絵は いちど かいた ものを とって おいて、つかいまわす。
// 目に つよい 点めつを さける ため、画面ぜんたいが ぱっと 光る えんしゅつは つかわない（花火や 星は 小さな つぶで かく）。

// sky：空の うえと した。land：じめん（2つの いろを こうごに ぬる。あかるさの さは 小さく する）
// road：道。edge：道の ふち（2つの いろ）。tone：道ばたの ものの えらびかた
export const SCENES = {
  town: {sky: ['#3fa4ea', '#cdeafc'], land: ['#a9b8c4', '#a0afbc'], road: '#666e79', edge: ['#ffffff', '#f2a81d']},
  field: {sky: ['#4db4f0', '#c9ecfb'], land: ['#7cc142', '#73b93b'], road: '#6b727b', edge: ['#ffffff', '#d8262c']},
  sea: {sky: ['#1f93e0', '#bfeaf6'], land: ['#f0d998', '#ead28d'], road: '#7a7f86', edge: ['#ffffff', '#1c8fd6']},
  snow: {sky: ['#7fb2e6', '#eaf5ff'], land: ['#eef5fc', '#e4eef8'], road: '#7d8896', edge: ['#ffffff', '#4a86c8']},
  sunset: {sky: ['#5a3f9c', '#ffb057'], land: ['#b5793f', '#ac7139'], road: '#5f5a6b', edge: ['#ffe9c4', '#e05a3a']},
  tunnel: {sky: ['#141a2b', '#141a2b'], land: ['#2b3246', '#293043'], road: '#3b4255', edge: ['#c9b26a', '#8d7c49']},
  night: {sky: ['#0b1640', '#3b3f86'], land: ['#26345c', '#243157'], road: '#3a4058', edge: ['#ffffff', '#d8262c']},
  space: {sky: ['#0a0726', '#3a1d6e'], land: ['#1d1448', '#1b1243'], road: '#372c70', edge: ['#7fe6ff', '#ff7ad1']},
};
export const STARS = ['#ffe14d', '#ffffff', '#ff9a1f', '#7fe6ff', '#ff8ad8'];

const TAU = Math.PI * 2;
// 0〜1 の きまった かず（同じ n なら いつも 同じ）
const hash = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// ───────── かきおきの 絵 ─────────
const cache = new Map();
// key の 絵が なければ draw で かいて、とって おく
export function sprite(key, w, h, draw) {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
    draw(c.getContext('2d'), c.width, c.height);
    cache.set(key, c);
  }
  return c;
}
// よみこんだ SVG も、小さな canvas に うつして おく（SVG の ままだと 毎回 かきなおす スマホが ある）
export function raster(key, img, w, h) {
  if (!img.complete || !img.naturalWidth) return null;
  return sprite(key, w, h, g => g.drawImage(img, 0, 0, w, h));
}
export const emoji = e => sprite('emoji' + e, 160, 160, g => {
  g.font = '120px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 80, 88);
});
const star = color => sprite('star' + color, 48, 48, g => {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 10 : 23, a = i * TAU / 10 - TAU / 4; g.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r); }
  g.fill();
});

// ───────── 空と とおくの けしき ─────────
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const circle = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
const hill = (g, x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, Math.PI, TAU); g.fill(); };
// ビルの かげ。step：1つの はば
function skyline(g, w, h, seed, low, high, color, light) {
  const step = h * .2;
  for (let i = 0; i * step < w; i++) {
    const t = h * (low + (high - low) * hash(i + seed)), bw = step * .92;
    rect(g, i * step, h - t, bw, t, color);
    if (light) for (let a = 0; a < 3; a++) for (let b = 0; b * step * .3 < t - step * .25; b++) if (hash(i * 31 + a * 7 + b * 13 + seed) > .45) rect(g, i * step + bw * (.14 + a * .27), h - t + step * (.12 + b * .3), bw * .17, step * .14, light);
  }
}
const PAINT = {
  town(g, w, h) {
    skyline(g, w, h, 3, .25, .6, '#a9cfe8'); skyline(g, w, h, 9, .15, .42, '#7fb0d3', '#d9eefb');
    // 赤い とう
    const x = w * .62, t = h * .72;
    poly(g, '#e2553d', [[x - h * .11, h], [x - h * .02, h - t], [x + h * .02, h - t], [x + h * .11, h]]);
    rect(g, x - h * .07, h - t * .42, h * .14, h * .045, '#fff'); rect(g, x - h * .045, h - t * .68, h * .09, h * .04, '#fff'); rect(g, x - 1, h - t * 1.15, 2, t * .2, '#e2553d');
  },
  field(g, w, h) {
    for (let i = 0; i < 8; i++) hill(g, w * i / 6.4, h + 6, w * .15, h * (.24 + .14 * hash(i)), i % 2 ? '#5a9f5a' : '#6bb06a');
  },
  sea(g, w, h) {
    circle(g, w * .24, h * .34, h * .13, '#fff3b0');
    hill(g, w * .72, h * .8, w * .09, h * .3, '#4f9a72'); hill(g, w * .79, h * .8, w * .07, h * .18, '#5fae80');
    rect(g, 0, h * .78, w, h * .22, '#1577bd');
    for (let i = 0; i < 24; i++) rect(g, w * hash(i), h * (.81 + .17 * hash(i + 40)), w * .02, 1.5, '#7cc4ec');
  },
  snow(g, w, h) {
    for (let i = 0; i < 7; i++) {
      const x = w * (i + .3) / 6.4, t = h * (.45 + .3 * hash(i + 5)), b = t * .85;
      poly(g, i % 2 ? '#7f9fc4' : '#8fb0d3', [[x - b, h], [x, h - t], [x + b, h]]);
      poly(g, '#fff', [[x - b * .36, h - t * .64], [x, h - t], [x + b * .36, h - t * .64], [x + b * .16, h - t * .72], [x, h - t * .6], [x - b * .16, h - t * .72]]);
    }
  },
  sunset(g, w, h) {
    circle(g, w * .5, h * .82, h * .3, '#ffdf7a');
    for (let i = 0; i < 8; i++) hill(g, w * i / 6.4, h + 6, w * .14, h * (.18 + .16 * hash(i + 2)), i % 2 ? '#6b3f73' : '#7d4a78');
  },
  tunnel() {},
  night(g, w, h) {
    for (let i = 0; i < 60; i++) circle(g, w * hash(i), h * .8 * hash(i + 99), i % 7 ? 1 : 1.9, '#fff');
    circle(g, w * .2, h * .3, h * .1, '#fff6c9'); circle(g, w * .2 + h * .045, h * .275, h * .085, '#1a2352');
    skyline(g, w, h, 21, .12, .36, '#1a2450', '#c9b45c');
  },
  space(g, w, h) {
    for (let i = 0; i < 110; i++) circle(g, w * hash(i + 7), h * hash(i + 201), i % 9 ? .9 : 2, i % 5 ? '#fff' : '#ffd9f2');
    const x = w * .7, y = h * .42, r = h * .17;
    circle(g, x, y, r, '#f0b35a'); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); rect(g, x - r, y - r * .35, r * 2, r * .22, '#d98f3c'); rect(g, x - r, y + r * .2, r * 2, r * .16, '#d98f3c'); g.restore();
    g.strokeStyle = '#ffe2ad'; g.lineWidth = h * .025; g.beginPath(); g.ellipse(x, y, r * 1.9, r * .5, -.25, -.25, Math.PI + .25); g.stroke();
    circle(g, w * .27, h * .3, h * .1, '#6fd3e8'); circle(g, w * .245, h * .27, h * .025, '#4fb2cc'); circle(g, w * .285, h * .34, h * .018, '#4fb2cc');
  },
};
const WIDE = 1.3;   // カーブで 左右に うごかす ぶん、はばを ひろく かいて おく
export function drawSky(g, scene, W, hz, t, shift = 0) {
  const s = SCENES[scene], r = Math.min(2, devicePixelRatio || 1), w = W * WIDE;
  const img = sprite(`sky ${scene} ${Math.round(W)} ${Math.round(hz)}`, w * r, hz * r, c => {
    const grad = c.createLinearGradient(0, 0, 0, hz * r);
    grad.addColorStop(0, s.sky[0]); grad.addColorStop(1, s.sky[1]);
    c.fillStyle = grad; c.fillRect(0, 0, w * r, hz * r);
    c.scale(r, r); PAINT[scene](c, w, hz);
  });
  g.drawImage(img, -W * (WIDE - 1) / 2 + Math.max(-1, Math.min(1, shift)) * W * (WIDE - 1) / 2, 0, w, hz + 1);
  if (scene === 'night') fireworks(g, W, hz, t);
  else if (scene === 'snow') { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 40; i++) { const x = (hash(i) * W + Math.sin(t + i) * 14 + W) % W, y = (hash(i + 60) + t * (.1 + .08 * hash(i + 9))) % 1 * hz; g.moveTo(x + 2, y); g.arc(x, y, 1.4 + hash(i + 3) * 1.6, 0, TAU); } g.fill(); }
  else if (scene === 'space') { const n = Math.floor(t / 2.6), a = t % 2.6 / .7; if (a < 1) { const x = W * (.1 + .6 * hash(n)) + a * W * .3, y = hz * (.1 + .3 * hash(n + 5)) + a * hz * .3; g.strokeStyle = '#ffffffb0'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - W * .08, y - hz * .08); g.stroke(); } }
  else if (scene !== 'tunnel') for (let i = 0; i < 4; i++) {   // くも
    const x = (i * W * .37 + t * 5) % (W * 1.4) - W * .2, y = hz * (.28 + i % 3 * .17), c = 8 + i * 2;
    g.fillStyle = scene === 'sunset' ? '#ffd9b8' : '#fff'; g.beginPath(); g.arc(x, y, c, 0, TAU); g.arc(x + c, y - c * .4, c * 1.1, 0, TAU); g.arc(x + c * 2.1, y, c * .9, 0, TAU); g.fill();
  }
}
// 花火。小さな つぶが ひろがって きえる（空ぜんたいは 光らせない）
const FIRE = ['#ff6b6b', '#ffe14d', '#7fe6ff', '#8dff9a', '#ff9df0', '#ffffff'];
export function fireworks(g, W, hz, t, many = 3) {
  for (let k = 0; k < many; k++) {
    const life = 2.1, at = t + k * life / many, n = Math.floor(at / life) * 7 + k, a = at % life;
    const x = W * (.12 + .76 * hash(n)), y = hz * (.2 + .35 * hash(n + 3)), color = FIRE[Math.floor(hash(n + 8) * FIRE.length)];
    g.fillStyle = color;
    if (a < .45) { const y0 = hz * .95 + (y - hz * .95) * (a / .45); g.globalAlpha = .8; g.fillRect(x - 1.2, y0, 2.4, 9); g.globalAlpha = 1; continue; }
    const b = (a - .45) / (life - .45), r = Math.min(W * .16, hz * .34) * (1 - (1 - b) ** 3);
    g.globalAlpha = 1 - b * b; g.beginPath();
    for (let i = 0; i < 30; i++) { const c = i * 2.4, q = r * (i % 3 ? 1 : .55), px = x + Math.cos(c) * q, py = y + Math.sin(c) * q + b * b * hz * .1; g.moveTo(px + 3, py); g.arc(px, py, 2.6 - b * 1.4, 0, TAU); }
    g.fill(); g.globalAlpha = 1;
  }
}

// ───────── 道ばたの もの ─────────
const PROP_W = 200, PROP_H = 260;   // u = 80 の ときの 大きさ。あしもとは (100, 256)
const PROP = {
  town(g, x, y, u, k) {
    if (k % 3 === 2) { rect(g, x - u * .06, y - u * .7, u * .12, u * .7, '#7a5230'); circle(g, x, y - u, u * .42, '#4fae42'); circle(g, x - u * .18, y - u * .85, u * .3, '#3f9a37'); return; }
    const h = u * [2.5, 1.7, 0, 2.1, 2.9, 0][k];
    rect(g, x - u * .6, y - h, u * 1.2, h, ['#f2b26b', '#e9826a', '', '#7fb7e0', '#c9a6e4'][k]); rect(g, x - u * .66, y - h, u * 1.32, u * .1, '#ffffffc0');
    for (let a = 0; a < 3; a++) for (let b = 0; b < Math.floor(h / u / .42) - 1; b++) rect(g, x - u * .46 + a * u * .34, y - h + u * .25 + b * u * .42, u * .24, u * .24, '#eaf6ff');
    rect(g, x - u * .16, y - u * .4, u * .32, u * .4, '#5b4a44');
  },
  field(g, x, y, u, k) {
    if (k % 3 === 0) { rect(g, x - u * .6, y - u * .8, u * 1.2, u * .8, '#fff3dc'); poly(g, k ? '#3f7fc4' : '#d8452f', [[x - u * .8, y - u * .78], [x, y - u * 1.4], [x + u * .8, y - u * .78]]); rect(g, x - u * .15, y - u * .5, u * .3, u * .5, '#7a4d2b'); }
    else { rect(g, x - u * .1, y - u * .7, u * .2, u * .7, '#7a5230'); circle(g, x - u * .3, y - u * .9, u * .4, '#3f9a37'); circle(g, x + u * .3, y - u * .9, u * .4, '#38902f'); circle(g, x, y - u * 1.3, u * .45, '#4fae42'); if (k > 3) for (const [a, b] of [[-.3, .9], [.25, 1], [0, 1.4]]) circle(g, x + a * u, y - b * u, u * .08, '#e8413c'); }
  },
  sea(g, x, y, u, k) {
    if (k === 2) { rect(g, x - u * .04, y - u * 1.3, u * .08, u * 1.3, '#fff'); for (let i = 0; i < 4; i++) poly(g, i % 2 ? '#fff' : '#e8413c', [[x, y - u * 1.5], [x - u * .8 + i * u * .4, y - u * .95], [x - u * .4 + i * u * .4, y - u * .95]]); return; }
    g.lineCap = 'round';
    g.strokeStyle = '#946238'; g.lineWidth = u * .15; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - u, x + u * .2, y - u * 1.6); g.stroke();
    g.strokeStyle = '#2c9a4b'; g.lineWidth = u * .17;
    for (const a of [-1, -.5, .5, 1]) { g.beginPath(); g.moveTo(x + u * .2, y - u * 1.6); g.quadraticCurveTo(x + u * (.2 + a * .45), y - u * 2, x + u * (.2 + a * .8), y - u * 1.5); g.stroke(); }
  },
  snow(g, x, y, u, k) {
    if (k === 2) { circle(g, x, y - u * .42, u * .44, '#fff'); circle(g, x, y - u * 1.05, u * .32, '#fff'); poly(g, '#d8262c', [[x - u * .24, y - u * 1.28], [x + u * .24, y - u * 1.28], [x + u * .18, y - u * 1.6], [x - u * .18, y - u * 1.6]]); circle(g, x - u * .11, y - u * 1.1, u * .045, '#14213a'); circle(g, x + u * .11, y - u * 1.1, u * .045, '#14213a'); poly(g, '#ff8a00', [[x, y - u * 1.04], [x + u * .3, y - u * .98], [x, y - u * .94]]); return; }
    rect(g, x - u * .09, y - u * .4, u * .18, u * .4, '#7a5230');
    for (let i = 0; i < 3; i++) { const b = y - u * (.32 + i * .5), w = u * (.72 - i * .16); poly(g, '#2f7d5a', [[x - w, b], [x, b - u * .85], [x + w, b]]); poly(g, '#fff', [[x - w * .42, b - u * .5], [x, b - u * .85], [x + w * .42, b - u * .5], [x, b - u * .6]]); }
  },
  night(g, x, y, u, k) {
    if (k === 2 || k === 5) { rect(g, x - u * .04, y - u * 1.2, u * .08, u * 1.2, '#7a5230'); g.fillStyle = '#ff6a3c'; g.beginPath(); g.ellipse(x, y - u * 1.35, u * .32, u * .4, 0, 0, TAU); g.fill(); rect(g, x - u * .16, y - u * 1.8, u * .32, u * .1, '#2a1a1a'); rect(g, x - u * .16, y - u * 1, u * .32, u * .1, '#2a1a1a'); return; }
    const h = u * (1.6 + k * .35);
    rect(g, x - u * .55, y - h, u * 1.1, h, ['#48548f', '#5a4a86', '', '#3c5a86', '#554a96'][k]);
    for (let a = 0; a < 3; a++) for (let b = 0; b < Math.floor(h / u / .36) - 1; b++) rect(g, x - u * .42 + a * u * .31, y - h + u * .16 + b * u * .36, u * .2, u * .2, (a * 3 + b + k) % 3 ? '#ffdf73' : '#2a3464');
  },
  space(g, x, y, u, k) {
    if (k % 2) { const c = ['', '#7fe6ff', '', '#ff9df0', '', '#b6ff8d'][k]; poly(g, c, [[x - u * .3, y], [x - u * .38, y - u * .9], [x, y - u * 1.6], [x + u * .1, y]]); poly(g, '#ffffff70', [[x, y - u * 1.6], [x + u * .1, y], [x - u * .12, y]]); poly(g, c, [[x + u * .1, y], [x + u * .32, y - u * .8], [x + u * .46, y]]); return; }
    const c = [['#ff8f6b', '#e0704f'], 0, ['#8fd3ff', '#6db4e0'], 0, ['#ffd966', '#e0b53f']][k], r = u * .55;
    circle(g, x, y - u * 1.4, r, c[0]); circle(g, x - r * .3, y - u * 1.5, r * .24, c[1]); circle(g, x + r * .35, y - u * 1.25, r * .3, c[1]);
    g.strokeStyle = '#ffffffb0'; g.lineWidth = u * .06; g.beginPath(); g.ellipse(x, y - u * 1.4, r * 1.6, r * .4, -.3, 0, Math.PI); g.stroke();
  },
};
PROP.sunset = PROP.sea;
export function drawProp(g, scene, i, x, y, u) {
  if (!PROP[scene] || u < 2) return;
  const k = ((i * 7 + (i >> 2)) % 6 + 6) % 6, img = sprite(`prop ${scene} ${k}`, PROP_W, PROP_H, c => PROP[scene](c, 100, 256, 80, k)), z = u / 80;
  g.drawImage(img, x - 100 * z, y - 256 * z, PROP_W * z, PROP_H * z);
}

// ───────── 星の つぶ と ゆれ ─────────
export class Sparks {
  constructor() { this.list = []; this.amp = 0; this.low = false; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; }
  clear() { this.list = []; this.amp = 0; }
  // (x, y) から 星を n こ とばす。power：はやさ（1秒の ピクセル）
  burst(x, y, n, power, size = 12, colors = STARS) {
    if (this.low) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = power * (.35 + Math.random() * .65);
      this.list.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .25, r: size * (.5 + Math.random() * .7), a: Math.random() * TAU, life: 1, k: 1 / (.5 + Math.random() * .5), c: colors[i % colors.length]});
    }
    if (this.list.length > 130) this.list.splice(0, this.list.length - 130);
  }
  shake(amp) { if (!this.calm) this.amp = Math.max(this.amp, amp); }
  // ゆれの ずれ（ピクセル）。だんだん おさまる
  offset(now, dt) {
    this.amp *= Math.exp(-dt * 9);
    return this.amp < .3 ? [0, 0] : [Math.sin(now / 24) * this.amp, Math.cos(now / 19) * this.amp * .7];
  }
  draw(g, dt) {
    for (const p of this.list) { p.life -= dt * p.k; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.vx *= 1 - dt; p.a += dt * 5; }
    this.list = this.list.filter(p => p.life > 0);
    for (const p of this.list) {
      const r = p.r * Math.min(1, p.life * 2), c = Math.cos(p.a) * r;
      g.globalAlpha = Math.min(1, p.life * 2);
      g.drawImage(star(p.c), p.x - Math.abs(c), p.y - r, Math.abs(c) * 2 + .5, r * 2);   // くるくる まわって 見える ように、はばを かえる
    }
    g.globalAlpha = 1;
  }
}

// うごきが おもい スマホでは、画面の こまかさと 星の かずを へらす。1コマの 平均が 38ミリ秒を こえたら true を 1どだけ かえす
export class Pace {
  constructor() { this.n = 0; this.sum = 0; this.low = false; }
  tick(ms) {
    if (this.low || ms <= 0 || ms > 250) return false;
    this.sum += ms;
    if (++this.n < 50) return false;
    const slow = this.sum / this.n > 38;
    this.n = this.sum = 0;
    if (slow) this.low = true;
    return slow;
  }
}
