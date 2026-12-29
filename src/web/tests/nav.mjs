// Shows the controls and the map-only mode on a desktop and a phone: node tests/nav.mjs <outDir> [url]
import { chromium, devices } from '@playwright/test';
const [out, url = 'http://localhost:4173'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [name, o] of [['pc', { viewport: { width: 1600, height: 1000 } }], ['tablet', { viewport: { width: 1000, height: 720 } }], ['phone', devices['Pixel 7']]]) {
  const p = await b.newPage({ ...o, reducedMotion: 'reduce' }); p.on('pageerror', (e) => console.log(String(e)));
  await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); await p.waitForTimeout(5000);
  await p.screenshot({ path: `${out}/nav-${name}-home.png` });
  await p.evaluate(() => window.bw.select(3, { focus: false })); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}/nav-${name}-zone.png` });
  await p.click('#btn-bare'); await p.waitForTimeout(4000); await p.screenshot({ path: `${out}/nav-${name}-bare.png` }); await p.close();
}
await b.close();
