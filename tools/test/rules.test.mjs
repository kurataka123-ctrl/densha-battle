// データベースの セキュリティルール（database.rules.json）の テスト。
// Firebase エミュレーターの 上で うごかす：  cd tools && npm run test:rules
import test, {before, after, beforeEach} from 'node:test';
import fs from 'node:fs';
import {initializeTestEnvironment, assertSucceeds, assertFails} from '@firebase/rules-unit-testing';

const RULES = fs.readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8');
const TS = {'.sv': 'timestamp'};
const H = c => c.repeat(64), K = c => c.repeat(32);
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-densha',
    database: {rules: RULES, host: '127.0.0.1', port: 9000},
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearDatabase(); });

const db = uid => env.authenticatedContext(uid).database();
const anon = () => env.unauthenticatedContext().database();
const admin = fn => env.withSecurityRulesDisabled(ctx => fn(ctx.database()));
const room = (host, extra = {}) => ({v: 1, gv: 'v4', host, t: TS, game: 1, p: {[host]: {n: 'あか', on: true}}, ...extra});
const team = n => Array.from({length: n}, (_, i) => '49000000000' + (10 + i) + '0').map(fix);
function fix(s) { // チェックディジットを つける（ルールは かたちだけ みる）
  const b = s.slice(0, 12); let sum = 0; [...b].reverse().forEach((v, i) => sum += v * (i % 2 ? 1 : 3));
  return b + (10 - sum % 10) % 10;
}
// alice が へや 123 を つくり、bob が はいった じょうたい
async function setupPair() {
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  await assertSucceeds(db('bob').ref('rooms/123').update({guest: 'bob', 'p/bob': {n: 'あお', on: true}, t: TS}));
}
async function setupTeams() {
  await setupPair();
  await assertSucceeds(db('alice').ref('rooms/123/g/1/team/alice').set(team(5)));
  await assertSucceeds(db('bob').ref('rooms/123/g/1/team/bob').set(team(5)));
}

test('ログインして いないと 読めない・書けない', async () => {
  await assertFails(anon().ref('rooms/123').once('value'));
  await assertFails(anon().ref('rooms/123').set(room('x')));
});

test('へやの 一覧は 読めない。番号が わかれば 読める', async () => {
  await assertFails(db('alice').ref('rooms').once('value'));
  await assertFails(db('alice').ref('/').once('value'));
  await assertSucceeds(db('alice').ref('rooms/555').once('value'));
});

test('へやを つくる', async () => {
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  for (const code of ['012', '1234', '12', 'abc']) await assertFails(db('alice').ref('rooms/' + code).set(room('alice')));
  await assertFails(db('alice').ref('rooms/124').set(room('bob')));                       // host を 他人に
  await assertFails(db('alice').ref('rooms/125').set({...room('alice'), t: 12345}));     // 時刻を ごまかす
  await assertFails(db('alice').ref('rooms/126').set({...room('alice'), zzz: 1}));       // しらない 項目
  await assertFails(db('alice').ref('rooms/127').set({...room('alice'), guest: 'bob'})); // 最初から guest
  const {host, ...noHost} = room('alice');
  await assertFails(db('alice').ref('rooms/128').set(noHost));
  await assertFails(db('alice').ref('rooms/129').set({...room('alice'), p: {alice: {n: 'あいうえおかきくけこさ', on: true}}})); // なまえ 11文字
});

test('つかって いる へやは うばえない。30分 つかって いない へやは あたらしく つかえる', async () => {
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  await assertFails(db('bob').ref('rooms/123').set(room('bob')));
  await assertFails(db('alice').ref('rooms/123').set(room('alice')));
  await admin(d => d.ref('rooms/123/t').set(Date.now() - 31 * 60 * 1000));
  await assertSucceeds(db('bob').ref('rooms/123').set(room('bob')));
});

test('へやに はいる', async () => {
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  await assertFails(db('alice').ref('rooms/123').update({guest: 'alice', t: TS}));        // 自分の へやに guest として
  await assertFails(db('bob').ref('rooms/123').update({guest: 'carol', t: TS}));          // 他人を 入れる
  await assertSucceeds(db('bob').ref('rooms/123').update({guest: 'bob', 'p/bob': {n: 'あお', on: true}, t: TS}));
  await assertFails(db('carol').ref('rooms/123').update({guest: 'carol', 'p/carol': {n: 'き', on: true}, t: TS}));
  await assertFails(db('carol').ref('rooms/123/guest').set('carol'));
  await assertFails(db('bob').ref('rooms/123/guest').set('dave'));
  await assertFails(db('bob').ref('rooms/404').update({guest: 'bob', t: TS}));            // ない へや
});

test('古い へやには はいれない', async () => {
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  await admin(d => d.ref('rooms/123/t').set(Date.now() - 31 * 60 * 1000));
  await assertFails(db('bob').ref('rooms/123').update({guest: 'bob', 'p/bob': {n: 'あお', on: true}, t: TS}));
});

test('なまえ・つうしん中の しるしは 自分の ぶんだけ', async () => {
  await setupPair();
  await assertSucceeds(db('bob').ref('rooms/123/p/bob/on').set(false));
  await assertSucceeds(db('bob').ref('rooms/123/p/bob').update({on: true, x: true}));
  await assertFails(db('bob').ref('rooms/123/p/alice/on').set(false));
  await assertFails(db('carol').ref('rooms/123/p/carol').set({n: 'き', on: true}));
  await assertFails(db('bob').ref('rooms/123/p/bob/zzz').set(1));
  await assertFails(db('bob').ref('rooms/123/p/bob/x').set(false));
  await assertFails(db('carol').ref('rooms/123/t').set(TS));
  await assertSucceeds(db('bob').ref('rooms/123/t').set(TS));
});

test('チーム', async () => {
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  await assertFails(db('alice').ref('rooms/123/g/1/team/alice').set(team(5)));           // まだ あいてが いない
  await assertSucceeds(db('bob').ref('rooms/123').update({guest: 'bob', 'p/bob': {n: 'あお', on: true}, t: TS}));
  await assertFails(db('alice').ref('rooms/123/g/1/team/alice').set(team(6)));
  await assertFails(db('alice').ref('rooms/123/g/1/team/alice').set(team(4)));
  await assertFails(db('alice').ref('rooms/123/g/1/team/alice').set([...team(4), '12345']));
  await assertFails(db('alice').ref('rooms/123/g/2/team/alice').set(team(5)));           // ちがう ゲーム番号
  await assertFails(db('alice').ref('rooms/123/g/1/team/bob').set(team(5)));             // 他人の チーム
  await assertFails(db('carol').ref('rooms/123/g/1/team/carol').set(team(5)));
  await assertSucceeds(db('alice').ref('rooms/123/g/1/team/alice').set(team(5)));
  await assertSucceeds(db('alice').ref('rooms/123/g/1/team/alice').remove());            // えらびなおし
  await assertSucceeds(db('alice').ref('rooms/123/g/1/team/alice').set(team(5)));
  await assertSucceeds(db('bob').ref('rooms/123/g/1/team/bob').set(team(5)));
  await assertFails(db('alice').ref('rooms/123/g/1/team/alice').remove());               // そろったら かえられない
  await assertFails(db('bob').ref('rooms/123/g/1/team/bob').set(team(5).reverse()));
});

test('えらんだ しるし（コミット）', async () => {
  await setupPair();
  await assertSucceeds(db('alice').ref('rooms/123/g/1/team/alice').set(team(5)));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/c/alice').set(H('a')));            // チームが そろう前
  await assertSucceeds(db('bob').ref('rooms/123/g/1/team/bob').set(team(5)));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/c/alice').set('xyz'));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/c/alice').set(H('A')));            // 大文字は だめ
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/c/bob').set(H('a')));              // 他人の
  await assertFails(db('alice').ref('rooms/123/g/1/r/0/c/alice').set(H('a')));            // 0回戦は ない
  await assertFails(db('carol').ref('rooms/123/g/1/r/1/c/carol').set(H('a')));
  await assertSucceeds(db('alice').ref('rooms/123/g/1/r/1/c/alice').set(H('a')));
  await assertSucceeds(db('alice').ref('rooms/123/g/1/r/1/c/alice').set(H('b')));         // えらびなおし
  await assertSucceeds(db('alice').ref('rooms/123').update({'g/1/r/1/c/alice': H('c'), t: TS}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/alice').set({i: 0, k: K('0')})); // あいてが まだ
  await assertSucceeds(db('bob').ref('rooms/123/g/1/r/1/c/bob').set(H('d')));
  await assertSucceeds(db('bob').ref('rooms/123/g/1/r/1/s/bob').set({i: 4, k: K('1')}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/c/alice').set(H('e')));            // みせた あとは かえられない
});

test('番号を みせる（リビール）', async () => {
  await setupTeams();
  await assertSucceeds(db('alice').ref('rooms/123/g/1/r/1/c/alice').set(H('a')));
  await assertSucceeds(db('bob').ref('rooms/123/g/1/r/1/c/bob').set(H('b')));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/alice').set({i: 5, k: K('0')}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/alice').set({i: 1.5, k: K('0')}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/alice').set({i: 1, k: 'short'}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/alice').set({i: 1, k: K('0'), z: 1}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/bob').set({i: 1, k: K('0')}));
  await assertSucceeds(db('alice').ref('rooms/123').update({'g/1/r/1/s/alice': {i: 0, k: K('0')}, t: TS}));
  await assertFails(db('alice').ref('rooms/123/g/1/r/1/s/alice').set({i: 1, k: K('0')})); // 1回だけ
  await assertSucceeds(db('bob').ref('rooms/123/g/1/r/1/s/bob').set({i: 2, k: K('9')}));
  await assertFails(db('bob').ref('rooms/123/g/1/r/1/zzz').set(1));
});

test('もういちど（ゲーム番号を ふやす）と、おわった ゲームの かたづけ', async () => {
  await setupTeams();
  await assertFails(db('alice').ref('rooms/123/game').set(2));                            // まだ 2人とも おしていない
  await assertSucceeds(db('alice').ref('rooms/123/g/1/end/alice').set(true));
  await assertFails(db('alice').ref('rooms/123/g/1/end/bob').set(true));
  await assertFails(db('alice').ref('rooms/123/game').set(2));
  await assertSucceeds(db('bob').ref('rooms/123/g/1/end/bob').set(true));
  await assertFails(db('alice').ref('rooms/123/game').set(3));
  await assertFails(db('carol').ref('rooms/123/game').set(2));
  await assertSucceeds(db('alice').ref('rooms/123/game').set(2));
  await assertFails(db('bob').ref('rooms/123/game').set(2));                               // 2人目の +1 は むこう（3 には ならない）
  await assertFails(db('alice').ref('rooms/123/g/2').remove());                            // いまの ゲームは けせない
  await assertSucceeds(db('alice').ref('rooms/123/g/1').remove());
  await assertFails(db('carol').ref('rooms/123/g/1').remove());
  await assertSucceeds(db('alice').ref('rooms/123/g/2/team/alice').set(team(5)));
});

test('へやを けす：その へやの 2人だけ', async () => {
  await setupPair();
  await assertFails(db('carol').ref('rooms/123').remove());
  await assertSucceeds(db('bob').ref('rooms/123').remove());
  await assertSucceeds(db('alice').ref('rooms/123').set(room('alice')));
  await assertSucceeds(db('alice').ref('rooms/123').remove());
});

test('つうしんが きれたときの しるし（onDisconnect）は、けした へやを よみがえらせない', async () => {
  await setupPair();
  const bob = db('bob');
  await bob.ref('rooms/123/p/bob/on').onDisconnect().set(false);
  await assertSucceeds(db('alice').ref('rooms/123').remove());
  bob.goOffline();
  await new Promise(r => setTimeout(r, 800));
  let val = 'not read';
  await admin(async d => { val = (await d.ref('rooms/123').once('value')).val(); });
  if (val !== null) throw new Error('へやが よみがえった: ' + JSON.stringify(val));
});
