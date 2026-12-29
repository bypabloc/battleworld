// Freezes a fight at a chosen moment: node tests/capture-pose.mjs <out.jpg> <n> <actor name> <strike|cast> <0..1> [url]
import { chromium } from '@playwright/test';
import sharp from 'sharp';
const [out, n, who, act, at, url = 'http://localhost:4173'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1800, height: 1200 } }); p.on('pageerror', (e) => console.log(String(e)));
await p.goto(`${url}/?debug&fecha=2027-12-17`); await p.waitForSelector('body.ready', { timeout: 60000 }); await p.click('#enter-all'); await p.waitForTimeout(3000);
await p.evaluate(({ n, who, act, at }) => {
  const w = window.bw.world, A = w.actors, update = A.update.bind(A); setInterval(() => { w.slow = 0; }, 100); window.frozen = false; window.armed = false;
  A.update = (dt, ...rest) => { update(window.frozen ? 0 : dt, ...rest); const a = A.troupes.get(n)?.actors.find((x) => x.name === who); if (window.armed && a && a.act === act && a.t / (act === 'cast' ? (a.look.bands ? 2.3 : 1.5) : 0.7) >= at) window.frozen = true; };
  window.bw.select(n, { focus: false });
}, { n: +n, who, act, at: +at });
await p.waitForTimeout(250); await p.click('[data-scene]'); await p.evaluate(() => { document.getElementById('sheet').hidden = true; const i = window.bw.world.camera.inset; i.left = i.right = 0; });
await p.waitForTimeout(2200); await p.waitForFunction((k) => window.bw.world.actors.troupes.get(k).actors.every((a) => a.level === 1) && !window.bw.world.sculpting, +n, { timeout: 60000 }).catch(() => console.log('not fine', n));
await p.evaluate(() => { window.armed = true; }); await p.waitForFunction(() => window.frozen, null, { timeout: 60000 }); await p.waitForTimeout(400);
await sharp(await p.screenshot()).resize(1200).jpeg({ quality: 88 }).toFile(out); await b.close();
