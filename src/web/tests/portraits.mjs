// Large crops of every figure in a domain: node tests/portraits.mjs <outDir> <n,n...> [crop, 1.25 = whole body, 0.4 = face]. Needs the preview server on :4173.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
const [out, list, crop = '1.25'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 3000, height: 1900 } }); p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
await p.goto('http://localhost:4173/?debug&fecha=2027-12-17'); await p.waitForSelector('body.ready, body.no-webgl', { timeout: 60000 }); await p.click('#enter-all'); await p.waitForTimeout(5000);
for (const n of list.split(',').map(Number)) {
  await p.evaluate((k) => window.bw.select(k, { focus: false }), n); await p.waitForTimeout(300); await p.click('[data-scene]'); await p.evaluate(() => { document.getElementById('sheet').hidden = true; const i = window.bw.world.camera.inset; i.left = i.right = 0; });
  await p.waitForTimeout(3000); await p.waitForFunction((k) => window.bw.world.actors.troupes.get(k).actors.every((a) => a.level === 1), n, { timeout: 40000 }).catch(() => console.log('not fine', n)); await p.waitForTimeout(700);
  const [shot, at] = [await p.screenshot(), await p.evaluate((k) => window.bw.world.castTags(k), n)];
  const S = 520, cells = await Promise.all(at.slice(0, 5).map(async (t, i) => { const w = Math.round(Math.min(900, Math.max(60, t.size * crop))), left = Math.round(Math.min(3000 - w, Math.max(0, t.x - w / 2))), top = Math.round(Math.min(1900 - w, Math.max(0, t.y + t.size * 0.08 - w * 0.08))); return { input: await sharp(shot).extract({ left, top, width: w, height: w }).resize(S, S).toBuffer(), left: i * S, top: 0 }; }));
  await sharp({ create: { width: S * cells.length, height: S, channels: 3, background: '#000' } }).composite(cells).png().toFile(`${out}/p${n}.png`); console.log(n, at.map((t) => t.name).join(', '));
}
await b.close();
