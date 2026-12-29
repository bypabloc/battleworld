// Close-ups of the cast: node tests/cast.mjs <outDir> <n,n...> [frames]. Needs the preview server on :4173.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, list, frames = '1'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), bad = new Set(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.add(m.text().slice(0, 900)); }); p.on('pageerror', (e) => bad.add(String(e)));
const t = Date.now(); await p.goto('http://localhost:4173/?debug&shaders&fecha=2027-12-17'); await p.waitForSelector('body.ready, body.no-webgl', { timeout: 60000 }); console.log('ready ms', Date.now() - t);
await p.click('#enter-all'); await p.waitForTimeout(6000);
for (const n of list.split(',').map(Number)) {
  await p.evaluate((k) => window.bw.select(k, { focus: false }), n); await p.waitForTimeout(300); await p.click('[data-scene]'); await p.evaluate(() => { document.getElementById('sheet').hidden = true; const i = window.bw.world.camera.inset; i.left = i.right = 0; });
  await p.waitForTimeout(3600); for (let i = 0; i < +frames; i++) { await p.screenshot({ path: `${out}/d${n}${+frames > 1 ? '-' + i : ''}.png` }); if (+frames > 1) await p.waitForTimeout(450); }
}
console.log('fps', await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2); }; f(); })), 'problems', JSON.stringify([...bad], null, 1)); await b.close();
