// 計算部分の テスト（ブラウザ なしで うごく）。 node --test tools/test/unit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeTrain, checkJAN, randomJAN, randomTeamJANs, findJANs, TRAINS, GEN_VER, NEW_CARS} from '../../js/trains.js';
import {judge, damage, replay, teamProblem, cpuPick, makeTeam, canPick} from '../../js/battle.js';
import {easyTrain, validEasyJANs, FEVER_NEED, FEVER_SEC, SPECIAL_NEED, canSpecial, useSpecial, newDuel, sendHand, canSend, sendSec, runDuel, SHOT_LEN, SHOT_MAX, newRace, answer, drive, winningHand, skillOf, useSkill, COURSES, SKILLS, STOCK_MAX} from '../../js/easy-rules.js';
import {commitHash, randomSalt} from '../../js/commit.js';

const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/trains-v4.json', import.meta.url), 'utf8'));

test('でんしゃ生成：パトカー・きゅうきゅうしゃ に かわった もの いがいは 試作品（v4）と まったく 同じ', () => {
  assert.equal(GEN_VER, 'v5');
  assert.equal(TRAINS.length, 26);
  let changed = 0;
  for (const [jan, name, speed, hand] of fixture.rows) {
    const t = makeTrain(jan);
    assert.equal(t.hand, hand, jan); // じゃんけんの 手は かわらない
    if (t.ab === 'police' || t.ab === 'heal') { changed++; continue; }
    assert.deepEqual([t.name, t.speed, t.hand], [name, speed, hand], jan);
  }
  // かわるのは 6% くらい
  assert.ok(changed / fixture.rows.length < 0.1, `changed ${changed}/${fixture.rows.length}`);
});

test('チェックディジット', () => {
  assert.ok(checkJAN('4901234567894'));
  assert.ok(!checkJAN('4901234567895'));
  assert.ok(checkJAN('49123456'));
  assert.ok(!checkJAN('490123456789'));   // 12けた
  assert.ok(!checkJAN('490123456789a'));
  for (let i = 0; i < 200; i++) assert.ok(checkJAN(randomJAN()));
});

test('でやすさ：しんかんせん 約8%、シエンタ・フィット 約3%、パトカー・きゅうきゅうしゃ 3%ずつ', () => {
  let shin = 0, guard = 0, police = 0, heal = 0; const N = 40000;
  for (let i = 0; i < N; i++) {
    const t = makeTrain(randomJAN());
    shin += t.shin; guard += t.ab === 'guard'; police += t.ab === 'police'; heal += t.ab === 'heal';
  }
  assert.ok(Math.abs(shin / N - 0.076) < 0.01, `shin ${shin / N}`);
  assert.ok(Math.abs(guard / N - 0.035 * 0.94) < 0.008, `guard ${guard / N}`);
  assert.ok(Math.abs(police / N - NEW_CARS[0].p) < 0.006, `police ${police / N}`);
  assert.ok(Math.abs(heal / N - NEW_CARS[1].p) < 0.006, `heal ${heal / N}`);
});

test('おためし チームは しんかんせん・くるま 1だいずつまで・重複なし', () => {
  for (let k = 0; k < 300; k++) {
    const js = randomTeamJANs(5);
    assert.equal(new Set(js).size, 5);
    assert.ok(js.map(makeTrain).filter(t => t.shin).length <= 1);
    assert.ok(js.map(makeTrain).filter(t => t.car).length <= 1);
    assert.equal(teamProblem(js), null);
  }
  for (let k = 0; k < 100; k++) assert.ok(randomTeamJANs(5, {carAlready: true}).every(j => !makeTrain(j).car));
});

test('バックアップの 文章から ばんごうを ぬきだす', () => {
  const txt = 'でんしゃ\n4901234567894\n4901234567894\nxx49123456yy\n490123456789 4901234567895\n12345678901234';
  assert.deepEqual(findJANs(txt), ['4901234567894', '49123456']);
});

test('じゃんけん', () => {
  assert.equal(judge(0, 1), 1); // グー vs チョキ → A
  assert.equal(judge(1, 2), 1); // チョキ vs パー → A
  assert.equal(judge(2, 0), 1); // パー vs グー → A
  assert.equal(judge(1, 0), 2);
  assert.equal(judge(2, 2), 0);
});

test('ダメージ：かち・まけ・あいこ', () => {
  assert.deepEqual(damage(0, 1, 120, 300), {r: 1, toA: 0, toB: 240});
  assert.deepEqual(damage(1, 0, 120, 300), {r: 2, toA: 600, toB: 0});
  assert.deepEqual(damage(2, 2, 120, 300), {r: 0, toA: 300, toB: 120});
});

// 手が わかっている でんしゃを さがす
const find = (pred) => { for (;;) { const j = randomJAN(); if (pred(makeTrain(j))) return j; } };

test('リプレイ：ダメージは 前の そくどで 計算し、同時に はんえい', () => {
  const a = find(t => t.hand === 0 && t.speed === 110); // グー 110
  const b = find(t => t.hand === 0 && t.speed === 40);  // グー 40（さくらトラム）
  const filler = randomTeamJANs(4, {avoid: [a, b], shinAlready: true, carAlready: true});
  const A = [a, ...filler], B = [b, ...randomTeamJANs(4, {avoid: [a, b], shinAlready: true, carAlready: true})];
  const s = replay(A, B, [[0, 0]]);
  assert.equal(s.teams[0][0].hp, 70);  // 110 - 40
  assert.equal(s.teams[1][0].hp, 0);   // 40 - 110 → 0
  assert.deepEqual(s.log[0].dm, [40, 110]);
  assert.equal(s.over, false);
  // うごけない でんしゃを えらんだ データは bad
  assert.equal(replay(A, B, [[0, 0], [0, 0]]).bad, true);
});

test('リプレイ：さいごまで たたかうと かちまけが きまる。ひきわけも ある', () => {
  for (let g = 0; g < 300; g++) {
    const A = randomTeamJANs(5), B = randomTeamJANs(5);
    const rounds = [];
    let s = replay(A, B, rounds);
    let n = 0;
    while (!s.over) {
      rounds.push([cpuPick(s.teams[0], Math.random, s.block[0]), cpuPick(s.teams[1], Math.random, s.block[1])]);
      s = replay(A, B, rounds);
      assert.equal(s.bad, false);
      assert.ok(++n < 2000);
    }
    assert.ok([0, 1, 2].includes(s.winner));
  }
  // 同時に ぜんぶ たおれたら ひきわけ：そくど 110・グー どうしの あいこを 5回
  const pick5 = (pred) => { const s = new Set(); while (s.size < 5) s.add(find(t => !t.car && pred(t))); return [...s]; };
  const X = pick5(t => t.hand === 0 && t.speed === 110);
  const Y = pick5(t => t.hand === 0 && t.speed === 110 && !X.includes(t.jan));
  const rs = [];
  for (let i = 0; i < 5; i++) {
    const st = replay(X, Y, rs);
    assert.equal(st.over, false);
    rs.push([i, i]);
  }
  const fin = replay(X, Y, rs);
  assert.equal(fin.over, true);
  assert.equal(fin.winner, 0);
  assert.deepEqual(fin.log.map(l => l.dm), Array(5).fill([110, 110]));
  // 1だいでも のこれば その人の かち
  const W = replay(X, Y, [[0, 0], [1, 1], [2, 2], [3, 3]]);
  assert.equal(W.over, false);
  assert.equal(makeTeam(X)[4].hp, 110);
});

test('チェック：チームの ルール', () => {
  const shin1 = find(t => t.shin), shin2 = find(t => t.shin && t.name !== makeTrain(shin1).name);
  const rest = randomTeamJANs(4, {avoid: [shin1, shin2], shinAlready: true, carAlready: true});
  assert.equal(teamProblem([shin1, ...rest]), null);
  assert.match(teamProblem([shin1, shin2, ...rest.slice(0, 3)]), /しんかんせん/);
  assert.match(teamProblem([shin1, ...rest.slice(0, 3)]), /5だい/);
  assert.match(teamProblem([rest[0], rest[0], ...rest.slice(1)]), /おなじ/);
  assert.match(teamProblem([...rest, '4901234567895']), /ばんごう/);
  // くるまは 1だいまで（しんかんせんとは べつに 1だい）
  const pc = find(t => t.ab === 'police'), amb = find(t => t.ab === 'heal');
  assert.equal(teamProblem([shin1, pc, ...rest.slice(0, 3)]), null);
  assert.match(teamProblem([pc, amb, ...rest.slice(0, 3)]), /くるま/);
});

// ── くるまの とくしゅこうか ──
// pred に あう でんしゃを n だい（くるまで ない もの・同じ コードなし）
const some = (n, pred, avoid = []) => { const s = new Set(); while (s.size < n) { const j = find(t => !t.car && !t.shin && pred(t)); if (!avoid.includes(j)) s.add(j); } return [...s]; };

test('シエンタ・フィット：さいしょの こうげきを 1かいだけ ふせぐ', () => {
  const g = find(t => t.ab === 'guard' && t.hand === 0);          // グー 100
  const ch = some(5, t => t.hand === 1 && t.speed === 110);        // チョキ 110（まける）
  const pa = some(5, t => t.hand === 2 && t.speed === 40);         // パー 40（かつ）
  const A = [g, ...some(4, t => t.speed >= 100, [g])];
  // かち：もともと ノーダメージ。ガードは のこる
  let s = replay(A, ch, [[0, 0]]);
  assert.equal(s.teams[0][0].hp, 100); assert.equal(s.teams[0][0].guard, true); assert.deepEqual(s.log[0].guard, [false, false]);
  // まけ：1かいめは ふせぐ、2かいめは あたる
  s = replay(A, pa, [[0, 0], [0, 1]]);
  assert.deepEqual(s.log[0].dm, [0, 0]); assert.deepEqual(s.log[0].guard, [true, false]);
  assert.equal(s.teams[0][0].hp, 100 - 80);
  assert.equal(s.teams[0][0].guard, false);
});

test('パトカー：こうげきして きた でんしゃは つぎ だせない', () => {
  const pc = find(t => t.ab === 'police' && t.hand === 0);         // グー 100
  const A = [pc, ...some(4, t => t.speed >= 100, [pc])];
  const B = some(5, t => t.hand === 2 && t.speed === 40);          // パー 40：パトカーに かつ
  let s = replay(A, B, [[0, 0]]);
  assert.equal(s.teams[0][0].hp, 20);                               // 100 - 80、まだ うごける
  assert.deepEqual(s.block, [null, 0]);
  assert.deepEqual(s.log[0].block, [null, 0]);
  assert.equal(canPick(s.teams[1], 0, s.block[1]), false);
  assert.equal(cpuPick(s.teams[1], () => 0, s.block[1]), 1);
  // だせない でんしゃを えらんだ データは bad、ほかの でんしゃなら OK で、その つぎは もどる
  assert.equal(replay(A, B, [[0, 0], [1, 0]]).bad, true);
  const s2 = replay(A, B, [[0, 0], [1, 1]]);
  assert.equal(s2.bad, false);
  assert.notEqual(s2.block[1], 0);
  // パトカーが まけて とまったら こうかは ない
  const big = some(5, t => t.hand === 2 && t.speed >= 110);
  assert.deepEqual(replay(A, big, [[0, 0]]).block, [null, null]);
  // あいてが のこり 1だいなら つかまえない（すすまなく ならないように）
  const D = [some(1, t => t.hand === 2 && t.speed === 40)[0], ...some(4, t => t.hand === 0 && t.speed === 40)];
  // D の 1〜4（グー40）を A の 1〜4 で とめて、さいごの パー40 だけ のこす
  const A2 = [pc, ...some(4, t => t.hand === 2 && t.speed >= 100, [pc])];
  const r = [[1, 1], [2, 2], [3, 3], [4, 4]];
  let st = replay(A2, D, r);
  assert.equal(st.teams[1].filter(t => t.hp > 0).length, 1);
  st = replay(A2, D, [...r, [0, 0]]);
  assert.deepEqual(st.block, [null, null]);
});

test('きゅうきゅうしゃ：いちばん へった なかまを 100 なおす（じぶんと とまった でんしゃは なおさない）', () => {
  const amb = find(t => t.ab === 'heal');
  const x = some(1, t => t.hand === 0 && t.speed === 130)[0];       // グー 130
  const y = some(1, t => t.hand === 0 && t.speed === 120, [x])[0];  // グー 120
  const A = [amb, x, y, ...some(2, t => t.speed >= 100, [x, y])];
  const B = some(5, t => t.hand === 0 && t.speed === 110);          // グー 110：あいこ
  // x が 110 へる → 20。その あと 100 なおって 120
  let s = replay(A, B, [[1, 0]]);
  assert.deepEqual(s.log[0].heal[0], {i: 1, n: 100});
  assert.equal(s.teams[0][1].hp, 120);
  // もう 1かい：x 120-110=10 → 110。y は まだ へって いない
  s = replay(A, B, [[1, 0], [2, 1]]);
  // y: 120-110=10（へり 110）、x: 120（へり 10）→ y を なおす
  assert.deepEqual(s.log[1].heal[0], {i: 2, n: 100});
  assert.equal(s.teams[0][2].hp, 110);
  // もとの そくどより ふえない
  s = replay(A, B, [[1, 0], [1, 1]]);
  assert.ok(s.teams[0].every(t => t.hp <= t.speed));
  // じぶんは なおさない：きゅうきゅうしゃ だけ へった とき
  const B2 = some(5, t => t.hand === makeTrain(amb).hand && t.speed === 40);
  s = replay(A, B2, [[0, 0]]);
  assert.equal(s.teams[0][0].hp, 60);
  assert.equal(s.log[0].heal[0], null);
});

test('コミット：同じ 入力なら 同じ ハッシュ、ちがえば ちがう', async () => {
  const base = {code: '123', host: 'u1', game: 1, round: 1, i: 3, salt: randomSalt()};
  const h = await commitHash(base);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(await commitHash({...base}), h);
  assert.notEqual(await commitHash({...base, i: 2}), h);
  assert.notEqual(await commitHash({...base, round: 2}), h);
  assert.match(randomSalt(), /^[0-9a-f]{32}$/);
});

// ───────── かんたんモード ─────────
test('かんたん：くるまが でやすく、キャンピングカーも でる', () => {
  const n = 20000, count = {};
  let cars = 0;
  for (let i = 0; i < n; i++) { const t = easyTrain(randomJAN()); count[t.name] = (count[t.name] || 0) + 1; if (t.car) cars++; }
  assert.ok(Math.abs(cars / n - .7) < .02, `くるま ${cars / n}`);
  assert.ok(Math.abs(count['キャンピングカー'] / n - .18) < .02);
  assert.equal(Object.keys(count).length, 15);
});
// レースを さいごまで 走らせる。hand(foe) が 出す 手（null なら 出さない）、wait は あいてが でてから 出すまでの 秒
function runRace(course, skill, hand, wait = 1) {
  const m = newRace(course, skill), log = [];
  let seen = null, t = 0;
  while (!m.done && m.t < 400) {
    drive(m, 1 / 60);
    if (m.foes[0] !== seen) { seen = m.foes[0]; t = 0; } else t += 1 / 60;
    const h = seen && t >= wait ? hand(seen) : null;
    if (h !== null) answer(m, h);
    log.push(...m.events.splice(0));
  }
  return {m, log, n: type => log.filter(e => e.type === type).length};
}
const right = f => winningHand(f.hand), wrong = f => [0, 1, 2].find(h => h !== f.hand && h !== winningHand(f.hand));
const RACES = Object.keys(COURSES).flatMap(c => Object.keys(SKILLS).map(s => [c, s]));

test('じゃんけん レース：なにも しなくても、ぜんぶ まけても、かならず ゴールできる', () => {
  for (const [c, s] of RACES) for (const hand of [() => null, wrong]) {
    const {m, n} = runRace(c, s, hand);
    assert.ok(m.done > 0 && n('goal') === 1, `${c} ${s} ${m.t}`);
  }
});

test('じゃんけん レース：はやく かつほど はやく ゴールする', () => {
  for (const [c, s] of RACES) {
    const mean = (hand, w) => { let t = 0; for (let i = 0; i < 6; i++) t += runRace(c, s, hand, w).m.done; return t / 6; };
    const fast = mean(right, .4), slow = mean(right, 1.1), none = mean(() => null, 0);
    assert.ok(fast < slow && slow < none, `${c} ${s} ${fast} ${slow} ${none}`);
  }
});

test('じゃんけん レース：かつと あいては はやく なり、しっぱいで おそく もどる', () => {
  const m = newRace('normal', 'turbo');
  const next = () => { while (!m.foes.length) drive(m, .01); return m.foes[0]; };
  answer(m, right(next()));
  assert.equal(m.time, COURSES.normal.time * COURSES.normal.up);
  assert.ok(m.dash > 0);
  const before = m.time;
  answer(m, wrong(next()));
  assert.ok(m.time > before && m.spin > 0 && m.dash === 0);
  while (m.spin > 0) drive(m, .01);
  assert.equal(next().hint, true, 'しっぱいの つぎは 光らせる');
});

test('じゃんけん レース：あいこで おしかえすのは 1かいだけ（あいこの まま とまらない）', () => {
  const m = newRace('normal', 'turbo');
  while (!m.foes.length || m.foes[0].y < .6) drive(m, .01);
  const f = m.foes[0], y = f.y;
  answer(m, f.hand);
  const back = f.y;
  assert.ok(back < y && f.hint);
  for (let i = 0; i < 20; i++) answer(m, f.hand);
  assert.equal(f.y, back);
  assert.equal(m.misses, 0);
});

test('じゃんけん レース：くるまごとの こうかが でる', () => {
  const kinds = {'キャンピングカー': 'turbo', 'はやぶさ': 'turbo', 'シエンタ': 'guard', 'パトカー': 'siren', 'きゅうきゅうしゃ': 'heal', 'なりたエクスプレス': 'link'};
  const found = {};
  for (let i = 0; i < 3000; i++) { const t = easyTrain(randomJAN()); found[t.name] = skillOf(t); }
  for (const [name, s] of Object.entries(kinds)) assert.equal(found[name], s, name);
});

test('じゃんけん レース：こうかは きまった かずを たおすごとに 1こ たまり、おすと 1こ つかう', () => {
  const next = m => { while (!m.foes.length) drive(m, .01); return m.foes[0]; };
  // n こ ためた レース
  const stocked = (skill, n, course = 'normal') => {
    const m = newRace(course, skill);
    for (let i = 0; i < n * m.c.need; i++) { assert.equal(m.stock, Math.floor(i / m.c.need), 'たまるまで ふえない'); m.streak = 0; answer(m, right(next(m))); }   // ここでは フィーバーに しない
    m.events.length = 0;
    return m;
  };
  const types = m => m.events.splice(0).map(e => e.type);
  for (const [c, s] of RACES) {
    assert.equal(useSkill(newRace(c, s)), false, 'ない ときは つかえない');
    const m = stocked(s, 2, c);
    assert.equal(m.stock, 2, `${c} ${s}`);
    next(m);
    const dash = m.dash;
    assert.equal(useSkill(m), true);
    assert.equal(m.stock, 1);
    // どの くるまも、ふつうの ダッシュより はやく なり、ダッシュの のこりは へらない
    assert.ok(m.boost > 1 && m.dash >= dash, `${c} ${s}`);
    const keep = m.dash;
    for (let i = 0; i < 80; i++) drive(m, .01);
    assert.ok(m.v > 70 && m.dash === keep, `${c} ${s} ${m.v}`);
  }
  // いっぱい（3こ）の ときに つぎが たまると、1こ じどうで つかって 3この まま
  const full = stocked('turbo', STOCK_MAX);
  for (let i = 0; i < 3; i++) { full.streak = 0; answer(full, right(next(full))); }
  assert.equal(full.stock, STOCK_MAX);
  assert.ok(types(full).includes('skill'));
  // シエンタ：しっぱいを じどうで まもる。もって いる かずだけ
  const g = stocked('guard', 2);
  answer(g, wrong(next(g))); answer(g, wrong(next(g)));
  assert.ok(g.stock === 0 && g.spin <= 0);
  answer(g, wrong(next(g))); assert.ok(g.spin > 0);
  // きゅうきゅうしゃ：もって いる ときだけ、あいこも かち
  const h = stocked('heal', 1);
  answer(h, next(h).hand); assert.deepEqual([h.beaten, h.stock], [4, 0]);
  answer(h, next(h).hand); assert.equal(h.beaten, 4);
  // パトカー：まえの あいてが すぐ よける。いない ときは つぎの あいてが よける
  const p = stocked('siren', 2);
  next(p); useSkill(p); assert.ok(p.beaten === 7 && !p.foes.length);
  useSkill(p); assert.ok(next(p).clear);
  // でんしゃ：れんけつは 3りょうまで
  const l = stocked('link', 3);
  useSkill(l); useSkill(l); assert.equal(l.cars, 2);
  l.cars = 3; useSkill(l); assert.equal(l.cars, 3);
  // しっぱいして もどる ときに 1こ つかう
  const t = stocked('turbo', 2);
  answer(t, wrong(next(t)));
  assert.equal(useSkill(t), false, 'おそい あいだは つかえない');
  while (t.spin > 0) drive(t, .01);
  assert.ok(t.stock === 1 && t.boost > 0);
});

test('じゃんけん レース：どの くるまでも、ゴールの タイムは あまり かわらない', () => {
  for (const [c, wait] of [['normal', 2], ['normal', .8], ['fast', 1.2], ['chain', 1]]) {
    const times = Object.keys(SKILLS).map(s => {
      let t = 0;
      for (let i = 0; i < 40; i++) t += runRace(c, s, f => (Math.random() < .92 ? right(f) : wrong(f)), wait).m.done;
      return t / 40;
    });
    const gap = Math.max(...times) - Math.min(...times);
    assert.ok(gap < Math.max(...times) * .15, `${c} ${wait} ${times.map(t => t.toFixed(1))}`);
  }
});

test('じゃんけん レース：ボタンを おさなくても こうかは でて、ゴールで あまらない', () => {
  for (const s of Object.keys(SKILLS)) for (const c of ['normal', 'fast']) {
    let used = 0, left = 0;
    for (let i = 0; i < 10; i++) {
      const {m, n} = runRace(c, s, right, 1.2);
      used += n('skill') + n('guard') + n('heal');
      // フィーバーの まま ゴールした ときは、もう いちばん はやいので のこって いても よい
      if (n('fever') === n('feverEnd')) left += m.stock;
    }
    assert.ok(used >= 10 && left <= 10, `${c} ${s} つかった ${used} あまり ${left}`);
  }
});

test('じゃんけん レース：3つの 手が かたよらず、同じ 手は 3かい つづかない', () => {
  const n = [0, 0, 0];
  for (let k = 0; k < 60; k++) {
    const all = runRace('chain', 'turbo', right, .3).log.filter(e => e.foe).map(e => e.foe.hand);
    all.forEach((h, i) => { if (h === null) return; n[h]++; assert.ok(!(i > 1 && h === all[i - 1] && h === all[i - 2])); });
  }
  const sum = n[0] + n[1] + n[2];
  n.forEach(c => assert.ok(Math.abs(c / sum - 1 / 3) < .05, n.join()));
});

test('じゃんけん レース：どんどん くる コースだけ、2だい いじょう ならんで くる', () => {
  for (const [c, many] of [['normal', false], ['fast', false], ['chain', true]]) {
    const m = newRace(c, 'turbo');
    let max = 0;
    for (let i = 0; i < 500; i++) { drive(m, .02); max = Math.max(max, m.foes.length); }
    assert.equal(max > 1, many, c);
  }
});

test('じゃんけん レース：5かい つづけて かつと フィーバー。むてきで ふきとばし、おわると もとに もどる', () => {
  for (const c of Object.keys(COURSES)) {
    const m = newRace(c, 'turbo'), all = [];
    const step = () => { drive(m, 1 / 60); all.push(...m.events.splice(0)); };
    const beat = () => { while (!m.foes[0] || m.foes[0].y < .1) step(); answer(m, winningHand(m.foes[0].hand)); all.push(...m.events.splice(0)); };
    for (let i = 0; i < FEVER_NEED - 1; i++) beat();
    assert.deepEqual([m.streak, m.fever], [FEVER_NEED - 1, 0]);
    beat();
    assert.equal(m.fever, FEVER_SEC);
    assert.ok(all.some(e => e.type === 'fever'));
    // フィーバーの あいだは 手も こうかも つかわず、しっぱいも しない
    const {time, charge, stock, beaten, z} = m;
    let t = 0;
    for (; m.fever > 0; t += 1 / 60) { answer(m, 0); assert.equal(useSkill(m), false); step(); }
    assert.ok(Math.abs(t - FEVER_SEC) < .1);
    assert.deepEqual([m.time, m.charge, m.stock, m.misses, m.streak], [time, charge, stock, 0, 0]);
    assert.ok(m.beaten - beaten >= 8, `${m.beaten - beaten}だい`);
    assert.ok(m.z - z > 200);
    step();
    assert.ok(all.some(e => e.type === 'feverEnd') && m.foes.every(f => f.hand !== null));
  }
});

test('じゃんけん レース：しっぱいすると れんしょうは 0に もどる。あいこでは もどらない', () => {
  const m = newRace('normal', 'turbo');
  const next = () => { while (!m.foes[0] || m.foes[0].y < .1 || m.spin > 0) drive(m, 1 / 60); return m.foes[0].hand; };
  answer(m, winningHand(next())); answer(m, winningHand(next()));
  answer(m, next());
  assert.equal(m.streak, 2);
  const h = next();
  answer(m, [0, 1, 2].find(x => x !== h && x !== winningHand(h)));
  assert.equal(m.streak, 0);
});

// どんじゃんけん：T 秒 すすめて、できごとを かえす
const duelRun = (m, T, each = () => {}) => { const log = []; for (let t = 0; t < T; t += 1 / 60) { each(m); runDuel(m, 1 / 60); log.push(...m.events.splice(0)); } return log; };

test('どんじゃんけん：かった 手は すすみ、まけた 手は きえて うしろの 手に かわる。あいこは りょうほう きえる', () => {
  const m = newDuel();
  assert.ok(sendHand(m, 0, 0) && sendHand(m, 1, 1));   // グー 対 チョキ
  assert.equal(sendHand(m, 0, 0), false, 'つぎは すこし まつ');
  duelRun(m, 2.05);
  assert.ok(sendHand(m, 1, 2));                         // うしろから パー
  let log = [];
  while (!log.some(e => e.type === 'win')) log = duelRun(m, .1);
  assert.deepEqual([m.shots[0].map(x => x.hand), m.shots[1].map(x => x.hand)], [[0], [2]]);
  log = [];
  while (!log.some(e => e.type === 'win')) log = duelRun(m, .1);
  assert.deepEqual([m.shots[0].length, m.shots[1].map(x => x.hand)], [0, [2]]);
  const t = newDuel();
  sendHand(t, 0, 1); sendHand(t, 1, 1);
  const tie = duelRun(t, 5).find(e => e.type === 'tie');
  assert.equal(tie.out.length, 2);
  assert.deepEqual(t.shots, [[], []]);
});

test('どんじゃんけん：手が とどくと くるまが こうたいし、3だいで おわる。すくない ほうは はやく だせる', () => {
  const m = newDuel();
  const log = duelRun(m, 60, m => sendHand(m, 1, 0));
  assert.equal(log.filter(e => e.type === 'hit' && e.side === 0).length, 3);
  assert.deepEqual([m.winner, m.cars], [1, [0, 3]]);
  assert.equal(canSend(m, 0), false);
  assert.ok(sendSec({cars: [1, 3]}, 0) < sendSec({cars: [2, 3]}, 0) && sendSec({cars: [2, 3]}, 0) < sendSec({cars: [3, 3]}, 0));
  assert.equal(sendSec({cars: [1, 3]}, 1), sendSec({cars: [3, 3]}, 1));
});

test('どんじゃんけん：手が 3かい かつと ひっさつわざ。あいての 手だけを ぜんぶ けし、くるまは へらない', () => {
  const m = newDuel();
  assert.equal(useSpecial(m, 0), false);
  m.power[0] = SPECIAL_NEED;
  assert.equal(canSpecial(m, 0), false, 'あいての 手が ない ときは つかえない（むだに しない）');
  m.shots = [[{hand: 0, x: .4}], [{hand: 1, x: .5}, {hand: 2, x: .2}]];
  assert.ok(useSpecial(m, 0));
  assert.deepEqual([m.shots[0].length, m.shots[1].length, m.power[0], m.cars], [1, 0, 0, [3, 3]]);
  assert.equal(m.events.find(e => e.type === 'special').out.length, 2);
  // しんかんせんが とおる あいだは、みんな とまる
  const x = m.shots[0][0].x;
  duelRun(m, .5);
  assert.equal(m.shots[0][0].x, x); assert.equal(sendHand(m, 1, 0), false);
  duelRun(m, 1);
  assert.ok(m.shots[0][0].x > x && sendHand(m, 1, 0));
  // かった かずだけ たまる。あいこでは たまらない
  const w = newDuel();
  for (const [a, b] of [[0, 1], [0, 1], [2, 2], [0, 1]]) { w.shots = [[{hand: a, x: .45}], [{hand: b, x: .45}]]; duelRun(w, .8); }
  assert.deepEqual(w.power, [3, 0]);
});

test('どんじゃんけん：どう あそんでも かならず 決まり、左右で ふこうへいに ならない', () => {
  // smart：あいての せんとうに かつ 手を だす。どちらも まちがえないと いちばん ながびく
  const smart = (m, s) => (m.shots[1 - s][0] ? winningHand(m.shots[1 - s][0].hand) : Math.floor(Math.random() * 3)), any = () => Math.floor(Math.random() * 3);
  for (const hand of [smart, any]) {
    let left = 0;
    const N = 200;
    for (let i = 0; i < N; i++) {
      const m = newDuel(), order = i % 2 ? [0, 1] : [1, 0];
      let t = 0;
      for (; m.winner === null && t < 600; t += .1) duelRun(m, .1, m => {
        for (const s of order) { if (Math.random() < .08) sendHand(m, s, hand(m, s)); if (Math.random() < .03) useSpecial(m, s); }
        for (const shots of m.shots) {
          assert.ok(shots.length <= SHOT_MAX);
          shots.forEach((x, k) => assert.ok(!k || shots[k - 1].x - x.x > SHOT_LEN - .03, 'かさならない'));
        }
      });
      assert.ok(t < 300, `おわらない ${t}`);
      left += m.winner === 0;
    }
    assert.ok(Math.abs(left / N - .5) < .15, `ひだりの かち ${left}/${N}`);
  }
});

test('かんたん：こわれた ほぞんデータは つかわない', () => {
  const j = randomJAN();
  assert.ok(validEasyJANs([]) && validEasyJANs([j]));
  for (const bad of [null, {}, [j, j], ['123'], [1], Array.from({length: 4}, randomJAN)]) assert.ok(!validEasyJANs(bad));
});
