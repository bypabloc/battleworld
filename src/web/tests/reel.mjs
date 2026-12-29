// Watches one domain move: node tests/reel.mjs <outDir> <n> [name] [zoom] [alt] [turn] [frames] [gap ms] [url]. Writes one numbered capture per step.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [out, n = '3', name = 'reel', zoom = '1', alt = '0.1', turn = '0', frames = '6', gap = '400', url = 'http://localhost:4173'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } }); p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all');
await p.evaluate((n) => window.bw.select(n, { focus: false }), +n); await p.waitForTimeout(5000);
await p.addStyleTag({ content: 'body > :not(main) { display: none !important; } #labels { display: none; }' });
await p.evaluate(({ zoom, alt, turn }) => { const c = window.bw.world.camera; c.inset.right = 0; c.flyTo({ zoom, alt }, 0.1); if (turn) c.orbit(turn); }, { zoom: +zoom, alt: +alt, turn: +turn });
await p.waitForTimeout(4000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(1500);
for (let i = 0; i < +frames; i++) { await p.screenshot({ path: `${out}/${name}-${String(i).padStart(2, '0')}.png` }); await p.waitForTimeout(+gap); }
await b.close();
