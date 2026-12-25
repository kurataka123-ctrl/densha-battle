// かんたんモードの 画面（年長さん向け。スマホ 1だいで コンピューターと しょうぶ）
// ──────────────────────────────────────────────
// 字が よめなくても あそべる ように、え・マーク・こえ（よみあげ）で つたえる。
// ほぞんは じぶん専用の 場所だけを つかい、「あつめる」の でんしゃには さわらない。
import {HANDS} from './trains.js';
import {judge} from './battle.js';
import {EASY_SIZE, EASY_STARS, easyTrain, easyTeam, easyCpuJANs, easyCpuPick, randomEasyJAN, validEasyJANs} from './easy-rules.js';
import {trainSVG} from './art.js';
import {SE, isMuted, setMuted, bgm, duck} from './sound.js';
import {decodeFile} from './scanner.js';

const KEY = 'densha-easy-team';
const $ = id => document.getElementById(id);

// しょうぶの えんしゅつの じかん（ミリ秒）
const TIME = {ken: 700, pon: 1400, res: 2050, dash: 2300, hit: 2650, star: 3050, end: 4300};

const E = {jans: load(), team: [], cpu: [], stars: [0, 0], rest: null, phase: 'collect', filling: false, tids: [], pickCpu: easyCpuPick};
export const easyState = E; // テスト用

function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return validEasyJANs(a) ? a : [];
  } catch (e) { return []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(E.jans)); } catch (e) {} }

function later(fn, ms) { E.tids.push(setTimeout(fn, ms)); }
function clearLater() { E.tids.forEach(clearTimeout); E.tids = []; }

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

const hand = t => `<span class="ezHand" role="img" aria-label="${HANDS[t.hand].n}">${HANDS[t.hand].e}</span>`;
const stars = n => Array.from({length: EASY_STARS}, (_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');
const getSE = t => ({police: SE.siren, heal: SE.heal}[t.ab] || SE.rare);

// ───────── くるまを 3だい あつめる ─────────
function renderCollect(newIndex = -1) {
  const team = easyTeam(E.jans);
  const full = team.length === EASY_SIZE;
  $('ezSlots').innerHTML = Array.from({length: EASY_SIZE}, (_, i) => {
    const t = team[i];
    if (!t) return `<div class="ezSlot empty${i === team.length ? ' next' : ''}"><span class="q">？</span></div>`;
    return `<div class="ezSlot${i === newIndex ? ' new' : ''}">${trainSVG(t)}<span class="ezNm">${t.name}</span>${hand(t)}</div>`;
  }).join('');
  $('ezScan').classList.toggle('hide', full);
  $('ezTools').classList.toggle('hide', full);
  $('ezFight').classList.toggle('hide', !full);
  $('ezReset').classList.toggle('hide', !full);
}

function message(text) { $('ezMsg').textContent = text; }

function showCollect() {
  clearLater();
  E.phase = 'collect'; E.filling = false;
  $('ezArena').classList.add('hide');
  $('ezBattle').classList.add('hide');
  $('ezCollect').classList.remove('hide');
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
  const t = easyTeam(E.jans).pop();
  $('getBox').innerHTML = `<p class="get">ゲット！</p><div class="stage">${trainSVG(t)}</div><p class="nm">${t.name}</p>` +
    `<div class="ezGetHand">${hand(t)}</div><button class="btn go huge" type="button" data-act="ezGetClose">⭕ やったね！</button>`;
  $('getLayer').classList.remove('hide');
  getSE(t)();
  later(() => say(`${t.name}、ゲット！`), 900);
}

// たりない ぶんを 1だいずつ じどうで いれる
function fillRest() {
  if (E.filling) return;
  E.filling = true;
  message('');
  const step = () => {
    if (E.jans.length >= EASY_SIZE) {
      E.filling = false;
      say('じゅんび できたよ。しょうぶ、を おしてね');
      return;
    }
    E.jans.push(randomEasyJAN(E.jans.map(j => easyTrain(j).name)));
    save();
    renderCollect(E.jans.length - 1);
    SE.get();
    later(step, 750);
  };
  step();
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

// ───────── しょうぶ ─────────
function startBattle() {
  clearLater();
  E.team = easyTeam(E.jans);
  E.cpu = easyTeam(easyCpuJANs(E.jans));
  E.stars = [0, 0]; E.rest = null; E.phase = 'choose';
  $('ezCollect').classList.add('hide');
  $('ezBattle').classList.remove('hide');
  $('ezMine').innerHTML = E.team.map((t, i) =>
    `<button type="button" class="ezCard" data-act="ezPick" data-i="${i}">${trainSVG(t)}<span class="ezNm">${t.name}</span>${hand(t)}</button>`).join('');
  bgm('battle');
  SE.start();
  renderBattle();
  later(() => say('どの くるまで しょうぶ する？'), 1100);
}

function renderBattle() {
  $('ezOppStars').innerHTML = stars(E.stars[1]);
  $('ezMyStars').innerHTML = stars(E.stars[0]);
  $('ezOpp').innerHTML = E.cpu.map((t, i) =>
    `<div class="ezOc${i === E.rest ? ' rest' : ''}">${trainSVG(t, true)}${hand(t)}${i === E.rest ? '<b class="zzz" role="img" aria-label="おやすみ">💤</b>' : ''}</div>`).join('');
  $('ezHint').classList.toggle('hide', E.rest === null);
  document.querySelectorAll('.ezCard').forEach(b => { b.disabled = E.phase !== 'choose'; });
}

function reveal(mine, opp) {
  const cars = [E.team[mine], E.cpu[opp]];
  const r = judge(cars[0].hand, cars[1].hand);
  const winner = r === 0 ? null : r - 1; // 0=じぶん 1=あいて
  E.phase = 'reveal';
  const side = (t, k) => `<div class="aSide ${k ? 'op' : 'me'}" id="ezS${k}">
      <div class="aWho">${k ? '🤖' : '😀'}</div>
      <div class="aHand shake" id="ezH${k}">✊</div>
      <div class="aTrain"><div class="aRun" id="ezR${k}">${trainSVG(t, !!k)}</div></div>
      <div class="aNm">${t.name}</div>
      <div class="ezStars" id="ezSt${k}">${stars(E.stars[k])}</div>
    </div>`;
  $('ezArena').innerHTML = `<div class="aBox"><div class="aCall" id="ezCall">じゃーん</div>
    <div class="aRow">${side(cars[0], 0)}<div class="aVs">VS</div>${side(cars[1], 1)}</div></div>`;
  $('ezArena').classList.remove('hide');
  renderBattle();
  hush();
  SE.jan();
  const call = (text, cls) => { $('ezCall').className = 'aCall ' + cls; $('ezCall').textContent = text; };
  later(() => { call('けーん…', ''); SE.ken(); }, TIME.ken);
  later(() => {
    call('ぽん！', 'pon');
    cars.forEach((t, k) => {
      const h = $('ezH' + k);
      h.classList.remove('shake'); h.classList.add('popH');
      h.textContent = HANDS[t.hand].e;
    });
    SE.pon();
  }, TIME.pon);
  later(() => {
    call(...(winner === 0 ? ['⭕ かち！', 'res win'] : winner === 1 ? ['まけ…', 'res lose'] : ['あいこ！', 'res tie']));
    say(winner === 0 ? 'かち！' : winner === 1 ? 'まけちゃった' : 'あいこ');
  }, TIME.res);
  later(() => {
    if (winner === null) { $('ezR0').classList.add('bumpR'); $('ezR1').classList.add('bumpL'); }
    else $('ezR' + winner).classList.add(winner ? 'dashL' : 'dashR');
    SE.dash();
  }, TIME.dash);
  later(() => {
    [0, 1].forEach(k => { if (k !== winner) $('ezS' + k).classList.add('hit'); });
    SE.hit();
  }, TIME.hit);
  if (winner !== null) later(() => {
    E.stars[winner]++;
    $('ezSt' + winner).innerHTML = stars(E.stars[winner]);
    $('ezSt' + winner).children[E.stars[winner] - 1].classList.add('got');
    if (winner === 0) SE.get();
  }, TIME.star);
  later(() => {
    E.rest = opp;
    $('ezArena').classList.add('hide');
    const over = Math.max(...E.stars) >= EASY_STARS;
    E.phase = over ? 'over' : 'choose';
    renderBattle();
    if (over) finish();
  }, TIME.end);
}

function finish() {
  const won = E.stars[0] >= EASY_STARS;
  duck();
  if (won) { SE.win(); ui.confetti(); } else SE.lose();
  later(() => say(won ? 'やったー！ きみの かち！' : 'おしい！ もういっかい やってみよう'), 1200);
  ui.dialog(`<p class="result ${won ? 'win' : 'tie'}">${won ? '🏆 かち！' : '💪 おしい！'}</p><div class="ezStars big">${stars(E.stars[0])}</div>`, [
    {label: '🔁 もういっかい', cls: 'go huge', act: startBattle},
    {label: '📷 あたらしい くるま', act: resetTeam},
    {label: '🏠 おわる', cls: 'sub', act: leave},
  ]);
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
  clearLater();
  hush();
  E.phase = 'collect'; E.filling = false;
  $('ezArena').classList.add('hide');
  $('vEasy').classList.add('hide');
  bgm('menu');
  ui.showTitle();
}
function syncSound() { $('ezSound').textContent = isMuted() ? '🔇' : '🔊'; }

let ui = null; // main.js から もらう：startScan, dialog, confetti, showTitle, hideTitle
export function initEasy(parts) {
  ui = parts;
  $('ezPhoto').addEventListener('change', readPhoto);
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
      if (E.jans.length === EASY_SIZE) say('3だい そろったよ。しょうぶ、を おしてね');
      else say(`あと ${EASY_SIZE - E.jans.length}だい`);
    },
    ezFill: fillRest,
    ezReset() { if (!E.filling) { SE.tap(); resetTeam(); } },
    ezFight() { if (!E.filling) startBattle(); },
    ezPick(el) {
      if (E.phase !== 'choose') return;
      SE.pick();
      reveal(+el.dataset.i, E.pickCpu(E.rest));
    },
    ezQuit() {
      ui.dialog('<h2>🏠 おわる？</h2>', [{label: '▶ つづける', cls: 'go'}, {label: '🏠 おわる', cls: 'sub', act: leave}]);
    },
  };
}
