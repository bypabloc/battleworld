// Every figure of a domain, posed and turned to the camera: node tests/lineup.mjs <outDir> <n,n...|all> [url]. Top row whole body,
// bottom row face, in cast order. Needs the preview server on :4173.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
const [out, list, url = 'http://localhost:4173'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 3000, height: 1700 } }); p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
await p.goto(`${url}/?debug&fecha=2027-12-17`); await p.waitForSelector('body.ready', { timeout: 60000 }); await p.click('#enter-all'); await p.waitForTimeout(3000);
await p.evaluate(() => {
  const A = window.bw.world.actors; window.turn = 0; setInterval(() => { window.bw.world.slow = 0; }, 100); // big slow captures must not step the quality down
  A.act = (t, a) => { A.reset(a); const N = t.actors.length; a.x = a.px = (a.i - (N - 1) / 2) * Math.min(0.95, 4 / N); a.y = a.py = 0.1; a.yaw = window.turn; a.act = 'idle'; a.fx = null; a.goal[4] = 0.35; a.goal[7] = 0.5; a.goal[6] = a.goal[9] = 0.7; a.goal[2] = -0.12; };
});
for (const n of list === 'all' ? Array.from({ length: 42 }, (_, i) => i + 1) : list.split(',').map(Number)) {
  await p.evaluate((k) => { window.turn = 0.5; window.bw.select(k, { focus: false }); }, n); await p.waitForTimeout(250); await p.click('[data-scene]'); await p.evaluate(() => { document.getElementById('sheet').hidden = true; const i = window.bw.world.camera.inset; i.left = i.right = 0; });
  await p.waitForTimeout(2200); await p.waitForFunction((k) => window.bw.world.actors.troupes.get(k).actors.every((a) => a.level === 1), n, { timeout: 40000 }).catch(() => console.log('not fine', n)); await p.waitForTimeout(700);
  const tags = () => p.evaluate((k) => window.bw.world.castTags(k), n), body = await p.screenshot(), at = await tags(); await p.evaluate(() => { window.turn = -0.25; }); await p.waitForTimeout(700); const near = await p.screenshot(), at2 = await tags();
  const S = 440, cut = (shot, t, i, w, dy, top) => { w = Math.round(Math.min(1000, Math.max(50, w))); return sharp(shot).extract({ left: Math.round(Math.min(3000 - w, Math.max(0, t.x - w / 2))), top: Math.round(Math.min(1700 - w, Math.max(0, t.y + dy))), width: w, height: w }).resize(S, S).toBuffer().then((input) => ({ input, left: i * S, top })); };
  const cells = await Promise.all([...at.map((t, i) => cut(body, t, i, t.size * 1.35, t.size * -0.05, 0)), ...at2.map((t, i) => cut(near, t, i, t.size * 0.42, t.size * 0.02, S))]);
  await sharp({ create: { width: S * at.length, height: S * 2, channels: 3, background: '#000' } }).composite(cells).png().toFile(`${out}/d${String(n).padStart(2, '0')}.png`); console.log(n, at.map((t) => t.name).join(', '), Math.round(at[0]?.size));
}
await b.close();
