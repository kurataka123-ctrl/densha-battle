// 画面の うごき（あつめる・へや・でんしゃ えらび・たいせん）
import {makeTrain, HANDS, MAX_COLLECTION, TEAM_SIZE, randomTeamJANs, findJANs, ABILITY} from './trains.js';
import {trainSVG} from './art.js';
import {replay, teamProblem, alive, canPick} from './battle.js';
import * as store from './store.js';
import {SE, unlock, isMuted, setMuted, bgm, isBgmOn, setBgm, duck, onBgmAvail, checkBgmFiles, bgmState} from './sound.js';
import * as scanner from './scanner.js';
import {APP_VERSION} from './config.js';
import {CpuRoom} from './cpu.js';
import * as online from './online.js';
import {initEasy, easyState} from './easy.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const hand = h => HANDS[h].e;
const handTxt = h => `${HANDS[h].e}<b>${HANDS[h].n}</b>`;

const app = {
  view: 'collect',
  room: null,        // いまの へや（online.Room か CpuRoom）
  rs: null,          // へやの さいしんの じょうたい
  busy: false,
  joinCode: '',
  pool: [], fill: new Set(), sel: [], poolKey: '', listKey: '',
  leftShown: false,
};

// ───────── こまごま ─────────
let toastTimer = 0;
function toast(text, ms = 2400) {
  const t = $('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}
function setMsg(id, text, ok = false) {
  const m = $(id); m.textContent = text || ''; m.className = 'msg ' + (ok ? 'ok' : 'err');
}
let dlgButtons = [];
function dialog(html, buttons = [{label: 'OK'}]) {
  dlgButtons = buttons;
  $('dlg').className = 'dlg';
  $('dlg').innerHTML = html + `<div class="btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" type="button" data-dlg="${i}">${b.label}</button>`).join('')}</div>`;
  $('dlgLayer').classList.remove('hide');
  const first = $('dlg').querySelector('button');
  if (first) first.focus({preventScroll: true});
}
function closeDialog() { $('dlgLayer').classList.add('hide'); $('dlg').innerHTML = ''; dlgButtons = []; }
const dialogOpen = () => !$('dlgLayer').classList.contains('hide');
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#e8413c', '#1f6fe0', '#ffd23f', '#1fa35a', '#ff8ad8', '#fff'];
  box.innerHTML = Array.from({length: 70}, () => `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};animation-duration:${1.8 + Math.random() * 2}s;animation-delay:${Math.random() * .8}s"></i>`).join('');
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 5000);
}
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function cleanName(s) {
  let n = Array.from(String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim()).slice(0, 8).join('');
  while (n.length > 10) n = Array.from(n).slice(0, -1).join('');
  return n;
}
const NAME_KEY = 'densha-name';
const savedName = () => { try { return cleanName(localStorage.getItem(NAME_KEY)); } catch (e) { return ''; } };
const nameFor = role => savedName() || (role === 'host' ? 'プレイヤー1' : role === 'guest' ? 'プレイヤー2' : 'あなた');

// ───────── でんしゃ カード ─────────
function tagsHTML(t, extra = '') {
  const tags = (t.shin ? '<span class="tag">しんかんせん</span>' : '') +
    (t.car ? `<span class="tag car">${t.ab === 'guard' ? 'ひみつキャラ！' : 'くるま'}</span>` : '') + extra;
  return tags ? `<span class="tags">${tags}</span>` : '';
}
function cardBody(t, extraTag = '') {
  return `<span class="band" style="--c:${t.c1}"></span>${tagsHTML(t, extraTag)}${trainSVG(t)}<span class="nm">${esc(t.name)}</span><span class="kind">${esc(t.kind)}</span>${t.ab ? `<span class="abl">${ABILITY[t.ab].tag}</span>` : ''}<span class="stat"><span class="spd">${t.speed}<small> km/h</small></span><span class="hand">${handTxt(t.hand)}</span></span>`;
}

// ───────── 画面の きりかえ ─────────
const VIEW_IDS = {collect: 'vCollect', menu: 'vMenu', host: 'vHost', join: 'vJoin', team: 'vTeam'};
function go(v) {
  app.view = v;
  for (const [k, id] of Object.entries(VIEW_IDS)) $(id).classList.toggle('hide', k !== v);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === v));
  window.scrollTo(0, 0);
  if ($('vBattle').classList.contains('hide')) bgm('menu');
}

// ───────── あつめる ─────────
function renderCollect(newJan) {
  const list = store.all();
  $('cCount').textContent = `わたしの でんしゃ（${list.length}/${MAX_COLLECTION}）`;
  const n = list.length;
  const cards = list.map((x, idx) => ({t: makeTrain(x.jan), idx})).reverse().map(({t, idx}) =>
    `<div class="tc${t.jan === newJan ? ' new' : ''}">${cardBody(t, n === MAX_COLLECTION && idx === 0 ? '<span class="tag old">つぎに きえる</span>' : '')}` +
    `<span class="foot"><span class="code">${t.jan}</span><button class="del" type="button" data-act="del" data-j="${t.jan}">けす</button></span></div>`);
  const empties = Array.from({length: Math.min(2, MAX_COLLECTION - n)}, () => '<div class="empty">？<br>まだ いないよ</div>');
  $('cList').innerHTML = cards.join('') + empties.join('');
}

function addJAN(jan) {
  const r = store.add(jan);
  if (!r.ok) {
    SE.bad();
    if (r.reason === 'dup') setMsg('cMsg', `${r.train.name} は もう もって いるよ！ ほかの バーコードを さがしてね`);
    else setMsg('cMsg', 'その ばんごうは JANコードじゃ ないみたい。もういちど！');
    return false;
  }
  setMsg('cMsg', '');
  renderCollect(jan);
  showGet(r.train, r.gone, r.saved === false);
  (r.train.car || r.train.shin ? SE.rare : SE.get)();
  store.askPersist();
  return true;
}

function showGet(t, gone, notSaved) {
  const shinCount = store.all().filter(x => makeTrain(x.jan).shin).length;
  const carCount = store.all().filter(x => makeTrain(x.jan).car).length;
  $('getBox').innerHTML = `<p class="get">ゲット！</p>` +
    (t.car ? `<p class="rare">${t.ab === 'guard' ? 'ひみつキャラ はっけん！' : `${esc(t.name)}だ！`}</p>` : t.shin ? '<p class="rare">しんかんせんだ！</p>' : '') +
    `<div class="stage">${trainSVG(t)}</div><p class="nm">${esc(t.name)}</p><p class="kind">${esc(t.kind)}</p>` +
    `<div class="stat"><span class="spd">${t.speed}<small> km/h</small></span><span class="hand">${handTxt(t.hand)}</span></div>` +
    (t.ab ? `<p class="abil">${ABILITY[t.ab].tag.split(' ')[0]} ${ABILITY[t.ab].long}</p>` : '') +
    (t.shin && shinCount > 1 ? '<p class="gone">※ たたかいに だせる しんかんせんは 1だいだけ だよ</p>' : '') +
    (t.car && carCount > 1 ? '<p class="gone">※ たたかいに だせる くるまは 1だいだけ だよ</p>' : '') +
    (gone ? `<p class="gone">${esc(gone.name)} は おわかれ…</p>` : '') +
    (notSaved ? '<p class="gone">※ ほぞん できなかったよ（プライベートモード かも）</p>' : '') +
    '<button class="btn" type="button" data-act="getClose">やったね！</button>';
  $('getLayer').classList.remove('hide');
  $('getBox').querySelector('button').focus({preventScroll: true});
}

// カメラ
let scan = {stop: null, stream: null, hintTimer: 0};
// よみとった あとの うごき。かんたんモードは じぶんの ものを わたす
const collectScan = {
  onCode: addJAN,
  onError: text => setMsg('cMsg', text + '「しゃしんで よむ」を つかってね'),
  lateHint: 'よめない ときは「しゃしんで よむ」や「ばんごうで いれる」も あるよ',
};
async function startScan(target = collectScan) {
  scanner.warmUp();
  setMsg('cMsg', '');
  $('scanLayer').classList.remove('hide');
  $('scanMsg').textContent = 'カメラを じゅんび ちゅう…';
  $('scanHint').textContent = 'ちかすぎると ピントが あわないよ。すこし はなしてね';
  try {
    scan.stream = await scanner.openCamera($('video'));
    if ($('scanLayer').classList.contains('hide')) { scanner.closeCamera($('video'), scan.stream); return; }
    $('scanMsg').textContent = 'バーコードを わくの なかに いれてね';
    scan.hintTimer = setTimeout(() => { $('scanHint').textContent = target.lateHint; }, 15000);
    scan.stop = scanner.scanLoop($('video'), code => { stopScan(); target.onCode(code); });
  } catch (e) {
    stopScan();
    const kind = scanner.cameraErrorKind(e);
    SE.bad();
    target.onError({
      denied: 'カメラを つかう きょかが ないよ。',
      nocamera: 'カメラが みつからないよ。',
      busy: 'カメラが ほかの アプリで つかわれて いるよ。',
      unsupported: 'この ブラウザでは カメラが つかえないよ。',
    }[kind]);
    if (kind === 'denied') {
      dialog(`<h2>カメラの きょか</h2><p style="text-align:left">おとなの かたへ：カメラを つかう ことを ゆるして ください。</p><ol><li>iPhone：Safari の アドレスバーの「ぁあ」（または ページの せってい）→「カメラ」→「許可」。または 設定アプリ → アプリ → Safari → カメラ。</li><li>Android：アドレスバーの 左の マーク → 権限 → カメラ。</li></ol><p class="note">そのあと もういちど「バーコードを よみとる」を おしてね。</p>`);
    }
  }
}
function stopScan() {
  if (scan.stop) scan.stop();
  clearTimeout(scan.hintTimer);
  scanner.closeCamera($('video'), scan.stream);
  scan = {stop: null, stream: null, hintTimer: 0};
  $('scanLayer').classList.add('hide');
}

$('photoIn').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  setMsg('cMsg', 'よみとり ちゅう…', true);
  try {
    const code = await scanner.decodeFile(f);
    if (code) addJAN(code);
    else { SE.bad(); setMsg('cMsg', 'バーコードが よめなかったよ。バーコードが 大きく、ぼやけずに うつるように とってね'); }
  } catch (err) { SE.bad(); setMsg('cMsg', 'しゃしんを ひらけなかったよ'); }
});
$('janIn').addEventListener('keydown', e => { if (e.key === 'Enter') ACT.manualAdd(); });
$('janIn').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 13); e.target.classList.remove('bad'); });

function showHomeTip() {
  let closed = false;
  try { closed = localStorage.getItem('densha-hometip') === '1'; } catch (e) {}
  $('homeTip').classList.toggle('hide', !(isIOS() && !isStandalone() && !closed));
}
function homeHelp() {
  dialog(`<h2>ホームがめんに ついか</h2><ol>
    <li><b>iPhone</b>：Safari で この ページを ひらき、<b>共有ボタン</b>（四角から 上むきの 矢印。見つからない ときは「…」の 中）を おす →「<b>ホーム画面に追加</b>」→「追加」。</li>
    <li><b>Android</b>：Chrome の 右上「︙」→「ホーム画面に追加」（または「アプリを インストール」）。</li></ol>
    <p class="note" style="text-align:left">ホームがめんの アイコンから ひらくと、でんしゃが きえにくく なります。ただし Safari と ホームがめんの アプリでは ほぞん場所が べつです。Safari で あつめた でんしゃは「おとなの かたへ」の「ばんごうを コピー」→ アプリで「はりつけた ばんごうで もどす」で うつせます。</p>`);
}

// ───────── あそびかた（たたかう の まえに 出す。もじは できるだけ すくなく） ─────────
function howto(then) {
  dialog(`<h2>あそびかた</h2><ol class="howto2">
    <li><span class="n">1</span><span class="e">🚃</span><span>でんしゃを <b>5だい</b> えらぶ</span></li>
    <li><span class="n">2</span><span class="e">👆</span><span>たたかわせる でんしゃを <b>1だい</b> タップ</span></li>
    <li><span class="n">3</span><span class="e">✊✌️✋</span><span><b>じゃんけん</b>で しょうぶ！</span></li>
    <li><span class="n">4</span><span class="e">🏁</span><span>あいての でんしゃを ぜんぶ とめたら かち！</span></li></ol>${skipBox('battle')}`,
  [{label: 'わかった！', cls: 'go', act: then}]);
  $('dlg').classList.add('howtoDlg');
}

// 「つぎから ださない」：せつめいごとに この スマホに おぼえる
const SKIP_KEY = k => 'densha-skip-' + k;
function skipped(k) { try { return localStorage.getItem(SKIP_KEY(k)) === '1'; } catch (e) { return false; } }
const skipBox = k => `<label class="skipBox"><input type="checkbox" data-skip="${k}"${skipped(k) ? ' checked' : ''}> つぎから ださない</label>`;
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.skip;
  if (k) try { localStorage.setItem(SKIP_KEY(k), e.target.checked ? '1' : '0'); } catch (err) {}
});

function collectHowto() {
  dialog(`<h2>でんしゃを あつめよう！</h2><ol class="howto2">
    <li><span class="n">1</span><span class="e">📷</span><span>おうちの しょうひんの <b>バーコード</b>を よみとる</span></li>
    <li><span class="n">2</span><span class="e">🚃</span><span>でんしゃが <b>1だい</b> もらえる！</span></li>
    <li><span class="n">3</span><span class="e">⚔</span><span>あつめた でんしゃで たたかおう</span></li></ol>${skipBox('collect')}`,
  [{label: 'わかった！', cls: 'go'}]);
  $('dlg').classList.add('howtoDlg');
}

// ───────── タイトル ─────────
function showTitle() {
  closeDialog();
  $('vTitle').classList.remove('hide');
  $('app').setAttribute('aria-hidden', 'true');
  document.body.style.overflow = 'hidden';
}
function hideTitle() {
  $('vTitle').classList.add('hide');
  $('app').removeAttribute('aria-hidden');
  document.body.style.overflow = '';
}
const titleOpen = () => !$('vTitle').classList.contains('hide');
// タイトルの「あそびかた」：あつめる と たたかう を まとめて
function fullHowto() {
  dialog(`<h2>あそびかた</h2>
    <h3 class="howHead">📷 あつめる</h3><ol class="howto2">
    <li><span class="n">1</span><span class="e">📷</span><span>おうちの しょうひんの <b>バーコード</b>を よみとる</span></li>
    <li><span class="n">2</span><span class="e">🚃</span><span>でんしゃが <b>1だい</b> もらえる！</span></li></ol>
    <h3 class="howHead">⚔ たたかう</h3><ol class="howto2">
    <li><span class="n">1</span><span class="e">🚃</span><span>でんしゃを <b>5だい</b> えらぶ</span></li>
    <li><span class="n">2</span><span class="e">👆</span><span>たたかわせる でんしゃを <b>1だい</b> タップ</span></li>
    <li><span class="n">3</span><span class="e">✊✌️✋</span><span><b>じゃんけん</b>で しょうぶ！</span></li>
    <li><span class="n">4</span><span class="e">🏁</span><span>あいての でんしゃを ぜんぶ とめたら かち！</span></li></ol>
    <h3 class="howHead">🚗 くるまの ちから（1だいまで）</h3><ol class="howto2 cars">
    <li><span class="e">🚓</span><span><b>パトカー</b>：のこって いると、こうげきして きた でんしゃは つぎ でられない</span></li>
    <li><span class="e">🚑</span><span><b>きゅうきゅうしゃ</b>：のこって いると、いちばん へった なかまを 100 なおす</span></li>
    <li><span class="e">🛡</span><span><b>シエンタ・フィット</b>：1かいだけ こうげきを ふせぐ</span></li></ol>`,
  [{label: 'わかった！', cls: 'go'}]);
  $('dlg').classList.add('howtoDlg', 'tall');
}
// タイトルの「せってい」
function settings() {
  const row = (label, on, act) => `<div class="setRow"><span>${label}</span><button type="button" class="btn small ${on ? 'go' : 'off'}" data-act="${act}" aria-pressed="${on}">${on ? 'オン' : 'オフ'}</button></div>`;
  const html = `<h2>せってい</h2><div class="setList">
    ${row('🎵 BGM', isBgmOn(), 'setBgmToggle')}
    ${row('🔊 こうかおん', !isMuted(), 'setSeToggle')}
    <div class="setRow"><span>📖 みじかい せつめい</span><button type="button" class="btn small sub" data-act="howtoReset">また だす</button></div>
    </div><p class="note" id="setMsg"></p>`;
  dialog(html, [{label: 'とじる', cls: 'go'}]);
}

// ───────── へや ─────────
const NET_TEXT = {
  offline: 'インターネットに つながって いないみたい。つながって いるか たしかめてね',
  rules: 'データベースの せっていが まだ みたい。おとなの かたへ：README の「データベースの ルール」を みてね',
  auth: 'ログインの せっていが まだ みたい。おとなの かたへ：README の「こまったとき」を みてね',
  busy: 'いま へやが つくれないよ。すこし まってから ためしてね',
  noroom: 'その ばんごうの へやは ないよ。ばんごうを たしかめてね',
  full: 'その へやは もう いっぱいだよ',
  version: 'ゲームの バージョンが ちがうよ。ふたりとも ページを よみこみなおしてね',
};
const netText = e => NET_TEXT[e && e.kind] || NET_TEXT.offline;

let netUnsub = null, netTimer = 0;
async function startNetWatch() {
  stopNetWatch();
  try {
    let first = true;
    netUnsub = await online.watchConnection(ok => {
      clearTimeout(netTimer);
      if (ok) { first = false; $('netBar').classList.add('hide'); return; }
      netTimer = setTimeout(() => { if (app.room && app.room.kind === 'online') $('netBar').classList.remove('hide'); }, first ? 4000 : 1500);
    });
  } catch (e) {}
}
function stopNetWatch() { if (netUnsub) netUnsub(); netUnsub = null; clearTimeout(netTimer); $('netBar').classList.add('hide'); }

function enterRoom(room) {
  app.room = room; app.rs = null; app.poolKey = ''; app.leftShown = false;
  document.body.classList.add('inroom');
  if (room.kind === 'online') startNetWatch();
  room.start(s => onRoomState(room, s));
}
function exitRoom() {
  app.room = null; app.rs = null; app.poolKey = ''; app.leftShown = false;
  hideBattle();
  closeDialog();
  stopNetWatch();
  document.body.classList.remove('inroom');
  go('menu');
}
async function leaveRoom() {
  const room = app.room;
  exitRoom();
  if (room) { try { await room.leave(); } catch (e) {} }
}

function onRoomState(room, s) {
  if (room !== app.room) return;
  const prev = app.rs;
  app.rs = s;
  if (s.status === 'gone') {
    const why = {deleted: 'へやが なくなったよ', taken: 'へやが なくなったよ', version: 'ゲームの バージョンが かわったよ。ページを よみこみなおしてね', rules: 'データベースに つながらないよ', offline: 'つうしんが きれたよ'}[s.reason] || 'へやが なくなったよ';
    exitRoom();
    dialog(`<h2>${why}</h2><p>メニューに もどるよ。</p>`);
    return;
  }
  if (s.status === 'waiting') { hideBattle(); go('host'); renderHost(s); return; }
  if (prev && prev.status === 'waiting' && s.hasOpp) { SE.join(); toast(`${s.names.opp || 'あいて'} が はいったよ！`); }
  if (s.status === 'team') {
    if (prev && prev.status === 'battle') closeDialog();
    hideBattle();
    if (app.view !== 'team') go('team');
    renderTeam(s);
  } else if (s.status === 'battle') {
    if (s.error) {
      exitRoomWith(s.error === 'lost' ? 'えらんだ でんしゃの きろくが きえて しまったよ' : 'つうしんで もんだいが おきたよ');
      return;
    }
    showBattle();
    battleUpdate(s);
  }
  if (s.oppLeft && !app.leftShown && !(s.status === 'battle' && B.phase === 'over')) {
    app.leftShown = true;
    dialog(`<h2>${esc(s.names.opp || 'あいて')} は へやから でたよ</h2>`, [{label: 'メニューへ', cls: 'go', act: leaveRoom}]);
  }
}
function exitRoomWith(text) {
  const room = app.room;
  exitRoom();
  if (room) room.leave().catch(() => {});
  dialog(`<h2>${text}</h2><p>もういちど へやを つくってね。</p>`);
}

function renderHost(s) {
  $('hostCode').innerHTML = [...s.code].map(d => `<span>${d}</span>`).join('');
  $('vHost').style.setProperty('--me', 'var(--p1)');
}

// へやに はいる（ばんごう いれ）
function renderJoin() {
  const c = app.joinCode;
  $('joinCode').innerHTML = [0, 1, 2].map(i => `<span class="${i === c.length ? 'on' : ''}">${c[i] || ''}</span>`).join('');
  $('joinGo').disabled = c.length !== 3 || app.busy;
}

// ───────── でんしゃ えらび ─────────
function buildPool(s) {
  const col = store.all().map(x => x.jan).reverse(); // あたらしい じゅん
  const plain = col.filter(j => !makeTrain(j).shin && !makeTrain(j).car).length;
  const hasShin = col.some(j => makeTrain(j).shin);
  const hasCar = col.some(j => makeTrain(j).car);
  const need = Math.max(0, TEAM_SIZE - plain - (hasShin ? 1 : 0) - (hasCar ? 1 : 0));
  // まえに つかった おためし でんしゃは そのまま のこす（「もういちど」で おなじ チームに できるように）
  const saved = store.lastTeam();
  const keep = saved ? saved.fill.filter(j => !col.includes(j) && !makeTrain(j).shin && !makeTrain(j).car).slice(0, need) : [];
  const fill = keep.concat(randomTeamJANs(need - keep.length, {avoid: col.concat(keep), shinAlready: true, carAlready: true}));
  app.pool = col.concat(fill);
  app.fill = new Set(fill);
  const last = saved && saved.team;
  if (last && last.every(j => app.pool.includes(j)) && !teamProblem(last)) app.sel = last.slice();
  else if (app.pool.length === TEAM_SIZE && !teamProblem(app.pool)) app.sel = app.pool.slice();
  else app.sel = [];
  app.poolKey = `${s.kind}:${s.code || ''}:${s.game}`;
}

function renderTeam(s) {
  if (app.poolKey !== `${s.kind}:${s.code || ''}:${s.game}`) buildPool(s);
  const online = s.kind === 'online';
  const color = s.color === 'blue' ? 'var(--p2)' : 'var(--p1)';
  document.documentElement.style.setProperty('--me', color);
  // うえの おび
  let who;
  if (online) {
    const st = s.teams.opp ? '<b>じゅんび OK！</b>' : 'えらびちゅう…';
    who = `へや <b>${esc(s.code)}</b>　あいて：${esc(s.names.opp || '')}（${st}${s.oppOnline ? '' : '・つうしん まち'}）`;
  } else who = 'れんしゅう：コンピューターと たたかう';
  $('teamBar').innerHTML = `<span class="who">${who}</span><button class="btn sub small" type="button" data-act="leaveAsk">でる</button>`;

  const decided = !!s.teams.me;
  $('teamPick').classList.toggle('hide', decided);
  $('teamDock').classList.toggle('hide', decided);
  $('teamWait').classList.toggle('hide', !decided);
  if (decided) {
    $('teamMine').innerHTML = s.teams.me.map(j => { const t = makeTrain(j); return `<div>${trainSVG(t)}${esc(t.name)}<br>${hand(t.hand)} ${t.speed}</div>`; }).join('');
    $('teamWaitMsg').textContent = s.teams.opp ? 'まもなく はじまるよ！' : `${s.names.opp || 'あいて'} を まってるよ…`;
    $('unsetBtn').classList.toggle('hide', !!s.teams.opp);
    return;
  }
  const n = app.sel.length;
  $('tCount').textContent = `${n}/${TEAM_SIZE}`;
  $('tCount').classList.toggle('full', n === TEAM_SIZE);
  $('tNote').textContent = app.fill.size
    ? `でんしゃが たりないので、おためし でんしゃを ${app.fill.size}だい いれたよ。しんかんせんと くるまは 1だいずつまで。`
    : `${TEAM_SIZE}だい えらんでね。しんかんせんと くるまは 1だいずつまで。`;
  // かわった ときだけ かきなおす（あいての ようすが かわっても、タップが きえないように）
  const listKey = app.pool.join(',') + '|' + app.sel.join(',');
  if (app.listKey !== listKey || !$('tList').firstChild) {
    app.listKey = listKey;
    $('tList').innerHTML = app.pool.map(j => {
      const t = makeTrain(j), on = app.sel.includes(j);
      return `<button type="button" class="tc${on ? ' sel' : ''}" data-act="teamToggle" data-j="${j}" aria-pressed="${on}">${on ? '<span class="chk">✔</span>' : ''}${cardBody(t, app.fill.has(j) ? '<span class="tag try">おためし</span>' : '')}</button>`;
    }).join('');
  }
  $('setTeamBtn').disabled = !!teamProblem(app.sel);
}

// ───────── たいせん ─────────
const B = {readyRound: 0, key: '', shown: 0, phase: 'idle', anim: 0, timer: 0, tids: [], s: null, my: null, op: null, midKey: '', wake: null};

// しょうぶの えんしゅつの じかん（ミリ秒）。じゃーん → けーん → ぽん → けっか → とっしん → こうか
const ARENA = {ken: 700, pon: 1400, res: 2100, dash: 2400, hit: 2750, fx: 3700, fxStep: 1300, hold: 1100};
// えんしゅつ用の タイマー（とちゅうで やめた ときに まとめて とめる）
function later(fn, ms) { B.tids.push(setTimeout(fn, ms)); }
function clearLater() { B.tids.forEach(clearTimeout); B.tids = []; clearTimeout(B.timer); }

function showBattle() {
  if (!$('vBattle').classList.contains('hide')) return;
  $('vBattle').classList.remove('hide');
  $('app').setAttribute('aria-hidden', 'true');
  document.body.style.overflow = 'hidden';
  bgm('battle');
  requestWake();
}
function hideBattle() {
  clearLater();
  B.key = ''; B.phase = 'idle';
  $('vBattle').classList.add('hide');
  $('bArena').classList.add('hide');
  $('app').removeAttribute('aria-hidden');
  document.body.style.overflow = '';
  bgm('menu');
  if (B.wake) { B.wake.release().catch(() => {}); B.wake = null; }
}
async function requestWake() {
  try { if ('wakeLock' in navigator && !B.wake) { B.wake = await navigator.wakeLock.request('screen'); B.wake.addEventListener('release', () => { B.wake = null; }); } } catch (e) {}
}

function battleUpdate(s) {
  B.s = s;
  const key = `${s.kind}:${s.code || ''}:${s.game}:${s.teams.me.join()}:${s.teams.opp.join()}`;
  if (key !== B.key) battleMount(s, key);
  if (B.phase === 'choose' && s.rounds.length > B.shown) startReveal();
  battleRender();
  if (B.phase === 'over') renderOver();
}

function battleMount(s, key) {
  clearLater();
  closeDialog();
  $('bArena').classList.add('hide');
  B.key = key; B.my = s.teams.me.slice(); B.op = s.teams.opp.slice();
  B.shown = s.rounds.length; B.anim = 0; B.midKey = '';
  document.documentElement.style.setProperty('--me', s.color === 'blue' ? 'var(--p2)' : 'var(--p1)');
  document.documentElement.style.setProperty('--op', s.color === 'blue' ? 'var(--p1)' : 'var(--p2)');
  document.documentElement.style.setProperty('--met', s.color === 'blue' ? 'var(--p2t)' : 'var(--p1t)');
  document.documentElement.style.setProperty('--opt', s.color === 'blue' ? 'var(--p1t)' : 'var(--p2t)');
  const st = replay(B.my, B.op, []);
  $('bTop').innerHTML = `<span class="wtag">じぶん</span><span class="nm">${esc(s.names.me)}</span><span class="left" id="bLeft"></span><button type="button" class="bgmBtn" data-act="bgmToggle" aria-label="BGM">🎵</button><button type="button" data-act="quitAsk">やめる</button>`;
  syncSound();
  $('bOpp').innerHTML = st.teams[1].map((t, i) =>
    `<div class="oc" id="oc${i}"><span class="h">${hand(t.hand)}</span><span class="st"></span>${trainSVG(t, true)}<span class="nm">${esc(t.name)}</span><span class="hp"><i></i></span><span class="v"></span></div>`).join('');
  $('bMine').innerHTML = st.teams[0].map((t, i) =>
    `<button type="button" class="card" id="mc${i}" data-act="pickTrain" data-i="${i}" aria-label="${esc(t.name)} ${HANDS[t.hand].n}"><span class="st"></span><span class="pic">${trainSVG(t)}</span><span class="row1"><span class="nm">${esc(t.name)}</span><span class="h">${hand(t.hand)}</span></span><span class="hb"><span class="hp"><i></i></span><span class="n"></span></span></button>`).join('') +
    '<div class="info" id="bInfo"></div>';
  if (s.rounds.length === 0) {
    B.phase = 'intro';
    $('bMid').innerHTML = '<div class="banner">しゅっぱつ しんこう！</div>';
    B.midKey = 'intro';
    SE.start();
    B.timer = setTimeout(() => {
      B.phase = 'choose';
      app.room && app.room.ready(1);
      battleRender();
      if (B.s.rounds.length > B.shown) startReveal();
    }, 1400);
  } else {
    const now = replay(B.my, B.op, s.rounds);
    B.phase = now.over ? 'over' : 'choose';
    if (!now.over) app.room.ready(B.shown + 1);
  }
}

function setBar(i, t) {
  const r = Math.max(0, t.hp / t.speed);
  i.style.width = (r * 100) + '%';
  i.className = r > .5 ? '' : r > .25 ? 'mid' : 'low';
}
// カードの すみの しるし：パトカーに つかまって おやすみ・ガードが のこって いる
const stMark = (t, blocked) => blocked ? '<b class="jail">🚓 おやすみ</b>' : t.hp > 0 && t.guard ? '<b class="shield">🛡</b>' : '';

function battleRender() {
  const s = B.s;
  if (!s || !B.key) return;
  const upto = B.phase === 'reveal' ? B.anim : B.shown;
  const st = replay(B.my, B.op, s.rounds.slice(0, upto));
  const [me, op] = st.teams;
  $('bLeft').textContent = `のこり ${alive(me)}だい`;
  const offline = s.kind === 'online' && !s.oppOnline && !s.oppLeft;
  $('bOppHead').innerHTML = `<span class="wtag">あいて</span><span class="nm">${esc(s.names.opp)}</span><span class="st">${offline ? '<span class="off">つうしん まち…</span> ' : ''}のこり ${alive(op)}だい</span>`;
  const oppReveal = B.phase === 'reveal' ? s.rounds[B.anim - 1][1] : null;
  op.forEach((t, i) => {
    const el = $('oc' + i);
    el.classList.toggle('dead', t.hp <= 0);
    el.classList.toggle('sel', oppReveal === i);
    el.classList.toggle('jailed', st.block[1] === i);
    el.querySelector('.st').innerHTML = stMark(t, st.block[1] === i);
    setBar(el.querySelector('.hp i'), t);
    el.querySelector('.v').textContent = t.hp;
  });
  const cur = s.cur && s.cur.round === B.shown + 1 ? s.cur : null;
  const choosing = B.phase === 'choose' && !!cur && !s.over;
  const myPick = choosing ? cur.myPick : null;
  const locked = choosing && myPick !== null && cur.oppCommitted;
  const revealIdx = B.phase === 'reveal' ? s.rounds[B.anim - 1][0] : null;
  me.forEach((t, i) => {
    const el = $('mc' + i);
    el.classList.toggle('dead', t.hp <= 0);
    el.classList.toggle('sel', myPick === i || revealIdx === i);
    el.classList.toggle('wait', locked);
    el.classList.toggle('jailed', st.block[0] === i);
    el.disabled = !(choosing && !locked && canPick(me, i, st.block[0]));
    const mark = stMark(t, st.block[0] === i);
    const stEl = el.querySelector('.st');
    if (stEl.innerHTML !== mark) stEl.innerHTML = mark;
    setBar(el.querySelector('.hp i'), t);
    el.querySelector('.n').textContent = `${t.hp}/${t.speed}`;
  });
  // 6マスめ：あいての ようす
  const info = $('bInfo');
  const box = (q, t) => `<span class="q">${q}</span><span>${t}</span>`;
  let infoHTML, ready = false;
  if (B.phase === 'intro') infoHTML = box('🚦', 'じゅんびは<br>いい？');
  else if (B.phase === 'reveal') infoHTML = box('⏱', 'つぎの<br>しょうぶまで<br>まってね');
  else if (B.phase === 'over') infoHTML = box('🏁', 'しょうぶ<br>おわり');
  else if (cur && cur.oppCommitted) {
    infoHTML = box('✔', 'あいては<br>えらんだよ'); ready = true;
    if (B.readyRound !== cur.round) { B.readyRound = cur.round; if (myPick === null) SE.ready(); }
  }
  else infoHTML = box('🤔', 'あいては<br>えらびちゅう…');
  if (info.innerHTML !== infoHTML) info.innerHTML = infoHTML;
  info.classList.toggle('ready', ready);
  // まんなか
  if (B.phase === 'choose') {
    const jail = st.block[0] !== null ? `<span class="sub jailMsg">🚓 ${esc(me[st.block[0]].name)} は つかまって おやすみ</span>` : '';
    const key = `c:${myPick}:${cur ? cur.oppCommitted : ''}:${st.block[0]}`;
    if (B.midKey !== key) {
      B.midKey = key;
      $('bMid').innerHTML = myPick === null
        ? `<div>じぶんの でんしゃを<br>1だい タップしてね<span class="sub">▲ あいての てを みて えらぼう</span>${jail}</div>`
        : `<div>✔ ${esc(me[myPick].name)} で いくよ<span class="sub">${cur.oppCommitted ? 'しょうぶ！' : 'あいてを まってるよ…（まだ かえられるよ）'}</span></div>`;
    }
  }
}

// ───── しょうぶの えんしゅつ（がめん いっぱいに だす） ─────
// じゃーん けーん ぽん！ → かった ほうが あいてに とっしん（あいこは りょうほう）→ くるまの こうか
function startReveal() {
  const s = B.s;
  const n = B.shown + 1;
  B.phase = 'reveal'; B.anim = n;
  const before = replay(B.my, B.op, s.rounds.slice(0, n - 1));
  const st = replay(B.my, B.op, s.rounds.slice(0, n));
  const L = st.log[n - 1];
  const pre = [before.teams[0][L.i[0]], before.teams[1][L.i[1]]];  // しょうぶの まえ
  const post = [st.teams[0][L.i[0]], st.teams[1][L.i[1]]];         // しょうぶの あと（なおした あと）
  const hpAfterHit = [pre[0].hp - L.dm[0], pre[1].hp - L.dm[1]].map(v => Math.max(0, v));
  const res = L.r === 1 ? ['win', 'かち！'] : L.r === 2 ? ['lose', 'まけ…'] : ['tie', 'あいこ！'];
  const side = (t, k) => `<div class="aSide ${k ? 'op' : 'me'}" id="aS${k}">
      <div class="aWho">${k ? 'あいて' : 'じぶん'}</div>
      <div class="aHand shake" id="aH${k}">✊</div>
      <div class="aTrain"><div class="aRun" id="aR${k}">${trainSVG(t, !!k)}</div><div class="aDm" id="aD${k}"></div></div>
      <div class="aNm">${esc(t.name)}</div>
      <div class="aHp"><span class="hp"><i id="aB${k}"></i></span><b id="aV${k}">${t.hp}</b></div>
    </div>`;
  const ar = $('bArena');
  ar.innerHTML = `<div class="aBox">
      <div class="aCall" id="aCall">じゃーん</div>
      <div class="aRow">${side(pre[0], 0)}<div class="aVs">VS</div>${side(pre[1], 1)}</div>
      <div class="aFx" id="aFx"></div>
    </div>`;
  ar.className = 'arena';
  setBar($('aB0'), pre[0]); setBar($('aB1'), pre[1]);
  battleRender();
  SE.jan();
  const ok = () => B.anim === n && B.phase === 'reveal';
  const call = (html, cls = '') => { const c = $('aCall'); c.className = 'aCall ' + cls; c.innerHTML = html; };
  later(() => { if (!ok()) return; call('けーん…'); SE.ken(); }, ARENA.ken);
  later(() => {
    if (!ok()) return;
    call('ぽん！', 'pon');
    [0, 1].forEach(k => { const h = $('aH' + k); h.classList.remove('shake'); h.classList.add('popH'); h.textContent = hand(pre[k].hand); });
    SE.pon();
  }, ARENA.pon);
  later(() => { if (!ok()) return; call(res[1], 'res ' + res[0]); }, ARENA.res);
  // とっしん：かった ほうだけ（あいこは りょうほう）
  const attackers = L.r === 0 ? [0, 1] : [L.r === 1 ? 0 : 1];
  later(() => {
    if (!ok()) return;
    attackers.forEach(k => $('aR' + k).classList.add(L.r === 0 ? (k ? 'bumpL' : 'bumpR') : (k ? 'dashL' : 'dashR')));
    SE.dash();
  }, ARENA.dash);
  later(() => {
    if (!ok()) return;
    let ko = false;
    [0, 1].forEach(k => {
      const hitBy = attackers.includes(1 - k);
      if (!hitBy) return;
      const d = $('aD' + k);
      if (L.guard[k]) { d.innerHTML = '<span class="guard">🛡 ガード！</span>'; $('aS' + k).classList.add('guarded'); return; }
      d.innerHTML = `<span class="minus">-${L.dm[k]}</span>`;
      $('aS' + k).classList.add('hit');
      const t = {...pre[k], hp: hpAfterHit[k]};
      setBar($('aB' + k), t); $('aV' + k).textContent = t.hp;
      if (t.hp <= 0) { ko = true; $('aS' + k).classList.add('down'); }
    });
    if (L.guard[0] || L.guard[1]) SE.guard();
    (L.r === 1 ? SE.hitWin : SE.hit)();
    if (ko) later(() => ok() && SE.ko(), 350);
  }, ARENA.hit);
  // くるまの こうか と、とまった でんしゃ
  const fx = [];
  const who = k => k ? 'あいての' : 'じぶんの';
  [0, 1].forEach(k => {
    if (L.guard[k]) fx.push({k, se: null, html: `🛡 ${who(k)} ${esc(pre[k].name)} が こうげきを ふせいだ！`});
  });
  [0, 1].forEach(k => {
    if (hpAfterHit[k] <= 0 && pre[k].hp > 0) fx.push({k, se: null, html: `${who(k)} ${esc(pre[k].name)} は とまった…`});
  });
  [0, 1].forEach(k => {
    const h = L.heal[k];
    if (!h) return;
    const healer = st.teams[k].find(t => t.ab === 'heal');
    fx.push({k, se: 'heal', html: `🚑 ${who(k)} ${esc(healer.name)} が ${esc(st.teams[k][h.i].name)} を ${h.n} なおした！`, after: () => {
      if (h.i === L.i[k]) { setBar($('aB' + k), post[k]); $('aV' + k).textContent = post[k].hp; }
    }});
  });
  [0, 1].forEach(k => {
    const b = L.block[k];
    if (b === null) return;
    fx.push({k, se: 'siren', html: k === 1
      ? `🚓 パトカーが あいての ${esc(st.teams[1][b].name)} を つかまえた！ つぎは でられないよ`
      : `🚓 あいての パトカーに ${esc(st.teams[0][b].name)} が つかまった… つぎは おやすみ`});
  });
  let fxTime = 0;
  fx.forEach(f => {
    later(() => {
      if (!ok()) return;
      const p = document.createElement('p');
      p.className = 'fx ' + (f.k ? 'op' : 'me');
      p.innerHTML = f.html;
      $('aFx').appendChild(p);
      if (f.se) SE[f.se]();
      if (f.after) f.after();
    }, ARENA.fx - 500 + fxTime);
    fxTime += f.se ? ARENA.fxStep : 500;
  });
  B.timer = setTimeout(() => {
    if (!ok()) return;
    $('bArena').classList.add('hide');
    B.shown = n;
    if (st.over) { B.phase = 'over'; battleRender(); renderOver(true); return; }
    B.phase = 'choose';
    if (app.room) app.room.ready(n + 1);
    battleRender();
    if (B.s.rounds.length > B.shown) startReveal();
  }, ARENA.fx + fxTime + ARENA.hold);
}

function renderOver(first = false) {
  const s = B.s;
  const st = replay(B.my, B.op, s.rounds);
  const w = st.winner;
  if (first) { duck(); if (w === 1) { SE.win(); confetti(); } else if (w === 2) SE.lose(); else SE.win(); }
  const res = w === 1 ? ['win', '🏆 かち！', 'やったね！ あいての でんしゃを ぜんぶ とめたよ'] : w === 2 ? ['lose', 'まけ…', 'つぎは がんばろう！'] : ['tie', 'ひきわけ！', 'どっちも がんばった！'];
  let btns, wait = '';
  if (s.oppLeft) {
    wait = `<p class="note">${esc(s.names.opp)} は へやから でたよ</p>`;
    btns = [{label: 'おわる', cls: 'go', act: leaveRoom}];
  } else if (s.again && s.again.me) {
    wait = `<p class="big2">${esc(s.names.opp)} を まってるよ…</p>`;
    btns = [{label: 'おわる', cls: 'sub', act: leaveRoom}];
  } else {
    if (s.again && s.again.opp) wait = `<p class="note">${esc(s.names.opp)} は「もういちど」を おしたよ</p>`;
    btns = [{label: 'もういちど たたかう', cls: 'go', act: () => { app.room && app.room.again(); }, keep: true}, {label: 'おわる', cls: 'sub', act: leaveRoom}];
  }
  const html = `<p class="result ${res[0]}">${res[1]}</p><p>${res[2]}</p><p class="note">${st.log.length}かい しょうぶ したよ</p>${wait}`;
  const sig = html + btns.map(b => b.label).join();
  if (dialogOpen() && $('dlg').dataset.sig === sig) return;
  dialog(html, btns);
  $('dlg').dataset.sig = sig;
}

// ───────── ボタンの うごき ─────────
const ACT = {
  tab(el) {
    if (app.room) return;
    const v = el.dataset.tab;
    // 「たたかう」を おしたら、まず みじかい あそびかたを 見せてから 中に はいる
    if (v === 'menu' && app.view === 'collect' && !skipped('battle')) { SE.tap(); howto(() => go('menu')); return; }
    // 「あつめる」に もどる ときも、みじかい せつめいを 見せる
    if (v === 'collect' && app.view !== 'collect' && !skipped('collect')) { SE.tap(); collectHowto(); go('collect'); return; }
    go(v);
  },
  howto() { SE.tap(); howto(); },
  scan() { startScan(); },
  scanStop() { stopScan(); },
  manualToggle() { const r = $('manualRow'); r.classList.toggle('hide'); if (!r.classList.contains('hide')) $('janIn').focus(); },
  manualAdd() {
    const v = $('janIn').value.trim();
    if (!v) return;
    if (addJAN(v)) { $('janIn').value = ''; } else $('janIn').classList.add('bad');
  },
  del(el) {
    if (el.classList.contains('sure')) { store.remove(el.dataset.j); renderCollect(); return; }
    el.classList.add('sure'); el.textContent = 'ほんとうに けす？';
    setTimeout(() => { if (el.isConnected) { el.classList.remove('sure'); el.textContent = 'けす'; } }, 4000);
  },
  getClose() { $('getLayer').classList.add('hide'); },
  homeHelp() { homeHelp(); },
  howtoReset() {
    try { localStorage.removeItem(SKIP_KEY('collect')); localStorage.removeItem(SKIP_KEY('battle')); } catch (e) {}
    const m = $('setMsg') || $('adultMsg');
    if (m) m.textContent = '「あつめる」と「たたかう」の せつめいを また だす ように したよ';
  },
  // タイトル
  titleStart() {
    SE.start();
    hideTitle();
    go('collect');
    if (!skipped('collect')) collectHowto();
  },
  titleHowto() { SE.tap(); fullHowto(); },
  titleSettings() { SE.tap(); settings(); },
  setBgmToggle() { setBgm(!isBgmOn()); syncSound(); settings(); },
  setSeToggle() { setMuted(!isMuted()); syncSound(); if (!isMuted()) SE.tap(); settings(); },
  toTitle() { if (app.room) return; SE.tap(); showTitle(); },
  homeTipClose() { try { localStorage.setItem('densha-hometip', '1'); } catch (e) {} showHomeTip(); },
  async backupCopy() {
    const text = store.exportText();
    if (!text) { $('adultMsg').textContent = 'まだ でんしゃが ないよ'; return; }
    try { await navigator.clipboard.writeText(text); $('adultMsg').textContent = `${store.count()}だいの ばんごうを コピーしたよ。メモなどに はりつけて とって おいてね`; }
    catch (e) { $('restoreIn').value = text; $('restoreIn').select(); $('adultMsg').textContent = 'したの わくに ばんごうを だしたよ。コピーして とって おいてね'; }
  },
  restore() {
    const jans = findJANs($('restoreIn').value);
    if (!jans.length) { $('adultMsg').textContent = 'ばんごうが みつからないよ'; return; }
    const added = store.importJANs(jans);
    renderCollect();
    $('adultMsg').textContent = added ? `${added}だい もどしたよ（10だいを こえた ぶんは ふるい ほうから きえるよ）` : 'もう ぜんぶ もって いるよ';
    if (added) SE.get();
  },
  // へや
  async create() {
    if (app.busy) return;
    app.busy = true; setMsg('mMsg', 'へやを つくって いるよ…', true);
    try { enterRoom(await online.createRoom(nameFor('host'))); setMsg('mMsg', ''); }
    catch (e) { console.warn(e); SE.bad(); setMsg('mMsg', netText(e)); }
    finally { app.busy = false; }
  },
  joinStart() { app.joinCode = ''; setMsg('jMsg', ''); renderJoin(); go('join'); online.loadFirebase().catch(() => {}); },
  key(el) {
    const k = el.dataset.k;
    if (k === 'del') app.joinCode = app.joinCode.slice(0, -1);
    else if (app.joinCode.length < 3) app.joinCode += k;
    setMsg('jMsg', '');
    SE.tap();
    renderJoin();
  },
  async joinGo() {
    if (app.busy || app.joinCode.length !== 3) return;
    app.busy = true; renderJoin(); setMsg('jMsg', 'へやを さがして いるよ…', true);
    try { const room = await online.joinRoom(app.joinCode, nameFor('guest')); setMsg('jMsg', ''); enterRoom(room); }
    catch (e) { console.warn(e); SE.bad(); setMsg('jMsg', netText(e)); }
    finally { app.busy = false; renderJoin(); }
  },
  toMenu() { go('menu'); },
  cpu() { enterRoom(new CpuRoom(nameFor('cpu'))); },
  leave() { leaveRoom(); },
  leaveAsk() { dialog('<h2>へやから でる？</h2>', [{label: 'でる', cls: 'red', act: leaveRoom}, {label: 'もどる', cls: 'sub'}]); },
  quitAsk() { dialog('<h2>たいせんを やめる？</h2><p class="note">やめると、あいても おわりに なるよ。</p>', [{label: 'やめる', cls: 'red', act: leaveRoom}, {label: 'つづける', cls: 'go'}]); },
  // でんしゃ えらび
  teamToggle(el) {
    const j = el.dataset.j;
    const i = app.sel.indexOf(j);
    if (i >= 0) app.sel.splice(i, 1);
    else if (app.sel.length >= TEAM_SIZE) { setMsg('tMsg', `${TEAM_SIZE}だいまで だよ。ほかの でんしゃを はずしてね`); SE.bad(); el.classList.add('shake'); return; }
    else if (makeTrain(j).shin && app.sel.some(x => makeTrain(x).shin)) { setMsg('tMsg', 'しんかんせんは 1だいまで だよ'); SE.bad(); el.classList.add('shake'); return; }
    else if (makeTrain(j).car && app.sel.some(x => makeTrain(x).car)) { setMsg('tMsg', 'くるまは 1だいまで だよ'); SE.bad(); el.classList.add('shake'); return; }
    else app.sel.push(j);
    setMsg('tMsg', '');
    SE.tap();
    if (app.rs) renderTeam(app.rs);
  },
  autoTeam() {
    const pool = app.pool.slice().sort(() => Math.random() - .5);
    const sel = [];
    for (const j of pool) {
      if (sel.length >= TEAM_SIZE) break;
      if (makeTrain(j).shin && sel.some(x => makeTrain(x).shin)) continue;
      if (makeTrain(j).car && sel.some(x => makeTrain(x).car)) continue;
      sel.push(j);
    }
    app.sel = sel; setMsg('tMsg', ''); SE.tap();
    if (app.rs) renderTeam(app.rs);
  },
  async setTeam() {
    const p = teamProblem(app.sel);
    if (p) { setMsg('tMsg', p); SE.bad(); return; }
    if (!app.room || app.busy) return;
    app.busy = true;
    try { store.saveLastTeam(app.sel.slice(), app.sel.filter(j => app.fill.has(j))); await app.room.setTeam(app.sel.slice()); SE.pick(); }
    catch (e) { console.warn(e); setMsg('tMsg', 'おくれなかったよ。もういちど おしてね'); }
    finally { app.busy = false; }
  },
  unsetTeam() { if (app.room) app.room.unsetTeam().catch(() => {}); },
  // たいせん
  bgmToggle() { setBgm(!isBgmOn()); syncSound(); },
  pickTrain(el) {
    const s = B.s, i = +el.dataset.i;
    if (!s || B.phase !== 'choose' || !s.cur || s.cur.round !== B.shown + 1) return;
    if (s.cur.myPick === i) return;
    SE.pick();
    app.room.pick(s.cur.round, i).catch(e => { console.warn(e); toast('おくれなかったよ。もういちど タップしてね'); });
  },
};

Object.assign(ACT, initEasy({startScan, dialog, confetti, showTitle, hideTitle, syncSound}));

document.addEventListener('click', e => {
  unlock();
  const d = e.target.closest('[data-dlg]');
  if (d) {
    const b = dlgButtons[+d.dataset.dlg];
    if (!b || !b.keep) closeDialog();
    if (b && b.act) b.act();
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) fn(el, e);
});
document.addEventListener('animationend', e => { if (e.target.classList && e.target.classList.contains('shake')) e.target.classList.remove('shake'); });
document.addEventListener('keydown', e => {
  if (app.view === 'join' && !app.room) {
    if (/^\d$/.test(e.key)) ACT.key({dataset: {k: e.key}});
    else if (e.key === 'Backspace') ACT.key({dataset: {k: 'del'}});
    else if (e.key === 'Enter') ACT.joinGo();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && scan.stream) stopScan();
  if (document.visibilityState === 'visible' && !$('vBattle').classList.contains('hide')) requestWake();
});

$('nameIn').addEventListener('input', e => { try { localStorage.setItem(NAME_KEY, cleanName(e.target.value)); } catch (err) {} });
$('soundBtn').addEventListener('click', () => { setMuted(!isMuted()); syncSound(); if (!isMuted()) SE.tap(); });
function syncSound() {
  $('soundBtn').textContent = isMuted() ? '🔇' : '🔊';
  $('soundBtn').setAttribute('aria-label', isMuted() ? 'こうかおんを だす' : 'こうかおんを けす');
  document.querySelectorAll('.bgmBtn').forEach(b => {
    b.classList.toggle('off', !isBgmOn());
    b.setAttribute('aria-pressed', String(isBgmOn()));
    b.setAttribute('aria-label', isBgmOn() ? 'BGMを けす' : 'BGMを ながす');
  });
}
onBgmAvail(ok => { document.documentElement.classList.toggle('noBgm', !ok); });

// テストの ときだけ、なかの ようすを 見られる ように する
if (/[?&](emu|test)\b/.test(location.search)) window.__densha = {app, B, bgmState, SE, easy: easyState};

// ───────── はじまり ─────────
async function boot() {
  $('ver').textContent = APP_VERSION;
  $('nameIn').value = savedName();
  syncSound();
  checkBgmFiles();
  renderCollect();
  showHomeTip();
  go('collect');
  if (!online.savedSession()) showTitle();
  if (online.savedSession()) {
    try {
      const room = await online.resumeRoom();
      if (room) { go('menu'); enterRoom(room); toast('たいせんに もどったよ'); }
    } catch (e) { console.warn('resume', e); }
  }
}
boot();
