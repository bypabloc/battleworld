// Close views of Knowhere: node tests/capture-moon.mjs <folder> [url]
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const [out, url = 'http://localhost:4173'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1500, height: 1100 } }); p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.goto(`${url}/?debug&fecha=2027-12-17`); await p.waitForSelector('body.ready', { timeout: 60000 }); await p.click('#enter-all'); await p.waitForTimeout(3000);
await p.evaluate(() => { setInterval(() => { window.bw.world.slow = 0; }, 100); window.bw.select(42, { focus: false }); document.getElementById('sheet').hidden = true; const c = window.bw.world.camera; c.inset = { left: 0, right: 0, top: 0, bottom: 0 }; });
await p.waitForTimeout(2500); await p.waitForFunction(() => !window.bw.world.sculpting && window.bw.world.landmarks.models.get('knowhere').levels[1], null, { timeout: 90000 }).catch(() => console.log('not fine')); await p.waitForTimeout(1500);
console.log(await p.evaluate(() => window.bw.world.landmarks.models.get('knowhere').levels.map((g) => g && g.index.count / 3)));
const shot = async (name) => sharp(await p.screenshot()).jpeg({ quality: 90 }).toFile(`${out}/${name}.jpg`);
await shot('front');
await p.evaluate(() => { const c = window.bw.world.camera; c.view = { ...c.view, zoom: c.view.zoom + 0.3 }; }); await p.waitForTimeout(600); await shot('close');
for (const [name, yaw] of [['left', -0.9], ['right', 0.9], ['back', 3]]) { await p.evaluate((yaw) => { const w = window.bw.world; if (!w.turn) { w.turn = w.moon.rotateY.bind(w.moon); w.moon.rotateY = () => w.turn(w.yawed); } w.yawed = yaw; }, yaw); await p.waitForTimeout(300); await shot(name); }
await b.close();
