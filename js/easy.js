// かんたんモード「くるまの おしくらべ」の 画面（年長さん向け。スマホ 1だいで あそぶ）
// ──────────────────────────────────────────────
// 字が よめなくても あそべる ように、え・マーク・こえ（よみあげ）で つたえる。
// ほぞんは じぶん専用の 場所だけを つかい、「あつめる」の でんしゃには さわらない。
import {EASY_SIZE, EASY_LEVELS, easyTrain, easyRivals, randomEasyJAN, validEasyJANs, newMatch, tap, step, isTired} from './easy-rules.js';
import {trainSVG} from './art.js';
import {SE, isMuted, setMuted, bgm, duck} from './sound.js';
import {decodeFile} from './scanner.js';

const KEY = 'densha-easy-team';
const $ = id => document.getElementById(id);

// よーい → ドン！ → （おしくらべ）→ とんでいく → つぎの 画面（ミリ秒）
const TIME = {ready: 500, go: 1500, after: 2600};
// 連打の いきおいで つぎの 画面の ボタンを おさない ように、しばらく タップを うけつけない 時間
const SHIELD = 900;

// duo：ふたりで あそぶ。picks：えらんだ くるまの 番号。wins：とった 星の かず
const E = {jans: load(), duo: false, picks: [], rivals: [], wins: 0, phase: 'collect', match: null, filling: false, tids: [], raf: 0};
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
  for (const x of ['ezCollect', 'ezChoose', 'ezPush']) $(x).classList.toggle('hide', x !== id);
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
  for (const [id, on] of [['ezScan', !full], ['ezTools', !full], ['ezSolo', full], ['ezMore', full]]) $(id).classList.toggle('hide', !on);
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
      say('3だい そろったよ。しょうぶ、を おしてね');
      return;
    }
    E.jans.push(randomEasyJAN(team().map(t => t.name)));
    save();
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

// ───────── くるまを えらぶ ─────────
function newGame(duo) {
  E.duo = duo;
  E.wins = 0;
  E.rivals = easyRivals(team().map(t => t.name));
  bgm('battle');
  showChoose();
}

function showChoose() {
  stopAll();
  E.phase = 'choose'; E.picks = [];
  show('ezChoose');
  renderChoose();
  shield();
  later(() => say(E.duo ? 'あかの ひと、くるまを えらんでね' : E.wins ? 'つぎは どの くるま？' : 'どの くるまで いく？'), 300);
}

function renderChoose() {
  const rival = E.rivals[E.wins];
  $('ezRival').innerHTML = E.duo
    ? `<b class="ezWho p${E.picks.length}">${E.picks.length ? '🟦 あおの ひと' : '🟥 あかの ひと'}</b>`
    : `<span class="ezFace">🤖</span>${facing(rival, 1)}<span class="ezStars">${stars(E.wins)}</span>`;
  $('ezMine').innerHTML = team().map((t, i) =>
    `<button type="button" class="ezCard" data-act="ezPick" data-i="${i}"${E.picks.includes(i) ? ' disabled' : ''}>${facing(t, 0)}<span class="ezNm">${t.name}</span></button>`).join('');
}

function pick(i) {
  if (E.phase !== 'choose' || E.picks.includes(i)) return;
  SE.pick();
  E.picks.push(i);
  if (E.duo && E.picks.length < 2) { renderChoose(); say('つぎは、あおの ひと'); return; }
  startPush();
}

// ───────── おしくらべ ─────────
function startPush() {
  stopAll();
  hush();
  const cars = team();
  const pair = [cars[E.picks[0]], E.duo ? cars[E.picks[1]] : E.rivals[E.wins]];
  E.phase = 'ready';
  E.match = newMatch(E.duo ? null : EASY_LEVELS[E.wins], Math.random() * 6);
  show('ezPush');
  $('ezPush').classList.toggle('duo', E.duo);
  pair.forEach((t, k) => {
    $('ezCar' + k).className = 'ezCar c' + k;
    $('ezCar' + k).innerHTML = `<span class="body">${facing(t, k)}</span>`;
  });
  $('ezFace1').textContent = E.duo ? '😀' : '🤖';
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
  const side = E.duo && e.clientX > innerWidth / 2 ? 1 : 0;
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
  const won = E.duo || w === 0;
  if (won && !E.duo) E.wins++;
  const champion = !E.duo && E.wins === EASY_LEVELS.length;
  call(E.duo ? (w ? '🟦 かち！' : '🟥 かち！') : won ? '⭕ かち！' : '💪 おしい！', 'res ' + (won ? 'win' : 'tie'));
  later(() => {
    if (champion || E.duo) { duck(); SE.win(); ui.confetti(); } else if (won) SE.get();
    say(E.duo ? (w ? 'あおの かち！' : 'あかの かち！') : champion ? 'やったー！ ぜんぶ かったよ！' : won ? 'かったー！' : 'おしい！ もういっかい');
  }, 400);
  later(() => {
    if (!E.duo && !champion) { showChoose(); return; }
    E.phase = 'over';
    shield();
    ui.dialog(E.duo ? `<p class="result">${w ? '🟦' : '🟥'} 🏆</p>` : `<p class="result win">🏆 ゆうしょう！</p><div class="ezStars big">${stars(E.wins)}</div>`, [
      {label: '🔁 もういっかい', cls: 'go huge', act: () => newGame(E.duo)},
      {label: '📷 あたらしい くるま', act: resetTeam},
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
  say(E.jans.length === EASY_SIZE ? 'しょうぶ、を おしてね' : 'くるまを 3だい、あつめよう');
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

let ui = null; // main.js から もらう：startScan, dialog, confetti, showTitle, hideTitle, syncSound
export function initEasy(parts) {
  ui = parts;
  $('ezPhoto').addEventListener('change', readPhoto);
  $('ezPush').addEventListener('pointerdown', onTap);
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
      say(E.jans.length === EASY_SIZE ? '3だい そろったよ。しょうぶ、を おしてね' : `あと ${EASY_SIZE - E.jans.length}だい`);
    },
    ezFill: fillRest,
    ezReset() { if (!E.filling) { SE.tap(); resetTeam(); } },
    ezSolo() { if (!E.filling) newGame(false); },
    ezDuo() { if (!E.filling) newGame(true); },
    ezPick(el) { pick(+el.dataset.i); },
    ezBack() { SE.tap(); showCollect(); },
  };
}
