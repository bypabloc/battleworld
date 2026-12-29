// Time until a cast is on stage and fully sculpted, desktop and emulated phone: node tests/cast-timing.mjs <outDir> <n,n...>. Needs the preview server on :4173.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, list] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [name, opt] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const p = await (await b.newContext(opt)).newPage(); p.on('pageerror', (e) => console.log(name, String(e)));
  if (name === 'phone') await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.goto('http://localhost:4173/?debug&fecha=2027-12-17'); await p.waitForSelector('body.ready, body.no-webgl', { timeout: 120000 }); await p.click('#enter-all'); await p.waitForTimeout(5000);
  for (const n of list.split(',').map(Number)) {
    const r = await p.evaluate(async (k) => {
      const { world } = window.bw, cast = world.actors.troupes.get(k).actors, t0 = performance.now(), ms = {}; window.bw.select(k, { focus: false }); await new Promise((d) => setTimeout(d, 100)); document.querySelector('[data-scene]').click();
      const goal = world.actors.fine ? 1 : 0; let frames = 0;
      while (performance.now() - t0 < 60000) { await new Promise(requestAnimationFrame); frames++; if (!ms.all && cast.every((a) => a.mesh)) ms.all = Math.round(performance.now() - t0); if (cast.every((a) => a.level >= goal)) { ms.final = Math.round(performance.now() - t0); break; } }
      return { ...ms, fps: Math.round((frames * 1000) / (performance.now() - t0)), quality: world.quality, fine: world.actors.fine, triangles: cast.reduce((s, a) => s + (a.mesh ? a.mesh.geometry.index.count / 3 : 0), 0) };
    }, n);
    console.log(name, n, JSON.stringify(r)); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${name}-${n}.png` });
  }
  await p.close();
}
await b.close();
