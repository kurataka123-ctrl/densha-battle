// かんたんモードの きまり（計算だけ。画面とは きりはなしてある）
// ──────────────────────────────────────────────
// ・3だいで 1チーム。手は かならず グー・チョキ・パー が 1つずつ（どれを だすか えらぶ いみが なくならないように）
// ・かつと 星 1つ。さきに 3つ とったら かち。まけても くるまは へらない。あいこは 星なしで もう1かい
// ・コンピューターは、まえの 回に だした くるまを つづけて ださない（おやすみ 💤 として 見せる）
//
// 今までの モードとは、でんしゃを きめる 乱数も 表も べつ。ここを かえても 今までの でんしゃは かわらない。
import {TRAINS, NEW_CARS, HANDS, checkJAN, randomJAN, fnv, rng} from './trains.js';

export const EASY_SIZE = 3;   // 1チームの かず
export const EASY_STARS = 3;  // さきに この かずの 星を とったら かち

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

// JANコード → くるま（同じ コードなら いつも 同じ くるま）。hand は きぼうの 手で、チームの 中で かわる ことが ある
export function easyTrain(jan) {
  const r = rng(fnv(SEED + ':' + jan));
  let x = r() * TOTAL, kind = KINDS[0];
  for (const k of KINDS) { if ((x -= k.w) < 0) { kind = k; break; } }
  return {...kind, jan, hand: Math.floor(r() * HANDS.length)};
}

// JAN の ならび → チーム。手が かさなったら、あいて いる 手に かえる
export function easyTeam(jans) {
  const used = new Set();
  return jans.map(jan => {
    const t = easyTrain(jan);
    while (used.has(t.hand)) t.hand = (t.hand + 1) % HANDS.length;
    used.add(t.hand);
    return t;
  });
}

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

// コンピューターの チーム。じぶんの くるまとも、おたがいとも かさならない
export function easyCpuJANs(myJans) {
  const names = myJans.map(j => easyTrain(j).name);
  const out = [];
  while (out.length < EASY_SIZE) {
    const jan = randomEasyJAN(names);
    names.push(easyTrain(jan).name);
    out.push(jan);
  }
  return out;
}

// コンピューターが だす くるま。rest は おやすみの 番号（なければ null）
export function easyCpuPick(rest, random = Math.random) {
  const ok = Array.from({length: EASY_SIZE}, (_, i) => i).filter(i => i !== rest);
  return ok[Math.floor(random() * ok.length)];
}
