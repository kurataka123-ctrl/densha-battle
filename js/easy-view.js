// 「じゃんけん レース」と「ふたりで どんじゃんけん」の 道と くるまを canvas に かく
// （けいさんは easy-rules.js、けしきと 星は easy-scene.js）
import {HANDS, TRAINS} from './trains.js';
import {frontSVG, trainSVG} from './art.js';
import {SHOT_LEN, SPECIAL_SEC} from './easy-rules.js';
import {SCENES, Sparks, Pace, drawSky, drawProp, fireworks, sprite, raster, emoji} from './easy-scene.js';

const CAM = 6;                 // カメラの たかさ。小さいほど おくが はやく 小さく なる
const SEG = 5;                 // じめんの しまもよう 1つの ながさ（メートル）
const FAR = .3, NEAR = .8;     // あいての 見かけの 大きさ：でて きた とき と ぶつかる とき
// スーパーダッシュの いろ（くるまの こうかごと）
const GLOW = {turbo: '#ff9a1f', guard: '#3fe0ff', siren: '#ff4a5e', heal: '#4df08a', link: '#ffe14d'}, GOLD = '#ffc81f';
const FLY_SEC = {side: .8, sky: .95, near: .7, blast: .6, pass: .8};   // あいてが とんで いく 時間
const size = d => CAM / (CAM + d);   // d メートル さきの ものの 見かけの 大きさ

// canvas の 大きさを 画面に あわせる。おもい スマホでは こまかさを おさえる
function fit(v) {
  const r = v.pace.low ? 1 : Math.min(2, devicePixelRatio || 1);
  v.W = v.cv.clientWidth; v.H = v.cv.clientHeight;
  v.cv.width = v.W * r; v.cv.height = v.H * r;
  v.g.setTransform(r, 0, 0, r, 0, 0);
}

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
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.flying = []; this.bend = 0; this.sparks = new Sparks(); this.pace = new Pace(); }

  // はじまる 前に、つかう くるまの えと、コースの けしきを よういして おく（走りながら つくると ひっかかる）
  start(car, scenes) { this.car = car; this.flying = []; this.push = 0; this.gold = 0; this.last = 0; this.flashAt = -1e9; this.party = 0; this.flown = 0; this.sparks.clear(); carImage(car, true); this.resize();
    for (const s of scenes) { drawSky(this.g, s, this.W, this.H * .27, 0); for (let i = 0; i < 24; i++) drawProp(this.g, s, i, 0, 0, 10); }
  }
  resize() { fit(this); }
  // あいてを ふきとばす（dir：-1=ひだり 1=みぎ）。kind：とばしかた
  // pass=よこを すりぬける　blast=フィーバーで はじく　なし=よこ・空・てまえの 3つを じゅんばんに
  fly(foe, dir, now, kind = ['side', 'sky', 'near'][this.flown++ % 3]) {
    this.flying.push({foe, dir, now, kind, y: foe.y});
    if (kind === 'pass') return;
    const p = this.at(FAR + (NEAR - FAR) * foe.y, foe.lane * .95), big = kind !== 'blast';
    this.sparks.burst(p.x, p.y - p.u * .5, big ? 16 : 7, this.W * (big ? .9 : .7), this.W * .03);
    if (big) this.sparks.shake(8);   // フィーバーでは つづけて あたるので、ゆらさない
  }

  // こうかを つかった しゅんかん、くるまの まわりに 光の わを ひろげる
  flash(now) { this.flashAt = now; this.sparks.shake(6); }
  goalParty(now) { this.party = now; }

  // s：見かけの 大きさ（じぶんの いち＝1）、x：道の よこ（-1〜1）
  at(s, x) {
    const {W, H} = this, hz = H * .27, base = H * .95, lw = Math.min(W * .27, H * .3);
    const bend = (1 - s) * (1 - s) * this.bend * W * .3;
    return {x: W / 2 + bend + x * lw * s, y: hz + (base - hz) * s, u: lw * s};
  }
  poly(color, pts) { const g = this.g; g.fillStyle = color; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }
  circle(x, y, r, color) { const g = this.g; g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  rect(x, y, w, h, color) { this.g.fillStyle = color; this.g.fillRect(x, y, w, h); }

  // z0 から z1 までの じめんと 道を、おくから てまえに かく。bare=true なら じめんだけ
  ground(z0, z1, z, sceneAt, bare = false) {
    const point = n => this.at(size(Math.max(-1.2, n * SEG - z)), 0);
    for (let n = Math.ceil(z1 / SEG) - 1; n >= Math.floor(z0 / SEG); n--) {
      const a = point(n), b = point(n + 1), odd = n & 1, s = SCENES[sceneAt(n * SEG)];
      const band = (k, color, up = 0) => this.poly(color, [[a.x - a.u * k, a.y + .6], [a.x + a.u * k, a.y + .6], [b.x + b.u * k, b.y - up], [b.x - b.u * k, b.y - up]]);
      this.rect(0, b.y, this.W, a.y - b.y + .6, s.land[odd]);
      if (bare) continue;
      band(1.72, s.edge[odd ? 0 : 1]);
      band(1.58, s.road, .8);   // つぎめに ふちの いろが 見えない ように
      if (odd) for (const l of [-.55, .55]) this.poly('#fff', [[a.x + (l - .03) * a.u, a.y], [a.x + (l + .03) * a.u, a.y], [b.x + (l + .03) * b.u, b.y], [b.x + (l - .03) * b.u, b.y]]);
    }
  }
  // 道ばたの もの。トンネルの 中では てんじょうの わと あかり
  props(z0, z1, z, sceneAt) {
    const {g} = this;
    for (let i = Math.floor(Math.min(z1 - 1, z + 145) / 14); i * 14 >= Math.max(z0, z); i--) {
      const scene = sceneAt(i * 14), s = size(i * 14 - z);
      if (scene !== 'tunnel') { for (const e of [-1, 1]) { const p = this.at(s, e * 2.7); drawProp(g, scene, i * 2 + (e > 0), p.x, p.y, p.u); } continue; }
      const p = this.at(s, 0);
      if (i % 2) { g.strokeStyle = '#56628a'; g.lineWidth = p.u * .13; g.beginPath(); this.arch(p, 2.25); g.stroke(); }
      for (const e of [-1, 1]) { this.circle(p.x + e * p.u * 1.15, p.y - p.u * 2.5, p.u * .13, '#ffd98a'); this.circle(p.x + e * p.u * 2.1, p.y - p.u * .9, p.u * .07, '#ff9a4a'); }
    }
  }
  // トンネルの 口の かたち
  arch({x, y, u}, k) { const g = this.g; g.moveTo(x - u * k, y); g.lineTo(x - u * k, y - u * 1.3); g.ellipse(x, y - u * 1.3, u * k, u * 1.5, 0, Math.PI, Math.PI * 2); g.lineTo(x + u * k, y); }

  // けしき。コースを 4つに わけて、まち → うみ → トンネル → よる の ように かわる
  scenery(m, t) {
    const {g, W, H} = this, {scenes, length} = m.c, part = length / scenes.length, z = m.z, end = z + 200, hz = H * .27, shift = -this.bend * .6;
    const sceneAt = d => scenes[Math.max(0, Math.min(scenes.length - 1, Math.floor(d / part)))];
    // トンネルの 口を くぐりおわる（カメラの うしろに いく）までは、まえの けしきの まま
    let i = Math.min(scenes.length - 1, Math.floor(z / part));
    if (i && z - i * part < 3 && (scenes[i] === 'tunnel' || scenes[i - 1] === 'tunnel')) i--;
    const now = scenes[i], next = scenes[i + 1], edge = next ? (i + 1) * part : 1e9, gate = this.at(size(edge - z), 0);
    if (now === 'tunnel') {
      this.rect(0, 0, W, H, SCENES.tunnel.sky[0]);
      if (next && edge - z < 130) {   // でぐちの むこうに、つぎの けしきが 見える
        drawSky(g, next, W, hz, t, shift);
        this.rect(0, hz, W, H - hz, SCENES[next].land[0]);
        this.ground(edge, end, z, sceneAt); this.props(edge, end, z, sceneAt);
        g.fillStyle = SCENES.tunnel.sky[0]; g.beginPath(); g.rect(-20, -20, W + 40, Math.max(0, gate.y) + 20); this.arch(gate, 2.25); g.closePath(); g.fill('evenodd');
      }
      this.ground(z - 5, Math.min(edge, end), z, sceneAt); this.props(z, Math.min(edge, end), z, sceneAt);
      return;
    }
    drawSky(g, now, W, hz, t, shift);
    const near = edge - z;
    if (next && next !== 'tunnel' && near < 60) { g.globalAlpha = 1 - near / 60; drawSky(g, next, W, hz, t, shift); g.globalAlpha = 1; }
    this.rect(0, hz, W, H - hz, SCENES[next === 'tunnel' ? now : sceneAt(end)].land[0]);
    if (next === 'tunnel' && near < 200) {   // 山と トンネルの いりぐち
      this.ground(edge, end, z, () => now, true);
      g.fillStyle = now === 'snow' ? '#dfeaf5' : '#5d8f55'; g.beginPath(); g.ellipse(gate.x, gate.y, gate.u * 5.4, gate.u * 4.6, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillStyle = '#c3c9d4'; g.beginPath(); this.arch(gate, 2.6); g.fill();
      g.fillStyle = SCENES.tunnel.sky[0]; g.beginPath(); this.arch(gate, 2.25); g.fill();
    }
    this.ground(z - 5, Math.min(next === 'tunnel' ? edge : end, end), z, sceneAt);
    this.props(z, next === 'tunnel' ? edge : end, z, sceneAt);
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
    const {g} = this, w = p.u * 1.02 * size, h = w * .9, img = raster('front ' + t.name + back, carImage(t, back), 320, 288);
    g.save();
    g.translate(p.x, p.y - h / 2); g.rotate(angle);
    if (img) g.drawImage(img, -w / 2, -h / 2, w, h);
    if (hand !== null) {
      // おくに いても 手が 見える ように、かんばんは あまり 小さく しない
      const r = Math.max(this.H * .075, w * .42) * size * (next ? 1 : .72), y = -h / 2 - r * .8, e = r * 1.67;
      this.circle(0, y, r * (next ? 1.08 : 1), next ? '#ffb800' : '#8a93a6'); this.circle(0, y, r * .9, next ? '#fff' : '#d9deea');
      g.drawImage(emoji(HANDS[hand].e), -e / 2, y - e / 2, e, e);
    }
    g.restore();
  }

  draw(m, now) {
    const {g, W, H} = this, t = now / 1000, ms = this.last ? now - this.last : 0;
    if (this.pace.tick(ms)) { this.sparks.low = true; this.resize(); }
    // push：0=ふつう 1=スーパーダッシュ。すこしずつ かえて、くるまが ぐんと まえに でる ように 見せる。gold：フィーバー
    const dt = Math.min(.05, Math.max(0, ms) / 1000), ease = Math.min(1, dt * 7);
    this.last = now;
    this.push += (((m.boost > 0 || m.fever > 0) && m.spin <= 0 ? 1 : 0) - this.push) * ease;
    this.gold += ((m.fever > 0 ? 1 : 0) - this.gold) * ease;
    this.bend = Math.sin(m.z / 95) * .9 + Math.sin(m.z / 41) * .35;
    const [sx, sy] = this.sparks.offset(now, dt);
    g.save(); g.translate(sx, sy);
    this.scenery(m, t);
    if (this.party) fireworks(g, W, H * .5, (now - this.party) / 1000, 5);
    const left = m.c.length - m.z;
    if (left > 0 && left < 160) this.goal(this.at(size(left), 0));
    for (const f of [...m.foes].reverse()) this.vehicle(f, false, this.at(FAR + (NEAR - FAR) * f.y, f.lane * .95), {hand: f.hand, next: f === m.foes[0]});
    this.me(m, t);
    this.flying = this.flying.filter(f => now - f.now < FLY_SEC[f.kind] * 1000);
    for (const f of this.flying) this.flight(f, Math.max(0, now - f.now) / 1000 / FLY_SEC[f.kind]);
    if (this.push > .02) this.aura(m, t, now);
    if (m.v > 30) this.speedLines(m, t);
    this.sparks.draw(g, dt);
    g.restore();
  }
  // とんで いく あいて。a：0=ぶつかった とき 1=きえる とき
  flight(f, a) {
    const {g, W, H} = this, p = this.at(FAR + (NEAR - FAR) * f.y, f.foe.lane * .95), hand = f.foe.hand;
    if (f.kind === 'pass') {
      g.globalAlpha = 1 - a;
      this.vehicle(f.foe, false, this.at(FAR + (NEAR - FAR) * (f.y + a), f.foe.lane * .95 + f.dir * a * 2), {hand});
      g.globalAlpha = 1;
    } else if (f.kind === 'sky') {   // 空の かなたへ とんで、さいごに キラッ
      const q = 1 - (1 - a) ** 2, x = p.x + (W * (.5 + f.dir * .28) - p.x) * q, y = p.y + (H * .1 - p.y) * q;
      if (a < .8) this.vehicle(f.foe, false, {...p, x, y: y + p.u * .4}, {hand, angle: f.dir * a * 14, size: Math.max(.08, 1 - a * 1.15)});
      else { const r = p.u * .5 * Math.sin((a - .8) * 5 * Math.PI); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const k = i % 2 ? r * .16 : r, c = i * Math.PI / 4; g.lineTo(x + Math.cos(c) * k, y + Math.sin(c) * k); } g.fill(); }
    } else if (f.kind === 'near') {   // てまえに とんで くる
      this.vehicle(f.foe, false, {...p, x: p.x + f.dir * a * a * W * .75, y: p.y + a * H * .22 - Math.sin(a * 3) * H * .12}, {hand, angle: f.dir * a * 5, size: 1 + a * 1.1});
    } else this.vehicle(f.foe, false, {...p, x: p.x + f.dir * a * W * .75, y: p.y - Math.sin(a * 2) * H * .5}, {hand, angle: f.dir * a * 9, size: 1 - a * .5});
  }

  // スピードせん。なかから そとへ ながれる。スーパーダッシュでは ふとく、おおく、いろつき
  speedLines(m, t) {
    const {g, W, H} = this, big = m.boost > 0 || m.fever > 0, colors = big ? ['#ffffff', m.fever > 0 ? GOLD : GLOW[m.skill]] : ['#ffffffcc'];
    g.lineWidth = big ? 6 : 3;
    colors.forEach((color, c) => {
      g.strokeStyle = color; g.beginPath();
      for (let i = c; i < (big ? 34 : 14); i += colors.length) {
        const k = t * 3 + i * .37, a = i * 2.4 + Math.floor(k) * 1.7, r = Math.max(W, H) * ((big ? .28 : .36) + (k % 1) * .3), x = Math.cos(a) * r, y = Math.sin(a) * r;
        g.moveTo(W / 2 + x, H * .5 + y); g.lineTo(W / 2 + x * 1.25, H * .5 + y * 1.25);
      }
      g.stroke();
    });
  }

  // 画面の ふちを くるまの いろ（フィーバーは 金いろ）で 光らせる。つかった しゅんかんは 光の わが ひろがる
  aura(m, t, now) {
    const {g, W, H} = this, color = this.gold > .3 ? GOLD : GLOW[m.skill];
    const img = sprite('aura' + color, 128, 128, (c, w) => {
      const grad = c.createRadialGradient(w / 2, w / 2, w * .24, w / 2, w / 2, w * .66);
      grad.addColorStop(0, color + '00'); grad.addColorStop(1, color + 'b0'); c.fillStyle = grad; c.fillRect(0, 0, w, w);
    });
    g.globalAlpha = this.push; g.drawImage(img, 0, 0, W, H);
    const f = (now - this.flashAt) / 450;
    if (f >= 0 && f < 1) { const p = this.at(1, 0); g.globalAlpha = 1 - f; g.strokeStyle = color; g.lineWidth = p.u * .22 * (1 - f) + 2; g.beginPath(); g.arc(p.x, p.y - p.u * .4, p.u * (.6 + f * 2.6), 0, 7); g.stroke(); }
    g.globalAlpha = 1;
  }

  me(m, t) {
    const {g, push} = this, base = this.at(1, 0), color = m.fever > 0 ? GOLD : m.boost > 0 ? GLOW[m.skill] : '#ff7a1a';
    // スーパーダッシュでは まえに でて、すこし 大きく なる。フィーバーでは もっと 大きく
    const p = {x: base.x, y: base.y - this.H * .07 * push, u: base.u * (1 + .1 * push + .22 * this.gold)}, fast = (m.dash > 0 || m.boost > 0 || m.fever > 0) && m.spin <= 0;
    p.y += Math.sin(t * 24) * m.v / 25;
    if (this.gold > .05) {   // 金いろの わと、まわる 星
      g.globalAlpha = this.gold; g.lineWidth = p.u * .08; g.strokeStyle = GOLD; g.fillStyle = '#ffe14d40';
      g.beginPath(); g.ellipse(p.x, p.y - p.u * .45, p.u * .82, p.u * .72, 0, 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1;
    }
    if (fast) for (const k of [-.28, .28]) {   // ほのお
      const f = p.u * (.3 + Math.random() * .18) * (1 + 1.6 * push), x = p.x + k * p.u, y = p.y - p.u * .12;
      this.poly(color, [[x - p.u * .1, y], [x + p.u * .1, y], [x, y + f]]);
      this.poly('#ffe14d', [[x - p.u * .05, y], [x + p.u * .05, y], [x, y + f * .6]]);
    }
    for (let i = m.cars; i > 0; i--) this.vehicle(this.car, true, {...p, y: p.y - p.u * .24 * i, u: p.u * (1 - .12 * i)});   // れんけつ
    this.vehicle(this.car, true, p, {angle: m.spin > 0 ? Math.sin(t * 40) * .16 : 0});
    if (this.gold > .3) for (let i = 0; i < 5; i++) { const a = t * 4 + i * 1.257, s = emoji('⭐'), q = p.u * .34; g.drawImage(s, p.x + Math.cos(a) * p.u * .85 - q / 2, p.y - p.u * .45 + Math.sin(a) * p.u * .55 - q / 2, q, q); }
    if (m.stock && m.fever <= 0 && (m.skill === 'guard' || m.skill === 'heal')) {   // バリア（みずいろ）と、あいこも かち（みどり）
      g.lineWidth = 5; g.strokeStyle = m.skill === 'heal' ? '#5fe37a' : '#5fe3f0'; g.fillStyle = m.skill === 'heal' ? 'rgba(95,227,122,.25)' : 'rgba(95,227,240,.22)';
      g.beginPath(); g.ellipse(p.x, p.y - p.u * .45, p.u * .78, p.u * .68, 0, 0, 7); g.fill(); g.stroke();
    }
    if (m.spin > 0) { const q = p.u * .7; g.drawImage(emoji('💫'), p.x - q / 2, p.y - p.u * 1.4, q, q); }
  }
}

// ───────── ふたりで どんじゃんけん ─────────
const DROP_SEC = .7, CRASH_SEC = 1, LAST_SEC = 2.6, ENTER_SEC = .8;   // まけた 手が とぶ・まけた くるまが とぶ（さいごの 1だいは ゆっくり）・つぎの くるまが でて くる 時間
const TEAM = ['#e8413c', '#1f6fe0'];
const DUEL_SCENES = ['town', 'sea', 'snow', 'sunset', 'night', 'space', 'field'];
// ひっさつわざの しんかんせん（あか：こまち、あお：のぞみ）
const EXPRESS = ['こまち', 'のぞみ'].map(n => { const t = TRAINS.find(x => x.n === n); return {...t, name: n}; });

export class DuelView {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.scene = ''; this.sparks = new Sparks(); this.pace = new Pace(); }
  // cars[side]：つかう じゅんの くるま。newScene=true なら、まえと ちがう けしきに かえる
  start(cars, newScene = true) {
    this.cars = cars; this.drops = []; this.crashed = [null, null]; this.express = null; this.last = 0; this.end = 0; this.sparks.clear();
    if (newScene || !this.scene) { const list = DUEL_SCENES.filter(s => s !== this.scene); this.scene = list[Math.floor(Math.random() * list.length)]; }
    cars.forEach((c, side) => c.forEach(t => sideImage(t, side)));
    EXPRESS.forEach(sideImage);
    this.resize();
  }
  resize() {
    fit(this);
    const stage = this.cv.parentElement;
    stage.style.setProperty('--h', Math.min(this.H, this.W * .56) / 100 + 'px');
    // ボタンの うちがわ。まんなかの 道だけを つかう
    this.x0 = stage.querySelector('.p0').offsetWidth; this.x1 = this.W - stage.querySelector('.p1').offsetWidth;
    this.car = Math.min((this.x1 - this.x0) * .23, this.H * .5);
    // 手の かんばんの 大きさ。ならんでも かさならない ように、道の ながさから きめる
    this.r = Math.min(this.H * .13, (this.px(0, 1) - this.px(0, 0)) * SHOT_LEN * .5);
    this.road = this.H * .7; this.lane = this.road - this.car * .2;
  }
  // まけた 手を とばす。x の いちで 星が ちる
  drop(out, now, side) {
    for (const s of out) {
      this.drops.push({...s, now});
      this.sparks.burst(this.px(s.side, s.x), this.lane, 12, this.H * .9, this.r * .5, side === undefined ? undefined : [TEAM[side], '#ffe14d', '#ffffff']);
    }
    this.sparks.shake(5);
  }
  crash(side, index, now, last) {
    this.crashed[side] = {t: this.cars[side][index], now, sec: last ? LAST_SEC : CRASH_SEC};
    this.sparks.burst(this.home(side), this.lane, last ? 40 : 26, this.H * 1.3, this.r * .7); this.sparks.shake(last ? 16 : 12);
    if (last) this.end = now;
  }
  // ひっさつわざ：しんかんせんが 道を はしりぬけ、とおった ところから 手が とぶ
  special(side, out, now) {
    this.express = {side, now};
    for (const s of out) this.drops.push({...s, now: now + this.expressTime(side, this.px(s.side, s.x)) * 1000, spark: true});
  }
  expressLen() { return this.car * 2.6; }
  // せんとうが よこの いち x に くる 秒
  expressTime(side, x) { const all = this.x1 - this.x0 + this.expressLen(), d = side ? this.x1 - x : x - this.x0; return d / all * SPECIAL_SEC; }

  home(side) { return side ? this.x1 - this.car / 2 : this.x0 + this.car / 2; }
  // 手の いち。x：じぶんの くるまからの きょり
  px(side, x) { const a = this.x0 + this.car * .8, b = this.x1 - this.car * .8, k = side ? 1 - x : x; return a + (b - a) * k; }

  sign(x, y, r, side, hand, angle = 0) {
    const {g} = this, img = sprite(`sign${side}${hand}`, 160, 160, c => {
      c.fillStyle = TEAM[side]; c.beginPath(); c.arc(80, 80, 79, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(80, 80, 66, 0, 7); c.fill();
      c.drawImage(emoji(HANDS[hand].e), 16, 16, 128, 128);
    });
    g.save(); g.translate(x, y); g.rotate(angle); g.drawImage(img, -r, -r, r * 2, r * 2); g.restore();
  }
  body(t, side, x, y, angle = 0, size = 1) {
    const {g} = this, img = raster('side ' + t.name + side, sideImage(t, side), 480, 184), w = this.car * size, h = w * 92 / 240;
    if (!img) return;
    g.save(); g.translate(x, y - h / 2); g.rotate(angle); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
  }

  backdrop(t) {
    const {g, W, H, scene, road} = this, s = SCENES[scene], hz = H * .5;
    drawSky(g, scene, W, hz, t);
    g.fillStyle = s.land[0]; g.fillRect(0, hz, W, H - hz);
    for (let i = 0; i < 5; i++) drawProp(g, scene, i * 3 + 1, this.x0 + (this.x1 - this.x0) * (.1 + i * .2), hz + H * .035, H * .085);
    g.fillStyle = s.road; g.fillRect(0, road - H * .14, W, H * .22);
    g.fillStyle = s.edge[1]; g.fillRect(0, road - H * .14 - 3, W, 4); g.fillRect(0, road + H * .08 - 1, W, 4);
    g.fillStyle = '#fff'; for (let x = this.x0; x < this.x1; x += H * .16) g.fillRect(x, road - H * .035, H * .08, 4);
  }

  draw(m, now) {
    const {g, W, H, road, r, lane: y} = this, t = now / 1000, ms = this.last ? now - this.last : 0, dt = Math.min(.05, Math.max(0, ms) / 1000);
    if (this.pace.tick(ms)) { this.sparks.low = true; this.resize(); }
    this.last = now;
    const [sx, sy] = this.sparks.offset(now, dt), end = this.end ? (now - this.end) / 1000 : 0;
    g.save(); g.translate(sx, sy);
    if (end) {   // さいごの 1だい：まけた くるまに ちかづいて、ゆっくり 見せる
      const z = 1 + .3 * Math.sin(Math.min(1, end / LAST_SEC) * Math.PI), x = this.home(this.crashed[0]?.now === this.end ? 0 : 1);
      g.translate(x, road); g.scale(z, z); g.translate(-x, -road);
    }
    this.backdrop(t);
    for (const side of [0, 1]) {
      const c = this.crashed[side], age = c ? (now - c.now) / 1000 : 99, home = this.home(side), out = side ? 1 : -1;
      if (c && age < c.sec) {   // まけた くるまは まわりながら とんで いく
        const a = age / c.sec;
        this.body(c.t, side, home + out * a * this.car * (c.sec > CRASH_SEC ? .5 : 1.4), road - Math.sin(a * 2.4) * H * .5, out * a * 8, 1 - a * .4);
      } else if (m.cars[side]) {
        const a = Math.min(1, (age - CRASH_SEC) / ENTER_SEC), hop = m.wait[side] > 1.7 ? Math.sin((2 - m.wait[side]) * 10) * H * .02 : 0;
        this.body(this.cars[side][this.cars[side].length - m.cars[side]], side, home + out * (1 - a) * this.car * 1.5, road - hop);
      }
    }
    for (const side of [0, 1]) for (const [i, s] of [...m.shots[side].entries()].reverse()) {
      const hit = m.clash > 0 && !i;
      this.sign(this.px(side, s.x), y + (hit ? -Math.abs(Math.sin(now / 60)) * r * .25 : Math.sin(now / 120 + i) * r * .08), r * (hit ? 1.35 : 1), side, s.hand, hit ? Math.sin(now / 50) * .15 : 0);
    }
    if (m.clash > 0) { const q = r * 1.8; g.drawImage(emoji('💥'), (this.px(0, m.shots[0][0].x) + this.px(1, m.shots[1][0].x) - q) / 2, y - r * 1.7 - q / 2, q, q); }
    this.drops = this.drops.filter(d => now - d.now < DROP_SEC * 1000);
    for (const d of this.drops) {
      const a = Math.max(0, now - d.now) / 1000 / DROP_SEC, x = this.px(d.side, d.x);
      if (d.spark && now >= d.now) { d.spark = false; this.sparks.burst(x, y, 14, H, r * .6); this.sparks.shake(8); }
      g.globalAlpha = 1 - a;
      this.sign(x + (d.side ? 1 : -1) * a * H * .4, y - Math.sin(a * 2.4) * H * .4, r * (1.35 - a * .7), d.side, d.hand, (d.side ? 1 : -1) * a * 7);
    }
    g.globalAlpha = 1;
    if (this.express) this.drawExpress(now);
    this.sparks.draw(g, dt);
    g.restore();
    if (end > .9) fireworks(g, W, H * .62, end, 6);
  }
  drawExpress(now) {
    const {g, H, road} = this, {side} = this.express, a = (now - this.express.now) / 1000 / SPECIAL_SEC, len = this.expressLen(), dir = side ? -1 : 1;
    if (a > 1) { this.express = null; return; }
    const front = side ? this.x1 - a * (this.x1 - this.x0 + len) : this.x0 + a * (this.x1 - this.x0 + len), k = len / this.car;
    g.lineWidth = H * .012; g.strokeStyle = TEAM[side]; g.beginPath();   // かぜの せん
    for (let i = 0; i < 9; i++) { const y = road - H * (.34 - i * .045), x = front - dir * (len * .9 + (i * 37 % 5) * H * .05); g.moveTo(x, y); g.lineTo(x - dir * H * (.25 + (i * 53 % 7) * .04), y); }
    g.stroke();
    this.body(EXPRESS[side], side, front - dir * len / 2, road + H * .075, Math.sin(now / 25) * .008, k);
  }
}
