// Splits the triangles of one view by layer: node tests/weigh.mjs <n> [phone]. Needs the preview server on :4173.
import { chromium } from '@playwright/test';
const [n = '27', phone] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext(phone ? { viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.on('pageerror', (e) => console.log(String(e)));
await p.goto('http://localhost:4173/?debug&fecha=2027-12-31'); await p.waitForSelector('body.ready', { timeout: 120000 }); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); await p.waitForTimeout(9000);
await p.evaluate((n) => { window.bw.world.adapt = () => {}; window.bw.world.awake = 1e12; window.bw.select(n, { focus: false }); }, +n); await p.waitForTimeout(9000); await p.waitForFunction(() => !window.bw.world.sculpting, null, { timeout: 120000 }); await p.waitForTimeout(3000);
console.log(await p.evaluate(async () => {
  const w = window.bw.world, P = WebGL2RenderingContext.prototype; let sum = 0; const was = P.drawElements; P.drawElements = function (m, n, ...a) { if (m === 4) sum += n / 3; return was.call(this, m, n, ...a); };
  const gl = document.querySelector('canvas').getContext('webgl2'), e = gl.getExtension('WEBGL_multi_draw'), wm = Object.getPrototypeOf(e).multiDrawElementsWEBGL; Object.getPrototypeOf(e).multiDrawElementsWEBGL = function (m, c, o, ...x) { for (let i = 0; i < x[3]; i++) sum += c[o + i] / 3; return wm.call(this, m, c, o, ...x); };
  const measure = async () => { await new Promise((f) => setTimeout(f, 300)); sum = 0; let k = 0; await new Promise((f) => { const g = () => (++k < 60 ? requestAnimationFrame(g) : f()); requestAnimationFrame(g); }); return Math.round(sum / 60 / 1000); };
  const all = await measure(), out = ['all ' + all], layers = w.scene.children.map((o, i) => [o.children[0]?.name || o.name || o.type + i, o]);
  for (const [name, o] of layers) { if (!o.visible) continue; const parent = o.parent, at = parent.children.indexOf(o); parent.children.splice(at, 1); out.push(name + ' ' + (all - (await measure()))); parent.children.splice(at, 0, o); }
  const T = w.tiles[1].tiles, hide = (n, on) => { for (const t of T) if (t.n === n) { if (on) Object.defineProperty(t.mesh, 'visible', { get: () => false, set() {}, configurable: true }); else { delete t.mesh.visible; t.mesh.visible = true; } } };
  for (const n of new Set(T.filter((t) => t.mesh.visible).map((t) => t.n))) { hide(n, true); const d = all - (await measure()); hide(n, false); if (d > 4) out.push(`  built `+n+' '+d); }
  for (const q of w.landmarks.props) if (q.mesh.visible) out.push(`  ${q.at.name} (${q.at.n}) ${Math.round(q.mesh.geometry.drawRange.count / 3000)} of ${Math.round(q.mesh.geometry.index.count / 3000)}`);
  for (const [n, t] of w.actors.troupes) for (const a of t.actors) if (a.mesh?.visible) out.push(`  ${a.name} (${n}) ${Math.round(a.mesh.geometry.drawRange.count / 3000)}`);
  return out.join('\n');
}));
await b.close();
