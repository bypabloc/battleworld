// Where the main thread spends its time on the simulated phone: node tests/profile.mjs <url> [n]. Build with --minify false to read the names.
import { chromium } from '@playwright/test';
const [url = 'http://localhost:4173', n = '0'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all');
await p.evaluate(() => { window.bw.world.adapt = () => {}; window.bw.world.awake = 1e12; }); await p.waitForTimeout(8000);
if (+n) await p.evaluate((k) => window.bw.select(k, { focus: false }), +n); await p.waitForTimeout(6000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
const frames = await p.evaluate(async () => { const w = window.bw.world, a = w.frames; await new Promise((f) => setTimeout(f, 5000)); return w.frames - a; });
const { profile } = await cdp.send('Profiler.stop'), self = new Map(), byId = new Map(profile.nodes.map((x) => [x.id, x])), total = new Map(), parent = new Map();
for (const x of profile.nodes) for (const c of x.children ?? []) parent.set(c, x.id);
const name = (x) => `${x.callFrame.functionName || '(anonymous)'}:${x.callFrame.lineNumber + 1}`;
profile.samples.forEach((id, i) => { const t = profile.timeDeltas[i] / 1000; let x = byId.get(id); self.set(name(x), (self.get(name(x)) ?? 0) + t); const seen = new Set(); for (let k = id; k !== undefined; k = parent.get(k)) { const q = name(byId.get(k)); if (!seen.has(q)) { seen.add(q); total.set(q, (total.get(q) ?? 0) + t); } } });
const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([q, t]) => `${(t / frames).toFixed(2)} ms  ${q}`).join('\n');
console.log(`frames ${frames}\n-- self, per frame\n${top(self, 28)}\n-- with callees, per frame\n${top(total, 40)}`); await browser.close();
