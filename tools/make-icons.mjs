// アイコン画像（img/*.png）を つくる。 node tools/make-icons.mjs
// でんしゃの え（js/art.js）を ブラウザで 画像に する。Playwright が ひつよう。
import {createRequire} from 'node:module';
import {trainSVG} from '../js/art.js';
import {makeTrain} from '../js/trains.js';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch (e) { playwright = require('/opt/node-tools/node_modules/playwright'); }

// けいせいせん（赤と青）っぽい でんしゃ。JAN は 何でも よいので 形と 色だけ つかう
const t = {...makeTrain('4901234567894'), sh: 'box', c1: '#e8413c', c2: '#1f6fe0', car: false};
const svg = trainSVG(t);
const html = size => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;background:linear-gradient(#3d9be9,#8fd0ff);display:flex;flex-direction:column;justify-content:center;align-items:center;position:relative;overflow:hidden">
  <div style="position:absolute;left:0;right:0;bottom:${size * .13}px;height:${size * .05}px;background:repeating-linear-gradient(90deg,#6b4a2b 0 ${size * .04}px,transparent ${size * .04}px ${size * .1}px)"></div>
  <div style="width:${size * .86}px;margin-top:${size * .18}px">${svg}</div>
  <div style="position:absolute;top:${size * .1}px;left:${size * .16}px;right:${size * .16}px;height:${size * .2}px;background:#fff;border-radius:${size * .03}px;display:flex;gap:${size * .012}px;justify-content:center;align-items:stretch;padding:${size * .025}px">
    ${[3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3].map((w, i) => `<i style="display:block;width:${w * size * .009}px;background:${i % 2 ? 'transparent' : '#14213a'}"></i>`).join('')}
  </div>
</div></body></html>`;

const browser = await playwright.chromium.launch();
const page = await browser.newPage({deviceScaleFactor: 1});
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  await page.setViewportSize({width: size, height: size});
  await page.setContent(html(size));
  await page.screenshot({path: new URL(`../img/${name}`, import.meta.url).pathname, clip: {x: 0, y: 0, width: size, height: size}});
  console.log('wrote', name);
}
await browser.close();
