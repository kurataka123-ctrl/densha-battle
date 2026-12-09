// スマホ2台の つうしん（Firebase Realtime Database）
// ──────────────────────────────────────────────
// データの かたち（database.rules.json と 対応）:
// rooms/{3けたの番号}/
//   v, gv        … ゲームの バージョン（ちがう スマホどうしでは あそばない）
//   host, guest  … へやを つくった人・はいった人（Firebase の 匿名ログインの ID）
//   t            … さいごに つかった 時刻（30分 つかわれないと、ほかの人が その番号を つかえる）
//   game         … なんかいめの ゲームか（「もういちど」で 1 ふえる）
//   p/{id}       … なまえ n・つうしん中か on・へやを でたか x
//   g/{game}/team/{id}          … えらんだ 5だい（JANコード）
//   g/{game}/r/{回}/c/{id}      … えらんだ しるし（ハッシュ。commit.js を 見てね）
//   g/{game}/r/{回}/s/{id}      … えらんだ 番号 i と あいことば k（2人とも えらんだ あとに みせる）
//   g/{game}/end/{id}           … 「もういちど」を おした
//
// 画面には、へやの データから 計算した「じょうたい（state）」を わたす。
// 2台とも 同じ データから 同じ 計算を するので、けっかは かならず そろう。

import {firebaseConfig, FIREBASE_SDK} from './config.js';
import {GEN_VER} from './trains.js';
import {replay} from './battle.js';
import {commitHash, randomSalt} from './commit.js';

export const PROTO = 1;                  // データの かたちの バージョン
const IDLE_MS = 30 * 60 * 1000;          // database.rules.json と 同じ
const SESSION_KEY = 'densha-room';       // へやに はいって いる ことを おぼえておく（よみこみなおし 用）
const PICK_KEY = 'densha-pick/';         // えらんだ 番号と あいことば（よみこみなおし 用）

export class NetError extends Error {
  constructor(kind, cause) { super(kind); this.kind = kind; this.cause = cause; }
}
const isDenied = e => /PERMISSION_DENIED|permission_denied|permission-denied/i.test(String(e && (e.code || '') + ' ' + (e.message || '')));

// テスト用：?emu=1 で、パソコンの 中の Firebase エミュレーターに つなぐ（localhost の ときだけ）
function emulatorHost() {
  const q = new URLSearchParams(location.search);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  return local && q.has('emu') ? '127.0.0.1' : null;
}

let fbPromise = null;
// Firebase を よみこんで、匿名ログインする（はじめて つうしんする ときに 1回だけ）
export function loadFirebase() {
  if (!fbPromise) {
    fbPromise = (async () => {
      let A, U, D;
      try {
        [A, U, D] = await Promise.all([
          import(FIREBASE_SDK + 'firebase-app.js'),
          import(FIREBASE_SDK + 'firebase-auth.js'),
          import(FIREBASE_SDK + 'firebase-database.js'),
        ]);
      } catch (e) { throw new NetError('offline', e); }
      const emu = emulatorHost();
      const cfg = emu ? {...firebaseConfig, projectId: 'demo-densha', databaseURL: 'https://demo-densha-default-rtdb.firebaseio.com'} : firebaseConfig;
      const app = A.initializeApp(cfg);
      const auth = U.getAuth(app);
      const db = D.getDatabase(app);
      if (emu) {
        U.connectAuthEmulator(auth, `http://${emu}:9099`, {disableWarnings: true});
        D.connectDatabaseEmulator(db, emu, 9000);
      }
      try {
        await auth.authStateReady();
        if (!auth.currentUser) await U.signInAnonymously(auth);
      } catch (e) {
        const code = String(e && e.code || '');
        // 匿名ログインが むこう・ドメインが みとめられて いない・APIキーの せいげん など
        if (/operation-not-allowed|admin-restricted|unauthorized-domain|are-blocked|api-key|invalid-api-key/.test(code)) throw new NetError('auth', e);
        throw new NetError('offline', e);
      }
      // サーバーの 時刻との ずれ
      let offset = 0;
      D.onValue(D.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() || 0; });
      return {D, db, uid: auth.currentUser.uid, now: () => Date.now() + offset};
    })();
    fbPromise.catch(() => { fbPromise = null; }); // しっぱい したら 次に もういちど ためす
  }
  return fbPromise;
}

// つうしん中か どうかを しらせる（画面の「つうしん ちゅう…」用）
export async function watchConnection(cb) {
  const {D, db} = await loadFirebase();
  return D.onValue(D.ref(db, '.info/connected'), s => cb(s.val() === true));
}

const roomPath = code => 'rooms/' + code;

// ───── へやを つくる ─────
export async function createRoom(name) {
  const fb = await loadFirebase();
  const {D, db, uid} = fb;
  for (let tries = 0; tries < 30; tries++) {
    const code = String(100 + Math.floor(Math.random() * 900));
    const data = {v: PROTO, gv: GEN_VER, host: uid, t: D.serverTimestamp(), game: 1, p: {[uid]: {n: name, on: true}}};
    try {
      await D.set(D.ref(db, roomPath(code)), data);
      return new Room(fb, code, uid);
    } catch (e) {
      if (!isDenied(e)) throw new NetError('offline', e);
      // ことわられた：その へやが つかわれて いるのか、ルールが まだ 設定されて いないのかを しらべる
      try { await D.get(D.ref(db, roomPath(code))); } catch (e2) {
        if (isDenied(e2)) throw new NetError('rules', e2);
        throw new NetError('offline', e2);
      }
    }
  }
  throw new NetError('busy');
}

// ───── へやに はいる ─────
export async function joinRoom(code, name) {
  const fb = await loadFirebase();
  const {D, db, uid} = fb;
  const r = await readRoom(fb, code);
  if (!r || !(r.t >= fb.now() - IDLE_MS)) throw new NetError('noroom');
  if (r.v !== PROTO || r.gv !== GEN_VER) throw new NetError('version');
  if (r.host === uid || r.guest === uid) return new Room(fb, code, r.host); // 自分の へや（よみこみなおし など）
  if (r.guest) throw new NetError('full');
  try {
    await D.update(D.ref(db, roomPath(code)), {guest: uid, ['p/' + uid]: {n: name, on: true}, t: D.serverTimestamp()});
  } catch (e) {
    if (!isDenied(e)) throw new NetError('offline', e);
    const again = await readRoom(fb, code);
    throw new NetError(again && again.guest ? 'full' : 'noroom', e);
  }
  return new Room(fb, code, r.host);
}

async function readRoom(fb, code) {
  try { return (await fb.D.get(fb.D.ref(fb.db, roomPath(code)))).val(); } catch (e) {
    throw new NetError(isDenied(e) ? 'rules' : 'offline', e);
  }
}

// ───── よみこみなおした ときに、へやに もどる ─────
export function savedSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
}
export function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }

export async function resumeRoom() {
  const s = savedSession();
  if (!s || !s.code) return null;
  if (Date.now() - (s.at || 0) > 6 * 60 * 60 * 1000) { clearSession(); return null; }
  const fb = await loadFirebase();
  const r = await readRoom(fb, s.code);
  if (!r || r.host !== s.host || (r.host !== fb.uid && r.guest !== fb.uid) || !(r.t >= fb.now() - IDLE_MS) || r.v !== PROTO || r.gv !== GEN_VER) {
    clearSession();
    return null;
  }
  return new Room(fb, s.code, r.host);
}

// ───── へや ─────
export class Room {
  constructor(fb, code, host) {
    this.fb = fb; this.code = code; this.host = host; this.uid = fb.uid;
    this.kind = 'online';
    this.ref = fb.D.ref(fb.db, roomPath(code));
    this.verified = new Map();   // `${game}/${round}` → [自分の番号, あいての番号]
    this.revealing = new Set();
    this.queue = Promise.resolve();
    this.unsubs = [];
    this.raw = null;
    this.closed = false;
    this.listener = null;
    this.bumping = false;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({code, host, at: Date.now()})); } catch (e) {}
  }

  // へやの データを みはり、かわるたびに cb(state) を よぶ
  start(cb) {
    const {D, db} = this.fb;
    this.listener = cb;
    this.unsubs.push(D.onValue(this.ref, snap => {
      const val = snap.val();
      this.queue = this.queue.then(() => this.process(val)).catch(e => console.error(e));
    }, err => {
      this.emit({status: 'gone', reason: isDenied(err) ? 'rules' : 'offline'});
    }));
    // つうしんが きれたら「on」を false に する しかけ。つながる たびに かけなおす
    const onRef = D.ref(db, `${roomPath(this.code)}/p/${this.uid}/on`);
    this.unsubs.push(D.onValue(D.ref(db, '.info/connected'), s => {
      if (s.val() !== true || this.closed) return;
      D.onDisconnect(onRef).set(false)
        .then(() => this.closed || D.update(this.ref, {[`p/${this.uid}/on`]: true, t: D.serverTimestamp()}))
        .catch(() => {});
    }));
  }

  emit(state) { if (this.listener && !this.closed) this.listener(state); }

  pickKey(game, round) { return `${PICK_KEY}${this.code}/${this.host}/${game}/${round}`; }
  loadPicks(game, round) {
    try { return JSON.parse(localStorage.getItem(this.pickKey(game, round)) || '[]'); } catch (e) { return []; }
  }

  // へやの データ → 画面に わたす じょうたい
  async process(r) {
    if (this.closed) return;
    this.raw = r;
    const me = this.uid;
    if (!r) return this.emit({status: 'gone', reason: 'deleted'});
    if (r.host !== me && r.guest !== me) return this.emit({status: 'gone', reason: 'taken'});
    if (r.v !== PROTO || r.gv !== GEN_VER) return this.emit({status: 'gone', reason: 'version'});
    const oppId = r.host === me ? r.guest : r.host;
    const p = r.p || {};
    const game = r.game;
    const G = (r.g && r.g[game]) || {};
    const teams = G.team || {};
    const myTeam = teams[me] ? toArr(teams[me]) : null;
    const oppTeam = oppId && teams[oppId] ? toArr(teams[oppId]) : null;
    const base = {
      kind: 'online', code: this.code, game,
      color: r.host === me ? 'red' : 'blue',
      names: {me: (p[me] && p[me].n) || '', opp: (oppId && p[oppId] && p[oppId].n) || ''},
      hasOpp: !!oppId,
      oppOnline: !!(oppId && p[oppId] && p[oppId].on),
      oppLeft: !!(oppId && p[oppId] && p[oppId].x),
      teams: {me: myTeam, opp: oppTeam},
      again: {me: !!(G.end && G.end[me]), opp: !!(oppId && G.end && G.end[oppId])},
    };
    if (!oppId) return this.emit({...base, status: 'waiting'});
    if (!myTeam || !oppTeam) return this.emit({...base, status: 'team'});

    // ── たいせん中：みせあった 回を たしかめながら ならべる ──
    const rounds = [];
    const R = G.r || {};
    let error = null;
    for (let n = 1; ; n++) {
      const rr = R[n];
      const key = `${game}/${n}`;
      if (this.verified.has(key)) { rounds.push(this.verified.get(key)); continue; }
      if (!rr || !rr.s || !rr.s[me] || !rr.s[oppId] || !rr.c || !rr.c[me] || !rr.c[oppId]) break;
      const ok = await this.check(rr.s[oppId], rr.c[oppId], game, n) && await this.check(rr.s[me], rr.c[me], game, n);
      if (!ok) { error = 'cheat'; break; }
      const pair = [rr.s[me].i, rr.s[oppId].i];
      const st = replay(myTeam, oppTeam, [...rounds, pair]);
      if (st.bad) { error = 'cheat'; break; }
      this.verified.set(key, pair);
      rounds.push(pair);
    }
    const sim = replay(myTeam, oppTeam, rounds);
    const round = rounds.length + 1;
    const cur = {round, myPick: null, myCommitted: false, oppCommitted: false, lost: false};
    if (!sim.over && !error) {
      const rr = R[round] || {};
      const c = rr.c || {}, s = rr.s || {};
      const picks = this.loadPicks(game, round);
      cur.oppCommitted = !!c[oppId];
      cur.myCommitted = !!c[me];
      const mine = c[me] && picks.find(x => x.h === c[me]);
      // 画面に だす 自分の えらび：とどいた もの、まだ とどいて いなければ さいごに タップした もの
      cur.myPick = mine ? mine.i : (picks.length ? picks[picks.length - 1].i : null);
      // よみこみなおしで あいことばが きえた：まだ だれも みせて いなければ えらびなおせる
      if (c[me] && !mine && !s[me]) { cur.lost = true; cur.myPick = null; if (s[oppId]) error = 'lost'; }
      // 2人とも えらんだら、自分の 番号と あいことばを みせる
      if (c[me] && c[oppId] && !s[me] && mine && !this.revealing.has(`${game}/${round}`)) {
        this.revealing.add(`${game}/${round}`);
        const {D} = this.fb;
        D.update(this.ref, {[`g/${game}/r/${round}/s/${me}`]: {i: mine.i, k: mine.k}, t: D.serverTimestamp()})
          .catch(e => { console.warn('reveal', e); this.revealing.delete(`${game}/${round}`); });
      }
    }
    // 2人とも「もういちど」→ ゲーム番号を ふやす（さきに 気づいた ほうが やる。2回目は ルールで ことわられる）
    if (sim.over && base.again.me && base.again.opp && !this.bumping) {
      this.bumping = true;
      this.fb.D.set(this.fb.D.ref(this.fb.db, roomPath(this.code) + '/game'), game + 1)
        .catch(() => {}).finally(() => { this.bumping = false; });
    }
    if (game > 1 && r.g && r.g[game - 1] && r.host === me) {
      this.fb.D.remove(this.fb.D.ref(this.fb.db, `${roomPath(this.code)}/g/${game - 1}`)).catch(() => {});
    }
    this.emit({...base, status: 'battle', rounds, cur, over: sim.over, winner: sim.winner, error});
  }

  async check(s, c, game, round) {
    if (!s || typeof s.i !== 'number' || typeof s.k !== 'string') return false;
    const h = await commitHash({code: this.code, host: this.host, game, round, i: s.i, salt: s.k});
    return h === c;
  }

  // ───── 画面からの そうさ ─────
  async setTeam(jans) {
    const {D} = this.fb, game = this.raw && this.raw.game;
    if (!game) return;
    await D.update(this.ref, {[`g/${game}/team/${this.uid}`]: jans, t: D.serverTimestamp()});
  }
  async unsetTeam() {
    const {D} = this.fb, game = this.raw && this.raw.game;
    if (!game) return;
    await D.update(this.ref, {[`g/${game}/team/${this.uid}`]: null, t: D.serverTimestamp()});
  }
  async pick(round, i) {
    const {D} = this.fb, game = this.raw && this.raw.game;
    if (!game) return;
    const k = randomSalt();
    const h = await commitHash({code: this.code, host: this.host, game, round, i, salt: k});
    // さきに 手もとに おぼえてから おくる（とちゅうで よみこみなおしても みせられるように）
    const list = this.loadPicks(game, round).concat([{i, k, h}]).slice(-8);
    try { localStorage.setItem(this.pickKey(game, round), JSON.stringify(list)); } catch (e) {}
    this.queue = this.queue.then(() => this.process(this.raw)); // すぐに 画面へ
    await D.update(this.ref, {[`g/${game}/r/${round}/c/${this.uid}`]: h, t: D.serverTimestamp()});
  }
  ready() {}
  async again() {
    const {D} = this.fb, game = this.raw && this.raw.game;
    if (!game) return;
    await D.update(this.ref, {[`g/${game}/end/${this.uid}`]: true, t: D.serverTimestamp()});
  }
  // へやを でる。あいてが もう いなければ へやを けす
  async leave() {
    if (this.closed) return;
    const {D, db} = this.fb, r = this.raw;
    this.closed = true;
    this.unsubs.forEach(u => { try { u(); } catch (e) {} });
    clearSession();
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(`${PICK_KEY}${this.code}/`)) localStorage.removeItem(k);
      }
    } catch (e) {}
    try {
      await D.onDisconnect(D.ref(db, `${roomPath(this.code)}/p/${this.uid}/on`)).cancel();
      if (!r) return;
      const oppId = r.host === this.uid ? r.guest : r.host;
      const op = oppId && r.p && r.p[oppId];
      if (!op || !op.on || op.x) await D.remove(this.ref);
      else await D.update(this.ref, {[`p/${this.uid}/on`]: false, [`p/${this.uid}/x`]: true});
    } catch (e) { /* へやが もう ない など */ }
  }
}

// Firebase は 配列を {0:…,1:…} の かたちで かえすことが あるので 配列に もどす
function toArr(v) { return Array.isArray(v) ? v.slice() : Object.keys(v).sort((a, b) => a - b).map(k => v[k]); }
