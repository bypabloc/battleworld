// Measures the cost of a frame: node tests/perf.mjs [label] [n,n...]. Needs the preview server on :4173 (or URL=...).
// Triangles are counted from the WebGL calls themselves, per pass, so any build can be compared with any other.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const [label = 'now', only = '0,14,19,37,41'] = process.argv.slice(2), url = process.env.URL_BASE || 'http://localhost:4173', shots = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const hook = () => {
  const P = WebGL2RenderingContext.prototype, c = (window.__c = { frame: 0, tris: {}, calls: 0, bytes: 0 }), sizes = new WeakMap(), bound = {}; let pass = 0;
  const wrap = (k, f) => { const was = P[k]; P[k] = function (...a) { f.call(this, ...a); return was.apply(this, a); }; };
  wrap('viewport', (x, y, w) => { pass = w; });
  wrap('bindBuffer', (t, b) => { bound[t] = b; });
  wrap('bufferData', (t, d) => { const n = typeof d === 'number' ? d : d?.byteLength ?? 0, b = bound[t]; if (b) { c.bytes += n - (sizes.get(b) ?? 0); sizes.set(b, n); } });
  const was = P.deleteBuffer; P.deleteBuffer = function (b) { if (b) c.bytes -= sizes.get(b) ?? 0; return was.call(this, b); };
  const add = (m, n) => { c.calls++; if (m === 4) c.tris[pass] = (c.tris[pass] ?? 0) + n / 3; };
  wrap('drawElements', (m, n) => add(m, n)); wrap('drawArrays', (m, _f, n) => add(m, n));
  wrap('drawElementsInstanced', (m, n, _t, _o, i) => add(m, n * i)); wrap('drawArraysInstanced', (m, _f, n, i) => add(m, n * i));
  const ext = P.getExtension; P.getExtension = function (k) { const e = ext.call(this, k); if (k === 'WEBGL_multi_draw' && e && !e.seen) { e.seen = true; const was = e.multiDrawElementsWEBGL.bind(e); e.multiDrawElementsWEBGL = (m, n, o, ...x) => { let s = 0; for (let i = 0; i < x[3]; i++) s += n[o + i]; add(m, s); was(m, n, o, ...x); }; } return e; };
  // three.js takes requestAnimationFrame from the window; only callbacks that draw count as frames.
  const raf = window.requestAnimationFrame.bind(window); c.ms = []; window.requestAnimationFrame = (f) => raf((t) => { const calls = c.calls, t0 = performance.now(); f(t); if (c.calls > calls) { c.frame++; c.ms.push(performance.now() - t0); (c.at ??= []).push(t); } });
};
const rows = [];
for (const phone of process.env.PHONE ? [true] : [false, true]) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); await p.addInitScript(hook); let net = 0; await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', (e) => { net += e.encodedDataLength; });
  p.on('pageerror', (e) => console.log('pageerror', String(e))); p.on('console', (m) => { if (m.type() === 'error') console.log('error', m.text().slice(0, 400)); });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t0 = Date.now(); await p.goto(url + '/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); const ready = Date.now() - t0;
  if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); await p.waitForTimeout(phone ? 14000 : 9000);
  // The automatic drop in quality is turned off, so every build is measured with the same settings.
  await p.evaluate((rest) => { window.bw.world.adapt = () => {}; if (!rest) window.bw.world.awake = 1e12; }, !!process.env.REST);
  for (const n of only.split(',').map(Number)) {
    if (n) await p.evaluate((k) => window.bw.select(k, { focus: false }), n); await p.waitForTimeout(phone ? 9000 : 6000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 });
    await p.waitForTimeout(2500);
    const move = process.env.MOVE; const r = await p.evaluate(async (move) => {
      const c = window.__c, w = window.bw.world; c.frame = 0; c.tris = {}; c.calls = 0; c.ms = []; c.at = []; let on = true;
      if (move) { const go = () => { w.camera.view.lon += 0.02; if (on) setTimeout(go, 8); }; go(); }
      await new Promise((f) => setTimeout(f, 3000)); on = false; const ms = [...c.ms].sort((a, b) => a - b), gap = c.at.slice(1).map((t, i) => t - c.at[i]).sort((a, b) => a - b);
      return { frames: c.frame, tris: Object.fromEntries(Object.entries(c.tris).map(([k, v]) => [k, Math.round(v / c.frame / 1000)])), calls: Math.round(c.calls / c.frame), js: +ms[ms.length >> 1].toFixed(1), gap: +(gap.reduce((s, x) => s + x, 0) / gap.length).toFixed(1), p95: +gap[Math.floor(gap.length * 0.95)].toFixed(1), mb: Math.round(c.bytes / 1e6), q: w.quality };
    }, move);
    const sum = Object.values(r.tris).reduce((s, x) => s + x, 0); rows.push({ on: phone ? 'phone' : 'pc', n, kTris: sum, ...r, tris: JSON.stringify(r.tris), ready, netKB: Math.round(net / 1024) });
    if (shots) { mkdirSync(shots, { recursive: true }); await p.screenshot({ path: `${shots}/${label}-${phone ? 'm' : 'd'}${n}.png` }); }
  }
  await ctx.close();
}
console.table(rows); writeFileSync(new URL(`./.perf-${label}.json`, import.meta.url), JSON.stringify(rows)); await browser.close();
