// Renders every domain from the running preview (:4173).
//   node tests/capture-domains.mjs stills <dir> [n,n]  one jpg each, plus sheet-N.jpg contact sheets
//   node tests/capture-domains.mjs near <dir> [n,n]     the same, close to the monument; a third argument takes that many frames
//   node tests/capture-domains.mjs research          map-scene.webp and map-unseal.webp into research/domains/<slug>/images
import { chromium } from '@playwright/test';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
const [mode, out, only, shots = '1'] = process.argv.slice(2);
const geo = JSON.parse(readFileSync(new URL('../src/data/geo.json', import.meta.url))).domains;
const W = 900, H = 600;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
await p.goto('http://localhost:4173/?debug'); await p.waitForSelector('body.ready');
await p.click('#enter-safe'); await p.waitForTimeout(3800);
await p.addStyleTag({ content: '.panel,.tools,.masthead,#calendar{visibility:hidden!important}#labels span:not(.sel){display:none}' });
const list = await p.evaluate(() => [...document.querySelectorAll('#index [data-n]')].map((x) => [+x.dataset.n, x.querySelector('b').textContent]).sort((a, c) => a[0] - c[0]));
const cells = [], pick = only?.split(',').map(Number);
for (const [n, name] of list) {
  if (pick && !pick.includes(n)) continue;
  // Everything open except the subject, so the animation shows only its seal breaking.
  const slug = await p.evaluate(([k, animate]) => {
    const w = window.bw.world, all = new Set(Array.from({ length: 42 }, (_, i) => i + 1));
    if (animate) all.delete(k);
    w.setOpened(all, true); w.state[k * 4 + 1] = animate ? 0 : 1;
    window.bw.select(k, { focus: false });
    const v = { ...w.camera.fly?.to }; const c = w.camera; c.inset = { left: 0, right: 0, top: 0, bottom: 0 }; c.cur = { ...c.inset };
    c.fly = null; c.view = { ...v, zoom: Math.min(0.86, Math.max(0.55, k === 42 ? 0.8 : v.zoom === 0.42 ? 0.75 : v.zoom)) };
    return location.hash.slice(2);
  }, [n, mode === 'research']);
  if (mode === 'near' && geo[n]) { const g = geo[n], s = Math.min(0.12, Math.max(0.038, g.inner * 0.47)); await p.evaluate(([lon, lat, k]) => { window.bw.world.camera.view = { lon, lat: lat + k * 6, alt: k * 0.55, zoom: Math.log(0.36 / (k * 0.55)) / 1.966 }; }, [g.lon, g.lat, s]); }
  await p.waitForTimeout(mode === 'near' ? 1800 : 900); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 90000 }).catch(() => console.log('sin esculpir', n));
  if (mode === 'near' && +shots > 1) { mkdirSync(out, { recursive: true }); for (let i = 0; i < +shots; i++) { await p.screenshot({ path: `${out}/d${n}-${i}.jpg`, type: 'jpeg', quality: 90 }); await p.waitForTimeout(500); } continue; }
  if (mode === 'stills' || mode === 'near') { mkdirSync(out, { recursive: true }); const png = await p.screenshot(); await sharp(png).jpeg({ quality: 90 }).toFile(`${out}/d${String(n).padStart(2, '0')}.jpg`); cells.push(await sharp(png).resize(450, 300).toBuffer()); continue; }
  const dir = `../../research/domains/${slug}/images`; if (!existsSync(`../../research/domains/${slug}`)) { console.log('sin carpeta', slug); continue; }
  mkdirSync(dir, { recursive: true });
  const frames = [];
  await p.evaluate((k) => { const w = window.bw.world; const s = new Set(w.opened); s.add(k); w.setOpened(s); }, n);
  const t0 = Date.now(); const stamps = [];
  while (Date.now() - t0 < 2300) { frames.push(await p.screenshot({ type: 'jpeg', quality: 88 })); stamps.push(Date.now() - t0); }
  await p.waitForTimeout(700); const last = await p.screenshot(); frames.push(last);
  const small = await Promise.all(frames.map((f) => sharp(f).resize(600, 400).png().toBuffer()));
  const delay = stamps.map((t, i) => (stamps[i + 1] ?? t + 120) - t).concat(1800);
  await sharp(small, { join: { animated: true } }).webp({ quality: 72, delay, loop: 0 }).toFile(`${dir}/map-unseal.webp`);
  await sharp(last).webp({ quality: 88 }).toFile(`${dir}/map-scene.webp`);
  console.log(n, name, frames.length);
}
for (let i = 0; i < cells.length; i += 12) await sharp({ create: { width: 1350, height: 1200, channels: 3, background: '#111' } }).composite(cells.slice(i, i + 12).map((c, j) => ({ input: c, left: (j % 3) * 450, top: Math.floor(j / 3) * 300 }))).jpeg({ quality: 86 }).toFile(`${out}/sheet-${i / 12 + 1}.jpg`);
await b.close();
