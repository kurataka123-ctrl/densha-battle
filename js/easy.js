// かんたんモード（じゃんけん レース・くるまの おしくらべ）の 画面（年長さん向け。スマホ 1だいで あそぶ）
// ──────────────────────────────────────────────
// 字が よめなくても あそべる ように、え・マーク・こえ（よみあげ）で つたえる。
// ほぞんは じぶん専用の 場所だけを つかい、「あつめる」の でんしゃには さわらない。
import {
  EASY_SIZE, EASY_LEVELS, SKILLS, easyTrain, easyRivals, randomEasyJAN, validEasyJANs,
  newMatch, tap, step, isTired, newRace, skillOf, useSkill, COURSES, answer, drive, winningHand,
} from './easy-rules.js';
import {trainSVG} from './art.js';
import {RaceView} from './easy-view.js';
import {SE, isMuted, setMuted, bgm, duck} from './sound.js';
import {decodeFile} from './scanner.js';

const KEY = 'densha-easy-team', BEST_KEY = 'densha-easy-best';
const $ = id => document.getElementById(id);

// よーい → ドン！ → （おしくらべ）→ とんでいく → つぎの 画面（ミリ秒）
const TIME = {ready: 500, go: 1500, after: 2600};
// 連打の いきおいで つぎの 画面の ボタンを おさない ように、しばらく タップを うけつけない 時間
const SHIELD = 900;

// mode：'race'=じゃんけん レース 'solo'=おしくらべ 'duo'=ふたりで おしくらべ
// picks：えらんだ くるまの 番号。wins：おしくらべで とった 星の かず。course・race：レースの コースと いまの ようす
const E = {jans: load(), mode: 'solo', course: 'normal', race: null, calls: 0, told: false, picks: [], rivals: [], wins: 0, phase: 'collect', match: null, filling: false, tids: [], raf: 0};
export const easyState = E; // テスト用

function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return validEasyJANs(a) ? a : [];
  } catch (e) { return []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(E.jans)); } catch (e) {} }

function later(fn, ms) { E.tids.push(setTimeout(fn, ms)); }
function stopAll() { E.tids.forEach(clearTimeout); E.tids = []; cancelAnimationFrame(E.raf); }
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
const stars = n => EASY_LEVELS.map((_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');
const getSE = t => ({police: SE.siren, heal: SE.heal}[t.ab] || SE.rare);
// 左の くるまは 右むき、右の くるまは 左むき。デゴイチだけは もとの えが 左むき
const facing = (t, side) => trainSVG(t, (side === 1) !== (t.sh === 'sl'));

function show(id) {
  for (const x of ['ezCollect', 'ezCourse', 'ezRace', 'ezChoose', 'ezPush']) $(x).classList.toggle('hide', x !== id);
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
  const car = team()[E.picks[0]];
  const m = E.race = newRace(E.course, skillOf(car));
  E.phase = 'ready';
  show('ezRace');
  view.start(car);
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
      // うらに まわって いた あいだは すすめない
      drive(m, Math.min(.05, Math.max(0, now - last) / 1000));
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
  // こうかの ボタン：えと ためた かず、したに つぎまでの めもり
  const key = [m.skill, m.stock, m.charge, m.c.need].join(), b = $('ezStock');
  if (b.dataset.key === key) return;
  b.dataset.key = key;
  b.classList.toggle('on', m.stock > 0);
  b.setAttribute('aria-label', `${SKILLS[m.skill].name} ${m.stock}こ`);
  b.innerHTML = `<b>${SKILLS[m.skill].icon}</b><em>${m.stock || ''}</em><span>` +
    Array.from({length: m.c.need}, (_, i) => `<i class="${i < m.charge ? 'on' : ''}"></i>`).join('') + '</span>';
}

function raceCall(text, cls = '') {
  const c = $('ezRaceCall');
  c.className = 'aCall'; void c.offsetWidth;   // 同じ ことばが つづいても、もういちど とびださせる
  c.className = 'aCall ' + cls; c.textContent = text;
  const id = ++E.calls;
  if (cls.startsWith('res')) later(() => { if (E.calls === id) c.textContent = ''; }, 900);
}
function glow(hand) { document.querySelectorAll('#ezHands .ezHand').forEach((c, i) => c.classList.toggle('glow', i === hand)); }

// けいさんの できごとを、え・音・みじかい ことばに する
function raceEvents(now) {
  const m = E.race;
  for (const {type, foe} of m.events.splice(0)) {
    const side = foe && foe.lane ? foe.lane : m.beaten % 2 ? 1 : -1;
    if (type === 'win') {
      view.fly(foe, side, now);
      SE.hit(); SE.dash();
      raceCall('⭕ ダッシュ！', 'res win');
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
      view.fly(foe, side, now, true);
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
      view.fly(foe, side, now, true);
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
  duck(); SE.win(); ui.confetti();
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
  }, 1900);
}

// ───────── くるまを えらぶ ─────────
function newGame(mode) {
  E.mode = mode;
  E.wins = 0;
  E.rivals = easyRivals(team().map(t => t.name));
  if (mode !== 'race') bgm('battle');
  showChoose();
}

function showChoose() {
  stopAll();
  E.phase = 'choose'; E.picks = [];
  show('ezChoose');
  renderChoose();
  shield();
  later(() => say(E.mode === 'duo' ? 'あかの ひと、くるまを えらんでね' : E.mode === 'solo' && E.wins ? 'つぎは どの くるま？' : 'どの くるまで いく？'), 300);
}

function renderChoose() {
  const rival = E.rivals[E.wins], race = E.mode === 'race';
  $('ezRival').classList.toggle('hide', race);
  $('ezRival').innerHTML = E.mode === 'duo'
    ? `<b class="ezWho p${E.picks.length}">${E.picks.length ? '🟦 あおの ひと' : '🟥 あかの ひと'}</b>`
    : `<span class="ezFace">🤖</span>${facing(rival, 1)}<span class="ezStars">${stars(E.wins)}</span>`;
  $('ezMine').innerHTML = team().map((t, i) =>
    `<button type="button" class="ezCard" data-act="ezPick" data-i="${i}"${E.picks.includes(i) ? ' disabled' : ''}>${facing(t, 0)}<span class="ezNm">${t.name}</span>${race ? skillTag(t) : ''}</button>`).join('');
}
const skillTag = t => { const k = SKILLS[skillOf(t)]; return `<span class="ezSkill">💥${COURSES[E.course].need} ▶ <b>${k.icon}</b>${k.name}</span>`; };

function pick(i) {
  if (E.phase !== 'choose' || E.picks.includes(i)) return;
  SE.pick();
  E.picks.push(i);
  if (E.mode === 'duo' && E.picks.length < 2) { renderChoose(); say('つぎは、あおの ひと'); return; }
  if (E.mode === 'race') startRace(); else startPush();
}

// ───────── おしくらべ ─────────
function startPush() {
  stopAll();
  hush();
  const cars = team();
  const pair = [cars[E.picks[0]], E.mode === 'duo' ? cars[E.picks[1]] : E.rivals[E.wins]];
  E.phase = 'ready';
  E.match = newMatch(E.mode === 'duo' ? null : EASY_LEVELS[E.wins], Math.random() * 6);
  show('ezPush');
  $('ezPush').classList.toggle('duo', E.mode === 'duo');
  pair.forEach((t, k) => {
    $('ezCar' + k).className = 'ezCar c' + k;
    $('ezCar' + k).innerHTML = `<span class="body">${facing(t, k)}</span>`;
  });
  $('ezFace1').textContent = E.mode === 'duo' ? '😀' : '🤖';
  draw();
  call('', '');
  later(() => { call('よーい…', ''); SE.ken(); }, TIME.ready);
  later(() => {
    call('ドン！', 'pon');
    SE.start();
    E.phase = 'push';
    if (!E.wins) later(() => say('たたいて、たたいて！'), 700);
    later(() => call('', ''), 900);
    let last = performance.now();
    const frame = now => {
      // うらに まわって いた あいだは すすめない
      step(E.match, Math.min(.05, Math.max(0, now - last) / 1000));
      last = now;
      draw();
      if (E.match.winner !== null) finishPush(); else E.raf = requestAnimationFrame(frame);
    };
    E.raf = requestAnimationFrame(frame);
  }, TIME.go);
}

function call(text, cls) { const c = $('ezCall'); c.className = 'aCall ' + cls; c.textContent = text; }

// くるまの さかいめと、うえの ゲージを うごかす
function draw() {
  const at = 50 + E.match.x * 38;
  $('ezPush').style.setProperty('--at', at + '%');
  $('ezCar1').classList.toggle('tired', isTired(E.match));
}

function onTap(e) {
  e.preventDefault();
  if (E.phase !== 'push') return;
  const side = E.mode === 'duo' && e.clientX > innerWidth / 2 ? 1 : 0;
  tap(E.match, side);
  SE.tap();
  // たたいた ところに ほしを だして、くるまを ぴょこんと させる
  const spark = document.createElement('span');
  spark.className = 'ezSpark';
  spark.textContent = '💥';
  spark.style.left = e.clientX + 'px'; spark.style.top = e.clientY + 'px';
  $('ezPush').appendChild(spark);
  setTimeout(() => spark.remove(), 350);
  const body = $('ezCar' + side).firstElementChild;
  body.classList.remove('bump'); void body.offsetWidth; body.classList.add('bump');
}

function finishPush() {
  const w = E.match.winner;
  E.phase = 'after';
  $('ezCar' + (1 - w)).classList.add('fly');
  $('ezCar' + w).classList.add('cheer');
  SE.hit();
  const won = E.mode === 'duo' || w === 0;
  if (won && E.mode !== 'duo') E.wins++;
  const champion = E.mode !== 'duo' && E.wins === EASY_LEVELS.length;
  call(E.mode === 'duo' ? (w ? '🟦 かち！' : '🟥 かち！') : won ? '⭕ かち！' : '💪 おしい！', 'res ' + (won ? 'win' : 'tie'));
  later(() => {
    if (champion || E.mode === 'duo') { duck(); SE.win(); ui.confetti(); } else if (won) SE.get();
    say(E.mode === 'duo' ? (w ? 'あおの かち！' : 'あかの かち！') : champion ? 'やったー！ ぜんぶ かったよ！' : won ? 'かったー！' : 'おしい！ もういっかい');
  }, 400);
  later(() => {
    if (E.mode !== 'duo' && !champion) { showChoose(); return; }
    E.phase = 'over';
    shield();
    ui.dialog(E.mode === 'duo' ? `<p class="result">${w ? '🟦' : '🟥'} 🏆</p>` : `<p class="result win">🏆 ゆうしょう！</p><div class="ezStars big">${stars(E.wins)}</div>`, [
      {label: '🔁 もういっかい', cls: 'go huge', act: () => newGame(E.mode)},
      {label: '🎮 ほかの あそび', act: showCollect},
      {label: '🏠 おわる', cls: 'sub', act: leave},
    ]);
  }, TIME.after);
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

let view = null; // レースの 道の え
let ui = null; // main.js から もらう：startScan, dialog, confetti, showTitle, hideTitle, syncSound
export function initEasy(parts) {
  ui = parts;
  $('ezPhoto').addEventListener('change', readPhoto);
  $('ezPush').addEventListener('pointerdown', onTap);
  $('ezHands').addEventListener('pointerdown', onHand);
  view = new RaceView($('ezRoadView'));
  addEventListener('resize', () => { if (!$('ezRace').classList.contains('hide')) view.resize(); });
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
    ezCourse(el) { SE.pick(); E.course = el.dataset.course; newGame('race'); },
    ezSolo() { if (!E.filling) newGame('solo'); },
    ezDuo() { if (!E.filling) newGame('duo'); },
    ezPick(el) { pick(+el.dataset.i); },
    ezBack() { SE.tap(); hush(); if (E.mode === 'race' && ['choose', 'ready', 'race', 'goal'].includes(E.phase)) showCourse(); else showCollect(); },
  };
}
