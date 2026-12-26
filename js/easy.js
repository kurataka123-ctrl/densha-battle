// かんたんモード（じゃんけん レース・ふたりで どんじゃんけん）の 画面（年長さん向け。スマホ 1だいで あそぶ）
// ──────────────────────────────────────────────
// 字が よめなくても あそべる ように、え・マーク・こえ（よみあげ）で つたえる。
// ほぞんは じぶん専用の 場所だけを つかい、「あつめる」の でんしゃには さわらない。
import {
  EASY_SIZE, SKILLS, easyTrain, randomEasyJAN, validEasyJANs,
  newRace, skillOf, useSkill, COURSES, answer, drive, winningHand, newDuel, sendHand, canSend, sendSec, runDuel,
  canSpecial, useSpecial, SPECIAL_NEED, FEVER_NEED, FEVER_SEC,
} from './easy-rules.js';
import {trainSVG} from './art.js';
import {RaceView, DuelView} from './easy-view.js';
import {SE, isMuted, setMuted, bgm, bgmRate, preloadBgm, duck} from './sound.js';
import {decodeFile} from './scanner.js';

const KEY = 'densha-easy-team', BEST_KEY = 'densha-easy-best';
const $ = id => document.getElementById(id);

// 連打の いきおいで つぎの 画面の ボタンを おさない ように、しばらく タップを うけつけない 時間
const SHIELD = 900;

// pick：えらんだ くるまの 番号。course・race：レースの コースと いまの ようす。duel：ふたりで あそぶ ときの ようす
const E = {jans: load(), course: 'normal', pick: 0, race: null, duel: null, calls: 0, hold: 0, told: false, toldSp: false, played: false, phase: 'collect', filling: false, tids: [], raf: 0};
export const easyState = E; // テスト用

function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return validEasyJANs(a) ? a : [];
  } catch (e) { return []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(E.jans)); } catch (e) {} }

function later(fn, ms) { E.tids.push(setTimeout(fn, ms)); }
function stopAll() { bgmRate(1); E.tids.forEach(clearTimeout); E.tids = []; cancelAnimationFrame(E.raf); }
function shield() {
  $('ezShield').classList.remove('hide');
  later(() => $('ezShield').classList.add('hide'), SHIELD);
}

// よみあげ（日本語の こえが ない スマホでは なにも しない）
function say(text) {
  if (isMuted() || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    speechSynthesis.speak(u);
  } catch (e) {}
}
function hush() { try { speechSynthesis.cancel(); } catch (e) {} }

const team = () => E.jans.map(easyTrain);
const getSE = t => ({police: SE.siren, heal: SE.heal}[t.ab] || SE.rare);
// 左の くるまは 右むき、右の くるまは 左むき。デゴイチだけは もとの えが 左むき
const facing = (t, side) => trainSVG(t, (side === 1) !== (t.sh === 'sl'));

function show(id) {
  for (const x of ['ezCollect', 'ezCourse', 'ezRace', 'ezChoose', 'ezDuel']) $(x).classList.toggle('hide', x !== id);
}

// ───────── くるまを 3だい あつめる ─────────
function renderCollect(newIndex = -1) {
  const cars = team();
  const full = cars.length === EASY_SIZE;
  $('ezSlots').innerHTML = Array.from({length: EASY_SIZE}, (_, i) => {
    const t = cars[i];
    if (!t) return `<div class="ezSlot empty${i === cars.length ? ' next' : ''}"><span class="q">？</span></div>`;
    return `<div class="ezSlot${i === newIndex ? ' new' : ''}">${facing(t, 0)}<span class="ezNm">${t.name}</span></div>`;
  }).join('');
  $('ezTitle').textContent = full ? 'なにで あそぶ？' : 'くるまを 3だい あつめよう';
  for (const [id, on] of [['ezScan', !full], ['ezTools', !full], ['ezPlay', full], ['ezMore', full]]) $(id).classList.toggle('hide', !on);
}

function message(text) { $('ezMsg').textContent = text; }

function showCollect() {
  stopAll();
  E.phase = 'collect'; E.filling = false;
  show('ezCollect');
  message('');
  bgm('menu');
  renderCollect();
}

function addCar(jan) {
  if (E.jans.includes(jan)) {
    SE.bad();
    message('その くるまは もう いるよ。ほかの はこで ピッ！');
    say('その くるまは もう いるよ。ほかの はこで ピッ、してね');
    return;
  }
  if (E.jans.length >= EASY_SIZE) return;
  E.jans.push(jan);
  save();
  message('');
  renderCollect(E.jans.length - 1);
  const t = easyTrain(jan);
  $('getBox').innerHTML = `<p class="get">ゲット！</p><div class="stage">${facing(t, 0)}</div><p class="nm">${t.name}</p>` +
    '<button class="btn go huge" type="button" data-act="ezGetClose">⭕ やったね！</button>';
  $('getLayer').classList.remove('hide');
  getSE(t)();
  later(() => say(`${t.name}、ゲット！`), 900);
}

// たりない ぶんを 1だいずつ じどうで いれる
function fillRest() {
  if (E.filling) return;
  E.filling = true;
  message('');
  const next = () => {
    if (E.jans.length >= EASY_SIZE) {
      E.filling = false;
      say('3だい そろったよ。なにで あそぶ？');
      return;
    }
    E.jans.push(randomEasyJAN(team().map(t => t.name)));
    save();
    E.filling = E.jans.length < EASY_SIZE;   // そろったら、すぐ あそびを えらべる
    renderCollect(E.jans.length - 1);
    SE.get();
    later(next, 750);
  };
  next();
}

async function readPhoto(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  message('よみとり ちゅう…');
  let code = null;
  try { code = await decodeFile(file); } catch (err) { console.warn('photo', err); }
  if (E.phase !== 'collect') return;
  if (code) { addCar(code); return; }
  SE.bad();
  message('よめなかったよ。もういちど とってね');
}

// ───────── じゃんけん レース ─────────
// つかった ときの ことば。バリアと「あいこも かち」は、おすと みじかい ダッシュに なる
const SKILL_CALL = {turbo: 'スーパーダッシュ！', guard: 'バリアダッシュ！', siren: 'どいてー！', heal: 'げんきダッシュ！', link: 'れんけつ！'};
const SKILL_SE = {turbo: SE.start, guard: SE.guard, siren: SE.siren, heal: SE.heal, link: SE.rare};
const HIT_STOP = 75;       // かった しゅんかんに とめる 時間（ミリ秒）。タイムも とまる
const HANDS_OPEN = 1700;   // ドン！の あと、手の ボタンが でて レースが はじまるまで（ミリ秒）
const bestTimes = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch (e) { return {}; } };
const sec = t => t.toFixed(1);

function showCourse() {
  stopAll();
  E.phase = 'course';
  show('ezCourse');
  bgm('battle');   // レースの まえに よみこんで おく
  const best = bestTimes();
  for (const b of document.querySelectorAll('#ezCourse [data-course]')) {
    const t = best[b.dataset.course];
    b.querySelector('small').textContent = t > 0 ? `🏆 ${sec(t)}びょう` : '';
  }
  say('どの コースに する？');
}

function startRace() {
  stopAll();
  hush();
  const car = team()[E.pick];
  const m = E.race = newRace(E.course, skillOf(car));
  E.phase = 'ready'; E.hold = 0;
  show('ezRace');
  view.start(car, m.c.scenes);
  bgm('battle');
  drawRace(performance.now());
  glow(-1);
  raceCall('よーい…');
  SE.ken();
  // えの よみこみが おわったころに もういちど かく
  later(() => drawRace(performance.now()), 200);
  later(() => { raceCall('ドン！', 'pon'); SE.start(); say('かてる てを おしてね'); }, 900);
  later(() => {
    raceCall('');
    E.phase = 'race';
    let last = performance.now();
    const frame = now => {
      // うらに まわって いた あいだと、あいてに あたった しゅんかん（HIT_STOP）は すすめない
      if (now >= E.hold) drive(m, Math.min(.05, Math.max(0, now - last) / 1000));
      last = now;
      raceEvents(now);
      drawRace(now);
      const foe = m.foes[0];
      glow(foe && foe.hint && m.spin <= 0 ? winningHand(foe.hand) : -1);
      E.raf = requestAnimationFrame(frame);
    };
    E.raf = requestAnimationFrame(frame);
  }, HANDS_OPEN);
}

function drawRace(now) {
  const m = E.race;
  view.draw(m, now);
  $('ezTime').textContent = `⏱ ${sec(m.done || m.t)}`;
  $('ezBar').style.setProperty('--z', Math.min(1, m.z / m.c.length));
  // フィーバーまでの 星。フィーバーの あいだは のこり時間の ぼうに なる
  const f = $('ezFever'), hot = m.fever > 0;
  f.classList.toggle('hot', hot);
  if (hot) f.style.setProperty('--f', m.fever / FEVER_SEC);
  if (+f.dataset.n !== m.streak) { f.dataset.n = m.streak; [...f.children].forEach((s, i) => s.classList.toggle('on', i < m.streak)); }
  // こうかの ボタン：えと ためた かず、したに つぎまでの めもり
  const key = [m.skill, m.stock, m.charge, m.c.need].join(), b = $('ezStock');
  if (b.dataset.key === key) return;
  b.dataset.key = key;
  b.classList.toggle('on', m.stock > 0);
  b.setAttribute('aria-label', `${SKILLS[m.skill].name} ${m.stock}こ`);
  b.innerHTML = `<b>${SKILLS[m.skill].icon}</b><em>${m.stock || ''}</em><span>` +
    Array.from({length: m.c.need}, (_, i) => `<i class="${i < m.charge ? 'on' : ''}"></i>`).join('') + '</span>';
}

function raceCall(text, cls = '') { popCall($('ezRaceCall'), text, cls); }
// 大きな ことばを とびださせる。res つきは すこし たつと きえる
function popCall(c, text, cls) {
  c.className = 'aCall'; void c.offsetWidth;   // 同じ ことばが つづいても、もういちど とびださせる
  c.className = 'aCall ' + cls; c.textContent = text;
  const id = ++E.calls;
  if (cls.startsWith('res')) later(() => { if (E.calls === id) c.textContent = ''; }, 900);
}
function glow(hand) { document.querySelectorAll('#ezHands .ezHand').forEach((c, i) => c.classList.toggle('glow', i === hand)); }

// けいさんの できごとを、え・音・みじかい ことばに する
function raceEvents(now) {
  const m = E.race;
  for (const {type, foe, streak} of m.events.splice(0)) {
    const side = foe && foe.lane ? foe.lane : m.beaten % 2 ? 1 : -1;
    if (type === 'win') {
      view.fly(foe, side, now);
      E.hold = now + HIT_STOP;
      SE.combo(streak); SE.dash();
      raceCall(streak > 1 ? `🔥 ${streak}れんしょう！` : '⭕ ダッシュ！', 'res win skill');
    } else if (type === 'fever') {
      SE.fever(); SE.boost(); bgmRate(1.12);
      view.flash(now);
      raceCall('🌟 フィーバー！', 'res win');
      say('フィーバー！');
    } else if (type === 'blast') {
      view.fly(foe, foe.lane || (m.beaten % 2 ? 1 : -1), now, 'blast');
      SE.blast(m.beaten);
    } else if (type === 'feverEnd') {
      bgmRate(1);
    } else if (type === 'stock') {
      // さいしょの 1こだけ、おしかたを こえで おしえる
      SE.get();
      raceCall(`${SKILLS[m.skill].icon} ゲット！`, 'res win skill');
      $('ezStock').animate?.([{transform: 'scale(1.5)'}, {transform: 'none'}], 350);
      if (!E.told) { E.told = true; say('みぎの まるい ボタンを おしてみて'); }
    } else if (type === 'skill') {
      SE.boost(); SKILL_SE[m.skill]();
      view.flash(now);
      raceCall(`${SKILLS[m.skill].icon} ${SKILL_CALL[m.skill]}`, 'res win skill');
    } else if (type === 'heal') {
      view.fly(foe, side, now);
      SE.heal(); SE.boost();
      view.flash(now);
      raceCall('💚 あいこで かち！', 'res win skill');
    } else if (type === 'siren') {
      view.fly(foe, side, now, 'pass');
      SE.dash();
    } else if (type === 'tie') {
      SE.pon();
      raceCall('あいこ！', 'res tie');
    } else if (type === 'guard') {
      view.fly(foe, side, now);
      SE.guard(); SE.boost();
      view.flash(now);
      raceCall('🛡️ まもった！', 'res win');
    } else if (type === 'miss') {
      view.fly(foe, side, now, 'pass');
      SE.bad();
      raceCall('💫', 'res tie');
    } else finishRace();
  }
}

function onHand(e) {
  const b = e.target.closest('.ezHand, .ezStock');
  if (!b) return;
  e.preventDefault();
  if (E.phase !== 'race') return;
  if (b.id === 'ezStock') { if (!useSkill(E.race)) SE.tap(); else E.told = true; return; }
  if (b.animate) b.animate([{transform: 'scale(.88)'}, {transform: 'none'}], 160);
  answer(E.race, +b.dataset.i);   // けっかは つぎの コマで raceEvents が だす
}

// ゴールしても しばらく 走りつづけて、それから タイムを みせる
function finishRace() {
  const m = E.race, best = bestTimes(), old = best[E.course];
  const record = !(old > 0) || m.done < old;
  if (record) { best[E.course] = m.done; try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {} }
  E.phase = 'goal';
  raceCall('🏁 ゴール！', 'pon');
  bgmRate(1); view.goalParty(performance.now());
  duck(); SE.win(); SE.firework(.5); SE.firework(1.2); ui.confetti();
  later(() => {
    stopAll();
    E.phase = 'over';
    shield();
    say(`ゴール！ ${Math.floor(m.done)}びょう！${record && old ? ' しんきろく！' : ' すごい！'}`);
    ui.dialog(`<p class="result win">🏁 ゴール！</p><p class="ezResult">⏱ <b>${sec(m.done)}</b>びょう</p>` +
      `<p class="big2">${record && old ? '🏆 しんきろく！' : `🏆 ${sec(best[E.course])}びょう`}　💥 ${m.beaten}だい</p>`, [
      {label: '🔁 もういっかい', cls: 'go huge', act: startRace},
      {label: '🚗 くるま・コースを かえる', act: showCourse},
      {label: '🎮 ほかの あそび', cls: 'sub', act: showCollect},
    ]);
  }, 2600);
}

// ───────── くるまを えらぶ ─────────
function showChoose() {
  stopAll();
  E.phase = 'choose';
  show('ezChoose');
  $('ezMine').innerHTML = team().map((t, i) =>
    `<button type="button" class="ezCard" data-act="ezPick" data-i="${i}">${facing(t, 0)}<span class="ezNm">${t.name}</span>${skillTag(t)}</button>`).join('');
  shield();
  later(() => say('どの くるまで いく？'), 300);
}
const skillTag = t => { const k = SKILLS[skillOf(t)]; return `<span class="ezSkill">💥${COURSES[E.course].need} ▶ <b>${k.icon}</b>${k.name}</span>`; };

function pick(i) {
  if (E.phase !== 'choose') return;
  SE.pick();
  E.pick = i;
  startRace();
}

// ───────── ふたりで どんじゃんけん ─────────
// スマホを たてに もって いても、画面の なかみを よこむきに する（css の .dStage）
const SIDE = [{mark: '🟥', name: 'あか'}, {mark: '🟦', name: 'あお'}];
// つかう くるまの じゅんばん。あかと あおで ちがう くるまから はじめる
const duelCars = side => { const c = team(); return side ? [c[1], c[2], c[0]] : c; };

// スマホを つくえに おいて、りょうはしを 手で おおう ので、BGM を 大きめに する
const DUEL_BGM = 2;

function showDuel() {
  stopAll();
  E.phase = 'duelReady';
  E.duel = newDuel(); E.played = false;
  show('ezDuel');
  bgm('battle', DUEL_BGM);
  duelView.start([duelCars(0), duelCars(1)]);
  drawDuel(performance.now());
  later(() => drawDuel(performance.now()), 200);   // えの よみこみが おわったころに もういちど かく
  duelCall('');
  duelMenu(`<p class="dHow"><b>${SIDE[0].mark}</b>✊✌️✋ ➡ 💥 ⬅ ✊✌️✋<b>${SIDE[1].mark}</b></p><p>ひだりと みぎに わかれて すわってね</p>`,
    [['ezDuelGo', '▶ スタート', 'go huge'], ['ezBack', '◀ もどる', 'sub']]);
  say('ふたりで、ひだりと みぎに わかれて すわってね');
}
function duelMenu(html, buttons) {
  $('ezDuelMenu').innerHTML = html && `<div class="dBox">${html}${buttons.map(([act, label, cls]) => `<button type="button" class="btn ${cls}" data-act="${act}">${label}</button>`).join('')}</div>`;
}
function duelCall(text, cls = '') { popCall($('ezDuelCall'), text, cls); }

function startDuel() {
  stopAll();
  hush();
  const m = E.duel = newDuel();
  E.phase = 'ready';
  duelMenu('');
  duelView.start([duelCars(0), duelCars(1)], E.played);   // 2かいめ からは、けしきを かえる
  E.played = true;
  duelCall('よーい…');
  SE.ken();
  let last = performance.now();
  const frame = now => {
    // うらに まわって いた あいだは すすめない
    if (E.phase === 'duel') runDuel(m, Math.min(.05, Math.max(0, now - last) / 1000));
    last = now;
    duelEvents(now);
    drawDuel(now);
    E.raf = requestAnimationFrame(frame);
  };
  E.raf = requestAnimationFrame(frame);
  later(() => { E.phase = 'duel'; duelCall('ドン！', 'res pon'); SE.start(); say('てを おして、とばそう！'); }, 1000);
}

function drawDuel(now) {
  const m = E.duel;
  duelView.draw(m, now);
  for (const side of [0, 1]) {
    // つぎを だせるまで、ボタンの かげが すこしずつ あく
    const on = E.phase === 'duel' && canSend(m, side), pad = $('ezPad' + side);
    pad.style.setProperty('--c', on ? 1 : Math.min(.92, 1 - m.wait[side] / sendSec(m, side)));
    pad.classList.toggle('on', on);
    // ひっさつわざ：かった かずだけ 星が ともり、つかえる とき 光る
    const sp = $('ezSp' + side), n = m.power[side];
    sp.classList.toggle('on', n >= SPECIAL_NEED);
    sp.classList.toggle('go', E.phase === 'duel' && canSpecial(m, side));
    if (+sp.dataset.n !== n) { sp.dataset.n = n; sp.querySelectorAll('i').forEach((s, i) => s.classList.toggle('on', i < n)); }
    const left = $('ezLeft' + side), key = m.cars[side] + E.jans.join();
    if (left.dataset.key === key) continue;
    left.dataset.key = key;
    left.innerHTML = duelCars(side).map((t, i) => `<span class="${i < EASY_SIZE - m.cars[side] ? 'out' : ''}">${facing(t, side)}</span>`).join('');
  }
}

function duelEvents(now) {
  const m = E.duel;
  for (const {type, side, out} of m.events.splice(0)) {
    if (type === 'send') SE.pick();
    else if (type === 'clash') SE.jan();
    else if (type === 'win') { duelView.drop(out, now, side); SE.combo(m.power[side]); }
    else if (type === 'tie') { duelView.drop(out, now); SE.pon(); duelCall('あいこ！', 'res tie'); }
    else if (type === 'ready') {
      SE.get();
      if (!E.toldSp) { E.toldSp = true; say(`${SIDE[side].name}、ひっさつわざが つかえるよ`); }
    } else if (type === 'special') {
      duelView.special(side, out, now);
      SE.special(); duelCall('🚄 ひっさつ！', 'res win');
    } else if (type === 'go') { duelCall('ドン！', 'res pon'); SE.start(); }
    else if (type === 'hit') {
      duelView.crash(side, EASY_SIZE - m.cars[side] - 1, now, m.winner !== null);
      SE.hit(); SE.blast(); SE.ko();
      duelCall('どーん！', 'res win');
      if (m.winner !== null) finishDuel();
      else { later(() => duelCall('こうたい！', 'res'), 1100); say(`${SIDE[side].name}、こうたい！`); }
    }
  }
}

function finishDuel() {
  const w = SIDE[E.duel.winner];
  E.phase = 'goal';
  duck(3.4);
  for (const at of [.9, 1.5, 2.1, 2.7]) SE.firework(at);
  later(() => { SE.win(); ui.confetti(); duelCall(`${w.mark} かち！`, 'pon'); }, 1300);
  later(() => {
    E.phase = 'over';
    duelCall('');
    shield();
    say(`${w.name}の かち！`);
    duelMenu(`<p class="result win">${w.mark} ${w.name}の かち！ 🏆</p>`, [['ezDuelGo', '🔁 もういっかい', 'go huge'], ['ezBack', '🎮 ほかの あそび', 'sub']]);
  }, 3600);
}

function onDuel(e) {
  const b = e.target.closest('.dHand, .dSp');
  if (!b) return;
  e.preventDefault();
  if (E.phase !== 'duel') return;
  if (b.dataset.sp) { if (!useSpecial(E.duel, +b.dataset.sp)) SE.tap(); return; }
  if (sendHand(E.duel, +b.parentElement.dataset.side, +b.dataset.i) && b.animate) b.animate([{transform: 'scale(.85)'}, {transform: 'none'}], 160);
}

function resetTeam() {
  E.jans = [];
  save();
  showCollect();
  say('くるまを 3だい、あつめよう');
}

// ───────── はいる・でる ─────────
function enter() {
  ui.hideTitle();
  $('app').setAttribute('aria-hidden', 'true');
  document.body.style.overflow = 'hidden';
  $('vEasy').classList.remove('hide');
  syncSound();
  showCollect();
  SE.start();
  preloadBgm();
  // iPhone は、タップした ときに いちど こえを だして おかないと、あとから よみあげできない
  say(E.jans.length === EASY_SIZE ? 'なにで あそぶ？' : 'くるまを 3だい、あつめよう');
}
function leave() {
  stopAll();
  hush();
  E.phase = 'collect'; E.filling = false;
  $('ezShield').classList.add('hide');
  $('vEasy').classList.add('hide');
  bgm('menu');
  ui.showTitle();
}
function syncSound() { $('ezSound').textContent = isMuted() ? '🔇' : '🔊'; }

let view = null, duelView = null; // レースと どんじゃんけんの え
let ui = null; // main.js から もらう：startScan, dialog, confetti, showTitle, hideTitle, syncSound
export function initEasy(parts) {
  ui = parts;
  $('ezPhoto').addEventListener('change', readPhoto);
  $('ezDuel').addEventListener('pointerdown', onDuel);
  $('ezHands').addEventListener('pointerdown', onHand);
  view = new RaceView($('ezRoadView'));
  duelView = new DuelView($('ezDuelView'));
  addEventListener('resize', () => {
    if (!$('ezRace').classList.contains('hide')) view.resize();
    if (!$('ezDuel').classList.contains('hide')) { duelView.resize(); drawDuel(performance.now()); }
  });
  return {
    ezEnter: enter,
    ezHome: leave,
    ezSound() { setMuted(!isMuted()); syncSound(); ui.syncSound(); if (isMuted()) hush(); else SE.tap(); },
    ezScan() {
      if (E.filling) return;
      message('');
      ui.startScan({
        onCode: addCar,
        onError: text => message(`${text}「しゃしん」か「おまかせ」を つかってね`),
        lateHint: 'よめない ときは「やめる」を おして「おまかせ」でも あそべるよ',
      });
    },
    ezGetClose() {
      $('getLayer').classList.add('hide');
      say(E.jans.length === EASY_SIZE ? '3だい そろったよ。なにで あそぶ？' : `あと ${EASY_SIZE - E.jans.length}だい`);
    },
    ezFill: fillRest,
    ezReset() { if (!E.filling) { SE.tap(); resetTeam(); } },
    ezRace() { if (!E.filling) showCourse(); },
    ezCourse(el) { SE.pick(); E.course = el.dataset.course; showChoose(); },
    ezDuo() { if (!E.filling) showDuel(); },
    ezDuelGo() { startDuel(); },
    ezPick(el) { pick(+el.dataset.i); },
    ezBack() { SE.tap(); hush(); if ($('ezChoose').classList.contains('hide') && $('ezRace').classList.contains('hide')) showCollect(); else showCourse(); },
  };
}
