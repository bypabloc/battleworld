// Compares two builds with the camera and the clock still: node tests/compare.mjs <urlA> <urlB> [n,n...].
// Writes A, B and the amplified difference per view to tests/.compare, and prints how many pixels changed visibly.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [a, b, only = '0,2,8,14,19,27,37,41'] = process.argv.slice(2), dir = fileURLToPath(new URL('./.compare', import.meta.url)); mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const views = only.split(',').map(Number), shots = {}, rows = [];
for (const phone of [false, true]) {
  for (const [k, url] of [['a', a], ['b', b]]) {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', ...(phone ? { viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }) }), p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('pageerror', String(e)));
    await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 });
    if (await p.locator('#intro').isVisible()) await p.click('#enter-all');
    await p.evaluate(() => { window.bw.world.adapt = () => {}; });
    for (const n of views) {
      if (n) await p.evaluate((n) => window.bw.select(n, { focus: false }), n);
      await p.waitForTimeout(6000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 }); await p.waitForTimeout(3000);
      const name = `${phone ? 'm' : 'd'}${n}`, png = await p.screenshot(); writeFileSync(`${dir}/${name}-${k}.png`, png); (shots[name] ??= {})[k] = png.toString('base64');
    }
    await ctx.close();
  }
}
const p = await browser.newPage();
for (const [name, s] of Object.entries(shots)) {
  const r = await p.evaluate(async (s) => {
    const px = async (d) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const A = await px(s.a), B = await px(s.b), c = document.createElement('canvas'); c.width = A.width; c.height = A.height;
    const g = c.getContext('2d'), o = g.createImageData(A.width, A.height); let seen = 0, sum = 0;
    for (let i = 0; i < A.data.length; i += 4) {
      const d = Math.max(...[0, 1, 2].map((j) => Math.abs(A.data[i + j] - B.data[i + j]))); sum += d; if (d > 24) seen++;
      o.data[i] = o.data[i + 1] = o.data[i + 2] = Math.min(255, d * 4); o.data[i + 3] = 255;
    }
    g.putImageData(o, 0, 0); return { seen: +((seen / A.data.length) * 400).toFixed(2), mean: +((sum / A.data.length) * 4).toFixed(2), diff: c.toDataURL().split(',')[1] };
  }, s);
  writeFileSync(`${dir}/${name}-diff.png`, Buffer.from(r.diff, 'base64')); rows.push({ name, seenPercent: r.seen, mean: r.mean });
}
console.table(rows); await browser.close();
