// かんたんモードの きまり（計算だけ。画面とは きりはなしてある）
// ──────────────────────────────────────────────
// あそびは 2つ。
//
// 「じゃんけん レース」
// ・えらんだ くるまで 走り、ゴールまでの タイムを きそう
// ・手を つけた くるまが まえから くる。ぶつかる 前に かてる 手を えらぶ
// ・かつと ダッシュ。はやく かつほど ながく ダッシュできる。つぎの あいては すこし はやく なる
// ・あいこは おしかえして えらびなおし（おしかえすのは 1だいに 1かい）
// ・まける 手か、ぶつかると しばらく おそく なる。とちゅうで おわる ことは なく、かならず ゴールできる
// ・くるまごとの こうか（SKILLS）は、あいてを なんだいか たおすと 1こ たまる。すきな ときに つかえる
// ・5かい つづけて かつと「フィーバー」。しばらく むてきで、じゃんけんなしに あいてを つぎつぎ ふきとばす
//
// 「ふたりで どんじゃんけん」
// ・スマホ 1だいを よこに して、ひだり（あか）と みぎ（あお）で あそぶ
// ・くるまは はしに いて、グー・チョキ・パーから 1つを えらんで あいてに とばす。2秒に 1かい、つづけて だせる
// ・手と 手が ぶつかったら じゃんけん。まけた 手は きえ、かった 手は そのまま すすむ。あいこは りょうほう きえる
// ・手が あいての くるまに とどくと、その くるまは まけて つぎの くるまに こうたい。3だいとも まけたら おわり
// ・手が 3かい かつと「ひっさつわざ」が 1かい つかえる。しんかんせんが 道を はしりぬけ、あいての 手を ぜんぶ けす
// ・時間が たつほど 手が はやく とび、かならず 決まる。くるまが すくない ほうは、すこし はやく だせる
//
// 今までの モードとは、でんしゃを きめる 乱数も 表も べつ。ここを かえても 今までの でんしゃは かわらない。
import {TRAINS, NEW_CARS, HANDS, checkJAN, randomJAN, fnv, rng} from './trains.js';
import {judge} from './battle.js';

export const EASY_SIZE = 3;                 // あつめる かず

const SEED = 'e1';            // かえると、同じ バーコードでも 別の くるまに なる

// でやすさ。くるまが 70、でんしゃが 30（ごうけい 100）
const WEIGHTS = {
  'キャンピングカー': 18, 'シエンタ': 14, 'フィット': 14, 'パトカー': 12, 'きゅうきゅうしゃ': 12,
  'はやぶさ': 4, 'こまち': 4, 'のぞみ': 3, 'ドクターイエロー': 4, 'スカイライナー': 3, 'なりたエクスプレス': 3,
  'アクセスとっきゅう': 2, 'けいせいせん': 2, 'ほくそうせん': 2, 'デゴイチ': 3,
};
const CAMPER = {n: 'キャンピングカー', sh: 'camper', c1: '#fbf7ec', c2: '#e07b39', car: 1};
const KINDS = Object.entries(WEIGHTS).map(([name, w]) => {
  const t = [CAMPER, ...NEW_CARS, ...TRAINS].find(x => x.n === name);
  return {name, w, sh: t.sh, c1: t.c1, c2: t.c2, car: !!t.car, ab: t.ab || null};
});
const TOTAL = KINDS.reduce((a, k) => a + k.w, 0);

const pickKind = r => { let x = r * TOTAL; return KINDS.find(k => (x -= k.w) < 0) || KINDS[0]; };
// JANコード → くるま（同じ コードなら いつも 同じ くるま）
export const easyTrain = jan => pickKind(rng(fnv(SEED + ':' + jan))());

// ほぞんした ならびが 正しいか
export const validEasyJANs = a => Array.isArray(a) && a.length <= EASY_SIZE && new Set(a).size === a.length &&
  a.every(j => typeof j === 'string' && checkJAN(j));

// おまかせの 1だい。names に ある くるまは さける
export function randomEasyJAN(names = []) {
  for (;;) {
    const jan = randomJAN();
    if (!names.includes(easyTrain(jan).name)) return jan;
  }
}

// ───────── じゃんけん レース ─────────
// time：さいしょの あいてが とどくまでの 秒。up：かつごとに かける かず。min：いちばん はやい とき
// hints：さいしょに かてる 手を 光らせる かず。gap：まえの あいてとの あいだ（0 なら 1だいずつ くる）
// need：こうかが 1こ たまるまでに たおす かず。scenes：とちゅうで かわる けしき（ながさを 同じ ずつに わける）
export const COURSES = {
  normal: {name: 'ふつう', scenes: ['town', 'sea', 'tunnel', 'night'], time: 6, up: .92, min: 1.2, hints: 2, gap: 0, need: 3, length: 1360},
  fast: {name: 'はやい', scenes: ['field', 'snow', 'tunnel', 'night'], time: 3, up: .94, min: .8, hints: 0, gap: 0, need: 3, length: 1480},
  chain: {name: 'どんどん', scenes: ['sunset', 'snow', 'tunnel', 'space'], time: 4.2, up: .97, min: 1.8, hints: 0, gap: .3, need: 5, length: 1660},
};
// くるまの こうか。need だい たおすごとに 1こ たまる（STOCK_MAX こまで）。ボタンを おすと 1こ つかう
// おさなくても むだに ならない ように、つぎの ときは じどうで 1こ つかう（autoUse）
// ・しっぱいして、もとの はやさに もどる とき　・いっぱいなのに つぎが たまった とき　・ゴールの 手まえ
export const SKILLS = {
  turbo: {icon: '🔥', name: 'スーパーダッシュ'},  // いちばん ながい スーパーダッシュ
  guard: {icon: '🛡️', name: 'しっぱいを まもる'}, // しっぱいした ときに じどうで つかう。おすと バリアダッシュ
  siren: {icon: '🚨', name: 'みちが あく'},       // まえの あいてが（2だいまで）よけて、スーパーダッシュ
  heal: {icon: '💚', name: 'あいこも かち'},      // あいこの ときに じどうで つかう。おすと げんきダッシュ
  link: {icon: '🚃', name: 'れんけつ'},           // 1りょう ふえて、ゴールまで ダッシュが はやく なる（3りょうまで）
};
// 1こ つかった ときの スーパーダッシュの 秒（じどうで まもった とき・あいこで かった ときは はんぶん）。
// どの くるまでも、ちぢむ タイムが 同じ くらいに なる ように きめた
const BOOST_SEC = {turbo: 1.8, guard: 1.5, siren: 1.3, heal: 1.5, link: 1.1};
export const STOCK_MAX = 3;
export const skillOf = t => (t.sh === 'camper' || t.sh === 'bullet' ? 'turbo' : {guard: 'guard', police: 'siren', heal: 'heal'}[t.ab] || 'link');

const CRUISE = 20, DASH = 46, SLOW = 6;   // はやさ（1秒に すすむ メートル）
const BOOST = 75;                         // スーパーダッシュの はやさ。この あいだ、ふつうの ダッシュの のこりは へらない
const DASH_SEC = 1.1, DASH_MAX = 5;       // ダッシュの ながさ（秒）
const SPURT = 130;                        // ゴールまで「この きょり × のこりの かず」に なったら、1こずつ じどうで つかう
const CARS_MAX = 3, CAR_UP = 6;           // れんけつの かずと、1りょうで ふえる ダッシュの はやさ
export const FEVER_NEED = 5;              // フィーバーに なる れんしょうの かず
export const FEVER_SEC = 4;               // フィーバーの 秒
const FEVER_GAP = .3, FEVER_COME = .75;   // フィーバーの あいての あいだと、とどくまでの 秒
const SPIN_SEC = 1.3;                     // しっぱいして おそく なる 秒
const WAIT_SEC = .6;                      // つぎの あいてが でるまでの 秒
const BACK_OFF = 1.25;                    // しっぱいした あと、あいてを おそく もどす わりあい
const PUSH_BACK = .35;                    // あいこで おしかえす きょり（y と 同じ ものさし）

// foes：まえから くる あいて（ちかい じゅん）。y：0=おく、1=ぶつかる。events：画面と 音に つたえる できごと
export function newRace(course, skill, random = Math.random) {
  const c = COURSES[course];
  return {c, skill, random, t: 0, z: 0, v: 0, time: c.time, foes: [], wait: .5, dash: 0, spin: 0,
    charge: 0, stock: 0, cars: 0, boost: 0, streak: 0, fever: 0,
    beaten: 0, misses: 0, seen: 0, help: false, clear: false, last: [], done: 0, events: []};
}
export const winningHand = hand => HANDS.findIndex((_, h) => judge(h, hand) === 1);

function addFoe(m) {
  // 同じ 手は 3かい つづけない
  const hands = HANDS.map((_, h) => h).filter(h => !(m.last.length === 2 && m.last.every(x => x === h)));
  const hand = hands[Math.floor(m.random() * hands.length)];
  m.last = [...m.last, hand].slice(-2);
  // つづけて くる コースでは、かさならない ように 左右に ずらす
  const lane = m.c.gap ? [-1, 1, 0][m.seen % 3] : 0;
  m.foes.push({...pickKind(m.random()), hand, lane, y: 0, tied: false, clear: m.clear, hint: m.seen < m.c.hints || m.help});
  m.seen++; m.help = m.clear = false;
}
// フィーバーの あいて。手は なく、じゃんけんなしで ふきとばせる
function addTarget(m) {
  m.foes.push({...pickKind(m.random()), hand: null, lane: [-1, 0, 1, 0][m.seen++ % 4], y: 0, tied: false, clear: false, hint: false});
}
function endFever(m) { m.fever = 0; m.foes = []; m.wait = WAIT_SEC; m.events.push({type: 'feverEnd'}); }
function win(m, type) {
  const foe = m.foes.shift();
  m.beaten++;
  if (type === 'blast') { m.events.push({type, foe}); return; }
  if (type !== 'siren') m.streak++;
  m.time = Math.max(m.c.min, m.time * m.c.up);
  m.dash = Math.min(DASH_MAX, m.dash + DASH_SEC * (.5 + 1 - foe.y));
  m.wait = WAIT_SEC;
  m.events.push({type, foe, streak: m.streak});
  if (type === 'win' && ++m.charge >= m.c.need) {
    m.charge = 0;
    if (m.stock === STOCK_MAX) useSkill(m);   // いっぱいなら 1こ つかって、あける
    if (m.stock < STOCK_MAX) { m.stock++; m.events.push({type: 'stock'}); }
  }
  if (m.streak >= FEVER_NEED) {
    m.streak = 0; m.fever = FEVER_SEC;
    m.foes.forEach(f => { f.hand = null; f.hint = false; });
    m.events.push({type: 'fever'});
  }
}
// ためた こうかを 1こ つかう。つかえたら true
export function useSkill(m) {
  const front = m.foes[0];
  if (!m.stock || m.spin > 0 || m.fever > 0 || m.done || (m.skill === 'siren' && (m.clear || (front && front.clear)))) return false;
  m.stock--;
  m.events.push({type: 'skill'});
  m.boost += BOOST_SEC[m.skill];
  if (m.skill === 'siren') { if (front) for (let i = 0; i < 2 && m.foes.length; i++) win(m, 'siren'); else m.clear = true; }
  if (m.skill === 'link') { if (m.cars < CARS_MAX) m.cars++; else m.boost += 1; }
  return true;
}
function miss(m) {
  const foe = m.foes.shift();
  const type = m.skill === 'guard' && m.stock ? 'guard' : 'miss';
  m.misses++; m.help = true; m.wait = WAIT_SEC; m.streak = 0;
  m.time = Math.min(m.c.time * (m.c.gap ? 1.6 : 1), m.time * BACK_OFF);
  if (type === 'guard') { m.stock--; m.boost += BOOST_SEC.guard / 2; }
  else { m.spin = SPIN_SEC; m.dash = m.boost = 0; }
  if (m.foes[0]) m.foes[0].hint = true;
  m.events.push({type, foe});
}
// 手を だす。あいてが いない ときと、おそく なって いる ときは なにも しない
export function answer(m, hand) {
  const foe = m.foes[0];
  if (!foe || m.spin > 0 || m.fever > 0 || m.done) return;
  const r = judge(hand, foe.hand);
  if (r === 1) win(m, 'win');
  else if (r === 0 && m.skill === 'heal' && m.stock) { m.stock--; m.boost += BOOST_SEC.heal / 2; win(m, 'heal'); }
  else if (r === 2) miss(m);
  else {
    if (!foe.tied) m.foes.forEach(f => { f.y = Math.max(0, f.y - PUSH_BACK); });
    foe.tied = foe.hint = true;
    m.events.push({type: 'tie', foe});
  }
}
// dt 秒 すすめる
export function drive(m, dt) {
  if (m.done) { m.v += (CRUISE - m.v) * Math.min(1, dt * 2); m.z += m.v * dt; return; }
  m.t += dt;
  const goal = m.spin > 0 ? SLOW : m.fever > 0 || m.boost > 0 ? BOOST : m.dash > 0 ? DASH + CAR_UP * m.cars : CRUISE;
  m.v += (goal - m.v) * Math.min(1, dt * 6);
  m.z += m.v * dt;
  if (m.fever > 0) m.fever -= dt; else if (m.boost > 0) m.boost -= dt; else m.dash = Math.max(0, m.dash - dt);
  if (m.z >= m.c.length) { m.done = m.t; m.foes = []; m.fever = m.boost = 0; m.events.push({type: 'goal'}); return; }
  if (m.spin > 0) {   // おそい あいだは、あいても まって くれる
    m.spin -= dt;
    if (m.spin <= 0) useSkill(m);
    return;
  }
  if (m.fever > 0) {
    m.foes.forEach(f => { f.y += dt / FEVER_COME; });
    while (m.foes[0] && m.foes[0].y >= .95) win(m, 'blast');
    const tail = m.foes[m.foes.length - 1];
    if (!tail || tail.y >= FEVER_GAP / FEVER_COME) addTarget(m);
    return;
  }
  if (m.fever < 0) endFever(m);
  if (m.c.length - m.z < SPURT * m.stock) useSkill(m);
  m.foes.forEach(f => { f.y += dt / m.time; });
  const front = m.foes[0];
  if (front && front.clear && front.y > .3) win(m, 'siren');
  else if (front && front.y >= 1) miss(m);
  m.wait -= dt;
  const tail = m.foes[m.foes.length - 1];
  const room = m.c.gap ? !tail || tail.y >= m.c.gap : !tail && m.wait <= 0;
  if (room && m.c.length - m.z > 60) addFoe(m);
}

// ───────── ふたりで どんじゃんけん ─────────
export const SHOT_MAX = 4;        // 1どに 道に だせる 手の かず
export const SHOT_LEN = .18;      // 手の かんばんの 大きさ（道の ながさ＝1）
const SEND_SEC = 2;               // つぎの 手を だせるまでの 秒
const CHASE = .15;                // くるまが 1だい すくないと、この わりあい はやく だせる
const CROSS_SEC = 6;              // 道の はしから はしまで とぶ 秒（さいしょ）
const RUSH_SEC = 9;               // この 秒が すぎるごとに、さいしょの はやさ ぶん はやく なる
const CLASH_SEC = .55;            // ぶつかってから 勝ち負けが 出るまでの 秒
const REST_SEC = 2.4;             // くるまが こうたいして、つぎが はじまるまでの 秒
export const SPECIAL_NEED = 3;    // ひっさつわざが つかえるまでに、手が かつ かず
export const SPECIAL_SEC = 1.1;   // しんかんせんが 走りぬける 秒。この あいだは みんな とまる

// side：0=あか（ひだり）、1=あお（みぎ）。cars：のこりの くるまの かず
// shots[side]：とんで いる 手。せんとうが さき。x：じぶんの くるまからの きょり（1=あいての くるま）
export function newDuel() {
  return {cars: [EASY_SIZE, EASY_SIZE], shots: [[], []], wait: [0, 0], t: 0, clash: 0, rest: 0, power: [0, 0], stop: 0, winner: null, events: []};
}
// つぎの 手を だせるまでの 秒
export const sendSec = (m, side) => SEND_SEC * (1 - CHASE * Math.max(0, m.cars[1 - side] - m.cars[side]));
export function canSend(m, side) {
  const tail = m.shots[side][m.shots[side].length - 1];
  return m.winner === null && !m.rest && !m.stop && m.wait[side] <= 0 && m.shots[side].length < SHOT_MAX && (!tail || tail.x >= SHOT_LEN);
}
// 手を 1つ だす。だせたら true
export function sendHand(m, side, hand) {
  if (!canSend(m, side)) return false;
  m.shots[side].push({hand, x: 0});
  m.wait[side] = sendSec(m, side);
  m.events.push({type: 'send', side});
  return true;
}
// ひっさつわざ。手が 3かい かって いて、あいての 手が 道に ある ときに つかえる。くるまには あたらない
export const canSpecial = (m, side) => m.winner === null && !m.rest && !m.stop && m.power[side] >= SPECIAL_NEED && m.shots[1 - side].length > 0;
export function useSpecial(m, side) {
  if (!canSpecial(m, side)) return false;
  const out = m.shots[1 - side].map(s => ({side: 1 - side, ...s}));
  m.shots[1 - side] = [];
  m.power[side] = 0; m.clash = 0; m.stop = SPECIAL_SEC;
  m.events.push({type: 'special', side, out});
  return true;
}
// dt 秒 すすめる
export function runDuel(m, dt) {
  if (m.winner !== null) return;
  if (m.stop) { m.stop = Math.max(0, m.stop - dt); return; }
  if (m.rest) {
    m.rest = Math.max(0, m.rest - dt);
    if (!m.rest) m.events.push({type: 'go'});
    return;
  }
  m.t += dt;
  m.wait = m.wait.map(w => Math.max(0, w - dt));
  const go = dt / CROSS_SEC * (1 + m.t / RUSH_SEC), [a, b] = m.shots;
  if (m.clash > 0 && (m.clash -= dt) <= 0) {
    // まけた 手は きえて、かった 手は すすむ。あいこは りょうほう きえる（同じ 手で なんども くりかえさない）
    m.clash = 0;
    const r = judge(a[0].hand, b[0].hand), out = [];
    if (r !== 1) out.push({side: 0, ...a.shift()});
    if (r !== 2) out.push({side: 1, ...b.shift()});
    m.events.push({type: r ? 'win' : 'tie', side: r - 1, out});
    if (r && m.power[r - 1] < SPECIAL_NEED && ++m.power[r - 1] === SPECIAL_NEED) m.events.push({type: 'ready', side: r - 1});
  }
  for (const shots of m.shots) shots.forEach((s, i) => {
    if (i) s.x = Math.max(s.x, Math.min(s.x + go, shots[i - 1].x - SHOT_LEN));
    else if (!m.clash) s.x += go;
  });
  if (m.clash) return;
  const near = a[0] && b[0] ? a[0].x + b[0].x - (1 - SHOT_LEN) : -1;
  if (near >= 0) {
    // すすみすぎた ぶんを もどして、ぴったり くっつける
    a[0].x = Math.max(0, a[0].x - near / 2); b[0].x = Math.max(0, b[0].x - near / 2);
    for (const shots of m.shots) shots.forEach((s, i) => { if (i) s.x = Math.max(0, Math.min(s.x, shots[i - 1].x - SHOT_LEN)); });
    m.clash = CLASH_SEC;
    m.events.push({type: 'clash'});
    return;
  }
  const side = m.shots.findIndex(shots => shots[0] && shots[0].x >= 1);
  if (side < 0) return;
  // あいての くるまに とどいた：つぎの くるまに こうたいして、道を からに する
  const lost = 1 - side;
  m.cars[lost]--;
  m.shots = [[], []]; m.wait = [0, 0]; m.t = 0;
  if (m.cars[lost]) m.rest = REST_SEC; else m.winner = side;
  m.events.push({type: 'hit', side: lost});
}
