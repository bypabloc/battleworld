// Captures of the page in every language: node tests/languages.mjs <folder>. Needs the preview on port 4173.
import { chromium } from '@playwright/test';
const out = process.argv[2], b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const l of ['es', 'en', 'pt']) for (const [size, width, height] of [['pc', 1440, 900], ['phone', 390, 800]]) {
  const p = await b.newPage({ viewport: { width, height }, reducedMotion: 'reduce' }), shot = (n) => p.screenshot({ path: `${out}/${size}-${l}-${n}.png` }); p.on('pageerror', (e) => console.log(l, String(e)));
  await p.goto(`http://localhost:4173/?debug&fecha=2026-12-27&lang=${l}`); await p.waitForSelector('body.ready', { timeout: 60000 }); await shot('intro');
  await p.click('#enter-all'); await p.waitForTimeout(1500); await shot('map');
  await p.click('#btn-lang'); await p.waitForTimeout(400); await shot('menu'); await p.keyboard.press('Escape');
  await p.evaluate(() => window.bw.select(19)); await p.waitForTimeout(2500); await shot('sheet');
  await p.click('#sheet .close'); await p.click('#btn-about'); await p.waitForTimeout(300); await shot('about'); await p.close();
}
await b.close();
