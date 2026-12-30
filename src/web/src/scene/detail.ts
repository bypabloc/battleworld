import * as THREE from 'three';
import { place } from './camera';
import type { Level } from './lighten';
import type { Lightened, Patch } from './patches.worker';

/**
 * Level of detail by error: every mesh carries lighter versions of itself, and each pass draws the lightest one that
 * strays less than about a pixel. The pipeline aims `lens` before each pass.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export const lens = { eye: new THREE.Vector3(), k: 0, sun: false, /** Domain being looked at, 0 for none. */ focus: 0 };
/** Aims the lens for a camera: `slack` is the error allowed, in pixels of a picture `height` tall. */
export function aim(cam: THREE.PerspectiveCamera, height: number, slack: number) { lens.sun = false; lens.k = (2 * slack) / (cam.projectionMatrix.elements[5] * height); lens.eye.setFromMatrixPosition(cam.matrixWorld); }
/** Aims it for the shadow map, where every texel covers the same ground. */
export function aimSun(texel: number, slack: number) { lens.sun = true; lens.k = texel * slack; }
/** Error allowed at a sphere, in globe radii. `above` is how far the eye is from the highest point around, when known. */
export const allowed = (s: THREE.Sphere, above = 0.04) => (lens.sun ? lens.k : lens.k * Math.max(0.04, above, lens.eye.distanceTo(s.center) - s.radius));
const lightest = (levels: Level[], error: number) => { let l = levels[0]; for (const q of levels) if (q.e <= error) l = q; return l; };
export function draw(g: THREE.BufferGeometry, error: number) {
  const levels = g.userData.levels as Level[] | undefined; if (!levels) return; const l = lightest(levels, error); g.setDrawRange(l.start, l.count);
}
/** Index attribute with the smallest type that fits. */
export const indexOf = (idx: Uint32Array, vertices: number) => new THREE.BufferAttribute(vertices < 65536 ? new Uint16Array(idx) : idx, 1);

/** A mesh whose bounds are kept by hand, since its shader decides where it stands. */
export class Bounded extends THREE.Mesh { boundingSphere = new THREE.Sphere(); }

type Arrays = Patch['data'];
interface Tile { id: number; n: number; mesh: Bounded; dir: THREE.Vector3; /** Angle from the middle to the farthest corner. */ wide: number; top: number; flat: THREE.Sphere; data: Arrays | null; idx: Uint32Array; light: Lightened | null }
const OCCLUDER = 0.965, ground = (n: number) => Math.acos(Math.min(1, OCCLUDER / n));

/** Scenery or ground cut into tiles, so that whatever is out of sight costs nothing. */
export class Tiles {
  readonly group = new THREE.Group(); private tiles: Tile[] = []; private workers = new Set<Worker>(); private queue: Tile[] = []; private idle: Worker[] = [];
  /** Tiles may still arrive until `finish` is called; `lit` is set once lightening has started. */
  private complete = false; private lit = false; private failed = false;
  /** `sealed` tiles have no size until their domain opens. */
  constructor(private make: (data: Record<string, Patch['data'][string]['a']>, count: number) => THREE.BufferGeometry, private material: THREE.Material, private depth: THREE.Material, private reach: number, private rise: number, private sealed: boolean) {}

  /** `m` is measured in advance by a worker when the tile comes from one; otherwise it is measured here. */
  add(n: number, data: Arrays, idx: Uint32Array, m: Measure = measure(data, this.sealed, this.rise)) {
    const mesh = new Bounded(this.build(Object.fromEntries(Object.entries(data).map(([k, a]) => [k, a.a])), idx, [{ e: 0, start: 0, count: idx.length }]), this.material);
    const dir = new THREE.Vector3(...m.dir), flat = new THREE.Sphere(new THREE.Vector3(m.flat[0], m.flat[1], 0), m.flat[2]);
    const tile: Tile = { id: this.tiles.length, n, mesh, dir, wide: m.wide, top: m.top, flat, data, idx, light: null }; mesh.userData.depth = this.depth; mesh.onBeforeRender = () => draw(mesh.geometry, allowed(mesh.boundingSphere, this.above(tile)));
    this.tiles.push(tile); this.group.add(mesh); if (this.lit) { this.queue.push(tile); this.feed(); }
  }
  /** Says that no more tiles will be added; the lightened tiles are joined once the last one comes back. */
  finish() { this.complete = true; this.feed(); }
  /** A stand-in with the same material and no triangles, so that a program can be compiled before any tile exists. */
  probe() { const m = new Bounded(new THREE.BufferGeometry(), this.material); m.userData.depth = this.depth; return m; }
  private flatness = 0;
  private above(t: Tile) { return this.flatness > 0.5 ? lens.eye.z - (t.top - 1) : this.flatness > 0 ? 0 : lens.eye.length() - t.top; }
  private build(data: Record<string, Patch['data'][string]['a']>, idx: Uint32Array, levels: Level[]) { const g = this.make(data, idx.length); g.setIndex(indexOf(idx, data.aGeo.length / 2)); g.userData.levels = levels; return g; }

  /** Sends every tile to the workers that lighten it, those in sight first; until they answer, the tile is drawn whole. */
  lighten() {
    if (this.lit) return; this.lit = true; this.queue = [...this.tiles]; const crew = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 3));
    for (let i = 0; i < crew; i++) {
      const w = new Worker(new URL('./patches.worker.ts', import.meta.url), { type: 'module' }); this.workers.add(w); this.idle.push(w);
      w.onmessage = ({ data: d }: MessageEvent<Lightened>) => { const t = this.tiles[d.id], old = t.mesh.geometry; t.mesh.geometry = this.build(d.data, d.idx, d.levels); old.dispose(); t.data = null; t.idx = EMPTY; t.light = d; this.idle.push(w); this.feed(); };
      w.onerror = (e) => { console.error('patch worker', e.message); this.failed = true; this.idle = this.idle.filter((x) => x !== w); this.leave(w); };
    }
    this.feed();
  }
  /** Hands queued tiles to idle workers, nearest and in sight first; once no tile is coming, the idle workers leave. */
  private feed() {
    const score = (t: Tile) => (t.mesh.visible ? 0 : 100) + (t.n === lens.focus ? -50 : 0) + t.mesh.boundingSphere.center.distanceTo(lens.eye);
    while (this.idle.length && this.queue.length) {
      let k = 0, best = Infinity; this.queue.forEach((t, q) => { const x = score(t); if (x < best) { best = x; k = q; } });
      const [t] = this.queue.splice(k, 1), w = this.idle.pop()!; w.postMessage({ id: t.id, data: t.data!, idx: t.idx, reach: this.reach } satisfies Patch);
    }
    if (this.complete && !this.queue.length) while (this.idle.length) this.leave(this.idle.pop()!);
  }
  private leave(w: Worker) { w.terminate(); this.workers.delete(w); if (!this.workers.size && !this.failed && this.complete) this.join(); }
  /** Busy until every tile is in and lightened; with the tiles in, a worker that is still out keeps it busy. */
  get busy() { return !this.complete || this.workers.size > 0; }

  /** Puts the lightened tiles in one buffer, so that all those in sight go out in a single call instead of one each. */
  private join() {
    if (!this.tiles.length) return;
    const lights = this.tiles.map((t) => t.light!), data: Lightened['data'] = {}, count = lights.map((l) => l.data.aGeo.length / 2), N = count.reduce((s, x) => s + x, 0), idx = new Uint32Array(lights.reduce((s, l) => s + l.idx.length, 0));
    for (const [k, a] of Object.entries(lights[0].data)) { const n = a.length / count[0], all = new (a.constructor as new (n: number) => typeof a)(N * n); let o = 0; for (const l of lights) { all.set(l.data[k], o); o += l.data[k].length; } data[k] = all; }
    let v = 0, o = 0; const levels = lights.map((l, i) => { const own = l.levels.map((q) => ({ ...q, start: q.start + o })); for (let j = 0; j < l.idx.length; j++) idx[o++] = l.idx[j] + v; v += count[i]; return own; });
    const mesh = new THREE.Mesh(this.build(data, idx, []), this.material), starts = new Int32Array(this.tiles.length), counts = new Int32Array(this.tiles.length), view = new THREE.Frustum(), m = new THREE.Matrix4(), far = new Float32Array(this.tiles.length); let seen = 0;
    mesh.frustumCulled = false; mesh.userData.depth = this.depth;
    mesh.onBeforeRender = (_r, _s, cam) => {
      view.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const t of this.tiles) far[t.id] = t.mesh.boundingSphere.center.distanceToSquared(lens.eye);
      const show = this.tiles.filter((t) => t.mesh.visible && (!t.mesh.frustumCulled || view.intersectsSphere(t.mesh.boundingSphere))); if (!lens.sun) show.sort((a, b) => far[a.id] - far[b.id]);
      seen = 0; for (const t of show) { const l = lightest(levels[t.id], allowed(t.mesh.boundingSphere, this.above(t)) * this.slack(t)); if (l.count) { starts[seen] = l.start; counts[seen++] = l.count; } }
      mesh.geometry.setDrawRange(seen ? starts[0] : 0, seen ? counts[0] : 0);
    };
    // three.js draws the first tile; its program and buffers are still bound when this runs, so the rest only need the call.
    mesh.onAfterRender = (r) => {
      if (seen < 2) return; const gl = r.getContext() as WebGL2RenderingContext, multi = gl.getExtension('WEBGL_multi_draw'), size = N < 65536 ? 2 : 4, type = size === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT; for (let i = 1; i < seen; i++) starts[i] *= size;
      if (multi) multi.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 1, type, starts, 1, seen - 1); else for (let i = 1; i < seen; i++) gl.drawElements(gl.TRIANGLES, counts[i], type, starts[i]);
    };
    for (const t of this.tiles) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.light = null; } this.group.add(mesh);
  }

  /** Scenery round the domain being looked at is dimmed, so it may stray a little more, still less than a pixel. */
  private slack(t: Tile) { return this.sealed && lens.focus && t.n !== lens.focus ? 2.6 : 1; }

  /** Hides what the globe covers. `state` holds lift and firing of each domain, four numbers apiece. */
  update(eye: THREE.Vector3, flat: number, state: Float32Array) {
    this.flatness = flat; const d = eye.length(), horizon = ground(d);
    for (const t of this.tiles) {
      const lift = Math.max(0, state[t.n * 4]), s = t.mesh.boundingSphere, open = !this.sealed || state[t.n * 4 + 1] > 0.5;
      if (flat > 0 && flat < 1) { t.mesh.visible = open; t.mesh.frustumCulled = false; s.center.copy(t.dir).lerp(t.flat.center, flat); s.radius = Math.max(t.wide, t.flat.radius) + lift; continue; }
      t.mesh.frustumCulled = true;
      if (flat) { s.copy(t.flat); s.radius += lift; t.mesh.visible = open; continue; }
      s.center.copy(t.dir); s.radius = 2 * Math.sin(Math.min(Math.PI, t.wide) / 2) + Math.max(t.top - 1, 0.055) + lift; t.mesh.visible = open && Math.acos(Math.max(-1, Math.min(1, t.dir.dot(eye) / d))) < t.wide + horizon + ground(t.top + lift);
    }
  }
}
/** Where a tile sits, from its corners: the direction of its middle, its angular and height reach, and its flat footprint (centre and radius). Plain numbers, so a worker can measure. */
export interface Measure { dir: [number, number, number]; wide: number; top: number; flat: [number, number, number] }
export function measure(data: Arrays, sealed: boolean, rise: number): Measure {
  const geo = data.aGeo.a, h = data.aH.a, pos = sealed ? data.position.a : null, N = geo.length / 2, dir = new THREE.Vector3(), v = new THREE.Vector3(), lo = [9, 9], hi = [-9, -9]; let wide = 0, top = 1, last = '';
  const at = (i: number) => { const c = Math.cos(geo[i * 2 + 1]); return v.set(c * Math.sin(geo[i * 2]), Math.sin(geo[i * 2 + 1]), c * Math.cos(geo[i * 2])); };
  for (let i = 0; i < N; i++) dir.add(at(i)); dir.normalize();
  for (let i = 0; i < N; i++) {
    const x = pos ? pos[i * 3] : 0, y = pos ? pos[i * 3 + 1] : 0, z = pos ? pos[i * 3 + 2] : 0, r = Math.hypot(x, y); wide = Math.max(wide, Math.acos(Math.min(1, at(i).dot(dir))) + r); top = Math.max(top, 1 + (h[i] / 255 - 0.25) * rise + z);
    const key = `${geo[i * 2]},${geo[i * 2 + 1]}`; if (key !== last) { last = key; const D = 180 / Math.PI, p = place(geo[i * 2] * D, geo[i * 2 + 1] * D, 1, 1).p; at2[0] = p.x; at2[1] = p.y; } for (let j = 0; j < 2; j++) { lo[j] = Math.min(lo[j], at2[j] - r); hi[j] = Math.max(hi[j], at2[j] + r); }
  }
  const flatTop = top - 1; wide += 0.006; top += 0.01; // flags, clouds and orbs move a little beyond their modelled shape
  return { dir: dir.toArray() as [number, number, number], wide, top, flat: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2 + flatTop + 0.06] };
}
const at2 = [0, 0], EMPTY = new Uint32Array();

/** Cuts a mesh into parts by the key of the first corner of each triangle. */
export function cut(data: Arrays, idx: ArrayLike<number>, key: (v: number) => number): Map<number, { data: Arrays; idx: Uint32Array }> {
  const parts = new Map<number, number[]>(); for (let i = 0; i < idx.length; i += 3) { const k = key(idx[i]); let p = parts.get(k); if (!p) parts.set(k, (p = [])); p.push(idx[i], idx[i + 1], idx[i + 2]); }
  const first = Object.values(data)[0], use = new Int32Array(first.a.length / first.n), out = new Map<number, { data: Arrays; idx: Uint32Array }>();
  for (const [k, p] of parts) {
    use.fill(-1); const from: number[] = [], id = new Uint32Array(p.length); p.forEach((v, i) => { if (use[v] < 0) { use[v] = from.length; from.push(v); } id[i] = use[v]; });
    out.set(k, { idx: id, data: Object.fromEntries(Object.entries(data).map(([name, { a, n }]) => { const b = new (a.constructor as new (n: number) => typeof a)(from.length * n); from.forEach((v, i) => { for (let j = 0; j < n; j++) b[i * n + j] = a[v * n + j]; }); return [name, { a: b, n }]; })) });
  }
  return out;
}
