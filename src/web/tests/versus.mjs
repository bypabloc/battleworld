// Frame time of two builds on the simulated phone, measured in turns so that a busy machine weighs on both alike:
// node tests/versus.mjs <url a> <url b> [n,n...] [rounds]
import { chromium } from '@playwright/test';
const [a, b, only = '0,14,19,41', rounds = '7'] = process.argv.slice(2), rows = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const hook = () => {
  const c = (window.__c = { on: true, held: null, calls: 0, at: [], js: [] }), P = WebGL2RenderingContext.prototype, raf = window.requestAnimationFrame.bind(window);
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const was = P[k]; P[k] = function (...x) { c.calls++; return was.apply(this, x); }; }
  const ext = P.getExtension; P.getExtension = function (k) { const e = ext.call(this, k); if (k === 'WEBGL_multi_draw' && e && !e.seen) { e.seen = true; const was = e.multiDrawElementsWEBGL.bind(e); e.multiDrawElementsWEBGL = (...x) => { c.calls++; was(...x); }; } return e; };
  const run = (f) => raf((t) => { if (!c.on) { c.held = f; return; } const n = c.calls, t0 = performance.now(); f(t); if (c.calls > n) { c.at.push(t); c.js.push(performance.now() - t0); } }); window.requestAnimationFrame = run;
  window.__go = (on) => { c.on = on; if (on && c.held) { const f = c.held; c.held = null; run(f); } };
};
const pages = [];
for (const url of [a, b]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); await p.addInitScript(hook); p.on('pageerror', (e) => console.log('pageerror', url, String(e)));
  await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); await p.waitForTimeout(9000);
  await p.evaluate(() => { window.bw.world.adapt = () => {}; window.bw.world.awake = 1e12; }); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await p.evaluate(() => window.__go(false)); pages.push(p);
}
const mid = (x) => [...x].sort((p, q) => p - q)[x.length >> 1], got = {};
for (const n of only.split(',').map(Number)) {
  for (const p of pages) { await p.evaluate((k) => { window.__go(true); if (k) window.bw.select(k, { focus: false }); }, n); await p.waitForTimeout(n ? 7000 : 1000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 }); await p.evaluate(() => window.__go(false)); }
  const all = [[], []];
  for (let i = 0; i < +rounds; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) {
    all[k].push(await pages[k].evaluate(async () => { const c = window.__c; window.__go(true); await new Promise((f) => setTimeout(f, 400)); c.at = []; c.js = []; c.calls = 0; await new Promise((f) => setTimeout(f, 1800)); window.__go(false); const g = c.at.slice(1).map((t, i) => t - c.at[i]).sort((x, y) => x - y), j = [...c.js].sort((x, y) => x - y); return { gap: g.reduce((s, x) => s + x, 0) / g.length, p95: g[Math.floor(g.length * 0.95)], js: j[j.length >> 1], calls: c.calls / c.at.length }; }));
  }
  all.forEach((r, k) => { const f = (q) => +mid(r.map((x) => x[q])).toFixed(1), gap = f('gap'); rows.push({ build: k ? 'b' : 'a', n, fps: Math.round(1000 / gap), best: Math.round(1000 / Math.min(...r.map((x) => x.gap))), worst: Math.round(1000 / Math.max(...r.map((x) => x.gap))), gap, p95: f('p95'), js: f('js'), calls: Math.round(f('calls')) }); });
}
console.table(rows); await browser.close();
