// Looks at one domain up close: node tests/look.mjs <outDir> <n> [name] [url]. Writes the overview, the scene and the monument from three sides.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, n = '3', name = 'look', url = 'http://localhost:4173'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, reducedMotion: 'reduce' }); p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all');
await p.evaluate((n) => window.bw.select(n, { focus: false }), +n); await p.waitForTimeout(9000); await p.screenshot({ path: `${out}/${name}-map.png` });
await p.addStyleTag({ content: 'body > :not(main) { display: none !important; } #labels { display: none; }' });
for (const [i, [turn, zoom, alt = 0]] of [[0, 0.92, 0.1], [0, 1.05, 0.16], [0, 1], [70, 0.92, 0.1], [110, 0.92, 0.1]].entries()) {
  await p.evaluate(({ turn, zoom, alt }) => { const c = window.bw.world.camera; c.inset.right = 0; c.flyTo({ zoom, alt }, 0.1); if (turn) c.orbit(turn); }, { turn, zoom, alt });
  await p.waitForTimeout(5000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${name}-${i}.png` });
}
await b.close();
