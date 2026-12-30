// Share image (1200x630 JPG) of the planet, no interface: node tests/share-image.mjs [out.jpg]. Needs a server on BW_URL (default :4173).
// Author: Pablo Contreras · 2026/12/30
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'public/share.jpg', url = process.env.BW_URL ?? 'http://localhost:4173/?debug';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'es-419' });
await page.goto(url);
await page.waitForSelector('body.ready, body.no-webgl', { timeout: 60000 });
await page.waitForTimeout(900);
await page.click('#enter-all');
await page.waitForTimeout(6000);
// Leaves room above and below the planet, so that the moon and the tallest monuments are not cut.
await page.evaluate(() => { window.bw.world.camera.inset = { left: 0, right: 0, top: 70, bottom: 70 }; });
await page.waitForTimeout(2500);
await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  for (const el of document.querySelectorAll('body *')) if (!el.contains(canvas) && !canvas.contains(el)) el.style.display = 'none';
  document.body.style.background = '#16261f';
});
await page.waitForTimeout(500);
await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
await browser.close();
console.log('saved', out);
