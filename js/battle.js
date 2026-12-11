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
// ・しんかんせんは 1だいまで、くるまも 1だいまで
// くるまの とくしゅこうか（しょうぶの あとに 計算する）
// ・シエンタ・フィット（guard）：さいしょに うけた こうげきを 1かいだけ 0 に する
// ・パトカー（police）：しょうぶの あと パトカーが うごけて いれば、こうげきして きた
//   あいての でんしゃ（かち か あいこ だった でんしゃ）は つぎの 1かい だせない。
//   ただし あいてに その でんしゃしか のこって いなければ だせる（すすまなく ならないように）
// ・きゅうきゅうしゃ（heal）：しょうぶの あと きゅうきゅうしゃが うごけて いれば、
//   うごける なかまの うち いちばん そくどが へった 1だいを 100 なおす（もとの そくどまで）。
//   じぶんは なおさない・とまった でんしゃは なおさない（おわらなく ならないように）

import {makeTrain, checkJAN, TEAM_SIZE} from './trains.js';

export const HEAL = 100; // きゅうきゅうしゃが なおす そくど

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
  return jans.map(j => { const t = makeTrain(j); return {...t, hp: t.speed, guard: t.ab === 'guard'}; });
}

export const alive = team => team.filter(t => t.hp > 0).length;

// チームが ルールどおりか。もんだいが あれば 理由（ひらがな）、なければ null
export function teamProblem(jans) {
  if (!Array.isArray(jans) || jans.length !== TEAM_SIZE) return `でんしゃを ${TEAM_SIZE}だい えらんでね`;
  if (!jans.every(j => typeof j === 'string' && checkJAN(j))) return 'ばんごうが おかしい でんしゃが あるよ';
  if (new Set(jans).size !== jans.length) return 'おなじ でんしゃが 2かい はいって いるよ';
  if (jans.map(makeTrain).filter(t => t.shin).length > 1) return 'しんかんせんは 1だいまで だよ';
  if (jans.map(makeTrain).filter(t => t.car).length > 1) return 'くるまは 1だいまで だよ';
  return null;
}

// チーム2つ（JAN の ならび）と、えらんだ きろく rounds（[[Aの番号, Bの番号], ...]）から、
// いまの じょうたいを 計算する。
// もどりち: {teams:[A,B], log:[…], over, winner(0=ひきわけ 1=A 2=B), bad, block:[A, B]}
//   log の 1こ: {i:[a,b], r, dm:[Aが うけた, Bが うけた], guard:[A, B], heal:[{i, n}|null, …], block:[A, B]}
//   block: つぎの 1かい だせない でんしゃの 番号（なければ null）
export function replay(jansA, jansB, rounds) {
  const teams = [makeTeam(jansA), makeTeam(jansB)];
  const log = [];
  let block = [null, null];
  for (const [ia, ib] of rounds) {
    const a = teams[0][ia], b = teams[1][ib];
    // こわれた データ（うごけない・だせない でんしゃを えらんだ など）は そこで とめる
    if (!a || !b || a.hp <= 0 || b.hp <= 0 || ia === block[0] || ib === block[1] || alive(teams[0]) === 0 || alive(teams[1]) === 0) {
      return {teams, log, over: false, winner: null, bad: true, block};
    }
    const d = damage(a.hand, b.hand, a.hp, b.hp);
    const dm = [d.toA, d.toB], guard = [false, false], picked = [a, b];
    // シエンタ・フィット：1かいだけ こうげき むこう
    picked.forEach((t, k) => { if (dm[k] > 0 && t.guard) { t.guard = false; guard[k] = true; dm[k] = 0; } });
    a.hp = Math.max(0, a.hp - dm[0]);
    b.hp = Math.max(0, b.hp - dm[1]);
    const L = {i: [ia, ib], r: d.r, dm, guard, heal: [null, null], block: [null, null]};
    log.push(L);
    if (alive(teams[0]) === 0 || alive(teams[1]) === 0) { block = [null, null]; continue; }
    for (const k of [0, 1]) {
      const mine = teams[k], opp = teams[1 - k], oppIdx = k ? ia : ib;
      // きゅうきゅうしゃ
      const healer = mine.find(t => t.ab === 'heal' && t.hp > 0);
      if (healer) {
        let best = -1;
        mine.forEach((t, i) => {
          if (t === healer || t.hp <= 0 || t.hp >= t.speed) return;
          if (best < 0 || t.speed - t.hp > mine[best].speed - mine[best].hp) best = i;
        });
        if (best >= 0) {
          const n = Math.min(HEAL, mine[best].speed - mine[best].hp);
          mine[best].hp += n;
          L.heal[k] = {i: best, n};
        }
      }
      // パトカー：こうげき して きた（あいてが かち か あいこ）あいての でんしゃを つぎ だせなく する
      const attacked = d.r === 0 || d.r === (k ? 1 : 2);
      if (attacked && mine.some(t => t.ab === 'police' && t.hp > 0) && opp[oppIdx].hp > 0 && alive(opp) > 1) {
        L.block[1 - k] = oppIdx;
      }
    }
    block = L.block.slice();
  }
  const la = alive(teams[0]), lb = alive(teams[1]);
  const over = la === 0 || lb === 0;
  return {teams, log, over, winner: over ? (la ? 1 : lb ? 2 : 0) : null, bad: false, block};
}

// その でんしゃを いま えらべるか
export const canPick = (team, i, blocked = null) => !!team[i] && team[i].hp > 0 && i !== blocked;

// コンピューターの えらびかた：うごける でんしゃから でたらめに 1だい
export function cpuPick(team, random = Math.random, blocked = null) {
  const ok = team.map((t, i) => canPick(team, i, blocked) ? i : -1).filter(i => i >= 0);
  return ok[Math.floor(random() * ok.length)];
}
