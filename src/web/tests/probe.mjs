// Prints load timings, console output and triangle counts. Needs the preview server on :4173.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), t = Date.now(), at = () => ((Date.now() - t) / 1000).toFixed(1);
p.on('console', (m) => console.log(at(), m.type(), m.text().slice(0, 900))); p.on('pageerror', (e) => console.log(at(), 'pageerror', String(e).slice(0, 900)));
await p.goto('http://localhost:4173/?debug', { waitUntil: 'commit' });
await p.waitForSelector('body.ready, body.no-webgl', { timeout: 120000 }).then(() => console.log(at(), 'ready'), (e) => console.log('never ready', e.message.slice(0, 200)));
await p.click('#enter-all', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(3000);
console.log(at(), JSON.stringify(await p.evaluate(() => { const w = window.bw.world; let v = 0; w.scene.traverse((o) => { if (o.geometry) v += (o.geometry.index ?? o.geometry.attributes.position).count / 3; }); return { triangles: Math.round(v), quality: w.quality }; })));
await b.close();
