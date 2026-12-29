// Visual tour: node tests/shoot.mjs <outDir> <step,step...>. Needs the preview server on :4173.
import { chromium, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, which] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const want = new Set((which ?? 'intro,home,sheet,sealed,all,flat,close,index,mobile,about').split(','));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(opts, url = 'http://localhost:4173/?debug') {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 600)); });
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(url); await p.waitForSelector('body.ready, body.no-webgl', { timeout: 60000 });
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
const go = async (p, n, t = 3200) => { await p.evaluate((k) => window.bw.select(k, { focus: false }), n); await p.waitForTimeout(t); };
const p = await open({ viewport: { width: 1440, height: 900 } });
console.log('gpu', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e && g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
if (want.has('intro')) { await p.waitForTimeout(900); await shot(p, 'intro'); }
await p.click('#enter-all'); await p.waitForTimeout(6500);
if (want.has('home')) await shot(p, 'home');
if (want.has('about')) { await p.click('#btn-about'); await p.waitForTimeout(500); await shot(p, 'about'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
if (want.has('sheet')) { await go(p, 19); await shot(p, 'sheet'); }
if (want.has('sealed')) { await go(p, 22); await shot(p, 'sealed'); await p.keyboard.press('Escape'); await p.waitForTimeout(1500); }
if (want.has('all') || want.has('flat') || want.has('close') || [...want].some((w) => /^\d+$/.test(w))) {
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('#btn-all'); await p.waitForTimeout(8500);
  if (want.has('all')) await shot(p, 'all');
  if (want.has('flat')) { await p.click('#btn-flat'); await p.waitForTimeout(3500); await shot(p, 'flat'); await p.click('#btn-flat'); await p.waitForTimeout(2500); }
  if (want.has('close')) for (const n of [4, 10, 31, 41]) { await go(p, n); await shot(p, 'd' + n); }
  for (const w of want) if (/^\d+$/.test(w)) { await go(p, +w); await shot(p, 'd' + w); }
}
if (want.has('index')) { await p.keyboard.press('Escape'); await p.click('#btn-index'); await p.waitForTimeout(900); await p.fill('#index input', 'magneto'); await p.waitForTimeout(200); await shot(p, 'index'); }
if (want.has('mobile')) {
  const m = await open({ ...devices['Pixel 7'] });
  await m.waitForTimeout(500); await shot(m, 'm-intro'); await m.click('#enter-all'); await m.waitForTimeout(6000); await shot(m, 'm-home');
  await go(m, 15); await shot(m, 'm-sheet');
}
if (want.has('about')) {
  const m = await open({ ...devices['Pixel 7'] });
  await m.click('#enter-all'); await m.waitForTimeout(6000); await shot(m, 'about-m-home');
  await m.click('#btn-about'); await m.waitForTimeout(500); await shot(m, 'about-m-dialog'); await m.context().close();
  const s = await open({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 });
  await s.click('#enter-all'); await s.waitForTimeout(6000); await shot(s, 'about-360-home');
  await s.click('#btn-about'); await s.waitForTimeout(500); await shot(s, 'about-360-dialog'); await s.context().close();
  const t = await open({ viewport: { width: 360, height: 480 }, deviceScaleFactor: 2 });
  await t.click('#enter-all'); await t.waitForTimeout(6000);
  await t.click('#btn-about'); await t.waitForTimeout(500);
  await t.evaluate(() => { document.getElementById('about').scrollTop = 9999; }); await t.waitForTimeout(200); await shot(t, 'about-360x480-scrolled'); await t.context().close();
}
console.log('fps', await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2); }; f(); })));
console.log('errors', JSON.stringify([...new Set(errors)], null, 1));
await browser.close();
