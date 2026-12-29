// Knowhere sealed, breaking out and seen from every side with the turn buttons: node tests/moon-seal.mjs <folder> [url]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, url = 'http://localhost:4173'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } }); p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
await p.goto(`${url}/?debug&fecha=2026-12-27`); await p.waitForSelector('body.ready', { timeout: 120000 }); await p.click('#enter-all'); await p.waitForTimeout(6000);
await p.evaluate(() => { setInterval(() => { window.bw.world.slow = 0; }, 100); window.bw.world.camera.flyTo({ lon: 30, lat: 40, zoom: 0 }); }); await p.waitForTimeout(3000); await shot('sealed-far');
await p.evaluate(() => { window.bw.select(42, { focus: false }); }); await p.waitForTimeout(3500); await p.click('#btn-bare'); await p.waitForTimeout(1200); await shot('sealed');
await p.evaluate(() => { const w = window.bw.world; w.setOpened(new Set([...w.opened, 42])); });
await p.evaluate(() => new Promise((ok) => { const w = window.bw.world, f = () => (w.hatch > 0.45 ? ((w.tick = () => {}), ok()) : requestAnimationFrame(f)); f(); })); await shot('breaking');
await p.evaluate(() => { const w = window.bw.world; delete w.tick; w.stop(); }); await p.reload(); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); await p.click('#btn-all'); await p.waitForTimeout(3000);
await p.evaluate(() => window.bw.select(42, { focus: false })); await p.waitForTimeout(6000);
for (const n of [0, 90, 180, 270]) { await shot(`open-${n}`); for (let i = 0; i < 3; i++) await p.click('[data-turn="30"]'); await p.waitForTimeout(2500); }
console.log('view', await p.evaluate(() => [window.bw.world.hatch, window.bw.world.camera.view.roll])); await b.close();
