// 計算部分の テスト（ブラウザ なしで うごく）。 node --test tools/test/unit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeTrain, checkJAN, randomJAN, randomTeamJANs, findJANs, TRAINS, GEN_VER, NEW_CARS} from '../../js/trains.js';
import {judge, damage, replay, teamProblem, cpuPick, makeTeam, canPick} from '../../js/battle.js';
import {easyTrain, easyRivals, validEasyJANs, newMatch, tap, step, EASY_LEVELS, newRoad, nextFoe, answer, drive, winningHand, ROAD_MODES, HEARTS} from '../../js/easy-rules.js';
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

test('かんたん：あいての くるまは かさならず、さいごは しんかんせん', () => {
  for (let i = 0; i < 300; i++) {
    const mine = [0, 1, 2].map(() => easyTrain(randomJAN()).name);
    const rivals = easyRivals(mine);
    assert.equal(new Set(rivals.map(t => t.name)).size, 3);
    assert.ok(!rivals.some(t => mine.includes(t.name)));
    assert.deepEqual(rivals.map(t => t.sh === 'bullet'), [false, false, true]);
  }
});

// 1秒に rates かいずつ たたいて、さいごまで すすめる
function push(level, rates, phase = 0) {
  const m = newMatch(level, phase), next = rates.map(r => 1 / r);
  while (m.winner === null && m.t < 60) {
    rates.forEach((r, k) => { while (m.t >= next[k]) { tap(m, k); next[k] += 1 / r; } });
    step(m, 1 / 60);
  }
  return m;
}
test('おしくらべ：1秒に 2かい たたけば かならず かてる。たたかなければ まける', () => {
  for (const level of EASY_LEVELS) for (let phase = 0; phase < 6.3; phase += .3) {
    for (const rate of [2, 4, 8]) {
      const m = push(level, [rate], phase);
      assert.equal(m.winner, 0, `${level} ${rate}`);
      assert.ok(m.t > 5 && m.t < 18, `${level} ${rate}: ${m.t}びょう`);
    }
    assert.equal(push(level, [1e-9], phase).winner, 1);
  }
});

test('おしくらべ：ふたりなら はやく たたいた ほうの かち。左右で ふこうへいに ならない', () => {
  assert.equal(push(null, [6, 4]).winner, 0);
  assert.equal(push(null, [4, 6]).winner, 1);
  assert.ok(Math.abs(push(null, [6, 4]).t - push(null, [4, 6]).t) < .5);
  assert.ok(push(null, [5, 5.2]).t <= 20.1); // ほぼ 同じでも 20秒で 決まる
});

test('じゃんけん ロード：かつと はやく、しっぱいで おそく なり、ハート 3つで おわる', () => {
  for (const mode of Object.keys(ROAD_MODES)) {
    const m = newRoad(mode), start = m.time;
    for (let i = 0; i < 200; i++) { const f = nextFoe(m); assert.equal(answer(m, winningHand(f.hand)), 'win'); }
    assert.equal(m.beaten, 200);
    assert.equal(m.time, ROAD_MODES[mode].min);
    const f = nextFoe(m);
    assert.equal(answer(m, (winningHand(f.hand) + 1) % 3 === f.hand ? (winningHand(f.hand) + 2) % 3 : (winningHand(f.hand) + 1) % 3), 'lose');
    assert.ok(m.time > ROAD_MODES[mode].min && m.time < start);
    assert.equal(m.hearts, HEARTS - 1);
    // しっぱいの つぎは 光らせる。なにも しないと ぶつかる
    assert.equal(nextFoe(m).hint, true);
    let t = 0;
    while (!drive(m, .01)) t += .01;
    assert.ok(Math.abs(t - ROAD_MODES[mode].min * 1.25) < .05);
    assert.equal(m.hearts, HEARTS - 2);
  }
});

test('じゃんけん ロード：あいこで おしかえすのは 1かいだけ（あいこの まま とまらない）', () => {
  const m = newRoad('slow');
  const f = nextFoe(m);
  drive(m, 4.5);
  assert.equal(answer(m, f.hand), 'tie');
  const y = m.y;
  assert.ok(y < .2 && m.foe.hint);
  for (let i = 0; i < 20; i++) assert.equal(answer(m, f.hand), 'tie');
  assert.equal(m.y, y);
  assert.equal(m.hearts, HEARTS);
});

test('じゃんけん ロード：3つの 手が かたよらず、同じ 手は 3かい つづかない', () => {
  const m = newRoad('slow'), n = [0, 0, 0], all = [];
  for (let i = 0; i < 9000; i++) { const h = nextFoe(m).hand; n[h]++; all.push(h); }
  n.forEach(c => assert.ok(Math.abs(c / 9000 - 1 / 3) < .03, n.join()));
  assert.ok(!all.some((h, i) => i > 1 && h === all[i - 1] && h === all[i - 2]));
});

test('かんたん：こわれた ほぞんデータは つかわない', () => {
  const j = randomJAN();
  assert.ok(validEasyJANs([]) && validEasyJANs([j]));
  for (const bad of [null, {}, [j, j], ['123'], [1], Array.from({length: 4}, randomJAN)]) assert.ok(!validEasyJANs(bad));
});
