// かんたんモードの きまり（計算だけ。画面とは きりはなしてある）
// ──────────────────────────────────────────────
// あそびは 2つ。
//
// 「じゃんけん ロード」
// ・じゃんけんの 手を つけた くるまが 1だいずつ くる。ぶつかる 前に、かてる 手の くるまを えらぶ
// ・かつと あいては ふきとび、つぎは すこし はやく なる
// ・あいこは おしかえして えらびなおし（おしかえすのは 1だいに 1かい）
// ・まける 手を えらぶか、まにあわないと ハートが 1つ へり、つぎは すこし おそく なる
// ・さいしょの 数だい、あいこの あと、しっぱいの つぎは、かてる くるまを 光らせる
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

// ───────── じゃんけん ロード ─────────
// start：さいしょの 1だいが くるまでの 秒。up：かつごとに かける かず。min：いちばん はやい とき。hints：光らせる かず
export const ROAD_MODES = {
  slow: {start: 9, up: .93, min: 1.2, hints: 4},
  normal: {start: 6, up: .92, min: .7, hints: 2},
};
export const HEARTS = 3;
const SLOW_DOWN = 1.25;   // しっぱいした あと、おそく もどす わりあい
const PUSH_BACK = .35;    // あいこで おしかえす きょり（道の ながさ＝1）

// y：あいての いち（0=おく、1=ぶつかる）。foe：いま きて いる あいて（いないとき null）
export function newRoad(mode) {
  return {mode: ROAD_MODES[mode], time: ROAD_MODES[mode].start, hearts: HEARTS, beaten: 0, seen: 0, help: false, last: [], foe: null, y: 0};
}
export function nextFoe(m, random = Math.random) {
  // 同じ 手は 3かい つづけない
  const hands = HANDS.map((_, h) => h).filter(h => !(m.last.length === 2 && m.last.every(x => x === h)));
  const hand = hands[Math.floor(random() * hands.length)];
  m.last = [...m.last, hand].slice(-2);
  m.foe = {...pickKind(random()), hand, tied: false, hint: m.seen < m.mode.hints || m.help};
  m.seen++; m.help = false; m.y = 0;
  return m.foe;
}
export const winningHand = hand => HANDS.findIndex((_, h) => judge(h, hand) === 1);
function miss(m) {
  m.hearts--; m.help = true; m.foe = null;
  m.time = Math.min(m.mode.start, m.time * SLOW_DOWN);
}
// 手を だす。もどりち 'win' 'tie' 'lose'
export function answer(m, hand) {
  const r = judge(hand, m.foe.hand);
  if (r === 1) {
    m.beaten++; m.foe = null;
    m.time = Math.max(m.mode.min, m.time * m.mode.up);
    return 'win';
  }
  if (r === 2) { miss(m); return 'lose'; }
  if (!m.foe.tied) m.y = Math.max(0, m.y - PUSH_BACK);
  m.foe.tied = m.foe.hint = true;
  return 'tie';
}
// dt 秒 すすめる。ぶつかったら true
export function drive(m, dt) {
  m.y = Math.min(1, m.y + dt / m.time);
  if (m.y < 1) return false;
  miss(m);
  return true;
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
