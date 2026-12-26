// 画面の テスト（本物の ブラウザで 2台の スマホを まねて あそぶ）。
// Firebase エミュレーターの 上で うごかす：  cd tools && npm run test:e2e
//   node tools/test/e2e.mjs [cpu|online|scan|layout|cars|easy|all]   （エミュレーターが いるのは online）
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {serve} from './serve.mjs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const {chromium} = pw;
// CHROMIUM_PATH：playwright の ものでは なく、手元の Chromium を つかう とき
const LAUNCH = process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {};

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const OUT = path.join(ROOT, 'tools', 'test-results');
fs.mkdirSync(OUT, {recursive: true});
const SDK_DIR = [path.join(ROOT, 'tools', 'node_modules', 'firebase'), '/home/user/devtools/node_modules/firebase'].find(d => fs.existsSync(d));
const PORT = +(process.env.PORT || 8080);   // どうじに いくつか うごかす ときは かえる
const BASE = `http://127.0.0.1:${PORT}/`;
const SE = {width: 375, height: 553};   // iPhone SE（第3世代）の Safari で 見える はんい
const only = process.argv[2] || 'all';
const log = (...a) => console.log('•', ...a);

// 正しい JAN を つくる
function jan(body12) { let s = 0; [...body12].reverse().forEach((v, i) => s += v * (i % 2 ? 1 : 3)); return body12 + (10 - s % 10) % 10; }
const COLLECTION_A = ['490000000001', '490000000002', '490000000003', '490000000004', '490000000005', '490000000006', '490000000007'].map(jan);
const COLLECTION_B = ['450000000011', '450000000012', '450000000013', '450000000014', '450000000015', '450000000016'].map(jan);

async function newPhone(browser, {collection = [], name = '', size = SE, extra = {}} = {}) {
  const ctx = await browser.newContext({viewport: size, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'ja-JP', ...extra});
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route(/www\.gstatic\.com\/firebasejs\/13\.4\.0\/(.+\.js)$/, r => {
    const f = path.join(SDK_DIR, new URL(r.request().url()).pathname.split('/').pop());
    r.fulfill({path: f, contentType: 'text/javascript'});
  });
  await ctx.addInitScript(([col, nm]) => {
    if (!localStorage.getItem('densha-seeded')) {
      localStorage.setItem('densha-collect-v1', JSON.stringify(col.map((j, i) => ({jan: j, at: i}))));
      if (nm) localStorage.setItem('densha-name', nm);
      localStorage.setItem('densha-seeded', '1');
    }
  }, [collection, name]);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_ABORTED|fonts/.test(m.text())) page.errors.push(m.text()); });
  return page;
}

// タイトルの「はじめる」と、「でんしゃを あつめよう！」を とじる
async function closeIntro(page) {
  // ひらいた ときは タイトル画面 →「はじめる」
  if (await page.$('#vTitle:not(.hide)')) await page.click('[data-act=titleStart]');
  await page.waitForSelector('#dlgLayer:not(.hide) .howto2', {timeout: 5000});
  assert.match(await page.textContent('#dlg h2'), /あつめよう/);
  await page.click('#dlg button:has-text("わかった")');
}

// 「たたかう」を おすと、さきに あそびかたが 出る。「わかった！」で メニューへ
async function openMenu(page) {
  await page.click('#tabs [data-tab=menu]');
  await page.waitForSelector('#dlgLayer:not(.hide) .howto2');
  await page.click('#dlg button:has-text("わかった")');
  await page.waitForSelector('#vMenu:not(.hide)');
}

const state = page => page.evaluate(() => { const d = window.__densha; return {view: d.app.view, status: d.app.rs && d.app.rs.status, phase: d.B.phase, shown: d.B.shown, game: d.app.rs && d.app.rs.game}; });

// たいせん画面が 1画面に おさまって いるか
async function checkFit(page, label) {
  const r = await page.evaluate(() => {
    const mine = document.getElementById('bMine').getBoundingClientRect();
    const cards = [...document.querySelectorAll('#bMine .card')].map(c => c.getBoundingClientRect());
    const opp = [...document.querySelectorAll('#bOpp .oc')].map(c => c.getBoundingClientRect());
    const over = el => el.scrollWidth > el.clientWidth + 1;
    return {
      vh: innerHeight, vw: innerWidth, mineBottom: mine.bottom,
      minCardH: Math.min(...cards.map(c => c.height)), minCardW: Math.min(...cards.map(c => c.width)),
      oppBottom: Math.max(...opp.map(c => c.bottom)), docScroll: document.scrollingElement.scrollHeight,
      hOverflow: [...document.querySelectorAll('#vBattle *')].some(el => el.getBoundingClientRect().right > innerWidth + 1),
      topOverflow: over(document.getElementById('bTop')),
    };
  });
  log(`${label}: 画面 ${r.vw}x${r.vh}, じぶんの でんしゃの 下はし ${r.mineBottom.toFixed(0)}px, いちばん ちいさい カード ${r.minCardW.toFixed(0)}x${r.minCardH.toFixed(0)}px`);
  assert.ok(r.mineBottom <= r.vh + 0.5, `${label}: はみだし ${r.mineBottom} > ${r.vh}`);
  assert.ok(r.minCardH >= 60, `${label}: カードが ひくすぎる ${r.minCardH}`);
  assert.ok(!r.hOverflow, `${label}: よこに はみだし`);
  return r;
}

// たいせんを さいごまで（どちらも うごける でんしゃから でたらめに えらぶ）
async function playToEnd(pages, {onRound} = {}) {
  let rounds = 0;
  for (;;) {
    // どの スマホも「えらべる」か「おわり」に なるまで まつ
    await Promise.all(pages.map(p => p.waitForFunction(() => {
      const d = window.__densha;
      return d.B.phase === 'over' || (d.B.phase === 'choose' && document.querySelector('#bMine button.card:not([disabled])'));
    }, null, {timeout: 30000})));
    const st = await Promise.all(pages.map(state));
    if (st.every(s => s.phase === 'over')) return rounds;
    assert.ok(st.every(s => s.phase === 'choose'), 'ずれ: ' + JSON.stringify(st));
    const shown = st[0].shown;
    for (const p of pages) {
      const cards = await p.$$('#bMine button.card:not([disabled])');
      await cards[Math.floor(Math.random() * cards.length)].click();
    }
    rounds++;
    if (onRound) await onRound(rounds);
    await Promise.all(pages.map(p => p.waitForFunction(n => { const d = window.__densha; return d.B.shown > n || d.B.phase === 'over'; }, shown, {timeout: 30000})));
  }
}

// しょうぶの ようすを うつす（みせあいが はじまって 少し たってから）
// 2人とも えらぶと、がめん いっぱいの えんしゅつ：じゃーん → ぽん！ → とっしん
async function shotReveal(page, name) {
  await page.waitForFunction(() => ['reveal', 'over'].includes(window.__densha.B.phase), null, {timeout: 15000});
  assert.ok(await page.$eval('#bArena', e => !e.classList.contains('hide')), 'えんしゅつが でない');
  assert.match(await page.textContent('#aCall'), /じゃーん|けーん/);
  await page.screenshot({path: path.join(OUT, name.replace('.png', '-1jan.png'))});
  await page.waitForFunction(() => /ぽん|かち|まけ|あいこ/.test(document.getElementById('aCall').textContent), null, {timeout: 5000});
  await page.screenshot({path: path.join(OUT, name.replace('.png', '-2pon.png'))});
  await page.waitForFunction(() => /かち|まけ|あいこ/.test(document.getElementById('aCall').textContent), null, {timeout: 5000});
  await page.waitForTimeout(800);
  await page.screenshot({path: path.join(OUT, name)});
}

async function readHP(page) {
  return page.evaluate(() => ({
    mine: [...document.querySelectorAll('#bMine .card .n')].map(e => e.textContent.split('/')[0]),
    opp: [...document.querySelectorAll('#bOpp .oc .v')].map(e => e.textContent),
    result: document.querySelector('#dlg .result') && document.querySelector('#dlg .result').textContent,
  }));
}

// ───── 1. コンピューターと れんしゅう ─────
async function testCpu(browser) {
  log('れんしゅう（コンピューター）');
  const page = await newPhone(browser, {collection: COLLECTION_A.slice(0, 3)});
  await page.goto(BASE + '?test');
  // タイトル画面：あそびかた・せってい・はじめる
  await page.waitForSelector('#vTitle:not(.hide) .tBtn.start');
  await page.click('[data-act=titleHowto]');
  assert.equal(await page.$$eval('#dlg .howto2 li', e => e.length), 9); // あつめる2・たたかう4・くるま3
  await page.click('#dlg button:has-text("わかった")');
  await page.click('[data-act=titleSettings]');
  await page.click('[data-act=setBgmToggle]');
  assert.equal((await page.evaluate(() => window.__densha.bgmState())).on, false);
  await page.click('[data-act=setBgmToggle]');
  assert.equal((await page.evaluate(() => window.__densha.bgmState())).on, true);
  await page.click('#dlg button:has-text("とじる")');
  await closeIntro(page);
  // ヘッダーの タイトルを おすと タイトル画面に もどる
  await page.click('[data-act=toTitle]');
  await page.waitForSelector('#vTitle:not(.hide)');
  await closeIntro(page);
  await openMenu(page);
  // 「あつめる」に もどると、また せつめいが でる
  await page.click('#tabs [data-tab=collect]');
  await closeIntro(page);
  await page.waitForSelector('#vCollect:not(.hide)');
  // 「つぎから ださない」に すると、もう でない
  await page.click('#tabs [data-tab=menu]');
  await page.waitForSelector('#dlgLayer:not(.hide) .howto2');
  await page.check('#dlg [data-skip=battle]');
  await page.click('#dlg button:has-text("わかった")');
  await page.click('#tabs [data-tab=collect]');
  await closeIntro(page);
  await page.click('#tabs [data-tab=menu]');
  await page.waitForSelector('#vMenu:not(.hide)');
  assert.ok(await page.$eval('#dlgLayer', e => e.classList.contains('hide')), 'ださない はずの せつめいが でた');
  await page.click('[data-act=cpu]');
  await page.waitForSelector('#vTeam:not(.hide)');
  // 3だい しか ないので おためし 2だいが はいり、5だい えらばれて いる
  assert.equal(await page.textContent('#tCount'), '5/5');
  assert.equal(await page.$$eval('#tList .tag.try', e => e.length), 2);
  await page.screenshot({path: path.join(OUT, 'cpu-team.png')});
  await page.click('#setTeamBtn');
  await page.waitForSelector('#vBattle:not(.hide)');
  await page.waitForTimeout(400);
  await page.screenshot({path: path.join(OUT, 'cpu-intro.png')});
  // BGM：さいしょの タップの あとで ながれ、たいせんでは たいせん用の 曲に かわる。🎵 で とめられる
  await page.waitForFunction(() => window.__densha.bgmState().cur === 'battle', null, {timeout: 10000});
  await page.click('#bTop .bgmBtn');
  assert.equal((await page.evaluate(() => window.__densha.bgmState())).playing, false);
  await page.click('#bTop .bgmBtn');
  await page.waitForFunction(() => window.__densha.bgmState().playing, null, {timeout: 10000});
  // こうかおんを ぜんぶ ならしても エラーが でない
  await page.evaluate(() => Object.values(window.__densha.SE).forEach(f => f()));
  log('  BGM と こうかおん OK');
  let shot = false;
  const rounds = await playToEnd([page], {onRound: async n => {
    if (n === 1 && !shot) { shot = true; await shotReveal(page, 'cpu-reveal.png'); }
  }});
  await page.waitForSelector('#dlgLayer:not(.hide) .result');
  await page.waitForTimeout(900);
  await page.screenshot({path: path.join(OUT, 'cpu-over.png')});
  const hp = await readHP(page);
  log(`  ${rounds}かいで おわり：${hp.result}`);
  assert.ok(/かち|まけ|ひきわけ/.test(hp.result));
  // もういちど → でんしゃ えらびに もどり、前の チームが えらばれて いる
  await page.click('#dlg button:has-text("もういちど")');
  await page.waitForSelector('#vTeam:not(.hide)');
  assert.equal(await page.textContent('#tCount'), '5/5');
  await page.click('[data-act=leaveAsk]');
  await page.click('#dlg button:has-text("でる")');
  await page.waitForSelector('#vMenu:not(.hide)');
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

// ───── 2. スマホ2台で たいせん（エミュレーター） ─────
async function testOnline(browser) {
  log('スマホ2台で たいせん（Firebase エミュレーター）');
  const A = await newPhone(browser, {collection: COLLECTION_A, name: 'たろう'});
  const Bp = await newPhone(browser, {collection: COLLECTION_B, name: 'はなこ'});
  await A.goto(BASE + '?emu=1'); await closeIntro(A);
  await Bp.goto(BASE + '?emu=1'); await closeIntro(Bp);
  // A：へやを つくる
  await openMenu(A);
  await A.click('[data-act=create]');
  await A.waitForSelector('#vHost:not(.hide) #hostCode span', {timeout: 20000});
  const code = (await A.textContent('#hostCode')).trim();
  assert.match(code, /^[1-9]\d\d$/);
  log('  へやの ばんごう', code);
  await A.screenshot({path: path.join(OUT, 'online-host.png')});
  // B：まちがった ばんごう → ない
  await openMenu(Bp);
  await Bp.click('[data-act=joinStart]');
  const wrong = code === '999' ? '998' : '999';
  for (const d of wrong) await Bp.click(`#pad [data-k="${d}"]`);
  await Bp.click('#joinGo');
  await Bp.waitForFunction(() => /ない/.test(document.getElementById('jMsg').textContent), null, {timeout: 15000});
  for (let i = 0; i < 3; i++) await Bp.click('#pad [data-k=del]');
  for (const d of code) await Bp.click(`#pad [data-k="${d}"]`);
  await Bp.screenshot({path: path.join(OUT, 'online-join.png')});
  await Bp.click('#joinGo');
  await Promise.all([A, Bp].map(p => p.waitForSelector('#vTeam:not(.hide)', {timeout: 15000})));
  assert.match(await A.textContent('#teamBar'), /はなこ/);
  assert.match(await Bp.textContent('#teamBar'), /たろう/);
  // 3人目は はいれない
  const C = await newPhone(browser, {collection: []});
  await C.goto(BASE + '?emu=1'); await closeIntro(C);
  await openMenu(C);
  await C.click('[data-act=joinStart]');
  for (const d of code) await C.click(`#pad [data-k="${d}"]`);
  await C.click('#joinGo');
  await C.waitForFunction(() => /いっぱい/.test(document.getElementById('jMsg').textContent), null, {timeout: 15000});
  await C.context().close();
  // でんしゃ えらび：A は 7だい から 5だい、B は おまかせ
  const nCards = await A.$$eval('#tList .tc', e => e.length);
  assert.equal(nCards, 7);
  let picked = 0;
  for (let k = 1; k <= nCards && picked < 5; k++) {
    await A.click(`#tList .tc:nth-child(${k})`);
    picked = Number((await A.textContent('#tCount')).split('/')[0]);
  }
  assert.equal(picked, 5);
  await Bp.click('[data-act=autoTeam]');
  await A.screenshot({path: path.join(OUT, 'online-team.png')});
  await Bp.click('#setTeamBtn');
  await Bp.waitForSelector('#teamWait:not(.hide)');
  // A の 画面に とどくまで まつ（B の 画面の ほうが さきに かわる ことが ある）
  await A.waitForFunction(() => /じゅんび OK/.test(document.getElementById('teamBar').textContent), null, {timeout: 10000});
  // B が えらびなおして、また けってい
  await Bp.click('#unsetBtn');
  await Bp.waitForSelector('#teamPick:not(.hide)');
  await Bp.click('#setTeamBtn');
  await A.click('#setTeamBtn');
  await Promise.all([A, Bp].map(p => p.waitForSelector('#vBattle:not(.hide)', {timeout: 15000})));
  // 1回目：A だけ えらぶ → B の 画面には「えらんだよ」だけ、どれかは わからない
  await Promise.all([A, Bp].map(p => p.waitForFunction(() => window.__densha.B.phase === 'choose', null, {timeout: 10000})));
  await checkFit(A, 'たいせん画面（iPhone SE）');
  await A.click('#mc0');
  await Bp.waitForFunction(() => /えらんだよ/.test(document.getElementById('bInfo').textContent), null, {timeout: 10000});
  // B の 手もとに とどいて いる データを ぜんぶ しらべる
  const leak = await Bp.evaluate(() => {
    const {app} = window.__densha;
    const raw = app.room.raw, g = raw.g[raw.game], r1 = (g.r || {})[1] || {};
    return {
      cur: Object.keys(app.rs.cur).sort(),
      reveals: Object.keys(r1.s || {}).length,
      commits: Object.values(r1.c || {}),
      marked: document.querySelectorAll('#bOpp .sel, #bOpp .pick').length,
    };
  });
  assert.deepEqual(leak.cur, ['lost', 'myCommitted', 'myPick', 'oppCommitted', 'round']);
  assert.equal(leak.reveals, 0, 'まだ だれも ばんごうを みせて いない はず');
  assert.ok(leak.commits.length === 1 && /^[0-9a-f]{64}$/.test(leak.commits[0]), 'とどくのは ハッシュだけの はず');
  assert.equal(leak.marked, 0, 'あいての えらびが 画面に でている');
  log('  あいての えらびは かくれている（ハッシュだけ とどく）');
  await A.screenshot({path: path.join(OUT, 'online-picked.png')});
  await Bp.screenshot({path: path.join(OUT, 'online-opp-picked.png')});
  // A は えらびなおせる
  await A.click('#mc1');
  await A.waitForFunction(() => document.getElementById('mc1').classList.contains('sel'));

  // とちゅうで B が よみこみなおしても もどれる
  let reloaded = false;
  const rounds = await playToEnd([A, Bp], {onRound: async n => {
    if (n === 2 && !reloaded) {
      reloaded = true;
      await shotReveal(A, 'online-reveal.png');
    }
    if (n === 3 && reloaded === true) {
      reloaded = 'done';
      await Bp.waitForFunction(() => window.__densha.B.phase !== 'choose', null, {timeout: 15000});
      await Bp.reload();
      await Bp.waitForSelector('#vBattle:not(.hide)', {timeout: 20000});
      log('  よみこみなおし → たいせんに もどれた');
    }
  }});
  await Promise.all([A, Bp].map(p => p.waitForSelector('#dlgLayer:not(.hide) .result', {timeout: 15000})));
  const [ha, hb] = await Promise.all([readHP(A), readHP(Bp)]);
  log(`  ${rounds}かいで おわり：A「${ha.result}」 B「${hb.result}」`);
  assert.deepEqual(ha.mine, hb.opp, 'A の でんしゃの のこりが 2台で ちがう');
  assert.deepEqual(ha.opp, hb.mine, 'B の でんしゃの のこりが 2台で ちがう');
  const pair = ha.result + '/' + hb.result;
  assert.ok(['🏆 かち！/まけ…', 'まけ…/🏆 かち！', 'ひきわけ！/ひきわけ！'].includes(pair), pair);
  await A.waitForTimeout(900);
  await A.screenshot({path: path.join(OUT, 'online-over.png')});

  // もういちど（2人とも）→ でんしゃ えらびに もどる → また たいせん
  await A.click('#dlg button:has-text("もういちど")');
  await A.waitForFunction(() => /まってる/.test(document.getElementById('dlg').textContent));
  await Bp.waitForFunction(() => /もういちど/.test(document.getElementById('dlg').textContent));
  await Bp.click('#dlg button:has-text("もういちど")');
  await Promise.all([A, Bp].map(p => p.waitForSelector('#vTeam:not(.hide)', {timeout: 15000})));
  assert.equal(await A.textContent('#tCount'), '5/5');
  const g = await state(A);
  assert.equal(g.game, 2);
  await A.click('#setTeamBtn'); await Bp.click('#setTeamBtn');
  await Promise.all([A, Bp].map(p => p.waitForSelector('#vBattle:not(.hide)', {timeout: 15000})));
  // A が やめる → B に しらせが でる
  await A.waitForFunction(() => window.__densha.B.phase === 'choose', null, {timeout: 10000});
  await A.click('[data-act=quitAsk]');
  await A.click('#dlg button.red');
  await A.waitForSelector('#vMenu:not(.hide)');
  await Bp.waitForFunction(() => /でたよ/.test(document.getElementById('dlg').textContent), null, {timeout: 15000});
  await Bp.click('#dlg button');
  await Bp.waitForSelector('#vMenu:not(.hide)');
  // へやは けされて いる（2人とも でた）
  await A.waitForTimeout(500);
  const left = await A.evaluate(async c => {
    const D = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js');
    const {getApp} = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js');
    try { return (await D.get(D.ref(D.getDatabase(getApp()), 'rooms/' + c))).val(); } catch (e) { return 'err ' + e.message; }
  }, code);
  assert.equal(left, null, 'へやが のこって いる: ' + JSON.stringify(left));
  assert.deepEqual(A.errors, []); assert.deepEqual(Bp.errors, []);
  await A.context().close(); await Bp.context().close();
}

// ───── 3. バーコードを よむ（しゃしん・カメラ） ─────
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function eanBits(code) {
  const d = [...code].map(Number);
  let b = '101';
  for (let i = 1; i <= 6; i++) b += (PARITY[d[0]][i - 1] === 'L' ? EAN_L : EAN_G)[d[i]];
  b += '01010';
  for (let i = 7; i <= 12; i++) b += EAN_R[d[i]];
  return b + '101';
}
// しょうひんの はこに バーコードが ついた ような 画像（PNG）を ブラウザで かく
async function barcodePNG(page, code, {w = 1280, h = 720, mod = 4, angle = 0, blur = 0} = {}) {
  const bits = eanBits(code);
  const data = await page.evaluate(({bits, code, w, h, mod, angle, blur}) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#c8a46a'; g.fillRect(0, 0, w, h);               // だんボール色
    g.fillStyle = '#fff'; g.fillRect(w * .1, h * .1, w * .8, h * .8); // ラベル
    g.fillStyle = '#333'; g.font = 'bold 40px sans-serif'; g.fillText('おいしい おかし', w * .14, h * .2);
    g.save(); g.translate(w / 2, h * .55); g.rotate(angle * Math.PI / 180);
    if (blur) g.filter = `blur(${blur}px)`;
    const bw = bits.length * mod, bh = mod * 40;
    g.fillStyle = '#fff'; g.fillRect(-bw / 2 - 12 * mod, -bh / 2 - 6 * mod, bw + 24 * mod, bh + 18 * mod);
    g.fillStyle = '#000';
    [...bits].forEach((b, i) => { if (b === '1') g.fillRect(-bw / 2 + i * mod, -bh / 2, mod, bh); });
    g.font = `${mod * 6}px monospace`; g.textAlign = 'center'; g.fillText(code, 0, bh / 2 + mod * 8);
    g.restore();
    return c.toDataURL('image/png');
  }, {bits, code, w, h, mod, angle, blur});
  return Buffer.from(data.split(',')[1], 'base64');
}

async function testScan(browser) {
  log('バーコードを よむ');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'densha-'));
  const page = await newPhone(browser, {collection: []});
  await page.goto(BASE + '?test'); await closeIntro(page);
  // しゃしんから（少し かたむいて、ぼやけた もの も）
  const cases = [['4901234567894', {}], ['4549660000003', {angle: 8, blur: 1.2}], ['4512345678906', {mod: 3, angle: -6}]];
  for (const [code, opt] of cases) {
    const f = path.join(tmp, code + '.png');
    fs.writeFileSync(f, await barcodePNG(page, jan(code.slice(0, 12)), opt));
    await page.setInputFiles('#photoIn', f);
    await page.waitForSelector('#getLayer:not(.hide)', {timeout: 20000});
    const nm = await page.textContent('#getBox .nm');
    log(`  しゃしん ${jan(code.slice(0, 12))} ${JSON.stringify(opt)} → ${nm}`);
    if (code === cases[0][0]) await page.screenshot({path: path.join(OUT, 'scan-get.png')});
    await page.click('#getBox button');
  }
  // 同じ ものは 2かい とれない
  await page.setInputFiles('#photoIn', path.join(tmp, cases[0][0] + '.png'));
  await page.waitForFunction(() => /もって いる/.test(document.getElementById('cMsg').textContent), null, {timeout: 20000});
  assert.equal(await page.$$eval('#cList .tc', e => e.length), 3);
  await page.context().close();

  // カメラ（ニセの カメラに バーコードの 動画を ながす）
  const code = jan('491234567890');
  const helper = await newPhone(browser);
  await helper.goto(BASE + '?test'); await closeIntro(helper);
  const png = path.join(tmp, 'cam.png');
  fs.writeFileSync(png, await barcodePNG(helper, code, {w: 1280, h: 720, mod: 5, angle: 3}));
  await helper.context().close();
  const y4m = path.join(tmp, 'cam.y4m');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', png, '-t', '2', '-r', '10', '-pix_fmt', 'yuv420p', y4m]);
  const camBrowser = await chromium.launch({...LAUNCH, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`]});
  const cam = await newPhone(camBrowser, {extra: {permissions: ['camera']}});
  await cam.goto(BASE + '?test'); await closeIntro(cam);
  await cam.click('[data-act=scan]');
  await cam.waitForTimeout(1500);
  await cam.screenshot({path: path.join(OUT, 'scan-camera.png')});
  await cam.waitForSelector('#getLayer:not(.hide)', {timeout: 20000});
  const camVideo = await cam.evaluate(() => !!document.getElementById('video').srcObject);
  assert.equal(camVideo, false, 'カメラが とまって いない');
  log(`  カメラ ${code} → ${await cam.textContent('#getBox .nm')}`);
  assert.deepEqual(cam.errors, []);
  await camBrowser.close();
}

// ───── 5. くるまの とくしゅこうか（コンピューターの チームと えらびを きめて うつす） ─────
async function testCars(browser) {
  log('くるまの とくしゅこうか');
  const {makeTrain} = await import('../../js/trains.js');
  // pred に あう JAN を さがす（毎回 同じ ものが みつかる）
  let seq = 0;
  const used = new Set();
  const findJ = pred => { for (;;) { const j = jan('4' + String(1e10 + seq++).slice(1) + '0'); if (!used.has(j) && pred(makeTrain(j))) { used.add(j); return j; } } };
  const plain = pred => findJ(t => !t.car && !t.shin && pred(t));
  const filler = n => Array.from({length: n}, () => plain(t => t.speed >= 100));
  const scenes = [
    // パトカー（グー）が パーの さくらトラムに まける → のこる → トラムは つぎ おやすみ
    {name: 'police', me: [findJ(t => t.ab === 'police' && t.hand === 0), ...filler(4)], opp: [plain(t => t.hand === 2 && t.speed === 40), ...filler(4)], pick: [0, 0], fx: /つかまえた/, after: async page => {
      assert.ok(await page.$eval('#oc0', e => e.classList.contains('jailed')), 'おやすみ に なって いない');
    }},
    // きゅうきゅうしゃ：あいこで へった なかまを なおす
    {name: 'heal', me: [findJ(t => t.ab === 'heal'), plain(t => t.hand === 0 && t.speed === 130), ...filler(3)], opp: [plain(t => t.hand === 0 && t.speed === 110), ...filler(4)], pick: [1, 0], fx: /なおした/, after: async page => {
      assert.equal(await page.textContent('#mc1 .n'), '120/130');
    }},
    // シエンタ・フィット：まけても 1かいめは ふせぐ
    {name: 'guard', me: [findJ(t => t.ab === 'guard' && t.hand === 0), ...filler(4)], opp: [plain(t => t.hand === 2 && t.speed === 40), ...filler(4)], pick: [0, 0], fx: /ふせいだ/, after: async page => {
      assert.equal(await page.textContent('#mc0 .n'), '100/100');
    }},
  ];
  // よこむきでも はみださない
  scenes.push({...scenes[0], name: 'police-landscape', size: {width: 667, height: 375}});
  for (const sc of scenes) {
    const page = await newPhone(browser, {collection: sc.me.slice().reverse(), size: sc.size || SE}); // えらぶ がめんは あたらしい じゅん
    await page.goto(BASE + '?test'); await closeIntro(page);
    await openMenu(page);
    await page.click('[data-act=cpu]');
    await page.waitForSelector('#vTeam:not(.hide)');
    await page.click('#setTeamBtn');
    await page.waitForSelector('#vBattle:not(.hide)');
    // コンピューターの チームを きめて、かってに えらばない ように する
    await page.evaluate(opp => { const r = window.__densha.app.room; r.ready = () => {}; r.oppTeam = opp; r.emit(); }, sc.opp);
    await page.waitForFunction(() => window.__densha.B.phase === 'choose', null, {timeout: 10000});
    await page.evaluate(i => { window.__densha.app.room.cpuChoice = i; }, sc.pick[1]);
    await page.click(`#mc${sc.pick[0]}`);
    try {
      await page.waitForFunction(re => [...document.querySelectorAll('#aFx .fx')].some(e => new RegExp(re).test(e.textContent)), sc.fx.source, {timeout: 10000});
    } catch (e) {
      console.log(await page.evaluate(() => { const d = window.__densha; return JSON.stringify({phase: d.B.phase, rounds: d.app.rs.rounds, fx: document.getElementById('aFx') && document.getElementById('aFx').textContent, room: d.app.room.oppTeam}); }), page.errors);
      throw e;
    }
    await page.waitForTimeout(400);
    await page.screenshot({path: path.join(OUT, `car-${sc.name}.png`)});
    const box = await page.$eval('#bArena .aBox', e => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, vh: innerHeight}; });
    assert.ok(box.top >= 0 && box.bottom <= box.vh + 0.5, `${sc.name}: えんしゅつが はみだし ${JSON.stringify(box)}`);
    await page.waitForFunction(() => window.__densha.B.phase === 'choose', null, {timeout: 15000});
    await sc.after(page);
    await page.screenshot({path: path.join(OUT, `car-${sc.name}-board.png`)});
    assert.deepEqual(page.errors, []);
    log(`  ${sc.name} OK`);
    await page.context().close();
  }
}

// ───── 6. かんたんモード ─────
const EASY_OWN = ['densha-easy-team', 'densha-easy-best'];
async function openEasy(browser, opt = {}) {
  const page = await newPhone(browser, {collection: COLLECTION_A, ...opt});
  await page.goto(BASE + '?test');
  await page.waitForSelector('#vTitle:not(.hide)');
  return page;
}
// 画面の ものが ぜんぶ 画面の 中に あるか・字が きれて いないか・おせる 大きさか
async function checkEasyFit(page, label, sel) {
  const bad = await page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || e.closest('svg')).flatMap(e => {
    const r = e.getBoundingClientRect();
    if (r.width === 0) return [];
    const out = [];
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push('はみだし');
    if (e.matches('button, label') && (r.height < 38 || r.width < 38)) out.push('ちいさい');
    if (e.matches('button, label, .ezNm, h2') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) out.push('もじ きれ');
    return out.map(o => `${o}: ${e.id || e.className} ${JSON.stringify(r)}`);
  }), sel);
  assert.deepEqual(bad, [], label);
}
const waitPhase = (page, ph) => page.waitForFunction(ph => window.__densha.easy.phase === ph && document.getElementById('ezShield').classList.contains('hide'), ph, {timeout: 40000, polling: 50});
// どんじゃんけん：手の ボタンを ほんとうに タップする
async function tapHand(page, side, i) {
  const b = await page.$eval(`#ezPad${side} [data-i="${i}"]`, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.touchscreen.tap(...b);
}
const canTap = (page, side) => page.waitForFunction(s => document.getElementById('ezPad' + s).classList.contains('on'), side, {timeout: 10000, polling: 30});
const fillCars = async p => {
  await p.click('[data-act=ezFill]');
  await p.waitForFunction(() => { const e = window.__densha.easy; return e.jans.length === 3 && !e.filling; }, null, {timeout: 10000});
  await p.waitForTimeout(700);
};

async function testEasy(browser) {
  log('かんたんモード');
  const keep = p => p.evaluate(own => JSON.stringify(Object.entries(localStorage).filter(([k]) => !own.includes(k)).sort()), EASY_OWN);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'densha-easy-'));
  const solo = async () => {
    const page = await openEasy(browser);
    const before = await keep(page);
    await page.click('[data-act=ezEnter]');
    // しゃしんで 1だい。同じ ものは ふえない
    const f = path.join(tmp, 'a.png');
    fs.writeFileSync(f, await barcodePNG(page, jan('490123456789')));
    await page.setInputFiles('#ezPhoto', f);
    await page.waitForSelector('#getLayer:not(.hide)', {timeout: 20000});
    await page.waitForTimeout(1100);
    await page.screenshot({path: path.join(OUT, 'easy-get.png')});
    await page.click('[data-act=ezGetClose]');
    await page.setInputFiles('#ezPhoto', f);
    await page.waitForFunction(() => /もう いる/.test(document.getElementById('ezMsg').textContent), null, {timeout: 20000});
    await checkEasyFit(page, 'メッセージあり', '#ezCollect *');
    assert.equal(await page.evaluate(() => window.__densha.easy.jans.length), 1);
    await fillCars(page);
    await page.screenshot({path: path.join(OUT, 'easy-ready.png')});
    assert.equal(await page.$('[data-act=ezSolo]'), null, 'おしくらべは なくした');
    await page.click('[data-act=ezHome]');
    await page.waitForSelector('#vTitle:not(.hide)');
    assert.equal(await keep(page), before, '今までの ほぞんデータが かわった');
    // よみこみなおしても 3だい のこる。あつめなおせる。今までの モードも そのまま
    await page.reload();
    await page.click('[data-act=ezEnter]');
    await page.waitForSelector('#ezPlay:not(.hide)');
    await page.click('[data-act=ezReset]');
    await page.waitForSelector('#ezScan:not(.hide)');
    assert.equal(await page.$$eval('.ezSlot.empty', e => e.length), 3);
    await page.click('[data-act=ezHome]');
    await closeIntro(page);
    assert.equal(await page.$$eval('#cList .tc', e => e.length), COLLECTION_A.length);
    assert.deepEqual(page.errors, []);
    await page.context().close();
    log('  ひとり OK');
  };
  const duo = async () => {
    const page = await openEasy(browser);
    await page.click('[data-act=ezEnter]');
    await fillCars(page);
    await page.click('[data-act=ezDuo]');
    await page.waitForTimeout(400);
    await page.screenshot({path: path.join(OUT, 'easy-duel-start.png')});
    await page.click('[data-act=ezDuelGo]');
    const D = () => page.evaluate(() => { const d = window.__densha.easy.duel; return {n: d.shots.map(s => s.length), cars: d.cars, winner: d.winner}; });
    await canTap(page, 0); await canTap(page, 1);
    // ふたりが 同時に おしても、りょうほう でる。つづけては でない
    await Promise.all([tapHand(page, 0, 0), tapHand(page, 1, 1)]);
    await tapHand(page, 0, 0);
    assert.deepEqual((await D()).n, [1, 1]);
    await canTap(page, 0); await canTap(page, 1);
    await tapHand(page, 0, 2); await tapHand(page, 1, 0);
    await page.waitForTimeout(250);
    await page.screenshot({path: path.join(OUT, 'easy-duel.png')});
    await page.waitForFunction(() => window.__densha.easy.duel.clash > 0, null, {timeout: 10000, polling: 20});
    await page.waitForTimeout(150);
    await page.screenshot({path: path.join(OUT, 'easy-duel-clash.png')});
    // グーが チョキに かって、チョキだけ きえる
    await page.waitForFunction(() => window.__densha.easy.duel.shots[1].length === 1, null, {timeout: 5000, polling: 20});
    assert.equal((await D()).n[0], 2);
    // あかだけが だしつづけると、あおの くるまが 3だいとも まける
    for (let shot = 0; (await D()).winner === null;) {
      if (await page.$eval('#ezPad0', e => e.classList.contains('on'))) await tapHand(page, 0, 1);
      if (!shot && (await D()).cars[1] === 2) { shot = 1; await page.waitForTimeout(350); await page.screenshot({path: path.join(OUT, 'easy-duel-hit.png')}); }
      await page.waitForTimeout(80);
    }
    assert.equal((await D()).winner, 0);
    await page.waitForTimeout(1500);
    await page.screenshot({path: path.join(OUT, 'easy-duel-finale.png')});
    await waitPhase(page, 'over');
    await page.screenshot({path: path.join(OUT, 'easy-duel-end.png')});
    assert.match(await page.textContent('#ezDuelMenu'), /あかの かち/);
    await page.click('#ezDuelMenu [data-act=ezDuelGo]');
    await canTap(page, 1);
    assert.deepEqual((await D()).cars, [3, 3]);
    // とちゅうで よこに しても つづけられる。やめたら とまる
    await page.setViewportSize({width: 667, height: 375});
    await tapHand(page, 1, 2);
    assert.deepEqual((await D()).n, [0, 1]);
    // ひっさつわざ：3かい かつまでは おしても でない。でると あいての 手が ぜんぶ きえる
    const sp = async side => page.touchscreen.tap(...await page.$eval(`#ezSp${side}`, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    await sp(0);
    assert.deepEqual((await D()).n, [0, 1]);
    await page.evaluate(() => { const d = window.__densha.easy.duel; d.power[0] = 3; d.shots[1] = [{hand: 0, x: .4}, {hand: 1, x: .1}]; });
    await page.waitForSelector('#ezSp0.go');
    await sp(0);
    assert.deepEqual([(await D()).n, (await D()).cars], [[0, 0], [3, 3]]);
    await page.waitForTimeout(500);
    await page.screenshot({path: path.join(OUT, 'easy-duel-special.png')});
    await page.waitForFunction(() => window.__densha.easy.duel.stop === 0, null, {timeout: 5000, polling: 30});
    // BGM：ふたりの ときも ながれ、もどると メニューの 曲に もどる
    const b = await page.evaluate(() => window.__densha.bgmState());
    assert.deepEqual([b.cur, b.playing, b.vol], ['battle', true, .2]);
    await page.click('#ezDuel .dTop [data-act=ezBack]');
    await page.waitForSelector('#ezPlay:not(.hide)');
    await page.waitForFunction(() => window.__densha.bgmState().cur === 'menu', null, {timeout: 5000});
    assert.equal((await page.evaluate(() => window.__densha.bgmState())).vol, .1);
    assert.deepEqual(page.errors, []);
    await page.context().close();
    log('  どんじゃんけん OK');
  };
  const race = async () => {
    const page = await openEasy(browser);
    const errors = page.errors;
    await page.evaluate(() => localStorage.setItem('densha-easy-team', JSON.stringify([])));
    await page.click('[data-act=ezEnter]');
    await fillCars(page);
    for (const course of ['normal', 'fast', 'chain']) {
      await page.click('[data-act=ezRace]', {force: true});
      if (course === 'normal') await page.screenshot({path: path.join(OUT, 'easy-course.png')});
      await page.click(`[data-course=${course}]`);
      await waitPhase(page, 'choose');
      if (course === 'normal') await page.screenshot({path: path.join(OUT, 'easy-race-choose.png')});
      await page.click('.ezCard[data-i="0"]');
      await page.waitForFunction(() => window.__densha.easy.phase === 'race', null, {timeout: 10000, polling: 30});
      assert.equal((await page.evaluate(() => window.__densha.bgmState())).cur, 'battle', 'レースの BGM');
      assert.equal(await page.$$eval('#ezStock i', e => e.length), course === 'chain' ? 5 : 3);
      const st = () => page.evaluate(() => { const r = window.__densha.easy.race; return {beaten: r.beaten, misses: r.misses, spin: r.spin, foes: r.foes.length, z: r.z, skill: r.skill}; });
      // d：0=あいこ 1=まける 2=かつ
      const press = async d => {
        await page.waitForFunction(() => { const r = window.__densha.easy.race; return r.foes.length && r.foes[0].y > .15 && !r.foes[0].clear && r.spin <= 0; }, null, {timeout: 10000, polling: 20});
        await page.evaluate(d => {
          const b = document.querySelector(`.ezHand[data-i="${(window.__densha.easy.race.foes[0].hand + d) % 3}"]`);
          b.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, cancelable: true}));
        }, d);
        await page.waitForTimeout(60);
      };
      if (course === 'normal') {
        // 手の ボタンを ほんとうに タップして かつ
        await page.waitForFunction(() => window.__densha.easy.race.foes[0]?.y > .3, null, {timeout: 10000, polling: 30});
        assert.equal(await page.$$eval('.ezHand.glow', e => e.length), 1, 'さいしょは 光る');
        await page.screenshot({path: path.join(OUT, 'easy-race.png')});
        const b = await page.$eval('.ezHand.glow', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await page.touchscreen.tap(...b);
        await page.waitForTimeout(250);
        await page.screenshot({path: path.join(OUT, 'easy-race-win.png')});
        assert.equal((await st()).beaten, 1);
        await press(1);
        await page.waitForTimeout(150);
        assert.ok((await st()).spin > 0, 'しっぱいで おそく なる');
        await page.screenshot({path: path.join(OUT, 'easy-race-miss.png')});
      } else {
        for (let i = 0; i < 2; i++) await press(2);
        assert.equal(await page.$$eval('#ezStock i.on', e => e.length), 2, '2だいぶん たまる');
        await page.evaluate(() => { window.__densha.easy.race.streak = 0; });   // ここでは フィーバーに しない
        for (let i = 0; i < (course === 'chain' ? 3 : 1); i++) await press(2);
        await page.waitForTimeout(150);
        await page.screenshot({path: path.join(OUT, `easy-race-stock-${course}.png`)});
        // ボタンを おすと 1こ つかう
        assert.equal(await page.textContent('#ezStock em'), '1');
        const sb = await page.$eval('#ezStock', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await page.touchscreen.tap(...sb);
        await page.waitForTimeout(150);
        assert.equal(await page.textContent('#ezStock em'), '');
        assert.ok(await page.evaluate(() => window.__densha.easy.race.boost) > 0);
        await page.waitForTimeout(250);
        await page.screenshot({path: path.join(OUT, `easy-race-skill-${course}.png`)});
        await press(2);
        if (course === 'chain') await page.waitForFunction(() => window.__densha.easy.race.foes.length > 1, null, {timeout: 10000, polling: 30});
        await page.screenshot({path: path.join(OUT, `easy-race-${course}.png`)});
        assert.ok((await st()).beaten >= 4);
      }
      // どの くるまの こうかも 出して みる（え を 見る ため）
      if (course === 'normal') for (const s of ['turbo', 'guard', 'siren', 'heal', 'link']) {
        await page.waitForFunction(() => { const r = window.__densha.easy.race; return r.spin <= 0 && r.boost <= 0 && r.foes[0]?.y > .1 && !r.foes[0].clear; }, null, {timeout: 10000, polling: 30});
        await page.evaluate(s => { const r = window.__densha.easy.race; r.skill = s; r.stock = 1; r.z = 200; document.getElementById('ezStock').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, cancelable: true})); }, s);
        await page.waitForTimeout(450);
        await page.screenshot({path: path.join(OUT, `easy-skill-${s}.png`)});
      }
      // 4つの けしきが エラーなく かける。つなぎめと トンネルの 出入り口も とる
      const length = await page.evaluate(() => window.__densha.easy.race.c.length);
      for (const [n, k] of [['1', .1], ['2', .3], ['gate', .49], ['3', .6], ['exit', .735], ['4', .85]]) {
        await page.evaluate(z => { const r = window.__densha.easy.race; r.z = z; r.spin = 0; }, length * k);
        await page.waitForTimeout(70);
        await page.screenshot({path: path.join(OUT, `easy-scene-${course}-${n}.png`)});
      }
      // 5れんしょうで フィーバー：手を ださなくても つぎつぎ たおす
      await page.evaluate(() => { const r = window.__densha.easy.race; r.z = 60; r.stock = 0; r.boost = r.dash = 0; r.clear = false; });
      await page.waitForFunction(() => { const r = window.__densha.easy.race; return r.foes[0]?.y > .15 && r.foes[0].y < .6 && r.foes[0].hand !== null && !r.foes[0].clear && r.spin <= 0; }, null, {timeout: 20000, polling: 20});
      await page.evaluate(() => { window.__densha.easy.race.streak = 4; });
      await press(2);
      const n0 = (await st()).beaten;
      assert.ok(await page.evaluate(() => window.__densha.easy.race.fever > 0), 'フィーバー');
      await page.waitForTimeout(1400);
      await page.screenshot({path: path.join(OUT, `easy-fever-${course}.png`)});
      assert.ok((await st()).beaten > n0 && await page.$eval('#ezFever', e => e.classList.contains('hot')));
      await page.waitForFunction(() => window.__densha.easy.race.fever === 0, null, {timeout: 8000, polling: 30});
      assert.equal((await st()).misses <= 5, true);
      // ゴールの 手まえまで とばして、ゴールする
      await page.evaluate(() => { const r = window.__densha.easy.race; r.z = r.c.length - 45; });
      await page.waitForTimeout(500);
      await page.screenshot({path: path.join(OUT, `easy-race-goal-${course}.png`)});
      await waitPhase(page, 'over');
      await page.screenshot({path: path.join(OUT, 'easy-race-end.png')});
      assert.match(await page.textContent('#dlg'), /ゴール.*びょう/);
      await checkEasyFit(page, 'けっか', '#dlg button, #dlg p');
      if (course === 'normal') {
        // もういっかい：同じ くるまで すぐ はじまる。とちゅうで やめたら とまる
        await page.click('#dlg button:has-text("もういっかい")');
        await page.waitForFunction(() => window.__densha.easy.phase === 'race' && window.__densha.easy.race.z > 5, null, {timeout: 10000});
        await page.click('#ezRace [data-act=ezBack]');
        await page.waitForSelector('#ezCourse:not(.hide)');
        const z = (await st()).z;
        await page.waitForTimeout(400);
        assert.equal((await st()).z, z, 'うらで すすまない');
        assert.match(await page.textContent('[data-course=normal] small'), /🏆 [\d.]+びょう/);
        assert.equal(await page.textContent('[data-course=fast] small'), '');
        await page.click('#ezCourse [data-act=ezBack]');
      } else await page.click('#dlg button:has-text("ほかの あそび")');
      await page.waitForSelector('#ezPlay:not(.hide)');
    }
    assert.deepEqual(errors, []);
    await page.context().close();
    log('  じゃんけん レース OK');
  };
  // いろいろな 大きさ
  const sizes = [['SE', SE], ['android', {width: 360, height: 560}], ['iphone15', {width: 393, height: 659}], ['ipad', {width: 820, height: 1100}], ['landscape', {width: 667, height: 375}]].map(([label, size]) => async () => {
    const p = await openEasy(browser, {size});
    await p.waitForTimeout(200);
    await p.screenshot({path: path.join(OUT, `easy-title-${label}.png`)});
    await checkEasyFit(p, `タイトル ${label}`, '#vTitle .tBtn');
    await p.click('[data-act=ezEnter]');
    await checkEasyFit(p, `あつめる ${label}`, '#ezCollect *');
    await fillCars(p);
    await checkEasyFit(p, `3だい ${label}`, '#ezCollect *');
    await p.click('[data-act=ezRace]', {force: true});
    await checkEasyFit(p, `コース ${label}`, '#ezCourse *');
    await p.click('[data-course=chain]');
    await waitPhase(p, 'choose');
    await checkEasyFit(p, `レースの くるま ${label}`, '#ezChoose *');
    await p.screenshot({path: path.join(OUT, `easy-race-choose-${label}.png`)});
    await p.click('.ezCard[data-i="1"]');
    await p.waitForFunction(() => window.__densha.easy.phase === 'race' && window.__densha.easy.race.foes[0]?.y > .8, null, {timeout: 15000, polling: 30});
    await checkEasyFit(p, `レース ${label}`, '#ezRace .ezHead *, .ezHand, #ezRaceCall, #ezStock, #ezStock em, #ezFever');
    await p.screenshot({path: path.join(OUT, `easy-race-${label}.png`)});
    // いちばん ながい ことばでも はみださない
    const wide = await p.evaluate(() => {
      const c = document.getElementById('ezRaceCall'), s = document.createElement('span');
      c.className = 'aCall res win skill'; s.textContent = '🔥 スーパーダッシュ！'; c.replaceChildren(s);
      return s.getBoundingClientRect().width / innerWidth;
    });
    assert.ok(wide < .97, `ことばが はみだす ${label} ${wide}`);
    await p.click('#ezRace [data-act=ezBack]');
    await p.click('#ezCourse [data-act=ezBack]');
    await p.click('[data-act=ezDuo]');
    await p.waitForTimeout(400);
    await checkEasyFit(p, `どんじゃんけん はじめ ${label}`, '#ezDuelMenu *');
    await p.click('[data-act=ezDuelGo]');
    for (let n = 0; n < 3; n++) for (const side of [0, 1]) { await canTap(p, side); await tapHand(p, side, (n + side) % 3); }
    await checkEasyFit(p, `どんじゃんけん ${label}`, '.dHand, .dTop *, .dSp, .dSp *');
    // のこりの くるまと、手の かんばんが かさならない。ボタンは よこながの 画面の 左右に ある
    const g = await p.evaluate(() => {
      const st = document.getElementById('ezStage'), q = s => document.querySelector(s);
      return {wide: st.offsetWidth > st.offsetHeight, top: q('.dTop').offsetTop + q('.dTop').offsetHeight, road: st.offsetHeight * .4, pad: q('.p1').offsetLeft + q('.p1').offsetWidth - st.offsetWidth, mid: q('.p1').offsetLeft - q('.p0').offsetWidth, w: st.offsetWidth};
    });
    assert.ok(g.wide && g.top < g.road && Math.abs(g.pad) < 1 && g.mid > g.w * .5, `${label} ${JSON.stringify(g)}`);
    await p.screenshot({path: path.join(OUT, `easy-duel-${label}.png`)});
    assert.deepEqual(p.errors, []);
    await p.context().close();
    log(`  ${label} OK`);
  });
  await Promise.all([solo, duo, race, ...sizes].map(f => f()));
}

// ───── 4. いろいろな 画面の 大きさ ─────
async function testLayout(browser) {
  log('画面の 大きさ');
  const sizes = [['iPhone SE Safari', {width: 375, height: 553}], ['iPhone SE ホーム画面', {width: 375, height: 647}], ['小さい Android', {width: 360, height: 560}],
    ['iPhone 15', {width: 393, height: 659}], ['iPad', {width: 820, height: 1100}], ['横むき', {width: 667, height: 375}]];
  for (const [label, size] of sizes) {
    const page = await newPhone(browser, {collection: COLLECTION_A, size});
    await page.goto(BASE + '?test'); await closeIntro(page);
    await openMenu(page);
    await page.click('[data-act=cpu]');
    await page.waitForSelector('#vTeam:not(.hide)');
    await page.click('[data-act=autoTeam]');
    await page.click('#setTeamBtn');
    await page.waitForFunction(() => window.__densha.B.phase === 'choose', null, {timeout: 10000});
    const file = label.replace(/\s/g, '_');
    await checkFit(page, label);
    await page.screenshot({path: path.join(OUT, `layout-${file}.png`)});
    await page.context().close();
  }
}

const server = await serve(ROOT, PORT);
const browser = await chromium.launch(LAUNCH);
let failed = false;
try {
  if (only === 'all' || only === 'cpu') await testCpu(browser);
  if (only === 'all' || only === 'layout') await testLayout(browser);
  if (only === 'all' || only === 'cars') await testCars(browser);
  if (only === 'all' || only === 'easy') await testEasy(browser);
  if (only === 'all' || only === 'scan') await testScan(browser);
  if (only === 'all' || only === 'online') await testOnline(browser);
  log('ぜんぶ OK');
} catch (e) {
  failed = true;
  console.error('✗ しっぱい:', e);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
