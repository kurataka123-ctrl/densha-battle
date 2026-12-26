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
//
// 「くるまの おしくらべ」
// ・画面を たたくと、じぶんの くるまが あいてを おす。はしまで おしだしたら かち
// ・ひとり：コンピューターは はじめ つよく、だんだん つかれる。たたき続ければ、ゆっくりでも かてる
// ・ふたり：たたく はやさの 差で おす。時間が たつほど うごきが 大きくなり、かならず 決まる
// ・くるまの ちがいで 強さは かわらない（すきな くるまを えらべば よい）
//
// 今までの モードとは、でんしゃを きめる 乱数も 表も べつ。ここを かえても 今までの でんしゃは かわらない。
import {TRAINS, NEW_CARS, HANDS, checkJAN, randomJAN, fnv, rng} from './trains.js';
import {judge} from './battle.js';

export const EASY_SIZE = 3;                 // あつめる かず
export const EASY_LEVELS = [.85, 1, 1.15];  // あいての 強さ。ひとり たおすと 星 1つ、ぜんぶで ゆうしょう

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

// コンピューターの くるま 3だい。じぶんの くるまとも、おたがいとも かさならない。さいごは しんかんせん
export function easyRivals(names, random = Math.random) {
  const out = [];
  for (let i = 0; i < EASY_LEVELS.length; i++) {
    const last = i === EASY_LEVELS.length - 1;
    const pool = KINDS.filter(k => (k.sh === 'bullet') === last && !names.includes(k.name) && !out.includes(k));
    out.push(pool[Math.floor(random() * pool.length)]);
  }
  return out;
}

// ───────── じゃんけん レース ─────────
// time：さいしょの あいてが とどくまでの 秒。up：かつごとに かける かず。min：いちばん はやい とき
// hints：さいしょに かてる 手を 光らせる かず。gap：まえの あいてとの あいだ（0 なら 1だいずつ くる）
// need：こうかが 1こ たまるまでに たおす かず
export const COURSES = {
  normal: {name: 'ふつう', scene: 'field', time: 6, up: .92, min: 1.2, hints: 2, gap: 0, need: 3, length: 1200},
  fast: {name: 'はやい', scene: 'sea', time: 3, up: .94, min: .8, hints: 0, gap: 0, need: 3, length: 1360},
  chain: {name: 'どんどん', scene: 'night', time: 4.2, up: .97, min: 1.8, hints: 0, gap: .3, need: 5, length: 1440},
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
const SPIN_SEC = 1.3;                     // しっぱいして おそく なる 秒
const WAIT_SEC = .6;                      // つぎの あいてが でるまでの 秒
const BACK_OFF = 1.25;                    // しっぱいした あと、あいてを おそく もどす わりあい
const PUSH_BACK = .35;                    // あいこで おしかえす きょり（y と 同じ ものさし）

// foes：まえから くる あいて（ちかい じゅん）。y：0=おく、1=ぶつかる。events：画面と 音に つたえる できごと
export function newRace(course, skill, random = Math.random) {
  const c = COURSES[course];
  return {c, skill, random, t: 0, z: 0, v: 0, time: c.time, foes: [], wait: .5, dash: 0, spin: 0,
    charge: 0, stock: 0, cars: 0, boost: 0,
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
function win(m, type) {
  const foe = m.foes.shift();
  m.beaten++;
  m.time = Math.max(m.c.min, m.time * m.c.up);
  m.dash = Math.min(DASH_MAX, m.dash + DASH_SEC * (.5 + 1 - foe.y));
  m.wait = WAIT_SEC;
  m.events.push({type, foe});
  if (type !== 'win' || ++m.charge < m.c.need) return;
  m.charge = 0;
  if (m.stock === STOCK_MAX) useSkill(m);   // いっぱいなら 1こ つかって、あける
  if (m.stock < STOCK_MAX) { m.stock++; m.events.push({type: 'stock'}); }
}
// ためた こうかを 1こ つかう。つかえたら true
export function useSkill(m) {
  const front = m.foes[0];
  if (!m.stock || m.spin > 0 || m.done || (m.skill === 'siren' && (m.clear || (front && front.clear)))) return false;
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
  m.misses++; m.help = true; m.wait = WAIT_SEC;
  m.time = Math.min(m.c.time * (m.c.gap ? 1.6 : 1), m.time * BACK_OFF);
  if (type === 'guard') { m.stock--; m.boost += BOOST_SEC.guard / 2; }
  else { m.spin = SPIN_SEC; m.dash = m.boost = 0; }
  if (m.foes[0]) m.foes[0].hint = true;
  m.events.push({type, foe});
}
// 手を だす。あいてが いない ときと、おそく なって いる ときは なにも しない
export function answer(m, hand) {
  const foe = m.foes[0];
  if (!foe || m.spin > 0 || m.done) return;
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
  const goal = m.spin > 0 ? SLOW : m.boost > 0 ? BOOST : m.dash > 0 ? DASH + CAR_UP * m.cars : CRUISE;
  m.v += (goal - m.v) * Math.min(1, dt * 6);
  m.z += m.v * dt;
  if (m.boost > 0) m.boost -= dt; else m.dash = Math.max(0, m.dash - dt);
  if (m.z >= m.c.length) { m.done = m.t; m.foes = []; m.events.push({type: 'goal'}); return; }
  if (m.spin > 0) {   // おそい あいだは、あいても まって くれる
    m.spin -= dt;
    if (m.spin <= 0) useSkill(m);
    return;
  }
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

// ───────── おしくらべ ─────────
const MEMORY = .7;       // たたいた いきおいが のこる 時間（秒）
const LIMIT = 20;        // ふたりの ときの せいげん時間（秒）。すぎたら おしている ほうの かち

// level：あいての 強さ（null なら ふたりで あそぶ）。x：-1=じぶん（ひだり）が おしだされた、1=あいてを おしだした
export function newMatch(level, phase = 0) {
  return {level, phase, t: 0, x: 0, power: [0, 0], winner: null};
}
export function tap(m, side) { if (m.winner === null) m.power[side] += 1 / MEMORY; }

// 1秒に r かい たたいた ときの おす 力。はやく たたくほど 強いが、のびは だんだん 小さく なる
const pushOf = r => .42 * r / (r + 3);
// コンピューターの おす 力。4秒すぎると つかれて くる
function rivalPush(m) {
  const base = Math.max(.02, .23 - .045 * Math.max(0, m.t - 4));
  return Math.max(0, m.level * (base + .07 * Math.sin(m.t * 2.2 + m.phase)));
}
export const isTired = m => m.level !== null && m.t > 6;

// dt 秒 すすめる
export function step(m, dt) {
  if (m.winner !== null) return m;
  m.t += dt;
  const fade = Math.exp(-dt / MEMORY);
  m.power = m.power.map(p => p * fade);
  const v = m.level === null
    ? .07 * (m.power[0] - m.power[1]) * (1 + m.t / 8)
    : (pushOf(m.power[0]) - rivalPush(m)) * (1 + Math.max(0, m.t - 10) / 5);  // ながびいたら はやく 決める
  m.x = Math.max(-1, Math.min(1, m.x + v * dt));
  if (Math.abs(m.x) === 1 || (m.level === null && m.t >= LIMIT && m.x !== 0)) m.winner = m.x > 0 ? 0 : 1;
  return m;
}
