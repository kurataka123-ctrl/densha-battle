// たいせんの ルール（計算だけ。画面や 通信とは きりはなしてある）
// ──────────────────────────────────────────────
// 2台の スマホは、同じ「チーム」と「えらんだ じゅんばん」から 同じ 計算を するので、
// けっかは かならず そろう。
//
// ・でんしゃの「いまの そくど」が HP と こうげき力を かねる
// ・かち：じぶんの いまの そくど ×2 を あいてに。かった でんしゃは ノーダメージ
// ・あいこ：おたがいに じぶんの いまの そくど ぶんを あいてに
// ・ダメージは しょうぶの 前の そくどで 計算し、りょうほうに 同時に はんえい
// ・そくどが 0 に なった でんしゃは うごけない。あいての 5だいを ぜんぶ うごけなく したら かち
// ・りょうほう 同時に ぜんぶ うごけなく なったら ひきわけ

import {makeTrain, checkJAN, TEAM_SIZE} from './trains.js';

export const REVEAL_MS = 3000; // けっかを みせてから つぎの しょうぶまで

// じゃんけん（0=グー 1=チョキ 2=パー）。もどりち 0=あいこ 1=Aのかち 2=Bのかち
export function judge(a, b) { return (b - a + 3) % 3; }

// 1回の しょうぶの ダメージ。hpA, hpB は しょうぶの 前の いまの そくど
export function damage(handA, handB, hpA, hpB) {
  const r = judge(handA, handB);
  if (r === 0) return {r, toA: hpB, toB: hpA};
  if (r === 1) return {r, toA: 0, toB: hpA * 2};
  return {r, toA: hpB * 2, toB: 0};
}

// JAN の ならび → たたかう でんしゃ（hp つき）
export function makeTeam(jans) {
  return jans.map(j => ({...makeTrain(j), hp: makeTrain(j).speed}));
}

export const alive = team => team.filter(t => t.hp > 0).length;

// チームが ルールどおりか。もんだいが あれば 理由（ひらがな）、なければ null
export function teamProblem(jans) {
  if (!Array.isArray(jans) || jans.length !== TEAM_SIZE) return `でんしゃを ${TEAM_SIZE}だい えらんでね`;
  if (!jans.every(j => typeof j === 'string' && checkJAN(j))) return 'ばんごうが おかしい でんしゃが あるよ';
  if (new Set(jans).size !== jans.length) return 'おなじ でんしゃが 2かい はいって いるよ';
  if (jans.map(makeTrain).filter(t => t.shin).length > 1) return 'しんかんせんは 1だいまで だよ';
  return null;
}

// チーム2つ（JAN の ならび）と、えらんだ きろく rounds（[[Aの番号, Bの番号], ...]）から、
// いまの じょうたいを 計算する。
// もどりち: {teams:[A,B], log:[{i:[a,b], dm:[toA,toB], r}], over, winner(0=ひきわけ 1=A 2=B), bad}
export function replay(jansA, jansB, rounds) {
  const teams = [makeTeam(jansA), makeTeam(jansB)];
  const log = [];
  for (const [ia, ib] of rounds) {
    const a = teams[0][ia], b = teams[1][ib];
    // こわれた データ（うごけない でんしゃを えらんだ など）は そこで とめる
    if (!a || !b || a.hp <= 0 || b.hp <= 0 || alive(teams[0]) === 0 || alive(teams[1]) === 0) {
      return {teams, log, over: false, winner: null, bad: true};
    }
    const d = damage(a.hand, b.hand, a.hp, b.hp);
    a.hp = Math.max(0, a.hp - d.toA);
    b.hp = Math.max(0, b.hp - d.toB);
    log.push({i: [ia, ib], dm: [d.toA, d.toB], r: d.r});
  }
  const la = alive(teams[0]), lb = alive(teams[1]);
  const over = la === 0 || lb === 0;
  return {teams, log, over, winner: over ? (la ? 1 : lb ? 2 : 0) : null, bad: false};
}

// コンピューターの えらびかた：うごける でんしゃから でたらめに 1だい
export function cpuPick(team, random = Math.random) {
  const ok = team.map((t, i) => t.hp > 0 ? i : -1).filter(i => i >= 0);
  return ok[Math.floor(random() * ok.length)];
}
