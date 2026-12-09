// 計算部分の テスト（ブラウザ なしで うごく）。 node --test tools/test/unit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeTrain, checkJAN, randomJAN, randomTeamJANs, findJANs, TRAINS, GEN_VER} from '../../js/trains.js';
import {judge, damage, replay, teamProblem, cpuPick, makeTeam} from '../../js/battle.js';
import {commitHash, randomSalt} from '../../js/commit.js';

const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/trains-v4.json', import.meta.url), 'utf8'));

test('でんしゃ生成は 試作品（v4）と まったく 同じ', () => {
  assert.equal(GEN_VER, 'v4');
  assert.equal(TRAINS.length, 26);
  for (const [jan, name, speed, hand] of fixture.rows) {
    const t = makeTrain(jan);
    assert.deepEqual([t.name, t.speed, t.hand], [name, speed, hand], jan);
  }
});

test('チェックディジット', () => {
  assert.ok(checkJAN('4901234567894'));
  assert.ok(!checkJAN('4901234567895'));
  assert.ok(checkJAN('49123456'));
  assert.ok(!checkJAN('490123456789'));   // 12けた
  assert.ok(!checkJAN('490123456789a'));
  for (let i = 0; i < 200; i++) assert.ok(checkJAN(randomJAN()));
});

test('でやすさ：しんかんせん 約8%、ひみつキャラ 約3%', () => {
  let shin = 0, car = 0; const N = 40000;
  for (let i = 0; i < N; i++) { const t = makeTrain(randomJAN()); shin += t.shin; car += t.car; }
  assert.ok(Math.abs(shin / N - 0.081) < 0.01, `shin ${shin / N}`);
  assert.ok(Math.abs(car / N - 0.035) < 0.008, `car ${car / N}`);
});

test('おためし チームは しんかんせん 1だいまで・重複なし', () => {
  for (let k = 0; k < 300; k++) {
    const js = randomTeamJANs(5);
    assert.equal(new Set(js).size, 5);
    assert.ok(js.map(makeTrain).filter(t => t.shin).length <= 1);
    assert.equal(teamProblem(js), null);
  }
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
  const filler = randomTeamJANs(4, {avoid: [a, b], shinAlready: true});
  const A = [a, ...filler], B = [b, ...randomTeamJANs(4, {avoid: [a, b], shinAlready: true})];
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
      rounds.push([cpuPick(s.teams[0]), cpuPick(s.teams[1])]);
      s = replay(A, B, rounds);
      assert.equal(s.bad, false);
      assert.ok(++n < 2000);
    }
    assert.ok([0, 1, 2].includes(s.winner));
  }
  // 同時に ぜんぶ たおれたら ひきわけ：そくど 110・グー どうしの あいこを 5回
  const pick5 = (pred) => { const s = new Set(); while (s.size < 5) s.add(find(pred)); return [...s]; };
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
  const rest = randomTeamJANs(4, {avoid: [shin1, shin2], shinAlready: true});
  assert.equal(teamProblem([shin1, ...rest]), null);
  assert.match(teamProblem([shin1, shin2, ...rest.slice(0, 3)]), /しんかんせん/);
  assert.match(teamProblem([shin1, ...rest.slice(0, 3)]), /5だい/);
  assert.match(teamProblem([rest[0], rest[0], ...rest.slice(1)]), /おなじ/);
  assert.match(teamProblem([...rest, '4901234567895']), /ばんごう/);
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
