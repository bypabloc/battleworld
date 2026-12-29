import * as THREE from 'three';
import geo from '../data/geo.json';
import { wallLatitude } from './wall';
import { LIGHT, NOISE, PLACE } from './glsl';
import { MAT, MATERIAL } from './materials';
import { REL, type Field, type Shared } from './planet';

export type Kind = 'limb' | 'torso' | 'box' | 'cyl' | 'hex' | 'cone' | 'pyr' | 'dome' | 'rock' | 'leaf' | 'blob' | 'mount' | 'ring' | 'roof';
export interface Opt { rx?: number; ry?: number; rz?: number; glow?: number; force?: boolean; mat?: number }

/** Rounded and organic kinds keep smooth normals; the rest are faceted. */
interface Solid { p: Float32Array; n: Float32Array; round: boolean }
const solid = (g: THREE.BufferGeometry, smooth: boolean, round = smooth): Solid => {
  if (smooth && !g.attributes.normal) g.computeVertexNormals();
  const x = g.index ? g.toNonIndexed() : g; if (!smooth) x.computeVertexNormals();
  return { p: x.attributes.position.array as Float32Array, n: x.attributes.normal.array as Float32Array, round };
};
const up = (g: THREE.BufferGeometry, lift = 0) => g.rotateX(Math.PI / 2).translate(0, 0, lift);
/** Pushes the vertices of a sphere in and out so it reads as stone or leaves, then re-smooths it. */
function lumpy(detail: number, amount: number, freq: number) {
  const g = new THREE.IcosahedronGeometry(0.5, detail), a = g.attributes.position, n = new Float32Array(a.count * 3), sum = new Map<string, THREE.Vector3>(), v = new THREE.Vector3();
  const key = (i: number) => [a.getX(i), a.getY(i), a.getZ(i)].map((q) => q.toFixed(3)).join();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = 1 + amount * (Math.sin(v.x * freq + 1.3) * Math.sin(v.y * freq * 1.3 + 0.4) + 0.6 * Math.sin(v.z * freq * 1.9 + v.x * freq)); a.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  const f = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < a.count; i += 3) { f.forEach((q, j) => q.fromBufferAttribute(a, i + j)); const c = f[1].clone().sub(f[0]).cross(f[2].clone().sub(f[0])); for (let j = 0; j < 3; j++) { const s = key(i + j); sum.set(s, (sum.get(s) ?? new THREE.Vector3()).add(c)); } }
  for (let i = 0; i < a.count; i++) sum.get(key(i))!.clone().normalize().toArray(n, i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g.translate(0, 0, 0.5);
}
// Unit solids: footprint 1 x 1 centred on the origin, base at z = 0, height 1.
const SOLID: Record<Kind, Solid> = {
  box: solid(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), false),
  cyl: solid(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 18), 0.5), true),
  hex: solid(up(new THREE.CylinderGeometry(0.42, 0.5, 1, 6), 0.5), false),
  cone: solid(up(new THREE.ConeGeometry(0.5, 1, 12, 1, true), 0.5), true),
  pyr: solid(up(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4), 0.5), false),
  dome: solid(up(new THREE.SphereGeometry(0.5, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)).scale(1, 1, 2), true),
  rock: solid(lumpy(2, 0.16, 7), true, false),
  leaf: solid(lumpy(2, 0.2, 13), true, false),
  blob: solid(new THREE.IcosahedronGeometry(0.5, 2).translate(0, 0, 0.5), true, false),
  ring: solid(new THREE.TorusGeometry(0.44, 0.06, 8, 36), true, false),
  mount: solid(up(new THREE.LatheGeometry([[0.5, 0], [0.4, 0.13], [0.3, 0.32], [0.215, 0.56], [0.15, 0.82], [0.12, 1], [0.1, 0.98], [0.085, 0.84]].map(([x, y]) => new THREE.Vector2(x, y)), 28)), true),
  limb: solid(up(new THREE.LatheGeometry([[0, 0], [0.32, 0.03], [0.43, 0.12], [0.46, 0.35], [0.5, 0.66], [0.45, 0.88], [0.28, 0.98], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 9)), true),
  torso: solid(up(new THREE.LatheGeometry([[0, 0], [0.38, 0], [0.41, 0.1], [0.36, 0.3], [0.43, 0.55], [0.5, 0.78], [0.42, 0.93], [0.17, 1], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 14)), true),
  roof: (() => {
    const a = [-0.5, -0.5, 0], b = [0.5, -0.5, 0], c = [0.5, 0.5, 0], d = [-0.5, 0.5, 0], e = [-0.5, 0, 1], f = [0.5, 0, 1];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, f, a, f, e, c, d, e, c, e, f, b, c, f, d, a, e].flat(), 3)); return solid(g, false);
  })(),
};
/** Chamfered box as signs plus the one axis left uninset, so any size is plain arithmetic: x, y, z, axis, normal. */
const CHAMFER: number[][] = (() => {
  type V = [number, number, number, number]; const out: number[][] = [];
  const face = (o: number[], ...q: V[]) => {
    const L = Math.hypot(...o), at = (v: V) => new THREE.Vector3(...[0, 1, 2].map((i) => v[i] * (i === v[3] ? 1 : 0.8))), p = at(q[0]);
    if (at(q[1]).sub(p).cross(at(q[2]).sub(p)).dot(new THREE.Vector3(...o)) < 0) q.reverse();
    for (let i = 2; i < q.length; i++) for (const r of [q[0], q[i - 1], q[i]]) out.push([...r, o[0] / L, o[1] / L, o[2] / L]);
  };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, v = (i: number, j: number, ax: number): V => { const q = [0, 0, 0]; q[a] = s; q[b] = i; q[c] = j; return [q[0], q[1], q[2], ax]; };
    const o = [0, 0, 0]; o[a] = s; face(o, v(-1, -1, a), v(1, -1, a), v(1, 1, a), v(-1, 1, a));
    for (const t of [-1, 1]) { const m = [0, 0, 0]; m[a] = s; m[b] = t; face(m, v(t, -1, a), v(t, 1, a), v(t, 1, b), v(t, -1, b)); }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face([x, y, z], [x, y, z, 0], [x, y, z, 1], [x, y, z, 2]);
  return out;
})();
function chamfered(w: number, d: number, h: number): Solid {
  const c = Math.min(w, d, h) * 0.07, p = new Float32Array(CHAMFER.length * 3), n = new Float32Array(CHAMFER.length * 3);
  CHAMFER.forEach((v, i) => { p[i * 3] = v[0] * (w / 2 - (v[3] === 0 ? 0 : c)); p[i * 3 + 1] = v[1] * (d / 2 - (v[3] === 1 ? 0 : c)); p[i * 3 + 2] = v[2] * (h / 2 - (v[3] === 2 ? 0 : c)) + h / 2; n[i * 3] = v[4]; n[i * 3 + 1] = v[5]; n[i * 3 + 2] = v[6]; });
  return { p, n, round: false };
}
const LEAF_LOW = solid(lumpy(1, 0.2, 9), true, false), ROCK_LOW = solid(lumpy(1, 0.16, 7), true, false);
/** Texture tiles per monument unit, by material layer. */
const FREQ = [0.9, 1, 1.2, 0.8, 1, 1, 1.7, 1.5, 2.2, 1.2, 2.1, 1.6, 3.4, 1.2, 1, 1];
const BY_KIND: Record<Kind, number> = { box: MAT.plaster, cyl: MAT.plaster, hex: MAT.rock, cone: MAT.tiles, pyr: MAT.masonry, dome: MAT.metal, rock: MAT.rock, leaf: MAT.foliage, blob: MAT.hide, ring: MAT.metal, limb: MAT.cloth, torso: MAT.cloth, mount: MAT.crust, roof: MAT.tiles };
/** What plain walls are made of in each domain, when it is not plaster. */
const WALLS: Record<number, number> = { 2: MAT.rock, 3: MAT.metal, 4: MAT.masonry, 5: MAT.metal, 6: MAT.planks, 7: MAT.metal, 9: MAT.masonry, 13: MAT.metal, 14: MAT.masonry, 15: MAT.masonry, 18: MAT.metal, 19: MAT.masonry, 21: MAT.facade, 22: MAT.facade, 26: MAT.metal, 27: MAT.metal, 28: MAT.metal, 30: MAT.metal, 33: MAT.masonry, 34: MAT.metal, 36: MAT.crystal, 37: MAT.crust, 38: MAT.rock, 39: MAT.metal, 40: MAT.facade, 41: MAT.masonry, 42: MAT.metal };

export class Kit {
  pos: number[] = []; nor: number[] = []; col: number[] = []; geo: number[] = []; h: number[] = []; id: number[] = []; uv: number[] = []; mat: number[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  private seed = 1; private parts = 0; n = 0; lon = 0; lat = 0; s = 0.05;
  /** Parts of one structure share an origin so they stay rigid on the curved ground. */
  private ge = 0; private gn = 0;
  /** Ground kept free for the cast; loose scenery that would stand on it is dropped. */
  clear: Clearing | null = null;
  constructor(private field: Field | null, private fine = true) {}
  private kept(e: number, n: number, squash = 1) {
    const c = this.clear; if (!c) return false; const k = 180 / Math.PI, lat = this.lat + n * this.s * k, lon = this.lon + (e * this.s * k) / Math.max(0.2, Math.cos(lat / k));
    return Math.hypot((lon - c.lon) * Math.cos(lat / k), (lat - c.lat) * (squash > 1 && lat < c.lat ? 1.15 : squash)) / k < c.r / 2.9 * (squash > 1 ? 2.25 : 2.9);
  }
  begin(n: number, lon: number, lat: number, s: number, salt = 0) { this.n = n; this.lon = lon; this.lat = lat; this.s = s; let q = Math.imul(n * 7919 + salt * 104729 + 1, 0x9e3779b1); q = Math.imul(q ^ (q >>> 15), 0x85ebca6b); q ^= q >>> 13; this.seed = ((q >>> 0) % 2147483646) + 1; this.ge = this.gn = 0; }
  rigid(e: number, n: number, fn: () => void) { const p = [this.ge, this.gn] as const; this.ge = e; this.gn = n; fn(); [this.ge, this.gn] = p; }
  rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  range(a: number, b: number) { return a + this.rnd() * (b - a); }
  /** Adds a solid at (e, n) monument units from the anchor, raised u units. */
  add(kind: Kind, e: number, n: number, u: number, w: number, d: number, h: number, color: string, o: Opt = {}) {
    if (this.clear && u < 1.1 && (this.ge || this.gn ? this.kept(this.ge, this.gn, 1.7) : this.kept(e, n, 1.7))) return false;
    let dx = e - this.ge, dy = n - this.gn;
    if (this.field && Math.hypot(dx, dy) > 1.15) dx = dy = 0; else { e = this.ge; n = this.gn; if (this.field) u -= ((dx * dx + dy * dy) * this.s) / 2; }
    const k = 180 / Math.PI, lat = this.lat + n * this.s * k, lon = ((((this.lon + (e * this.s * k) / Math.max(0.2, Math.cos(lat / k)) + 180) % 360) + 360) % 360) - 180;
    if (this.field && !o.force && this.field.at(lon, lat) !== this.n) return false;
    if (kind === 'rock' && (o.glow ?? 0) > 0.6) kind = 'blob';
    const hh = this.field?.heightAt(lon, lat) ?? 0.25, cham = this.fine && kind === 'box' && Math.min(w, d, h) > 0.045, big = Math.max(w, d, h) * this.s > 0.024, src = cham ? chamfered(w, d, h) : kind === 'leaf' && !(big && this.fine) ? LEAF_LOW : kind === 'rock' && !(big && this.fine) ? ROCK_LOW : SOLID[kind], sx = cham ? 1 : w, sy = cham ? 1 : d, sz = cham ? 1 : h;
    const c = new THREE.Color(color).convertLinearToSRGB(), mat = o.mat ?? (kind === 'box' || kind === 'cyl' ? WALLS[this.n] : undefined) ?? BY_KIND[kind], F = FREQ[mat], off = (this.parts++ % 8) / 8;
    this.m.compose(new THREE.Vector3(dx, dy, u), this.q.setFromEuler(this.e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(1, 1, 1));
    const v = new THREE.Vector3(), N = new THREE.Vector3(), turns = Math.max(1, Math.round(Math.PI * Math.max(w, d) * F)), P = src.p;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] * sx, y = P[i + 1] * sy, z = P[i + 2] * sz, f = i - (i % 9);
      N.set(src.n[i] / sx, src.n[i + 1] / sy, src.n[i + 2] / sz).normalize();
      if (src.round && Math.abs(src.n[f + 2]) < 0.93) {
        const a0 = Math.atan2(P[f + 1] + P[f + 4] + P[f + 7], P[f] + P[f + 3] + P[f + 6]); let a = Math.hypot(x, y) < 1e-5 ? a0 : Math.atan2(P[i + 1], P[i]); // unwrap around the triangle centre
        if (a - a0 > Math.PI) a -= 2 * Math.PI; else if (a0 - a > Math.PI) a += 2 * Math.PI;
        this.uv.push((a / (2 * Math.PI)) * turns, z * F);
      } else {
        const g = [0, 1, 2].map((j) => Math.abs((src.n[f + j] + src.n[f + 3 + j] + src.n[f + 6 + j]) / [sx, sy, sz][j]));
        if (g[2] >= g[0] && g[2] >= g[1]) this.uv.push(x * F, y * F); else if (g[0] >= g[1]) this.uv.push(y * F + off, z * F); else this.uv.push(x * F + off, z * F);
      }
      v.set(x, y, z).applyMatrix4(this.m).multiplyScalar(this.s); N.transformDirection(this.m);
      this.pos.push(v.x, v.y, v.z - (this.field ? 0.0015 : 0)); this.nor.push(N.x, N.y, N.z);
      this.col.push(c.r, c.g, c.b, o.glow ?? 0); this.geo.push(lon / k, lat / k); this.h.push(hh); this.id.push(this.n); this.mat.push(mat);
    }
    return true;
  }
  /** Calls fn with positions scattered over a disc, denser near the middle. */
  scatter(count: number, r0: number, r1: number, fn: (e: number, n: number, i: number) => void) {
    for (let i = 0; i < count; i++) { const a = i * 2.39996 + this.rnd() * 0.5, r = r0 + (r1 - r0) * Math.sqrt((i + 0.5) / count), e = Math.cos(a) * r, n = Math.sin(a) * r; this.rigid(e, n, () => fn(e, n, i)); }
  }
  pick<T>(a: T[]) { return a[Math.floor(this.rnd() * a.length)]; }

  // ---- shared vocabulary ----
  city(count: number, r: number, hMin: number, hMax: number, colors: string[], o: { w?: number; spire?: string; glow?: number; r0?: number } = {}) {
    this.scatter(count, o.r0 ?? 0, r, (e, n, i) => {
      if (this.kept(e, n)) return; const near = 1 - i / count, w = (o.w ?? 0.17) * this.range(0.7, 1.2), h = this.range(hMin, hMin + (hMax - hMin) * (0.25 + near * 0.75));
      const c = this.pick(colors);
      if (!this.add('box', e, n, 0, w, w * this.range(0.7, 1.2), h, c, { mat: MAT.facade })) return;
      if (h > hMax * 0.5) this.add('box', e, n, h, w * 0.6, w * 0.6, h * 0.22, c, { mat: MAT.facade });
      if (o.spire && h > hMax * 0.62) this.add('cone', e, n, h * 1.2, w * 0.35, w * 0.35, h * 0.4, o.spire, { glow: o.glow });
    });
  }
  trees(count: number, r0: number, r1: number, colors: string[], h = 0.28) { this.scatter(count, r0, r1, (e, n, i) => this.tree(e, n, this.range(0.7, 1.25) * h, this.pick(colors), i % 3 === 0)); }
  tree(e: number, n: number, k: number, c: string, round = false) {
    if (this.kept(e, n)) return;
    if (!this.add('cyl', e, n, 0, k * 0.15, k * 0.15, k * 0.55, '#6d5236', { mat: MAT.planks })) return;
    const o = { mat: MAT.foliage };
    if (round) { this.add('leaf', e, n, k * 0.35, k * 0.95, k * 0.9, k * 0.8, c, o); this.add('leaf', e + k * 0.24, n - k * 0.12, k * 0.65, k * 0.6, k * 0.6, k * 0.5, c, o); }
    else for (const [u, w, q] of [[0.25, 0.84, 0.62], [0.58, 0.62, 0.52], [0.88, 0.4, 0.46]]) this.add('cone', e, n, k * u, k * w, k * w, k * q, c, o);
  }
  houses(count: number, r0: number, r1: number, walls: string[], roofs: string[], k = 0.2, ok: (e: number, n: number) => boolean = () => true) {
    this.scatter(count, r0, r1, (e, n) => {
      if (!ok(e, n) || this.kept(e, n)) return;
      const a = this.range(0, 3.1), w = k * this.range(0.9, 1.4);
      if (this.add('box', e, n, 0, w, k * 0.8, k * 0.7, this.pick(walls), { rz: a, mat: MAT.plaster })) this.add('roof', e, n, k * 0.7, w * 1.12, k * 0.95, k * 0.55, this.pick(roofs), { rz: a });
    });
  }
  tower(e: number, n: number, w: number, h: number, wall: string, roof: string, tip = 0.6) {
    const o = { mat: MAT.masonry }; this.add('cyl', e, n, 0, w, w, h, wall, o); this.add('cyl', e, n, h, w * 1.25, w * 1.25, w * 0.28, wall, o);
    if (w > 0.14) for (let i = 0; i < 8; i++) { const a = i * 0.785; this.add('box', e + Math.cos(a) * w * 0.56, n + Math.sin(a) * w * 0.56, h + w * 0.28, w * 0.2, w * 0.2, w * 0.18, wall, { rz: a, mat: MAT.masonry }); }
    this.add('cone', e, n, h + w * 0.28, w * 1.3, w * 1.3, h * tip, roof);
  }
  castle(k: number, wall: string, roof: string, hall = 1) {
    this.add('box', 0, 0, 0, 0.9 * k, 0.7 * k, 0.55 * k, wall, { mat: MAT.masonry });
    for (const [x, y] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) this.tower(x * k, y * k, 0.24 * k, 0.8 * k, wall, roof);
    this.tower(0, 0.08 * k, 0.36 * k, 1.35 * k * hall, wall, roof, 0.5);
  }
  volcano(e: number, n: number, w: number, h: number, rock: string) { this.rigid(e, n, () => this.volcanoAt(e, n, w, h, rock)); }
  dino(e: number, n: number, k: number, c: string, biped = false) { this.rigid(e, n, () => this.dinoAt(e, n, k, c, biped)); }
  private volcanoAt(e: number, n: number, w: number, h: number, rock: string) {
    this.add('mount', e, n, 0, w * 1.5, w * 1.5, h, rock, { mat: MAT.crust }); this.add('cyl', e, n, h * 0.86, w * 0.3, w * 0.3, h * 0.03, '#ff6a14', { glow: 1 });
    for (let i = 0; i < 5; i++) this.add('leaf', e + i * 0.05 * w, n + i * 0.03 * w, h * (1 + i * 0.16), w * (0.2 + i * 0.07), w * (0.2 + i * 0.07), h * 0.2, '#6d625a', { mat: MAT.plaster });
  }
  /** Long-necked or two-legged dinosaur. */
  private dinoAt(e: number, n: number, k: number, c: string, biped: boolean) {
    const o = { mat: MAT.hide }, b = (x: number, y: number, u: number, w: number, d: number, h: number, ry = 0) => this.add('blob', e + x * k, n + y * k, u * k, w * k, d * k, h * k, c, { ...o, ry });
    if (biped) {
      b(0, 0, 0.36, 0.62, 0.32, 0.38, -0.3); b(0.2, 0, 0.5, 0.3, 0.22, 0.4, 0.4); b(0.36, 0, 0.8, 0.3, 0.23, 0.22); b(0.52, 0, 0.82, 0.34, 0.17, 0.14); this.add('box', e + 0.5 * k, n, 0.74 * k, 0.28 * k, 0.13 * k, 0.06 * k, c, { ...o, ry: 0.22 });
      for (const s of [-1, 1]) { b(-0.03, s * 0.13, 0.2, 0.22, 0.13, 0.32, 0.2); this.add('cyl', e - 0.02 * k, n + s * 0.13 * k, 0, 0.07 * k, 0.07 * k, 0.26 * k, c, o); b(0.04, s * 0.13, -0.02, 0.2, 0.11, 0.08); this.add('cyl', e + 0.3 * k, n + s * 0.1 * k, 0.46 * k, 0.04 * k, 0.04 * k, 0.16 * k, c, { ...o, ry: 0.9 }); this.add('blob', e + 0.42 * k, n + s * 0.085 * k, 0.92 * k, 0.05 * k, 0.04 * k, 0.05 * k, '#ffe070', { glow: 0.9 }); }
      for (let i = 0; i < 6; i++) b(-0.26 - i * 0.12, 0, 0.42 - i * 0.02 + i * i * 0.006, 0.3 - i * 0.02, 0.2 - i * 0.03, 0.22 - i * 0.033);
      for (let i = 0; i < 6; i++) this.add('box', e + (0.42 + i * 0.045) * k, n, 0.805 * k, 0.018 * k, 0.14 * k, 0.035 * k, '#f7efd8', { mat: MAT.plaster });
    } else {
      b(0, 0, 0.24, 0.82, 0.42, 0.44); for (const [x, y] of [[-0.2, -0.13], [0.2, -0.13], [-0.2, 0.13], [0.2, 0.13]]) this.add('cyl', e + x * k, n + y * k, 0, 0.13 * k, 0.13 * k, 0.4 * k, c, o);
      for (let i = 0; i < 7; i++) b(0.34 + i * 0.055, 0, 0.42 + i * 0.12, 0.24 - i * 0.018, 0.18 - i * 0.012, 0.22); b(0.78, 0, 1.24, 0.28, 0.14, 0.14);
      for (let i = 0; i < 7; i++) b(-0.36 - i * 0.12, 0, 0.36 - i * 0.045, 0.28, 0.22 - i * 0.027, 0.24 - i * 0.028);
    }
  }
  web(e: number, n: number, u: number, r: number, c = '#f4efe2') {
    for (let i = 0; i < 8; i++) this.add('box', e, n, u, r * 2, 0.016, 0.016, c, { rz: (i * Math.PI) / 8, mat: MAT.cloth });
    for (const q of [0.35, 0.62, 0.92]) this.add('ring', e, n, u, r * 2 * q, r * 2 * q, 0.2, c);
  }
  dotsOnRing(count: number, r: number, fn: (e: number, n: number, a: number) => void) { for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2, e = Math.cos(a) * r, n = Math.sin(a) * r; if (r > 1.1) this.rigid(e, n, () => fn(e, n, a)); else fn(e, n, a); } }
}

const GREENS = ['#3f7d3a', '#5d9a3f', '#2f6a45'];

/** One hand-composed miniature per domain. */
const RECIPES: Record<number, (k: Kit) => void> = {
  1(k) { k.volcano(-0.9, 0.7, 1.5, 1.3, '#4a4a3c'); k.trees(46, 0.5, 2.6, ['#4f9a3c', '#8fc04a', '#2f6f3a'], 0.42); k.dino(0.35, -0.1, 0.9, '#b8322a', true); k.dino(-0.5, -0.9, 0.9, '#5f8f4a'); k.dino(1.5, 0.6, 0.6, '#a83328', true); },
  2(k) { k.add('mount', 0, 0.35, 0, 1.6, 1.4, 0.5, '#7d7a62', { mat: MAT.rock }); k.scatter(26, 0.15, 0.75, (e, n, i) => k.add(i % 3 ? 'cyl' : 'dome', e, n - 0.05, 0.05, 0.13, 0.13, i % 3 ? 0.03 : 0.12, ['#b8433a', '#c9a24a', '#4a6a8c', '#9aa0a0'][i % 4], { rx: k.range(-0.9, 0.9), ry: k.range(-0.6, 0.6), mat: MAT.metal })); k.add('box', 0, 0.3, 0.42, 0.5, 0.42, 0.2, '#6d6552'); k.add('box', 0, 0.48, 0.42, 0.56, 0.12, 0.95, '#5b5546'); for (const s of [-0.24, 0.24]) k.add('box', s, 0.3, 0.6, 0.1, 0.4, 0.18, '#5b5546'); k.add('blob', 0, 0.32, 0.6, 0.36, 0.26, 0.42, '#5d7a3c'); k.add('blob', 0, 0.28, 0.95, 0.18, 0.18, 0.22, '#7a9a50'); k.add('cone', 0, 0.2, 1.12, 0.14, 0.1, 0.2, '#efe9da', { rx: Math.PI, mat: MAT.cloth }); k.scatter(15, 1, 1.9, (e, n) => { const h = k.range(0.5, 1.3), r = k.range(-0.22, 0.22); k.add('box', e, n, 0, 0.24, 0.2, h, k.pick(['#6d7466', '#868a74', '#565d54']), { ry: r, mat: MAT.facade }); k.add('box', e + 0.06, n, h * 0.8, 0.12, 0.16, h * 0.35, '#565d54', { ry: r * 1.6, mat: MAT.facade }); }); },
  3(k) { for (const [w, u] of [[1.7, 0], [1.3, 0.25], [0.9, 0.5], [0.5, 0.75]]) k.add('box', 0, 0, u, w, w, 0.26, u % 0.5 ? '#6d4a86' : '#54376b'); k.add('pyr', 0, 0, 1, 0.42, 0.42, 0.7, '#8fd0e0', { glow: 0.5 }); k.dotsOnRing(6, 1.5, (e, n) => { k.add('box', e, n, 0, 0.16, 0.16, 0.9, '#2f2140'); k.add('pyr', e, n, 0.9, 0.16, 0.16, 0.24, '#8fd0e0', { glow: 0.4 }); }); k.city(16, 2.6, 0.1, 0.4, ['#5b4a63', '#7d6a80'], { r0: 1.9 }); },
  4(k) { const c = '#3d3550'; for (const [e, n, w, h] of [[0, 0.2, 1.25, 0.98], [1.1, -0.3, 0.75, 0.6], [-1.02, -0.4, 0.62, 0.48]]) { k.add('pyr', e, n, 0, w, w, h, c); for (const f of [0.22, 0.48, 0.72]) { const q = w * (1 - f) + 0.012; for (const r of [0, 1.5708]) { k.add('box', e, n, h * f, q, 0.02, 0.022, '#3fe07f', { rz: r, glow: 0.55 }); for (const s of [-1, 1]) k.add('box', e + (r ? s * q / 2 : 0), n + (r ? 0 : s * q / 2), h * f, q, 0.02, 0.022, '#3fe07f', { rz: r, glow: 0.55 }); } } k.add('pyr', e, n, h * 0.86, w * 0.16, w * 0.16, h * 0.16, '#a8ffc8', { glow: 0.9 }); } for (const s of [-0.3, 0.3]) { k.add('box', s, -0.85, 0, 0.12, 0.12, 0.75, '#5a4a6b'); k.add('pyr', s, -0.85, 0.75, 0.12, 0.12, 0.14, '#5dff9a', { glow: 0.8 }); } k.scatter(7, 1.25, 1.8, (e, n) => { if (n > 0) k.add('cyl', e, n, 0, 0.13, 0.13, k.range(0.7, 1.4), '#6a5f8a', { mat: MAT.metal }); }); k.add('ring', 0, 0.2, 1.35, 0.46, 0.46, 0.5, '#f7f1dc', { rx: 1.57, glow: 0.6 }); },
  5(k) { k.city(30, 1.6, 0.25, 1.35, ['#8a5a44', '#a8432f', '#b98a5a', '#6d3a30'], { w: 0.16, spire: '#ffcf6b', glow: 0.7, r0: 0.45 }); for (const [e, n, h] of [[0, 0.1, 1.5], [-0.75, 0.4, 1.15], [0.8, 0.3, 1.25]]) { k.add('cyl', e, n, 0, 0.32, 0.32, h, '#9a5a40'); for (const u of [0.35, 0.7, 1]) k.add('ring', e, n, h * u, 0.44, 0.44, 0.6, '#d9a45a'); k.add('dome', e, n, h, 0.36, 0.36, 0.2, '#c98a4a'); } for (const s of [-1, 1]) for (const u of [0.72, 0.86]) k.add('box', s * 0.4, 0.22, u, 0.72, 0.03, 0.03, '#7a4a38', { rz: s * 0.22, force: true }); for (const s of [-0.07, 0.07]) k.add('box', s, 0.1, 1.68, 0.1, 0.12, 0.24, '#b8342a'); k.add('box', 0, 0.1, 1.9, 0.26, 0.16, 0.26, '#c43a2c'); for (const s of [-1, 1]) k.add('box', s * 0.19, 0.1, 1.86, 0.08, 0.1, 0.28, '#e0a63c', { ry: s * -0.3 }); k.add('cyl', 0, 0.01, 2.02, 0.07, 0.02, 0.07, '#bfeaff', { glow: 1 }); k.add('blob', 0, 0.1, 2.15, 0.13, 0.13, 0.17, '#e0a63c', { mat: MAT.metal }); k.scatter(7, 0.7, 1.7, (e, n) => k.add('box', e, n, k.range(0.9, 1.5), 0.16, 0.06, 0.04, '#fff2cf', { rz: k.rnd() * 3, glow: 0.7, force: true })); },
  6(k) { const wood = { mat: MAT.planks }; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const e = -0.75 + i * 0.3, h = 0.24 + ((i * 7 + (s > 0 ? 3 : 0)) % 4) * 0.05, c = ['#b98a58', '#9a6a44', '#c9a070', '#8a5a3c'][(i + (s > 0 ? 2 : 0)) % 4]; k.add('box', e, s * 0.32 - 0.35, 0, 0.26, 0.24, h, c, wood); k.add('box', e, s * 0.19 - 0.35, h - 0.04, 0.27, 0.03, 0.15, '#d9b988', wood); k.add('box', e, s * 0.13 - 0.35, h * 0.55, 0.26, 0.1, 0.015, '#6d4630', wood); for (const x of [-0.11, 0.11]) k.add('cyl', e + x, s * 0.09 - 0.35, 0, 0.018, 0.018, h * 0.56, '#6d4630', wood); k.add('box', e, s * 0.195 - 0.35, 0, 0.06, 0.02, 0.13, '#4a2f20', wood); } k.add('box', 1.12, -0.35, 0, 0.22, 0.22, 0.5, '#e6d8b8', wood); k.add('pyr', 1.12, -0.35, 0.5, 0.28, 0.28, 0.34, '#7a3324', { mat: MAT.tiles }); for (let i = 0; i < 9; i++) { const a = -0.72 + i * 0.18; k.add('box', Math.sin(a) * 1.35, 1.95 - Math.cos(a) * 1.05, -0.05, 0.27, 0.17, 0.62, '#cfc6b4', { rz: a, mat: MAT.masonry }); } k.add('cyl', 0, 1.55, 0.36, 1.7, 0.95, 0.03, '#3f9aa0', { mat: MAT.crystal }); for (const [e, n, w, h] of [[-1.2, 0.85, 0.75, 0.95], [1.22, 0.9, 0.7, 0.85], [-1.55, -0.7, 0.5, 0.6]]) { k.add('hex', e, n, 0, w, w, h, '#b5623a'); k.add('hex', e, n, h, w * 0.85, w * 0.85, 0.1, '#d98a55'); } },
  7(k) { k.city(26, 1.15, 0.35, 1.25, ['#8b78a6', '#6b5a86', '#c98a5a', '#4d3f68']); k.web(0, 0, 0.72, 1.05); k.web(0.45, 0.4, 0.5, 0.5); k.web(-0.5, -0.3, 0.55, 0.5); k.add('blob', 0, 0.12, 1.02, 0.5, 0.56, 0.36, '#4a6a86'); k.add('blob', 0, -0.2, 1.1, 0.28, 0.28, 0.24, '#5f84a0'); for (const s of [-1, 1]) { k.add('blob', s * 0.06, -0.32, 1.2, 0.05, 0.04, 0.05, '#ff5a3a', { glow: 1 }); for (let i = 0; i < 4; i++) { const a = -0.7 + i * 0.5; k.add('cyl', s * (0.12 + 0.02 * i), -0.15 + i * 0.1, 1.18, 0.04, 0.04, 0.5, '#3f5a74', { mat: MAT.hide, ry: s * 1.05, rz: s * a, force: true }); k.add('cyl', s * 0.55 * Math.cos(a), -0.15 + i * 0.1 + 0.55 * Math.sin(a), 0.72, 0.03, 0.03, 0.72, '#3f5a74', { mat: MAT.hide, ry: s * -0.16, force: true }); } } },
  8(k) { k.add('hex', 0, 0, 0, 1.15, 1.15, 0.12, '#3a3436', { mat: MAT.masonry }); k.dotsOnRing(8, 0.48, (e, n, a) => { k.add('cyl', e, n, 0.1, 0.15, 0.15, 1, a % 1.6 < 0.8 ? '#b02a34' : '#2b2528', { mat: MAT.metal }); k.add('cyl', e, n, 0.42, 0.19, 0.19, 0.34, '#8fe0d8', { mat: MAT.crystal, glow: 0.35 }); }); k.add('box', 0, 0, 0.1, 0.42, 0.42, 1.55, '#e4e0dc', { mat: MAT.metal }); for (let i = 0; i < 4; i++) k.add('box', 0, -0.23, 1.18 + i * 0.09, 0.12 + i * 0.07, 0.04, 0.085, '#ff3a3a', { glow: 0.8 }); k.city(24, 1.8, 0.2, 0.75, ['#d39a96', '#b65a6b', '#e9cdbd', '#8a3550'], { r0: 0.95 }); },
  9(k) { k.houses(16, 0.65, 1.5, ['#efe2c2', '#e3cfa4'], ['#7a3a24', '#8f5a30'], 0.24); k.castle(0.75, '#cfc2a0', '#5a3b2a'); k.trees(10, 1.4, 1.9, GREENS, 0.26); },
  10(k) { k.add('mount', 0, 0, 0.62, 2.1, 2, 0.95, '#8a4a6a', { rx: Math.PI, mat: MAT.rock, force: true }); k.scatter(12, 0.2, 0.85, (e, n, i) => k.add('cone', e, n, 0.55, 0.2, 0.2, 0.35 + (i % 3) * 0.14, i % 2 ? '#d0407c' : '#c0392e', { rx: Math.PI, mat: MAT.crystal, glow: 0.18, force: true })); k.add('hex', 0, 0, 0.6, 2.05, 1.95, 0.12, '#5fae5a', { mat: MAT.grass, force: true }); k.add('blob', -0.25, 0.35, 0.68, 0.72, 0.6, 0.78, '#cfc4ae', { mat: MAT.rock, force: true }); k.add('box', -0.25, 0.1, 0.68, 0.42, 0.3, 0.24, '#bfb39c', { mat: MAT.rock, force: true }); for (const s of [-0.13, 0.13]) k.add('blob', -0.25 + s, 0.05, 1.02, 0.16, 0.1, 0.17, '#5af0d0', { glow: 0.9, force: true }); for (const [x, w] of [[0.3, 0.13], [0.4, 0.1], [0.48, 0.07]]) k.add('box', x, -0.9, -0.02, w, 0.05, 0.74, '#d8fbff', { mat: MAT.cloth, glow: 0.3, force: true }); k.add('leaf', 0.38, -0.95, -0.02, 0.5, 0.36, 0.14, '#eefcff', { mat: MAT.plaster, force: true }); k.tower(0.5, 0.35, 0.2, 1.35, '#5a3f78', '#d0527c'); k.scatter(12, 0.2, 0.85, (e, n, i) => k.add('hex', e, n, 0.7, 0.08, 0.08, k.range(0.14, 0.34), ['#38a89d', '#d0527c', '#f2b84b', '#7a5bb0'][i % 4], { mat: MAT.crystal, glow: 0.3, force: true })); k.trees(20, 1.3, 2, ['#38a89d', '#d0527c', '#7a5bb0'], 0.34); },
  11(k) { k.add('hex', 0, 0, 0, 1.5, 1.5, 0.4, '#6f8c74'); k.add('hex', 0, 0, 0.38, 1, 1, 0.3, '#8fae8a'); for (let i = 0; i < 5; i++) { const w = 0.62 - i * 0.1; k.add('box', 0, 0, 0.66 + i * 0.24, w * 0.7, w * 0.7, 0.2, '#b8372a'); k.add('pyr', 0, 0, 0.82 + i * 0.24, w * 1.25, w * 1.25, 0.16, '#d9a441'); } k.dotsOnRing(7, 1.25, (e, n) => { k.add('box', e, n, 0, 0.2, 0.2, 0.2, '#b8372a'); k.add('pyr', e, n, 0.18, 0.36, 0.36, 0.14, '#3f6b58'); }); },
  12(k) { k.add('cyl', 0, 0, 0, 1.5, 1.5, 0.08, '#e9e2d6', { mat: MAT.paving }); k.add('dome', 0, 0, 0.05, 0.95, 0.95, 0.5, '#d8b45a'); k.add('cyl', 0, 0, 0.5, 0.1, 0.1, 0.6, '#f5ecd8'); k.add('blob', 0, 0, 1.28, 0.2, 0.2, 0.2, '#ffd36b', { glow: 1 }); for (const r of [0, 1.047, 2.094]) k.add('ring', 0, 0, 1.38, 0.95, 0.4, 0.5, '#f0c14a', { rx: 1.2, ry: r, force: true }); k.dotsOnRing(9, 0.95, (e, n, a) => { const h = 0.7 + 0.35 * Math.sin(a * 2); k.add('cyl', e, n, 0, 0.17, 0.17, h, '#f1e6d6', { mat: MAT.facade }); k.add('cone', e, n, h, 0.2, 0.2, 0.3, '#8a7ad0', { mat: MAT.crystal, glow: 0.2 }); }); k.city(22, 1.9, 0.15, 0.6, ['#e9dfd2', '#c9b3c0'], { r0: 1.2 }); },
  13(k) { for (const [e, n, h] of [[0, 0, 1.25], [0.95, 0.45, 0.85], [-0.85, -0.5, 0.95]]) { k.add('dome', e, n, h, 0.5, 0.5, 0.22, '#b9c2a4'); k.add('cone', e, n, h, 0.5, 0.5, 0.12, '#8f3a26', { rx: Math.PI }); k.add('rock', e + 0.16, n, h + 0.04, 0.12, 0.12, 0.12, '#ff4a2a', { glow: 1 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; k.add('cyl', e + Math.cos(a) * 0.24, n + Math.sin(a) * 0.24, 0, 0.045, 0.045, h * 1.02, '#d9cda8', { rx: Math.sin(a) * 0.24, ry: -Math.cos(a) * 0.24 }); } } k.scatter(9, 0.6, 1.7, (e, n) => k.add('dome', e, n, 0, 0.3, 0.3, 0.16, '#e08a4e')); },
  14(k) { for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.25 + (i % 5) * 0.17; k.add('leaf', Math.cos(a) * r, Math.sin(a) * r, 0.28 + (i % 3) * 0.07, 0.62, 0.55, 0.34, '#f4f1ec', { mat: MAT.plaster, force: true }); } k.rigid(0, 0, () => { k.add('box', 0, 0, 0.55, 1.05, 0.7, 0.42, '#a9a4b4', { force: true }); for (const [e, n, w, h] of [[-0.5, -0.32, 0.22, 0.75], [0.5, -0.32, 0.22, 0.75], [-0.5, 0.32, 0.22, 0.95], [0.5, 0.32, 0.22, 0.95], [0, 0.05, 0.34, 1.45], [0.24, 0.2, 0.16, 1.2], [-0.24, 0.2, 0.16, 1.1]]) { k.add('cyl', e, n, 0.55, w, w, h, '#bdb8c4', { mat: MAT.masonry, force: true }); k.add('cone', e, n, 0.55 + h, w * 1.35, w * 1.35, h * 0.55, '#d88a9a', { force: true }); } for (const s of [-0.24, 0.24]) k.add('box', s, -0.37, 0.6, 0.12, 0.02, 0.32, '#2f9a5a', { mat: MAT.cloth, force: true }); k.add('blob', 0, 0.05, 2.62, 0.13, 0.13, 0.22, '#c8ffd0', { glow: 1, force: true }); }); },
  15(k) { k.castle(0.95, '#e4dcc6', '#3d5f92', 1.15); k.trees(20, 1, 1.9, ['#4d7d4a', '#6d9a52'], 0.3); k.dotsOnRing(7, 0.32, (e, n) => k.add('box', e - 1.15, n - 0.8, 0, 0.09, 0.09, 0.34, '#a9a797')); },
  16(k) { k.city(30, 1.4, 0.25, 1.15, ['#4a9a98', '#2f6a72', '#d98a5a', '#86c0b4']); k.web(0, 0, 0.85, 0.8); k.web(0.6, 0.5, 0.5, 0.5); for (const e of [-0.62, 0.62]) for (const s of [-0.1, 0.1]) k.add('box', e, -1.15 + s, 0, 0.1, 0.06, 0.9, '#3f7fa8', { mat: MAT.metal }); k.add('box', 0, -1.15, 0.3, 2, 0.2, 0.05, '#4a8ab0', { mat: MAT.metal }); for (let i = -9; i <= 9; i++) { const x = i * 0.1, y = Math.abs(x) < 0.62 ? 0.36 + 0.5 * (x / 0.62) ** 2 : 0.86 - (Math.abs(x) - 0.62) * 1.5; for (const s of [-0.1, 0.1]) k.add('box', x, -1.15 + s, 0.32, 0.012, 0.012, Math.max(0.02, y - 0.32), '#a8d8e0', { mat: MAT.metal }); } },
  17(k) { k.houses(16, 0.2, 1.4, ['#fbe7a1', '#f6b8b0', '#a9d8e6', '#c9e6a8'], ['#e0604f', '#3f8fc0', '#f0a93a'], 0.32); k.trees(8, 0.5, 1.6, ['#58b06a', '#8fd06a'], 0.3); },
  18(k) { k.add('ring', 0, 0, 0.72, 1.1, 0.72, 0.8, '#f0c14a', { rx: 1.57, glow: 0.35, force: true }); k.add('rock', 0, 0, 0.5, 0.42, 0.3, 0.42, '#59d0a0', { glow: 0.8, force: true }); k.add('cyl', 0, 0, 0, 0.14, 0.14, 0.45, '#caa24a', { force: true }); k.trees(6, 0.3, 0.9, GREENS, 0.2); },
  19(k) {
    k.castle(1.05, '#cfd3c2', '#1f5a3f', 1.45); for (const [e, n, h] of [[-0.28, 0.42, 1.25], [0.3, 0.42, 1.1], [0, 0.5, 1.6]]) k.tower(e, n, 0.2, h, '#bcc4b0', '#2f7a55', 0.55);
    for (let j = 0; j < 9; j++) { const a = j * 0.7; for (let i = 0; i < 6; i++) k.add('cyl', Math.cos(a + i * 0.16) * (0.1 + i * 0.12), 0.1 + Math.sin(a + i * 0.16) * (0.1 + i * 0.12), 1.75 + i * 0.11, 0.1 - i * 0.012, 0.1 - i * 0.012, 0.24, '#8a7a5a', { mat: MAT.planks, rx: -Math.sin(a) * 0.8, ry: Math.cos(a) * 0.8 }); k.add('leaf', Math.cos(a + 0.9) * 0.68, 0.1 + Math.sin(a + 0.9) * 0.68, 2.3 + (j % 3) * 0.14, 0.58, 0.55, 0.4, j % 2 ? '#3f9a5a' : '#6fc06a'); } k.add('cyl', 0, 0.1, 0.5, 0.3, 0.3, 1.6, '#7a6a4c', { mat: MAT.planks }); k.add('leaf', 0, 0.1, 2.5, 0.9, 0.85, 0.5, '#58b064'); k.add('blob', 0, 0.08, 2.2, 0.16, 0.16, 0.2, '#7dffb0', { glow: 1 });
    // The burning giant that stands guard beside the castle.
    { const g = -1.05, y = 0.55; for (const s of [-0.13, 0.13]) k.add('box', g + s, y, 0, 0.18, 0.2, 0.9, '#5a3a7a', { mat: MAT.metal }); k.add('box', g, y, 0.85, 0.56, 0.3, 0.72, '#6a4a9a', { mat: MAT.metal }); for (const s of [-1, 1]) { k.add('box', g + s * 0.37, y, 0.72, 0.16, 0.18, 0.82, '#5a3a7a', { mat: MAT.metal, ry: s * -0.1 }); k.add('cone', g + s * 0.17, y, 1.82, 0.12, 0.12, 0.3, '#5a3a7a', { mat: MAT.metal, ry: s * 0.4 }); } k.add('blob', g, y, 1.55, 0.3, 0.28, 0.36, '#8a6ab0', { mat: MAT.metal }); k.add('box', g, y - 0.14, 1.7, 0.18, 0.03, 0.04, '#ffd070', { glow: 1 }); for (let i = 0; i < 9; i++) k.add('cone', g - 0.4 + i * 0.1, y + 0.24, 0.75 + (i % 3) * 0.3, 0.17, 0.14, 0.62, i % 2 ? '#ff5a14' : '#ff8a24', { glow: 0.62 }); }
    // Killiseum, the arena that stands in for Helios.
    const e = 1.4, n = -0.35; k.dotsOnRing(18, 0.46, (x, y, a) => { k.add('box', e + x, n + y, 0, 0.13, 0.1, 0.34, '#d6b47c', { rz: a + 1.57 }); k.add('box', e + x * 0.8, n + y * 0.8, 0, 0.12, 0.1, 0.18, '#c49a62', { rz: a + 1.57 }); }); k.add('cyl', e, n, 0, 0.62, 0.62, 0.03, '#a83a24');
    k.houses(20, 1, 1.75, ['#d9d2b8', '#c2bf9f'], ['#2f5a44', '#4a4436'], 0.18, (x, y) => Math.hypot(x - e, y - n) > 0.72);
  },
  20(k) { k.city(46, 0.95, 0.2, 1.25, ['#d9d2c0', '#8f9aa0', '#5d6a78', '#b9a98a'], { w: 0.12, spire: '#e8e2d0' }); k.add('hex', 0, 0, 1.75, 0.75, 0.75, 0.08, '#c8c2b0'); k.add('cone', 0, 0, 1.76, 0.75, 0.75, 0.35, '#77705f', { rx: Math.PI }); for (const [e, n, h] of [[0, 0, 0.5], [0.2, 0.1, 0.3], [-0.2, 0.08, 0.34], [0.02, -0.2, 0.28]]) k.add('cone', e, n, 1.82, 0.14, 0.14, h, '#7fb8c8', { glow: 0.35 }); },
  21(k) { const q: [number, number, string[]][] = [[0.6, 0.55, ['#e9c9a0', '#d98a5a']], [-0.6, 0.55, ['#8fae7a', '#c9d3a2']], [0.6, -0.55, ['#f3efe0', '#bcd6d6']], [-0.6, -0.55, ['#6b6f78', '#8f8a86']]]; for (const [e0, n0, c] of q) k.scatter(9, 0, 0.42, (e, n) => { const h = k.range(0.2, 0.85); k.add('box', e0 + e, n0 + n, 0, 0.15, 0.15, h, k.pick(c)); }); for (const r of [0, 1.5708]) k.add('box', 0, 0, 0, 2.1, 0.05, 0.24, '#7a6a4c', { rz: r }); },
  22(k) { k.scatter(13, 0.1, 0.7, (e, n) => { k.add('box', -1.1 + e, 0.1 + n, 0, 0.18, 0.18, k.range(0.25, 0.8), k.pick(['#3f6190', '#6d8db5'])); k.add('box', 1.1 + e, 0.1 + n, 0, 0.18, 0.18, k.range(0.25, 0.9), k.pick(['#a8392c', '#d9a441'])); }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.add('rock', s * 0.16 + k.range(-0.05, 0.05), -1 + i * 0.27, -0.12, 0.26, 0.34, k.range(0.36, 0.56), '#a8553a'); for (let i = 0; i < 8; i++) k.add('box', 0, -0.95 + i * 0.27, 0.01, 0.12, 0.28, 0.02, '#ff7a3a', { glow: 0.55 }); k.add('ring', -1.1, 0.1, 1.15, 0.5, 0.5, 0.6, '#dfe6ee', { rx: 1.57 }); k.add('cone', 1.1, 0.1, 0.95, 0.2, 0.2, 0.5, '#ffd36b', { glow: 0.5 }); },
  23(k) { k.city(28, 1.35, 0.3, 1.25, ['#6d5a9a', '#4a4486', '#8a5aa0', '#38406e'], { r0: 0.55 }); k.add('box', 0, 0, 0, 0.85, 0.5, 0.42, '#7a4a9a', { mat: MAT.masonry }); k.add('box', 0, -0.26, 0.3, 0.74, 0.05, 0.13, '#b8ff4a', { glow: 0.9 }); k.add('box', 0, -0.26, 0, 0.16, 0.03, 0.25, '#4a2a24', { mat: MAT.planks }); for (const s of [-0.26, 0.26]) k.add('box', s, -0.26, 0.09, 0.2, 0.03, 0.15, '#ffd98a', { glow: 0.7 }); k.add('blob', 0, 0.02, 0.5, 0.42, 0.4, 0.48, '#f6f0e0', { mat: MAT.plaster }); for (const u of [0.66, 0.72]) k.add('blob', 0, -0.26, u, 0.3, 0.26, 0.07, '#f08a2a', { mat: MAT.plaster }); for (const s of [-0.09, 0.09]) k.add('blob', s, -0.17, 0.82, 0.07, 0.04, 0.09, '#20202a', { mat: MAT.porcelain }); k.add('cyl', 0, 0.02, 0.94, 0.5, 0.5, 0.03, '#4a3b30', { mat: MAT.cloth }); k.add('cyl', 0, 0.02, 0.96, 0.3, 0.3, 0.17, '#4a3b30', { mat: MAT.cloth }); },
  24(k) { const o = { mat: MAT.cloth }; for (const [e, n, r] of [[-0.7, 0.35, 0.3], [-0.8, -0.3, -0.2], [-0.2, 0.75, 0.1]]) { k.add('roof', e, n, 0, 0.56, 0.42, 0.36, '#e6dcc0', { ...o, rz: r }); k.add('cyl', e, n, 0.3, 0.02, 0.02, 0.2, '#6d5236', { mat: MAT.planks }); k.add('box', e + 0.05, n, 0.43, 0.11, 0.01, 0.07, '#c4452f', o); } for (let i = 0; i < 9; i++) k.add('cyl', -0.35 + (i % 5) * 0.12, -0.75 - Math.floor(i / 5) * 0.12, 0, 0.1, 0.1, 0.15, i % 2 ? '#a8432f' : '#5a6a4a', { mat: MAT.metal }); k.add('box', 0.55, -0.1, -0.01, 0.42, 2, 0.02, '#b89a68', { mat: MAT.sand, rz: -0.35 }); k.rigid(0.45, 0.1, () => { const e = 0.45, n = 0.1, u = 0.85, f = { force: true }; for (let i = 0; i < 7; i++) k.add('blob', e, n + 0.32 - i * 0.11, u + 0.03 + i * 0.012, 0.19 - Math.abs(i - 5) * 0.022, 0.24, 0.2 - Math.abs(i - 5) * 0.02, '#b8342a', { ...o, ...f }); for (const q of [-0.02, 0.24]) k.add('box', e, n - 0.18, u + q, 1.25, 0.26, 0.022, '#e0b85a', { ...o, ...f }); for (const x of [-0.45, -0.2, 0.2, 0.45]) for (const y of [-0.27, -0.09]) k.add('cyl', e + x, n + y, u - 0.01, 0.016, 0.016, 0.26, '#6d4630', { mat: MAT.planks, ...f }); k.add('box', e, n + 0.36, u + 0.1, 0.42, 0.13, 0.016, '#e0b85a', { ...o, ...f }); k.add('box', e, n + 0.38, u + 0.1, 0.016, 0.14, 0.17, '#b8342a', { ...o, ...f }); k.add('box', e, n - 0.47, u - 0.08, 0.035, 0.02, 0.42, '#5a3b26', { mat: MAT.planks, ry: 0.6, ...f }); for (const x of [-0.12, 0.12]) k.add('cyl', e + x, n - 0.2, u - 0.13, 0.12, 0.12, 0.03, '#2f2a26', { ry: 1.57, ...f }); }); k.trees(12, 1.1, 1.7, ['#5d7a2f', '#7d8f3a', '#3f5f2a'], 0.4); },
  25(k) { k.volcano(0, 0.4, 1.25, 1.35, '#3a3230'); k.volcano(-1.2, -0.1, 0.75, 0.75, '#453a34'); k.dino(0.8, -0.35, 0.9, '#c0271e', true); k.add('rock', 0.72, -0.35, 0.72, 0.13, 0.13, 0.2, '#8a5a34'); k.trees(16, 0.8, 1.9, ['#4d6a2f', '#6f7f34'], 0.3); },
  26(k) { k.add('hex', 0, 0, 0, 0.9, 0.9, 0.55, '#3d4a34'); k.add('hex', 0, 0, 0.5, 0.55, 0.55, 0.55, '#50603c'); k.add('rock', 0, 0, 1, 0.4, 0.4, 0.44, '#d8c86a'); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; k.add('cone', Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.35, 0.16, 0.16, 0.8, '#6f8a3a', { rx: Math.sin(a) * 1.1, ry: -Math.cos(a) * -1.1 }); } k.city(14, 1.4, 0.15, 0.5, ['#4a523f', '#6b6f52'], { r0: 0.85 }); },
  27(k) { k.city(30, 1.4, 0.3, 1.9, ['#3a5a8c', '#5f8fb0', '#a8d0d6', '#2c3f66'], { w: 0.17, spire: '#ff5f8a', glow: 0.8 }); for (const [e, n, u, r] of [[0, 0, 1.25, 0.6], [0.4, 0.3, 0.85, 1.7]]) k.add('box', e, n, u, 1.5, 0.05, 0.035, '#8ff0ea', { rz: r, glow: 0.8, force: true }); },
  28(k) { k.add('box', 0, 0, 0, 1.5, 0.22, 0.03, '#7d7568', { rz: 0.5 }); for (const x of [-0.35, 0.1]) { k.add('cyl', x, 0.5, 0, 0.36, 0.5, 0.26, '#c9d0cf'); } k.add('cyl', 0.6, -0.35, 0, 0.14, 0.14, 0.55, '#e8dcc0'); k.add('hex', 0.6, -0.35, 0.55, 0.28, 0.28, 0.16, '#8c2f33'); for (const [e, n, u] of [[0, -0.2, 0.7], [0.4, 0.1, 0.95], [-0.45, 0, 1.1]]) { k.add('box', e, n, u, 0.4, 0.07, 0.07, '#d94a3a', { rz: 0.5, force: true }); k.add('box', e + 0.02, n + 0.01, u + 0.02, 0.1, 0.44, 0.025, '#3f5f92', { rz: 0.5, force: true }); } },
  29(k) { k.add('box', 0, 0, 0, 1.3, 0.7, 0.45, '#e6cfc0'); k.add('dome', 0, 0, 0.45, 0.6, 0.6, 0.4, '#a8324a'); for (const e of [-0.6, 0.6]) k.tower(e, 0, 0.24, 0.8, '#e6cfc0', '#a8324a'); for (const [e, r] of [[-0.27, 0], [0.27, 0], [-0.13, -0.5], [0.13, 0.5]]) k.add('box', e, -0.05, r ? 1.3 : 1, 0.1, 0.1, r ? 0.36 : 0.66, '#e0b04a', { ry: r, glow: 0.2 }); k.houses(12, 1, 1.6, ['#f0ddcd'], ['#7a2438']); },
  30(k) { const c = '#8a6aa8', d = '#5a4678'; for (const s of [-1, 1]) { k.add('box', s * 0.16, 0, 0, 0.2, 0.24, 0.62, d); k.add('box', s * 0.44, 0, 0.62, 0.17, 0.2, 0.6, d, { ry: s * -0.12 }); } k.add('box', 0, 0, 0.6, 0.66, 0.34, 0.6, c); k.add('box', 0, 0, 1.24, 0.27, 0.27, 0.3, c); k.add('box', 0, -0.13, 1.4, 0.2, 0.03, 0.05, '#ffe27a', { glow: 1 }); k.add('cyl', 0, -0.17, 0.92, 0.17, 0.05, 0.17, '#ffe27a', { glow: 0.8 }); k.houses(14, 0.9, 1.7, ['#7a7378', '#97909a'], ['#4d4652'], 0.24); k.dotsOnRing(16, 1.75, (e, n) => k.add('box', e, n, 0, 0.05, 0.05, 0.36, '#3d3644')); },
  31(k) { for (const [e, n, w, h] of [[-1.3, 0.8, 0.9, 0.9], [1.3, 0.6, 0.7, 1.15], [0.4, 1.4, 1, 0.65], [-0.8, -1.2, 0.6, 0.75], [1.7, -0.9, 0.8, 0.6]]) { for (let j = 0; j < 4; j++) k.add('hex', e, n, h * j * 0.25, w * (1 - j * 0.07), w * (1 - j * 0.07), h * 0.26, j % 2 ? '#d58a4f' : '#b05c34', { rz: e + j * 0.2 }); } const m = { mat: MAT.metal }; k.add('blob', 0, 0, -0.14, 0.78, 0.7, 0.72, '#c4c9ca', { ...m, ry: 0.35 }); k.add('box', 0.02, -0.26, -0.02, 0.44, 0.24, 0.3, '#aab0b2', { ...m, ry: 0.35 }); for (const s of [-0.15, 0.15]) k.add('box', s + 0.05, -0.36, 0.3 - s * 0.35, 0.16, 0.05, 0.07, '#ff3a24', { glow: 1, ry: 0.35 + s * 2 }); k.add('box', 0, -0.385, 0.06, 0.32, 0.04, 0.1, '#ff5a2a', { glow: 0.8, ry: 0.35 }); for (const s of [-1, 1]) k.add('cone', s * 0.38, 0.05, 0.2 - s * 0.12, 0.1, 0.1, 0.62, '#d3d8d8', { ...m, ry: 0.35 + s * 0.35 }); k.houses(8, 0.8, 1.35, ['#a8774a'], ['#6b3f28'], 0.2); },
  32(k) { k.scatter(13, 0.1, 1.5, (e, n, i) => { const h = k.range(0.5, 1.2); if (k.add('cyl', e, n, 0, 0.12, 0.12, h, '#e6f0d8')) k.add('dome', e, n, h, 0.46, 0.46, 0.2, ['#4fa588', '#f0c14a', '#e07a8a'][i % 3]); }); for (const r of [0.785, -0.785]) k.add('box', 0, 0, 1.45, 1, 0.1, 0.1, '#f6e27a', { ry: r, glow: 0.4 }); k.trees(12, 0.6, 1.8, ['#4fa588', '#a8d06a'], 0.24); },
  33(k) { k.add('box', 0, 0, 0, 1, 0.42, 0.42, '#b8593c'); k.add('roof', 0, 0, 0.42, 1.06, 0.5, 0.26, '#4a5560'); for (const s of [-0.42, 0.42]) { k.add('box', s, -0.12, 0, 0.26, 0.5, 0.5, '#c46a48'); k.add('roof', s, -0.12, 0.5, 0.3, 0.56, 0.24, '#4a5560', { rz: 1.57 }); } k.add('box', 0, 0, 0.62, 0.1, 0.1, 0.22, '#e8dcc0'); k.trees(22, 0.85, 1.7, ['#3f8a3f', '#8fbf4a', '#f0c14a'], 0.32); },
  34(k) { k.city(24, 1.75, 0.25, 0.95, ['#5d3f78', '#8a4a7d', '#3a2a4a'], { r0: 0.75 }); const g = { mat: MAT.metal }; k.add('cone', 0, 0, 0.42, 0.72, 0.6, 0.42, '#6a3a9a', { ...g, rx: Math.PI }); k.add('cyl', 0, 0, 0.38, 0.8, 0.7, 0.14, '#d9a441', g); k.add('box', 0, 0.3, 0.45, 0.86, 0.16, 0.98, '#7a4aa8', g); for (const s of [-1, 1]) { k.add('box', s * 0.42, 0.02, 0.45, 0.12, 0.5, 0.5, '#d9a441', g); k.add('blob', s * 0.4, -0.22, 0.72, 0.13, 0.16, 0.13, '#e0b088', { mat: MAT.plaster }); } k.add('blob', 0, 0, 0.46, 0.68, 0.56, 0.84, '#e8b48e', { mat: MAT.plaster }); k.add('ring', 0, -0.02, 1.02, 0.74, 0.64, 0.8, '#d9a441', g); k.add('blob', 0, -0.27, 1.06, 0.12, 0.08, 0.12, '#ff5f3a', { glow: 1 }); for (const s of [-0.13, 0.13]) { k.add('blob', s, -0.25, 0.84, 0.13, 0.07, 0.08, '#fbf6ea', { mat: MAT.porcelain }); k.add('blob', s, -0.285, 0.855, 0.05, 0.03, 0.05, '#20202a', { mat: MAT.porcelain }); k.add('box', s, -0.27, 0.93, 0.17, 0.05, 0.03, '#5a2f1c', { ry: s > 0 ? -0.35 : 0.35, mat: MAT.foliage }); } k.add('blob', 0, -0.29, 0.73, 0.1, 0.1, 0.11, '#d99a78', { mat: MAT.plaster }); k.add('box', 0, -0.255, 0.61, 0.3, 0.05, 0.06, '#f7efd8', { mat: MAT.plaster }); },
  35(k) { k.houses(34, 0.35, 1.45, ['#f7ecd4', '#f0dcb8', '#fbf4e4'], ['#c4553a', '#d9704a', '#b8452f'], 0.24); for (const [e, n, w] of [[0, 0.1, 0.5], [0.62, 0.45, 0.32], [-0.6, 0.35, 0.36]]) { k.add('cyl', e, n, 0, w, w, w * 0.8, '#f3e6cc'); k.add('dome', e, n, w * 0.8, w * 1.06, w * 1.06, w * 0.55, '#4fa58f', { mat: MAT.tiles }); k.add('cyl', e, n, w * 1.32, w * 0.14, w * 0.14, w * 0.3, '#f3e6cc'); } for (const [e, n] of [[0.32, -0.2], [-0.32, -0.1]]) { k.add('box', e, n, 0, 0.14, 0.14, 0.85, '#f0dcb8'); k.add('pyr', e, n, 0.85, 0.18, 0.18, 0.26, '#c4553a', { mat: MAT.tiles }); } k.add('rock', 1.35, -0.95, -0.1, 0.62, 0.55, 0.42, '#b9a48a'); k.add('cyl', 1.35, -0.95, 0.25, 0.17, 0.17, 0.72, '#fbf6ea'); k.add('cyl', 1.35, -0.95, 0.5, 0.18, 0.18, 0.12, '#c4452f'); k.add('cyl', 1.35, -0.95, 0.97, 0.13, 0.13, 0.12, '#fff0a8', { glow: 1 }); k.add('cone', 1.35, -0.95, 1.09, 0.2, 0.2, 0.14, '#c4452f'); k.trees(16, 0.9, 1.8, ['#4f9a5a', '#7fb85a'], 0.26); },
  36(k) { k.scatter(24, 0.05, 1.5, (e, n, i) => { const h = 1.5 - i * 0.05, o = { rx: n * 0.25, ry: e * 0.25, mat: MAT.crystal }; k.add('hex', e, n, -0.05, 0.27, 0.24, h * 0.78, i % 4 ? '#c01e38' : '#5a1030', { ...o, glow: 0.08 }); }); k.add('pyr', 0, 0, 1.5, 0.28, 0.28, 0.32, '#ff3a4f', { glow: 0.8, mat: MAT.crystal }); k.add('pyr', 0, 0, 1.5, 0.28, 0.28, 0.32, '#ff3a4f', { rx: Math.PI, glow: 0.8, mat: MAT.crystal }); for (let i = 0; i < 24; i++) { const e = -0.77 + (i % 8) * 0.22, n = -1.45 - Math.floor(i / 8) * 0.17; k.add('cyl', e, n, 0, 0.07, 0.07, 0.17, '#26263a', { mat: MAT.cloth }); k.add('blob', e, n, 0.16, 0.06, 0.06, 0.075, '#f0e6e0', { mat: MAT.plaster }); } },
  37(k) { for (const [w, u, h] of [[0.62, 0, 0.7], [0.5, 0.68, 0.55], [0.36, 1.2, 0.45], [0.2, 1.62, 0.25]]) k.add('box', 0, 0, u, w, w, h, '#5a2a26', { mat: MAT.facade }); k.add('cone', 0, 0, 1.85, 0.13, 0.13, 0.6, '#2a0c12', { mat: MAT.crust }); for (const s of [-0.09, 0.09]) k.add('blob', s, -0.19, 1.34, 0.12, 0.05, 0.08, '#ff2a14', { glow: 1, ry: s * 4 }); k.add('box', 0, -0.26, 0.86, 0.34, 0.05, 0.12, '#ff5a1e', { glow: 0.9 }); for (let i = 0; i < 7; i++) k.add('cone', -0.15 + i * 0.05, -0.28, 0.86, 0.05, 0.04, 0.09, '#f3e4c8', { mat: MAT.plaster }); for (let j = 0; j < 7; j++) { const a = j * 0.9 + 0.3; for (let i = 0; i < 7; i++) { const r = 0.36 + i * 0.11, t = a + Math.sin(i * 0.9 + j) * 0.22; k.add('blob', Math.cos(t) * r, Math.sin(t) * r, 0.5 * Math.exp(-i * 0.45) + 0.1 * Math.max(0, i - 3), 0.24 - i * 0.026, 0.24 - i * 0.026, 0.24 - i * 0.026, '#8e2436'); } } k.city(24, 2.1, 0.25, 0.9, ['#5a2420', '#3f1a1c', '#6b342a'], { r0: 1.15 }); k.scatter(12, 0.95, 2.1, (e, n) => k.add('cone', e, n, 0, 0.2, 0.2, k.range(0.3, 0.8), '#2a0c12', { rx: k.range(-0.4, 0.4), ry: k.range(-0.4, 0.4), mat: MAT.crust })); },
  38(k) { k.dotsOnRing(34, 1.05, (e, n, a) => { k.add('cone', e, n, 0, 0.09, 0.09, k.range(0.4, 0.62), '#e6dfc8', { rx: k.range(-0.2, 0.2), ry: k.range(-0.2, 0.2), mat: MAT.plaster }); if (Math.floor(a * 5) % 3 === 0) k.add('box', e, n, 0.18, 0.24, 0.02, 0.2, '#7a4a3e', { rz: a + 1.57, mat: MAT.cloth }); }); for (const [e, n, r] of [[0, 0.1, 0.85], [-0.5, -0.4, 0.4], [0.55, -0.3, 0.45]]) k.add('rock', e, n, -0.1, r, r * 0.9, r * 0.8, '#5f7f9a'); k.add('blob', 0, -0.2, 0.55, 0.42, 0.4, 0.42, '#d9d2ba', { mat: MAT.plaster }); for (const s of [-0.09, 0.09]) k.add('blob', s, -0.38, 0.74, 0.11, 0.08, 0.11, '#9affc0', { glow: 0.8 }); k.scatter(40, 1.25, 2.3, (e, n, i) => { const t = k.range(-0.25, 0.25); k.add('box', e, n, 0, 0.17, 0.06, k.range(0.2, 0.36), i % 4 ? '#8a94a0' : '#6d7a86', { rz: t, ry: t, mat: MAT.rock }); }); },
  39(k) { k.scatter(40, 0.1, 1.7, (e, n) => { const w = k.pick([0.16, 0.24, 0.32]); k.add('box', Math.round(e * 4) / 4, Math.round(n * 4) / 4, 0, w, w, k.pick([0.2, 0.4, 0.6, 0.9]), k.pick(['#aab2b6', '#7d868c', '#d3d8d8'])); }); k.add('box', 0, 0, 0.8, 0.58, 0.5, 0.62, '#c9cfd0'); for (const s of [-0.33, 0.33]) k.add('box', s, 0, 0.95, 0.09, 0.3, 0.62, '#8f989c'); for (const s of [-0.14, 0.14]) k.add('box', s, -0.26, 1.16, 0.15, 0.04, 0.07, '#ff3a24', { glow: 1, ry: s * 2 }); k.add('box', 0, -0.26, 0.92, 0.36, 0.04, 0.08, '#ff3a24', { glow: 0.9 }); },
  40(k) { k.add('ring', 0, 0, 0.95, 1.5, 1.5, 0.9, '#f0c14a', { rx: 0.35, glow: 0.2 }); ['#e0503a', '#f0a030', '#f0e04a', '#4fc06a', '#4a8fe0', '#a05ad0'].forEach((c, i) => { const a = (i * Math.PI) / 3; k.add('rock', Math.cos(a) * 0.62, Math.sin(a) * 0.62, 1.05 + Math.sin(a) * 0.2, 0.17, 0.17, 0.22, c, { glow: 0.9 }); }); k.city(26, 1.7, 0.2, 0.9, ['#8a6fae', '#d8a8c4', '#5d4a86'], { w: 0.2 }); k.scatter(8, 0.8, 1.9, (e, n) => k.add('box', e, n, 0, 0.16, 0.16, 0.8, '#4a3a6b', { ry: k.range(-0.6, 0.6), rx: k.range(-0.5, 0.5) })); },
};

type Prop = (k: Kit, i: number) => void;
const tree = (c: string[], h = 0.75): Prop => (k, i) => k.tree(0, 0, k.range(0.7, 1.3) * h, k.pick(c), i % 3 === 0);
const boulder = (c: string[], mat: number = MAT.rock): Prop => (k) => { const r = k.range(0.25, 0.8); k.add('rock', 0, 0, -r * 0.25, r, r * k.range(0.7, 1.1), r * k.range(0.6, 1), k.pick(c), { rz: k.range(0, 3), mat }); };
const shardProp = (c: string[]): Prop => (k) => { for (let j = 0; j < 3; j++) k.add('hex', j * 0.16 - 0.16, 0, -0.05, 0.17, 0.17, k.range(0.3, 0.9), k.pick(c), { ry: (j - 1) * 0.4, rx: k.range(-0.3, 0.3), mat: MAT.crystal, glow: 0.12 }); };
const cactus: Prop = (k) => { const h = k.range(0.5, 0.9), o = { mat: MAT.hide }, c = '#5f8a4a'; k.add('cyl', 0, 0, 0, 0.13, 0.13, h, c, o); k.add('blob', 0, 0, h - 0.07, 0.13, 0.13, 0.14, c, o); for (const s of [-1, 1]) { k.add('cyl', s * 0.13, 0, h * (0.42 + s * 0.07), 0.08, 0.08, 0.2, c, { ...o, ry: s * 1.3 }); k.add('cyl', s * 0.2, 0, h * (0.45 + s * 0.07), 0.085, 0.085, h * 0.36, c, o); } };
const hut = (w: string[], r: string[], z = 0.5): Prop => (k) => { const a = k.range(0, 3), b = z * k.range(0.9, 1.4); if (k.add('box', 0, 0, 0, b, z * 0.8, z * 0.7, k.pick(w), { rz: a })) k.add('roof', 0, 0, z * 0.7, b * 1.12, z * 0.95, z * 0.5, k.pick(r), { rz: a }); };
const block = (c: string[], h = 1.4): Prop => (k) => { const w = k.range(0.35, 0.6), q = k.range(0.4, h), t = k.pick(c), o = { mat: MAT.facade }; if (!k.add('box', 0, 0, 0, w, w * 0.9, q, t, o)) return; k.add('box', 0, 0, q, w * 0.6, w * 0.6, q * 0.25, t, o); k.add('box', w * 0.2, w * 0.1, q, w * 0.16, w * 0.16, w * 0.2, '#6a665e', { mat: MAT.metal }); };
const dead: Prop = (k) => { const o = { mat: MAT.planks }, h = k.range(0.6, 1); k.add('cyl', 0, 0, 0, 0.09, 0.09, h, '#4a4038', { ...o, ry: 0.1 }); for (let j = 0; j < 4; j++) k.add('cyl', 0.03, 0, h * (0.45 + j * 0.13), 0.04, 0.04, h * 0.45, '#4a4038', { ...o, ry: j % 2 ? 0.9 : -0.9, rz: j }); };
const ruin = (c: string[]): Prop => (k) => { const w = k.range(0.3, 0.55), a = k.range(0, 3), o = { rz: a, mat: MAT.facade }; k.add('box', 0, 0, 0, w, w * 0.8, k.range(0.25, 0.9), k.pick(c), { ...o, ry: k.range(-0.14, 0.14) }); k.add('box', w * 0.3, 0.05, 0, w * 0.6, w * 0.6, k.range(0.15, 0.5), k.pick(c), { ...o, ry: 0.2 }); k.add('rock', -w * 0.7, 0.1, -0.05, w * 0.5, w * 0.4, w * 0.35, k.pick(c)); };
/** Ground cover scattered over each whole domain, so the land around the monument is lived in. */
const COVER: Record<number, Prop[]> = {
  1: [tree(['#4f9a3c', '#8fc04a', '#2f6f3a'], 1), tree(['#4f9a3c', '#6fae3f'], 0.8), boulder(['#6a705a'])], 2: [ruin(['#6d7466', '#868a74']), ruin(['#565d54', '#7a7460']), boulder(['#7a7a66'])], 3: [boulder(['#4a3a5a', '#33283f']), ruin(['#4a3a56', '#5f4a68']), dead], 4: [boulder(['#8a6a8f', '#a88498']), hut(['#c9a8b0', '#a88aa0'], ['#5a4a6b'], 0.4), tree(['#6f8a5a'], 0.6)],
  5: [block(['#8a5a44', '#a8432f', '#b98a5a']), block(['#6d3a30', '#c9a070']), boulder(['#7a4a3c'])], 6: [cactus, boulder(['#b5623a', '#c9784a']), cactus], 7: [block(['#8b78a6', '#6b5a86', '#c98a5a'], 1.1)], 8: [block(['#d39a96', '#b65a6b', '#e9cdbd']), tree(['#8a9a5a'], 0.6)], 9: [tree(['#4d7d3a', '#6d8f3f'], 0.8), hut(['#efe2c2'], ['#7a3a24', '#8f5a30']), tree(['#5d7a2f'], 0.7)],
  10: [tree(['#38a89d', '#d0527c', '#7a5bb0'], 0.8), shardProp(['#d0527c', '#38a89d', '#f2b84b'])], 11: [tree(['#4f7d5a', '#7f9f6a'], 0.8), boulder(['#8a9a86']), hut(['#e6dcc4'], ['#b8372a', '#3f6b58'], 0.4)], 12: [block(['#f1e6d6', '#c9b3c0', '#b8cfe0'], 1), tree(['#7fae7a'], 0.55)], 13: [boulder(['#c9562f', '#a8432a']), boulder(['#e0784a']), shardProp(['#a83a26'])], 14: [boulder(['#8f9fae']), tree(['#4a6a62', '#5f7f74'], 0.8)],
  15: [tree(['#4d7d4a', '#6d9a52'], 0.8), hut(['#efe6d0'], ['#3d5f92', '#8a5a3a'], 0.4), tree(['#5d8f4a'], 0.6)], 16: [block(['#4a9a98', '#2f6a72', '#d98a5a'], 1.2)], 17: [hut(['#fbe7a1', '#f6b8b0', '#a9d8e6'], ['#e0604f', '#3f8fc0', '#f0a93a'], 0.6), tree(['#58b06a', '#8fd06a'], 0.7)], 18: [tree(['#4f8f52'], 0.6)], 19: [tree(['#2f6b4d', '#3f7f52', '#1f5a3f'], 0.85), hut(['#d9d2b8'], ['#2f5a44', '#4a4436'], 0.45), tree(['#2f6b4d'], 0.7)],
  20: [block(['#d9d2c0', '#8f9aa0', '#b9a98a'], 1.4)], 21: [block(['#e9c9a0', '#c9d3a2', '#bcd6d6', '#8f8a86'], 1.1), tree(['#7f9a5a'], 0.5)], 22: [ruin(['#8a8f7a', '#6d7462']), tree(['#5d6a3f'], 0.6), boulder(['#77705a'])], 23: [block(['#6d5a9a', '#4a4486', '#8a5aa0'], 1.2)], 24: [tree(['#5d7a2f', '#7d8f3a'], 0.8), tree(['#3f5f2a'], 0.9), boulder(['#8a8260'])], 25: [tree(['#4d6a2f', '#6f7f34'], 0.8), boulder(['#4a3a34', '#5a443a']), dead],
  26: [block(['#4a523f', '#6b6f52', '#5a6246'], 1.1)], 27: [block(['#3a5a8c', '#5f8fb0', '#a8d0d6'], 1.9)], 28: [boulder(['#c98f5a']), tree(['#8a9a4a'], 0.5), hut(['#c9d0cf'], ['#8c9294'], 0.5)], 29: [hut(['#f0ddcd'], ['#7a2438', '#a8324a'], 0.5), tree(['#6d7a4a', '#a8324a'], 0.7)], 30: [ruin(['#7a7378', '#97909a']), dead], 31: [cactus, boulder(['#b8683a', '#d58f4c']), boulder(['#a85a30'])], 32: [tree(['#4fa588', '#a8d06a', '#f0c14a'], 0.8), hut(['#eaf2dc'], ['#e07a8a', '#4fa588'], 0.5)],
  33: [tree(['#3f8a3f', '#8fbf4a', '#f0c14a'], 0.8), tree(['#3f8a3f'], 0.7), hut(['#f2dfc0'], ['#4a5560'], 0.5)], 34: [block(['#5d3f78', '#8a4a7d', '#3a2a4a'], 1.3), ruin(['#5d3f78'])], 35: [tree(['#4f9a5a', '#8fcf6a'], 0.7), hut(['#f7ecd4'], ['#c4553a', '#d9704a'], 0.45)], 36: [shardProp(['#c01e38', '#8c1f3f', '#5a1030'])], 37: [ruin(['#5a2420', '#3f1a1c']), dead, boulder(['#3a1414'], MAT.crust)], 38: [boulder(['#5f7f9a', '#4a6478']), dead, dead],
  39: [block(['#aab2b6', '#7d868c'], 0.8), (k) => { k.add('box', 0, 0, 0, 0.6, 0.6, k.pick([0.12, 0.24, 0.4]), k.pick(['#aab2b6', '#8f989e']), { mat: MAT.metal }); k.add('box', 0, 0, 0.4, 0.06, 0.06, 0.06, '#ff3a24', { glow: 1 }); }], 40: [ruin(['#8a6fae', '#d8a8c4', '#5d4a86']), boulder(['#5d4a86'])],
};

export const VARY = 'varying vec3 vN, vP, vL; varying vec4 vC; varying vec2 vUv2; flat varying float vDim, vMat;';
/** Shared by the monuments and the moon: textured PBR with tangent frames rebuilt from screen derivatives. */
export const SOLID_FRAG = /* glsl */ `
  precision highp float; ${NOISE}${LIGHT}${MATERIAL}${VARY}
  void main() {
    if (dot(vec4(vP, 1.), uClip) < 0.) discard;
    vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
    vec4 a = texture(uMatA, vec3(vUv2, vMat)), b = texture(uMatB, vec3(vUv2, vMat));
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vUv2), uy = dFdy(vUv2);
    vec3 px = cross(dy, N), py = cross(N, dx), T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
    float m = inversesqrt(max(1e-20, max(dot(T, T), dot(B, B)))); vec2 g = a.xy * 2. - 1.;
    vec3 M = normalize(N + (T * m * g.x + B * m * g.y) * 1.1);
    int L = int(vMat + .5); float glow = vC.a;
    vec3 alb = vC.rgb * b.r * 2. * (.86 + .28 * fbm3(vL * 90., 3)); float metal = b.b, ao = a.w * mix(.5, 1., smoothstep(-.001, .02, vL.z));
    if (L == 10) alb = mix(alb, vec3(.03, .045, .06), (1. - smoothstep(.14, .4, a.z)) * .85); // window glass
    if (L == 9) alb = mix(alb, vec3(.24, .11, .05), smoothstep(.55, .78, fbm3(vL * 60. + 3., 4)) * .6); // rust and grime
    float sss = L == 12 ? .3 : L == 13 ? .8 : L == 14 ? .7 : L == 5 ? .3 : 0.;
    float sh = sunlight(vP, N);
    vec3 col = pbr(alb, metal, a.z, M, V, ao, sh, sss, vP);
    if (L == 10) col += vec3(1.5, .92, .42) * b.a * .75;
    if (L == 3) col += vec3(4., 1.0, .12) * b.a * 1.3 * smoothstep(.42, .66, fbm3(vL * 34. + 5., 4));
    col += (vC.rgb + .03) * glow * glow * 2.3 * (.8 + .3 * fbm3(vL * 130., 2));
    gl_FragColor = vec4(aerial(col * mix(1., .42, vDim), vP), 1.);
  }`;
export const LINEAR = 'vec4 lin(vec4 c) { return vec4(pow(c.rgb, vec3(2.2)), c.a); }';

export function toGeometry(k: Kit): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), bytes = (a: number[], n: number, scale: number) => new THREE.BufferAttribute(new Uint8Array(a.map((v) => Math.round(v * scale))), n, scale > 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(k.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(k.nor.map((v) => Math.round(v * 127))), 3, true));
  g.setAttribute('aColor', bytes(k.col, 4, 255)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(k.uv, 2)); g.setAttribute('aMat', bytes(k.mat, 1, 1));
  g.setAttribute('aGeo', new THREE.Float32BufferAttribute(k.geo, 2)); g.setAttribute('aH', bytes(k.h, 1, 255)); g.setAttribute('aId', bytes(k.id, 1, 1));
  return g;
}

/** Clear ground the characters need: centre in degrees, radius in radians. */
export interface Clearing { n: number; lon: number; lat: number; r: number }
export function createMonuments(field: Field, shared: Shared, density = 1, clear: Clearing[] = []): THREE.Mesh {
  const k = new Kit(field, density === 1), D = 180 / Math.PI;
  for (const [key, g] of Object.entries(geo.domains)) {
    const n = +key, s = Math.min(0.12, Math.max(0.038, g.inner * 0.47));
    if (n === 41) continue;
    k.begin(n, g.lon, g.lat, s); k.clear = clear.find((c) => c.n === n) ?? null; RECIPES[n]?.(k); k.clear = null;
    const cover = COVER[n], count = Math.round(Math.min(170, Math.max(16, (g.area / 80678) * 420)) * density); let placed = 0;
    for (let i = 0; cover && i < count * 8 && placed < count; i++) {
      k.begin(n, g.lon, g.lat, 0.03, i + 1); k.rnd(); k.rnd();
      const a = k.rnd() * Math.PI * 2, r = g.radius * 1.15 * Math.sqrt(k.rnd()), lat = g.lat + Math.sin(a) * r * D, lon = g.lon + (Math.cos(a) * r * D) / Math.max(0.2, Math.cos(lat / D));
      if (Math.abs(lat) > 86 || r < s * 1.75 || field.at(lon, lat) !== n || field.edge(lon, lat) < 0.021) continue;
      if (clear.some((c) => Math.hypot((lon - c.lon) * Math.cos(lat / D), lat - c.lat) / D < c.r)) continue;
      k.lon = lon; k.lat = lat; k.s = k.range(0.022, 0.034); cover[Math.floor(k.rnd() * cover.length)](k, i); placed++;
    }
  }
  for (let lon = -178, i = 0; lon < 180; lon += 4, i++) {
    k.begin(41, lon, wallLatitude(lon), 0.05, i); const st = { mat: MAT.masonry }, sand = i % 3 ? '#d9b07a' : '#c99a62';
    k.add('box', 0, 0, 0, 1.44, 0.46, 0.5, sand, st); k.add('box', 0, 0, 0.48, 1.46, 0.54, 0.08, '#e6c48e', st);
    for (let j = 0; j < 6; j++) for (const y of [-0.23, 0.23]) k.add('box', -0.6 + j * 0.24, y, 0.56, 0.13, 0.07, 0.1, '#e0ba82', st);
    if (i % 2 || lon === clear.find((c) => c.n === 41)?.lon) continue;
    k.add('cyl', 0, 0, 0, 0.72, 0.72, 0.86, '#cfa468', st); k.add('cyl', 0, 0, 0.84, 0.84, 0.84, 0.12, '#e6c48e', st); k.add('dome', 0, 0, 0.95, 0.42, 0.42, 0.2, '#6a7072');
    for (const x of [-0.1, 0.1]) { k.add('cyl', x, -0.1, 1.04, 0.075, 0.075, 0.55, '#4a5054', { rx: 0.95, mat: MAT.metal }); k.add('cyl', x, -0.5, 1.32, 0.1, 0.1, 0.07, '#3a4044', { rx: 0.95, mat: MAT.metal }); }
  }
  const vertexShader = /* glsl */ `
    ${PLACE} attribute vec4 aColor; attribute vec2 aGeo, aUv; attribute float aH, aId, aMat; ${VARY} ${LINEAR}
    void main() {
      vec4 s = stateOf(aId, 0.);
      float t = clamp((s.y - .5) / .5, 0., 1.), grow = t * (1. + sin(t * PI) * .22);
      mat3 F; vec3 p = place(aGeo, 1. + (mix(.25 + (aH - .25) * .22, aH, s.y) - .25) * ${REL} + s.x, F);
      vP = p + F * (position * grow); vN = F * normal; vC = lin(aColor); vDim = s.w; vL = position; vUv2 = aUv; vMat = aMat;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`;
  const mesh = new THREE.Mesh(toGeometry(k), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader, fragmentShader: SOLID_FRAG }));
  mesh.frustumCulled = false; mesh.name = 'monuments'; mesh.userData.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
  return mesh;
}

/** Knowhere: the severed metal head of a Celestial, with a city alight inside the broken skull. */
export function createMoon(shared: Shared): THREE.Mesh {
  const k = new Kit(null), steel = { mat: MAT.metal }; k.begin(42, 0, 0, 1);
  const q = (kind: Kind, x: number, y: number, z: number, w: number, d: number, h: number, c: string, o: Opt = steel) => k.add(kind, x, y, z, w, d, h, c, o); // x right, y back, z up
  q('blob', 0, 0.05, -0.75, 1.7, 1.9, 1.95, '#a49aa2'); q('box', 0, -0.62, -1.05, 1.02, 0.7, 0.55, '#8a8290'); q('box', 0, -0.68, -1.3, 0.8, 0.6, 0.3, '#777080');
  q('box', 0, -0.78, 0.2, 1.42, 0.5, 0.2, '#c4bab4'); q('box', 0, -0.95, -0.4, 0.22, 0.22, 0.62, '#b0a6a6'); q('box', 0, -0.5, 0.35, 0.16, 1.2, 0.85, '#b98f42'); q('blob', 0, -0.05, 0.4, 0.3, 1.7, 0.9, '#b98f42');
  q('blob', 0.36, -0.86, -0.12, 0.42, 0.2, 0.26, '#ff9a2a', { glow: 1 }); q('blob', -0.36, -0.84, -0.12, 0.42, 0.2, 0.26, '#2a2430');
  for (const s of [-1, 1]) { q('cyl', s * 0.8, 0.05, -0.1, 0.62, 0.62, 0.2, '#b98f42', { ry: s * 1.57, ...steel }); q('ring', s * 1.0, 0.05, -0.1, 0.5, 0.5, 0.6, '#6a6274', { ry: 1.57, ...steel }); q('box', s * 0.56, -0.62, -0.62, 0.2, 0.52, 0.5, '#9a909a', { rz: s * 0.4, ...steel }); q('cone', s * 0.95, 0.1, 0.12, 0.2, 0.2, 0.8, '#b98f42', { ry: s * 0.25, ...steel }); }
  q('cyl', 0, -1.62, -1.42, 2.1, 1.7, 0.09, '#5f5868'); q('ring', 0, -1.62, -1.35, 2.2, 1.8, 0.5, '#b98f42'); q('box', 0, -1, -1.42, 0.5, 0.7, 0.1, '#5f5868'); // landing deck
  for (let i = 0; i < 9; i++) q('box', -0.4 + i * 0.1, -0.99, -0.98, 0.04, 0.05, 0.36, '#3a3444');
  for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.12 + (i % 5) * 0.08; q('cyl', Math.cos(a) * r, 0.1 + Math.sin(a) * r, -1.62 - (i % 4) * 0.1, 0.09, 0.09, 0.95, i % 3 ? '#4a4456' : '#8a4a34', { rx: Math.sin(a) * 0.35, ry: Math.cos(a) * 0.35, ...steel }); if (i % 3 === 0) q('blob', Math.cos(a) * r * 1.0, 0.1 + Math.sin(a) * r * 1.0, -1.7 - (i % 4) * 0.1, 0.08, 0.08, 0.08, '#8ad8ff', { glow: 0.9 }); }
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.05 + (i % 7) * 0.05; q('box', 0.52 + Math.cos(a) * r, -0.45 + Math.sin(a) * r, 0.62, 0.07, 0.07, k.range(0.12, 0.42), '#5a5468', { mat: MAT.facade }); }
  const mesh = new THREE.Mesh(toGeometry(k), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, uFired: { value: 0 } }, vertexShader: /* glsl */ `
    attribute vec4 aColor; attribute vec2 aUv; attribute float aMat; uniform float uFired; ${VARY} ${LINEAR}
    void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vec4 c = lin(aColor); vC = vec4(mix(vec3(.46, .43, .37), c.rgb, uFired), c.a * uFired); vDim = 0.; vL = position * .06 + .1; vUv2 = aUv; vMat = mix(5., aMat, step(.5, uFired)); gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: SOLID_FRAG }));
  mesh.frustumCulled = false; return mesh;
}
