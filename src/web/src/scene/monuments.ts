import * as THREE from 'three';
import geo from '../data/geo.json';
import { wallLatitude } from './wall';
import { cut, Tiles } from './detail';
import { LIGHT, NOISE, PLACE, STATE_W } from './glsl';
import { MAT, MATERIAL } from './materials';
import { PARTS } from './parts';
import { REL, type Field, type Shared } from './planet';
import { RING } from './roaming';
import { boulder as stone, corners, crown, fir, flag, gem, mesa, mountain, pagoda, palm, sweep, volcano, type Solid } from './shapes';

export type Kind = 'limb' | 'torso' | 'box' | 'cyl' | 'hex' | 'cone' | 'pyr' | 'dome' | 'rock' | 'leaf' | 'blob' | 'mount' | 'ring' | 'roof' | 'fir' | 'palm' | 'gem' | 'pagoda' | 'flag' | 'spire' | 'keep' | 'trunk' | 'cap' | 'peak' | 'mesa' | 'puff';
export interface Opt { rx?: number; ry?: number; rz?: number; glow?: number; force?: boolean; mat?: number; alt?: string; altGlow?: number }

const solid = (g: THREE.BufferGeometry, smooth: boolean, round = smooth): Solid => {
  if (smooth && !g.attributes.normal) g.computeVertexNormals();
  const x = g.index ? g.toNonIndexed() : g; if (!smooth) x.computeVertexNormals();
  return { p: x.attributes.position.array as Float32Array, n: x.attributes.normal.array as Float32Array, round };
};
const up = (g: THREE.BufferGeometry, lift = 0) => g.rotateX(Math.PI / 2).translate(0, 0, lift);
const lathe = (q: number[][], n: number) => solid(up(new THREE.LatheGeometry(q.map(([x, y]) => new THREE.Vector2(x, y)), n)), true);
const CROWNS = [1, 2, 3, 4].map((i) => crown(i, 4)), CROWNS_LOW = [1, 2, 3].map((i) => crown(i, 2)), ROCKS = [1, 2, 3, 4].map((i) => stone(i, 5)), ROCKS_LOW = [1, 2, 3, 4].map((i) => stone(i, 1)), PEAKS = [1, 2, 3].map((i) => mountain(i, 18, 44)), MESAS = [1, 2, 3].map((i) => mesa(i, 26, 40)), FIR_LOW = fir(4, 6);
// Unit solids: footprint 1 x 1 centred on the origin, base at z = 0, height 1.
const SOLID: Record<Kind, Solid> = {
  box: solid(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), false),
  cyl: solid(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 18), 0.5), true),
  hex: solid(up(new THREE.CylinderGeometry(0.42, 0.5, 1, 6), 0.5), false),
  cone: solid(up(new THREE.ConeGeometry(0.5, 1, 12, 1, true), 0.5), true),
  pyr: solid(up(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4), 0.5), false),
  dome: solid(up(new THREE.SphereGeometry(0.5, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)).scale(1, 1, 2), true),
  rock: ROCKS[0],
  leaf: CROWNS[0], puff: CROWNS[1], fir: fir(7, 9), palm: palm(9), gem, pagoda, flag, peak: PEAKS[0], mesa: MESAS[0],
  spire: lathe([[0.5, 0], [0.43, 0.05], [0.33, 0.2], [0.2, 0.5], [0.08, 0.82], [0, 1]], 18),
  keep: lathe([[0.58, 0], [0.53, 0.07], [0.5, 0.16], [0.49, 1]], 20),
  trunk: lathe([[0.95, 0], [0.62, 0.06], [0.48, 0.2], [0.38, 0.65], [0.3, 1]], 7),
  cap: lathe([[0.1, 0.12], [0.34, 0.05], [0.48, 0], [0.5, 0.12], [0.44, 0.45], [0.28, 0.82], [0, 1]], 20),
  blob: solid(new THREE.IcosahedronGeometry(0.5, 2).translate(0, 0, 0.5), true, false),
  ring: solid(new THREE.TorusGeometry(0.44, 0.06, 8, 36), true, false),
  mount: volcano(34, 72),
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
/** Rounder ball for the pieces that fill the screen. */
const BALL = solid(new THREE.IcosahedronGeometry(0.5, 9).translate(0, 0, 0.5), true, false);
/** Texture tiles per monument unit, by material layer. */
export const FREQ = [0.9, 1, 1.2, 0.8, 1, 1, 1.7, 1.5, 2.2, 1.2, 1.35, 1.6, 2.6, 1.2, 1, 1];
const BY_KIND: Record<Kind, number> = { box: MAT.plaster, cyl: MAT.plaster, hex: MAT.rock, cone: MAT.tiles, pyr: MAT.masonry, dome: MAT.metal, rock: MAT.rock, leaf: MAT.foliage, blob: MAT.hide, ring: MAT.metal, limb: MAT.cloth, torso: MAT.cloth, mount: MAT.crust, roof: MAT.tiles, fir: MAT.foliage, palm: MAT.foliage, gem: MAT.crystal, pagoda: MAT.tiles, flag: MAT.cloth, spire: MAT.tiles, keep: MAT.masonry, trunk: MAT.planks, cap: MAT.hide, peak: MAT.rock, mesa: MAT.rock, puff: MAT.plaster };
/** What plain walls are made of in each domain, when it is not plaster. */
const WALLS: Record<number, number> = { 2: MAT.rock, 3: MAT.metal, 4: MAT.masonry, 5: MAT.metal, 6: MAT.planks, 7: MAT.metal, 9: MAT.masonry, 13: MAT.metal, 14: MAT.masonry, 15: MAT.masonry, 18: MAT.metal, 19: MAT.masonry, 21: MAT.facade, 22: MAT.facade, 26: MAT.metal, 27: MAT.metal, 28: MAT.metal, 30: MAT.metal, 33: MAT.masonry, 34: MAT.metal, 36: MAT.crystal, 37: MAT.crust, 38: MAT.rock, 39: MAT.metal, 40: MAT.facade, 41: MAT.masonry, 42: MAT.metal };

/** Scales a hex colour in display space. */
const shade = (c: string, k: number) => { const q = new THREE.Color(c); return `#${q.setRGB(Math.min(1, q.r * k * k), Math.min(1, q.g * k * k), Math.min(1, q.b * k * k)).getHexString()}`; };

/** How a piece of scenery moves; the vertex shader has one branch for each. */
const MOVE = { web: 1, float: 2, blink: 3, flicker: 4, frond: 5, water: 6, drop: 7, cloud: -1, spin: -2, scan: -3 };
/** Longest displacement, in globe radii: the bytes of `aMove` are a share of this. */
const REACH = 0.02;
/** Given a point in monument units from the anchor: its displacement in the same units. */
type Mover = (x: number, y: number, z: number) => [number, number, number];
/** Steady pseudo-random phase from a place, so moving things never disturb the layout. */
const phaseOf = (e: number, n: number) => Math.floor(Math.abs(Math.sin(e * 91.7 + n * 37.3)) * 16) % 16;

/** A carved landmark standing on the map: anchor in radians, offset and size in globe radii, k in monument units. */
export interface Placement { name: string; n: number; lon: number; lat: number; h: number; x: number; y: number; z: number; s: number; k: number; rx: number; ry: number; rz: number; phase: number; faulty: boolean; seen?: boolean }
export class Kit {
  models: Placement[] = [];
  index: number[] = []; pos: number[] = []; nor: number[] = []; col: number[] = []; geo: number[] = []; h: number[] = []; id: number[] = []; uv: number[] = []; mat: number[] = []; move: number[] = [];
  private mover: Mover | null = null; private gait = 0;
  /** Everything draw adds moves in the given way; phase is 0-15. */
  moving(kind: keyof typeof MOVE, phase: number, by: Mover, draw: () => void) { this.mover = by; this.gait = MOVE[kind] < 0 ? (MOVE[kind] + 1) * 16 - 1 - phase : MOVE[kind] * 16 + phase; draw(); this.mover = null; this.gait = 0; }
  /** Empties the vertex and triangle lists, so the next zone starts again at index zero. */
  reset() { this.index = []; this.pos = []; this.nor = []; this.col = []; this.geo = []; this.h = []; this.id = []; this.uv = []; this.mat = []; this.move = []; }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  private seed = 1; private parts = 0; n = 0; lon = 0; lat = 0; s = 0.05;
  /** Parts of one structure share an origin so they stay rigid on the curved ground. */
  private ge = 0; private gn = 0; private lift = 0; private back = 0;
  /** Ground kept free for the cast; loose scenery that would stand on it is dropped. */
  clear: Clearing | null = null;
  constructor(private field: Field | null, private fine = true) {}
  kept(e: number, n: number, squash = 1) {
    const c = this.clear; if (!c) return false; const k = 180 / Math.PI, lat = this.lat + n * this.s * k, lon = this.lon + (e * this.s * k) / Math.max(0.2, Math.cos(lat / k));
    return Math.hypot((lon - c.lon) * Math.cos(lat / k), (lat - c.lat) * (squash > 1 && lat < c.lat ? 1.15 : squash)) / k < c.r / 2.9 * (squash > 1 ? 2.25 : 2.9);
  }
  begin(n: number, lon: number, lat: number, s: number, salt = 0) { this.n = n; this.lon = lon; this.lat = lat; this.s = s; let q = Math.imul(n * 7919 + salt * 104729 + 1, 0x9e3779b1); q = Math.imul(q ^ (q >>> 15), 0x85ebca6b); q ^= q >>> 13; this.seed = ((q >>> 0) % 2147483646) + 1; this.lots = []; this.ge = this.gn = 0; }
  rigid(e: number, n: number, fn: () => void) { const p = [this.ge, this.gn] as const; this.ge = e; this.gn = n; fn(); [this.ge, this.gn] = p; }
  rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  range(a: number, b: number) { return a + this.rnd() * (b - a); }
  /** Adds a solid at (e, n) monument units from the anchor, raised u units. */
  add(kind: Kind, e: number, n: number, u: number, w: number, d: number, h: number, color: string, o: Opt = {}) {
    if (kind === 'rock' && (o.glow ?? 0) > 0.6) kind = 'blob';
    const size = Math.max(w, d, h) * this.s, big = this.fine && size > 0.024, cham = this.fine && kind === 'box' && Math.min(w, d, h) > 0.045, one = <T,>(a: T[]) => a[(this.parts + Math.floor(Math.abs(this.lon * 31))) % a.length];
    const src = cham ? chamfered(w, d, h) : kind === 'leaf' || kind === 'puff' ? one(big ? CROWNS : CROWNS_LOW) : kind === 'rock' ? one(big ? ROCKS : ROCKS_LOW) : kind === 'peak' ? one(PEAKS) : kind === 'mesa' ? one(MESAS) : kind === 'fir' && !big ? FIR_LOW : kind === 'blob' && size > 0.03 && this.fine ? BALL : SOLID[kind];
    return this.put(src, kind, e, n, u, w, d, h, color, o, cham);
  }
  /** Stands a carved landmark at (e, n), looking towards -n before turning; it is dropped like any other solid when it would cover the cast. */
  model(name: string, e: number, n: number, u: number, k: number, o: { rx?: number; ry?: number; rz?: number; faulty?: boolean } = {}) {
    u += this.lift; n += this.back; if (this.clear && u < 1.1 && this.kept(this.ge || this.gn ? this.ge : e, this.ge || this.gn ? this.gn : n, 1.7)) return false;
    let dx = e - this.ge, dy = n - this.gn; if (Math.hypot(dx, dy) > 1.15) dx = dy = 0; else { e = this.ge; n = this.gn; }
    const D = 180 / Math.PI, lat = this.lat + n * this.s * D, lon = this.lon + (e * this.s * D) / Math.max(0.2, Math.cos(lat / D));
    this.models.push({ name, n: this.n, lon: lon / D, lat: lat / D, h: this.field?.heightAt(lon, lat) ?? 0.25, x: dx * this.s, y: dy * this.s, z: u * this.s - 0.0015, s: k * this.s, k, rx: o.rx ?? 0, ry: o.ry ?? 0, rz: o.rz ?? 0, phase: this.models.length * 3.7, faulty: !!o.faulty }); return true;
  }
  /** Lattice girder between two points: chords, posts and crossed braces. */
  truss(a: number[], b: number[], w: number, c: string, bays = 6) {
    const o = { mat: MAT.metal, force: true }, d = [0, 1, 2].map((i) => b[i] - a[i]), L = Math.hypot(d[0], d[1]) || 1, side = [(-d[1] / L) * w * 0.5, (d[0] / L) * w * 0.5], at = (t: number, s: number, u: number) => [a[0] + d[0] * t + side[0] * s, a[1] + d[1] * t + side[1] * s, a[2] + d[2] * t + u * w], t = w * 0.1;
    for (const s of [-1, 1]) for (const u of [0, 1]) this.strand(at(0, s, u), at(1, s, u), t * 1.3, c, o); this.strand(at(0, 0, 0.03), at(1, 0, 0.03), w * 0.3, shade(c, 0.7), o);
    for (let i = 0; i < bays; i++) for (const s of [-1, 1]) { this.strand(at(i / bays, s, 0), at((i + 1) / bays, s, 1), t, c, o); this.strand(at(i / bays, s, 1), at((i + 1) / bays, s, 0), t, c, o); this.strand(at(i / bays, s, 0), at(i / bays, s, 1), t, c, o); }
  }
  /** Adds a tube through [x, y, z, radius] points measured from (e, n, u). */
  sweep(e: number, n: number, u: number, pts: number[][], color: string, o: Opt & { sides?: number; ribs?: number } = {}) { return this.put(sweep(pts, o.sides ?? (this.fine ? 8 : 5), this.fine ? 3 : 2, o.ribs), 'limb', e, n, u, 1, 1, 1, color, { mat: MAT.hide, ...o }, true); }
  /** Taut thread between two points, both measured from the anchor of the structure. */
  strand(a: number[], b: number[], w: number, color: string, o: Opt = {}) { const v = [0, 1, 2].map((i) => b[i] - a[i]), L = Math.hypot(...v) || 1; return this.add('box', a[0], a[1], a[2], w, w, L, color, { ...o, rx: Math.atan2(-v[1], v[2]), ry: Math.asin(v[0] / L) }); }
  private put(src: Solid, kind: Kind, e: number, n: number, u: number, w: number, d: number, h: number, color: string, o: Opt, exact: boolean) {
    u += this.lift; n += this.back;
    if (this.clear && u < 1.1 && (this.ge || this.gn ? this.kept(this.ge, this.gn, 1.7) : this.kept(e, n, 1.7))) return false;
    let dx = e - this.ge, dy = n - this.gn;
    if (this.field && Math.hypot(dx, dy) > 1.15) dx = dy = 0; else { e = this.ge; n = this.gn; if (this.field) u -= ((dx * dx + dy * dy) * this.s) / 2; }
    const k = 180 / Math.PI, lat = this.lat + n * this.s * k, lon = ((((this.lon + (e * this.s * k) / Math.max(0.2, Math.cos(lat / k)) + 180) % 360) + 360) % 360) - 180;
    if (this.field && !o.force && this.field.at(lon, lat) !== this.n) return false;
    const hh = this.field?.heightAt(lon, lat) ?? 0.25, sx = exact ? 1 : w, sy = exact ? 1 : d, sz = exact ? 1 : h;
    const c = new THREE.Color(color).convertLinearToSRGB(), mat = o.mat ?? (kind === 'box' || kind === 'cyl' ? WALLS[this.n] : undefined) ?? BY_KIND[kind], F = FREQ[mat], off = (this.parts++ % 8) / 8, c2 = o.alt ? new THREE.Color(o.alt).convertLinearToSRGB() : null, girth = Math.max(1, Math.round((src.girth ?? 1) * (exact ? 1 : Math.max(w, d)) * F)), long = (exact ? 1 : Math.max(w, d)) * F;
    // Windows never get sliced: each wall holds a whole number of bays and floors.
    const wall = mat === MAT.facade && kind === 'box', bays = (q: number) => Math.max(1, Math.round(q * F * 8)) / 8;
    this.m.compose(new THREE.Vector3(dx, dy, u), this.q.setFromEuler(this.e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(1, 1, 1));
    const v = new THREE.Vector3(), N = new THREE.Vector3(), turns = Math.max(1, Math.round(Math.PI * Math.max(w, d) * F)), P = src.p, same = corners(src), last = new Int32Array(P.length / 3).fill(-1);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] * sx, y = P[i + 1] * sy, z = P[i + 2] * sz, f = i - (i % 9);
      let m = kind === 'flag' ? mat + 16 * Math.round(P[i] * 9) : mat, roof = 1, U = 0, V = 0; // cloth on a pole carries its distance to it, for the wind
      if (src.uv) { U = src.uv[(i / 3) * 2] * girth; V = src.uv[(i / 3) * 2 + 1] * long; }
      else if (src.round && Math.abs(src.n[f + 2]) < 0.93) {
        const a0 = Math.atan2(P[f + 1] + P[f + 4] + P[f + 7], P[f] + P[f + 3] + P[f + 6]); let a = Math.hypot(x, y) < 1e-5 ? a0 : Math.atan2(P[i + 1], P[i]); // unwrap around the triangle centre
        if (a - a0 > Math.PI) a -= 2 * Math.PI; else if (a0 - a > Math.PI) a += 2 * Math.PI;
        { U = (a / (2 * Math.PI)) * turns; V = z * F; }
      } else {
        const g = [0, 1, 2].map((j) => Math.abs((src.n[f + j] + src.n[f + 3 + j] + src.n[f + 6 + j]) / [sx, sy, sz][j]));
        if (wall && Math.max(g[0], g[1]) > g[2]) { const side = g[0] >= g[1]; { U = ((side ? y / d : x / w) + 0.5) * bays(side ? d : w) + off; V = (z / h) * bays(h); } }
        else if (g[2] >= g[0] && g[2] >= g[1]) { { U = x * F; V = y * F; } if (wall) { m = MAT.plaster; roof = 0.62; } } else if (g[0] >= g[1]) { U = y * F + off; V = z * F; } else { U = x * F + off; V = z * F; }
      }
      // Corners that agree in everything reuse the vertex already written.
      const id = same[i / 3], was = last[id]; if (was >= 0 && this.mat[was] === m && Math.abs(this.uv[was * 2] - U) + Math.abs(this.uv[was * 2 + 1] - V) < 1e-4) { this.index.push(was); continue; }
      this.index.push((last[id] = this.mat.length)); this.uv.push(U, V);
      N.set(src.n[i] / sx, src.n[i + 1] / sy, src.n[i + 2] / sz).normalize();
      v.set(x, y, z).applyMatrix4(this.m); if (this.mover) this.move.push(...this.mover(v.x + e, v.y + n, v.z).map((q) => Math.max(-127, Math.min(127, Math.round(((q * this.s) / REACH) * 127)))), this.gait); else this.move.push(0, 0, 0, 0);
      v.multiplyScalar(this.s); N.transformDirection(this.m);
      this.pos.push(v.x, v.y, v.z - (this.field ? 0.0015 : 0)); this.nor.push(N.x, N.y, N.z);
      const t = (src.tint?.[i / 3] ?? 1) * roof, q = c2 ? src.alt?.[i / 3] ?? 0 : 0, hot = q * (o.altGlow ?? 0), tone = (a: number, b: number) => Math.min(1, (a + (b - a) * q) * (t + (1 - t) * hot) ** 0.4545); this.col.push(tone(c.r, c2?.r ?? 0), tone(c.g, c2?.g ?? 0), tone(c.b, c2?.b ?? 0), kind === 'flag' ? (w * this.s) / FLAG : Math.max(o.glow ?? 0, hot)); this.geo.push(lon / k, lat / k); this.h.push(hh); this.id.push(this.n); this.mat.push(m);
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
      this.building(e, n, w, w * this.range(0.7, 1.2), h, this.pick(colors), h > hMax * 0.5 ? 2 : 1); if (o.spire && h > hMax * 0.62) this.add('spire', e, n, h * 1.2, w * 0.35, w * 0.35, h * 0.4, o.spire, { glow: o.glow, mat: MAT.metal });
    });
  }
  /** Street-level plinth, windowed shaft, cornice, setback and a lived-in roof. */
  building(e: number, n: number, w: number, d: number, h: number, c: string, tiers = 1) {
    const o = { mat: MAT.facade }, trim = { mat: MAT.plaster }, dark = shade(c, 0.6), light = shade(c, 1.25), kind = Math.floor(this.rnd() * 4), a = this.rnd() - 0.5;
    if (!this.add('box', e, n, 0, w, d, h, c, o)) return false;
    if (!this.fine) { if (tiers > 1) this.add('box', e, n, h, w * 0.6, d * 0.6, h * 0.22, c, o); return true; }
    this.add('box', e, n, 0, w * 1.08, d * 1.08, Math.min(0.045, h * 0.12), dark, trim); this.add('box', e, n, h - 0.008, w * 1.09, d * 1.09, 0.022, light, trim); let top = h + 0.014, W = w, D = d;
    if (tiers > 1) { W *= 0.64; D *= 0.64; const q = h * 0.22; this.add('box', e, n, h, W, D, q, c, o); this.add('box', e, n, h + q - 0.006, W * 1.1, D * 1.1, 0.018, light, trim); top = h + q + 0.012; if (h > 0.6) for (const s of [-1, 1]) this.add('box', e + s * w * 0.5, n, h * 0.05, 0.014, d * 0.16, h * 0.93, light, trim); }
    if (kind === 0) { const q = W * 0.36, x = e + a * W * 0.3; for (const i of [-1, 1]) for (const j of [-1, 1]) this.add('box', x + i * q * 0.34, n + j * q * 0.34, top, 0.009, 0.009, q * 0.5, '#3a3430', { mat: MAT.metal }); this.add('cyl', x, n, top + q * 0.45, q, q, q * 0.8, '#7a5236', { mat: MAT.planks }); this.add('cone', x, n, top + q * 1.25, q * 1.12, q * 1.12, q * 0.42, '#5a4a40', { mat: MAT.metal }); }
    else if (kind === 1) { this.add('box', e + a * W * 0.4, n + D * 0.12, top, W * 0.34, D * 0.3, W * 0.2, '#8a8c88', { mat: MAT.metal }); this.add('cyl', e - a * W * 0.4, n - D * 0.2, top, W * 0.2, W * 0.2, W * 0.12, '#6a6e6c', { mat: MAT.metal }); }
    else if (kind === 2) { this.add('box', e, n, top, W * 0.3, D * 0.3, W * 0.22, dark, trim); this.add('box', e, n, top + W * 0.2, 0.01, 0.01, W * 0.9, '#5a5e60', { mat: MAT.metal }); this.moving('blink', phaseOf(e, n), () => [0, 0, 0], () => this.add('blob', e, n, top + W * 1.08, 0.026, 0.026, 0.026, '#ff4a2a', { glow: 1 })); }
    else for (const s of [-1, 1]) { this.add('box', e + s * W * 0.46, n, top - 0.01, 0.014, D, 0.035, light, trim); this.add('box', e, n + s * D * 0.46, top - 0.01, W, 0.014, 0.035, light, trim); }
    return true;
  }
  /** The city of 2099: midnight-blue towers edged in red light round a ring of masts, above a tin-roofed low town. */
  punk() {
    const metal = { mat: MAT.metal }, RED = '#ff2233', NEON = [RED, '#3fc8ff', RED, '#ff4a7a'], y0 = 0.45, steel = ['#25367e', '#1c2558', '#2f479c', '#2a2350'];
    const tower = (e: number, n: number, w: number, h: number, i: number) => this.rigid(e, n, () => {
      const c = steel[i % 4], neon = NEON[i % 4], f = -w * 0.5; if (!this.add('box', e, n, 0, w, w, h, c, { mat: MAT.facade })) return;
      this.add('box', e, n, 0, w * 1.2, w * 1.2, h * 0.1, '#1b1d30', metal); this.add('box', e, n, h - 0.01, w * 1.14, w * 1.14, 0.045, '#171a2c', metal); this.add('box', e + w * 0.12, n, h, w * 0.6, w * 0.66, h * 0.2, c, { mat: MAT.facade });
      for (const s of [-1, 1]) this.add('box', e + s * w * 0.51, n + f * 1.06, h * 0.1, 0.02, 0.02, h * 0.9, neon, { glow: 0.85 });
      if (!this.fine) return;
      // Twin raked blades on the roof, and on every other tower a dart of light down the front or a hanging sign.
      for (const s of [-1, 1]) this.add('pyr', e + w * 0.12, n + s * w * 0.24, h * 1.17, 0.035, 0.07, h * 0.17 + 0.08, i % 2 ? RED : '#3a4a8c', { mat: MAT.metal, rx: s * -0.3, glow: i % 2 ? 0.6 : 0 });
      if (i % 2) { const u = h * 0.62; this.add('box', e - w * 0.7, n + f * 0.6, u, 0.03, 0.12, h * 0.24, '#12131f', metal); for (let j = 0; j < 3; j++) this.moving('flicker', (i * 3 + j) % 16, () => [0, 0, 0], () => this.add('box', e - w * 0.7, n + f * 0.6, u + h * (0.025 + j * 0.072), 0.04, 0.075, h * 0.04, neon, { glow: 0.95 })); }
      else for (const s of [-1, 1]) this.add('box', e + s * w * 0.15, n + f * 1.05, h * 0.42, 0.022, 0.014, h * 0.34, RED, { ry: s * 0.3, glow: 0.9 });
    });
    // The core, tallest in the middle, then an outer belt; the ring of the courier runs between them.
    ([[0, 0.05, 0.3, 1.75], [-0.33, 0.2, 0.22, 1.2], [0.34, 0.12, 0.23, 1.35], [0.12, -0.33, 0.2, 0.95], [-0.24, -0.22, 0.2, 1.05], [0.2, 0.42, 0.2, 0.9]] as const).forEach(([e, n, w, h], i) => tower(e, y0 + n, w, h, i));
    for (let i = 0; i < 11; i++) { const a = i * 0.5712 + 0.2, r = 1.24 + (i % 3) * 0.17; tower(Math.cos(a) * r, y0 + Math.sin(a) * r, 0.2 + (i % 4) * 0.028, 0.55 + ((i * 7) % 5) * 0.2, i + 2); }
    this.over(() => {
      for (let i = 0; i < RING.swings; i++) { const a = (i / RING.swings) * Math.PI * 2, e = Math.cos(a) * (RING.radius + 0.17), n = y0 + Math.sin(a) * (RING.radius + 0.17), x = Math.cos(a) * RING.radius, y = y0 + Math.sin(a) * RING.radius; if (this.kept(e, n)) continue; this.rigid(0, y0, () => { this.add('hex', e, n, -0.1, 0.06, 0.06, RING.top + 0.1, '#232a4c', metal); this.strand([e, n, RING.top], [x, y, RING.top], 0.03, '#232a4c', metal); this.add('hex', x, y, RING.top - 0.03, 0.07, 0.07, 0.035, RED, { glow: 0.9 }); this.add('hex', e, n, 0.9, 0.085, 0.085, 0.03, RED, { glow: 0.8 }); }); }
      this.rigid(0, y0, () => this.model('courier', 0, y0, 0, 1));
    });
    // Low town: tin roofs and lit doorways.
    this.scatter(20, 0.7, 2, (e, n, i) => { if (this.kept(e, n)) return; const w = this.range(0.13, 0.19), h = this.range(0.09, 0.17), a = this.range(0, 3); if (!this.add('box', e, n, 0, w, w * 0.8, h, this.pick(['#262c4e', '#30365c', '#3a2f55']), { ...metal, rz: a })) return; this.add('box', e, n, h, w * 1.25, w, 0.016, '#3d4674', { ...metal, rz: a, ry: 0.16 }); this.add('box', e, n, 0.02, w * 0.3, w * 0.86, h * 0.6, NEON[i % 4], { rz: a, glow: 0.8 }); });
  }
  /** Where the cottages of the current anchor stand. */
  lots: number[][] = [];
  /** Gabled cottage with door, lit windows, timber and a chimney; the front faces -n before turning. */
  cottage(e: number, n: number, w: number, k: number, a: number, wall: string, roof: string, o: Opt = {}) {
    const x = Math.cos(a), y = Math.sin(a), at = (p: number, q: number) => [e + p * x - q * y, n + p * y + q * x] as const, z = { rz: a, ...o };
    if (!this.add('box', e, n, 0, w, k * 0.8, k * 0.7, wall, { mat: MAT.plaster, ...z })) return false; this.lots.push([e, n]); this.add('roof', e, n, k * 0.66, w * 1.16, k * 1.02, k * 0.6, roof, { rz: a }); if (!this.fine) return true;
    const put = (p: number, q: number, u: number, W: number, D: number, H: number, c: string, m: Opt) => { const [i, j] = at(p, q); this.add('box', i, j, u, W, D, H, c, { ...m, rz: a }); }, wood = { mat: MAT.planks }, f = k * 0.41;
    put(0, 0, 0, w * 1.05, k * 0.86, k * 0.09, shade(wall, 0.55), { mat: MAT.masonry }); put(w * 0.3, k * 0.18, k * 0.75, k * 0.15, k * 0.15, k * 0.62, shade(wall, 0.6), { mat: MAT.masonry });
    put(0, -f, 0, k * 0.18, k * 0.04, k * 0.4, '#5a3a24', wood); for (const s of [-1, 1]) { put(s * w * 0.3, -f, k * 0.26, k * 0.17, k * 0.03, k * 0.19, '#ffc872', { glow: 0.5 }); put(s * w * 0.3, -f, k * 0.23, k * 0.23, k * 0.06, k * 0.035, '#5a3a24', wood); put(s * w * 0.49, -f, 0, k * 0.055, k * 0.055, k * 0.68, '#5a3a24', wood); put(s * w * 0.5, 0, k * 0.28, k * 0.03, k * 0.17, k * 0.18, '#ffc872', { glow: 0.45 }); }
    put(0, -k * 0.5, k * 0.64, w * 1.16, k * 0.04, k * 0.045, '#5a3a24', wood); put(0, 0, k * 1.24, w * 1.18, k * 0.06, k * 0.045, shade(roof, 0.7), { mat: MAT.tiles });
    return true;
  }
  /** Flagpole with a streaming pennant. */
  banner(e: number, n: number, u: number, h: number, c: string, o: Opt = {}, size = 1) { this.add('box', e, n, u, 0.012, 0.012, h, '#caa24a', { mat: MAT.metal, ...o }); this.add('flag', e, n, u + h * (0.98 - 0.38 * size), h * 0.75 * size, h * 0.6 * size, h * 0.38 * size, c, { rz: -0.3, ...o }); }
  trees(count: number, r0: number, r1: number, colors: string[], h = 0.28) { this.scatter(count, r0, r1, (e, n, i) => this.tree(e, n, this.range(0.7, 1.25) * h, this.pick(colors), i % 3 === 0)); }
  tree(e: number, n: number, k: number, c: string, round = false) {
    if (this.kept(e, n)) return;
    if (!this.add('trunk', e, n, 0, k * 0.13, k * 0.13, k * (round ? 0.62 : 0.4), '#6d5236')) return; const a = this.rnd() * 6;
    if (!round) { this.add('fir', e, n, k * 0.16, k * 0.84, k * 0.84, k * 1.2, c, { rz: a }); return; }
    this.add('leaf', e, n, k * 0.36, k * 0.98, k * 0.92, k * 0.82, c, { rz: a }); if (this.fine) { this.add('leaf', e + Math.cos(a) * k * 0.34, n + Math.sin(a) * k * 0.34, k * 0.3, k * 0.52, k * 0.5, k * 0.44, shade(c, 0.88), { rz: a * 2 }); for (const s of [-1, 1]) this.sweep(e, n, k * 0.3, [[0, 0, 0, k * 0.035], [Math.cos(a) * s * k * 0.1, Math.sin(a) * s * k * 0.1, k * 0.14, k * 0.026], [Math.cos(a) * s * k * 0.22, Math.sin(a) * s * k * 0.22, k * 0.3, k * 0.012]], '#6d5236', { mat: MAT.planks, sides: 5 }); }
  }
  palmTree(e: number, n: number, k: number, c: string) {
    if (this.kept(e, n)) return; const a = this.rnd() * 6.28, b = k * 0.26, x = Math.cos(a) * b, y = Math.sin(a) * b;
    if (!this.sweep(e, n, -0.02, [[0, 0, 0, k * 0.075], [x * 0.2, y * 0.2, k * 0.3, k * 0.045], [x * 0.55, y * 0.55, k * 0.7, k * 0.04], [x, y, k * 1.05, k * 0.034]], '#8a6a44', { mat: MAT.tiles, sides: 6 })) return;
    const crown = () => { this.add('palm', e + x, n + y, k * 0.62, k * 1.15, k * 1.15, k * 0.7, c, { rz: a }); };
    if (a > 1.9) this.moving('frond', phaseOf(e, n), (X, Y) => { const p = X - e - x, q = Y - n - y - this.back, r = Math.hypot(p, q) || 1, w = Math.min(1.2, r / (k * 0.55)) ** 2 * k; return [(-q / r) * 0.11 * w, (p / r) * 0.11 * w, 0.13 * w]; }, crown); else crown();
    for (let i = 0; i < 3; i++) this.add('blob', e + x + Math.cos(i * 2.1) * k * 0.06, n + y + Math.sin(i * 2.1) * k * 0.06, k * 0.94, k * 0.09, k * 0.09, k * 0.1, '#6a4a2a');
  }
  houses(count: number, r0: number, r1: number, walls: string[], roofs: string[], k = 0.2, ok: (e: number, n: number) => boolean = () => true) {
    this.scatter(count, r0, r1, (e, n) => {
      if (!ok(e, n) || this.kept(e, n)) return;
      const a = this.range(0, 3.1), w = k * this.range(0.9, 1.4);
      this.cottage(e, n, w, k, a, this.pick(walls), this.pick(roofs));
    });
  }
  /** Round keep: battered foot, corbelled battlements, lit arrow slits, flared roof and a gilded finial. */
  tower(e: number, n: number, w: number, h: number, wall: string, roof: string, tip = 0.6, o: Opt = {}) {
    const m = { mat: MAT.masonry, ...o }, dark = shade(wall, 0.7), R = w * 0.5; this.add('keep', e, n, 0, w, w, h, wall, m); this.add('cyl', e, n, h, w * 1.24, w * 1.24, w * 0.2, wall, m); this.add('cyl', e, n, h * 0.56, w * 1.07, w * 1.07, w * 0.09, shade(wall, 1.15), m);
    if (w > 0.12) for (let i = 0; i < 10; i++) { const a = i * 0.6283, x = Math.cos(a), y = Math.sin(a); this.add('box', e + x * w * 0.57, n + y * w * 0.57, h + w * 0.2, w * 0.12, w * 0.2, w * 0.17, wall, { ...m, rz: a }); if (this.fine) this.add('box', e + x * w * 0.54, n + y * w * 0.54, h - w * 0.15, w * 0.16, w * 0.09, w * 0.16, dark, { ...m, rz: a }); }
    if (this.fine) for (let i = 0; i < 5; i++) { const a = -1.571 + (i - 1) * 1.1, u = h * (0.24 + 0.24 * (i % 3)); this.add('box', e + Math.cos(a) * R, n + Math.sin(a) * R, u, w * 0.05, w * 0.16, w * 0.4, shade(wall, 1.2), { ...m, rz: a }); this.add('box', e + Math.cos(a) * R * 1.03, n + Math.sin(a) * R * 1.03, u + w * 0.05, w * 0.05, w * 0.075, w * 0.29, '#ffb858', { ...o, rz: a, glow: 0.55 }); }
    this.add('spire', e, n, h + w * 0.24, w * 1.36, w * 1.36, h * tip, roof, o); this.add('blob', e, n, h + w * 0.2 + h * tip, w * 0.13, w * 0.13, w * 0.16, '#e0b04a', { ...o, mat: MAT.metal });
  }
  /** Brick manor: gabled wings, bay fronts, slate roofs with dormers, a columned porch, a corner turret and a forecourt. */
  mansion() {
    const brick = { mat: MAT.masonry }, stone = { mat: MAT.plaster }, wood = { mat: MAT.planks }, slate = '#46525e', red = '#a94f36', pale = '#f1e7d3', f = this.fine;
    const window = (x: number, y: number, u: number, w: number, h: number) => { this.add('box', x, y, u, w, 0.016, h, '#ffcf80', { glow: 0.55 }); if (!f) return; for (const s of [-1, 1]) this.add('box', x + s * (w / 2 + 0.006), y - 0.006, u - 0.005, 0.014, 0.022, h + 0.01, pale, stone); this.add('box', x, y - 0.008, u - 0.014, w + 0.045, 0.034, 0.014, pale, stone); this.add('box', x, y - 0.007, u + h, w + 0.04, 0.028, 0.018, pale, stone); this.add('box', x, y - 0.007, u, 0.006, 0.018, h, pale, stone); this.add('box', x, y - 0.007, u + h * 0.58, w, 0.018, 0.006, pale, stone); };
    const chimney = (x: number, y: number, u: number, h: number) => { this.add('box', x, y, u, 0.1, 0.08, h, '#8f4430', brick); this.add('box', x, y, u + h, 0.125, 0.105, 0.025, pale, stone); for (const s of [-0.025, 0.025]) this.add('keep', x + s, y, u + h + 0.02, 0.032, 0.032, 0.06, '#b8694a', brick); };
    this.add('box', 0, 0, 0, 1.02, 0.44, 0.05, '#b3a68e', brick); this.add('box', 0, 0, 0.04, 0.98, 0.4, 0.46, red, brick); for (const u of [0.26, 0.48]) this.add('box', 0, 0, u, 1.0, 0.425, 0.022, pale, stone); this.add('roof', 0, 0, 0.5, 1.08, 0.5, 0.27, slate); this.add('box', 0, 0, 0.755, 1.09, 0.03, 0.025, '#2f3a44', { mat: MAT.metal });
    for (const s of [-1, 1]) {
      const x = s * 0.5; this.add('box', x, -0.09, 0, 0.35, 0.62, 0.05, '#b3a68e', brick); this.add('box', x, -0.09, 0.04, 0.32, 0.58, 0.54, red, brick); for (const u of [0.26, 0.56]) this.add('box', x, -0.09, u, 0.34, 0.6, 0.022, pale, stone); this.add('roof', x, -0.09, 0.575, 0.66, 0.4, 0.3, slate, { rz: 1.5708 }); this.add('roof', x, -0.375, 0.575, 0.02, 0.33, 0.25, red, { rz: 1.5708, mat: MAT.masonry });
      this.add('hex', x, -0.4, 0, 0.22, 0.17, 0.5, '#b86048', brick); this.add('hex', x, -0.4, 0.49, 0.25, 0.2, 0.03, pale, stone); for (const u of [0.09, 0.31]) for (const q of [-0.05, 0.05]) window(x + q, -0.478, u, 0.05, 0.13); window(x, -0.392, 0.62, 0.055, 0.1);
      if (f) for (let i = 0; i < 9; i++) for (const q of [-1, 1]) this.add('box', x + q * 0.158, -0.378, 0.05 + i * 0.056, i % 2 ? 0.03 : 0.018, 0.02, 0.045, pale, stone);
      for (const q of [0.14, 0.27]) for (const u of [0.09, 0.32]) window(s * q, -0.206, u, 0.06, 0.125); chimney(s * 0.27, 0.06, 0.6, 0.3); chimney(x + s * 0.08, 0.1, 0.62, 0.32);
      const d = s * 0.2; this.add('box', d, -0.17, 0.55, 0.11, 0.12, 0.1, pale, stone); this.add('roof', d, -0.16, 0.645, 0.2, 0.14, 0.075, slate, { rz: 1.5708 }); window(d, -0.235, 0.565, 0.05, 0.065);
      for (let i = 0; i < 5; i++) this.add('leaf', s * (0.62 - (i % 2) * 0.05), -0.385 - (i % 3) * 0.012, i * 0.075, 0.13 - i * 0.012, 0.05, 0.13, i % 2 ? '#4f8a3a' : '#2f6a34'); this.add('box', s * 0.62, -0.75, 0, 0.62, 0.07, 0.1, '#3f7a3a', { mat: MAT.foliage }); this.add('box', s * 0.12, -1.27, 0, 0.09, 0.09, 0.2, red, brick); this.add('blob', s * 0.12, -1.27, 0.2, 0.08, 0.08, 0.08, pale, stone);
    }
    // Porch, doors, turret.
    for (let i = 0; i < 4; i++) this.add('box', 0, -0.33 - i * 0.03, 0, 0.36, 0.2, 0.06 - i * 0.014, '#d8ccb0', brick); for (const x of [-0.15, -0.055, 0.055, 0.15]) { this.add('keep', x, -0.37, 0.055, 0.034, 0.034, 0.22, pale, stone); this.add('box', x, -0.37, 0.27, 0.05, 0.05, 0.016, pale, stone); } this.add('box', 0, -0.3, 0.285, 0.38, 0.2, 0.03, pale, stone); this.add('roof', 0, -0.3, 0.315, 0.2, 0.38, 0.085, pale, { rz: 1.5708, mat: MAT.plaster });
    for (const s of [-1, 1]) { this.add('box', s * 0.03, -0.207, 0.055, 0.055, 0.02, 0.17, '#5a2f1c', wood); this.add('blob', s * 0.012, -0.222, 0.13, 0.012, 0.012, 0.012, '#f0c040', { mat: MAT.metal }); } this.add('box', 0, -0.206, 0.23, 0.12, 0.016, 0.03, '#ffcf80', { glow: 0.6 });
    this.tower(0.72, 0.18, 0.24, 0.72, red, slate, 0.55, brick);
    // Forecourt.
    this.add('box', 0, -0.86, 0, 0.15, 0.8, 0.012, '#d8c8a4', { mat: MAT.paving }); this.add('cyl', 0, -0.88, 0, 0.52, 0.52, 0.014, '#d8c8a4', { mat: MAT.paving }); this.fountain(0, -0.88, pale);
  }
  /** Two-tiered fountain: a pool with travelling ripples, curtains falling from each bowl, a jet and loose drops. */
  fountain(e: number, n: number, c: string) {
    const st = { mat: MAT.plaster }, f = this.fine, S = f ? 40 : 20;
    for (let i = 0; i < 12; i++) { const a = i * 0.5236; this.add('box', e + Math.cos(a) * 0.2, n + Math.sin(a) * 0.2, 0, 0.045, 0.112, 0.075, i % 2 ? c : '#d6c9ae', { ...st, rz: a }); this.add('box', e + Math.cos(a) * 0.202, n + Math.sin(a) * 0.202, 0.07, 0.062, 0.118, 0.016, c, { ...st, rz: a }); }
    const turned = (q: number[][]) => this.put(lathe(q, S), 'keep', e, n, 0, 1, 1, 1, c, st, true);
    turned([[0.055, 0.02], [0.05, 0.05], [0.026, 0.075], [0.022, 0.13], [0.034, 0.15], [0.03, 0.17], [0.075, 0.195], [0.108, 0.222], [0.112, 0.232], [0.1, 0.232], [0.07, 0.215], [0.02, 0.21]]); turned([[0.018, 0.2], [0.015, 0.29], [0.024, 0.305], [0.045, 0.325], [0.058, 0.342], [0.05, 0.342], [0.03, 0.332], [0, 0.33]]);
    // Water carries its angle and the distance it has run, and nothing else about its shape.
    const water = (fall: boolean, q: number[][]) => {
      const p: number[] = [], nor: number[] = [], uv: number[] = [], len = q.map(() => 0); for (let i = 1; i < q.length; i++) len[i] = len[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
      const at = (i: number, j: number) => { const t = (j / S) * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), g = q[Math.min(q.length - 1, i + 1)], h = q[Math.max(0, i - 1)], dr = g[0] - h[0], dz = g[1] - h[1], L = Math.hypot(dr, dz) || 1; p.push(x * q[i][0], y * q[i][0], q[i][1]); nor.push((-dz / L) * x, (-dz / L) * y, dr / L); uv.push(j / S, fall ? len[i] : q[i][0]); };
      for (let i = 0; i < q.length - 1; i++) for (let j = 0; j < S; j++) for (const [u, v] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) at(u, v);
      this.moving('water', fall ? 1 : 0, () => [0, 0, 0], () => this.put({ p: new Float32Array(p), n: new Float32Array(nor), round: false, uv: new Float32Array(uv), girth: 0.01 }, 'limb', e, n, 0, 1, 1, 1, '#6fc4d6', { mat: MAT.porcelain }, true));
    };
    const curtain = (r0: number, r1: number, z0: number, z1: number) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [r0 + (r1 - r0) * t, z0 + 0.012 * Math.sin(Math.min(1, t * 3) * Math.PI) - (z0 - z1) * t * t]; });
    water(false, [[0.001, 0.056], [0.06, 0.056], [0.12, 0.056], [0.185, 0.056]]); water(false, [[0.001, 0.228], [0.05, 0.228], [0.102, 0.228]]); water(true, curtain(0.108, 0.142, 0.234, 0.054)); water(true, curtain(0.054, 0.082, 0.344, 0.226));
    water(true, [[0.012, 0.33], [0.01, 0.38], [0.013, 0.42], [0.022, 0.432], [0.034, 0.42], [0.045, 0.385], [0.052, 0.34]]);
    for (let i = 0; i < (f ? 26 : 12); i++) { const a = i * 2.4, r = 0.075 + 0.05 * ((i * 7) % 5) / 4, z = f ? 0.013 : 0.018; this.moving('drop', (i * 5) % 16, () => [Math.cos(a) * r, Math.sin(a) * r, 0.36], () => this.add('blob', e, n, 0.415, z, z, z * 1.25, '#d8f4fa', { mat: MAT.porcelain })); }
  }
  /** Moves a landmark (half width w, front at -d) north until it leaves the ground of the cast, so it is never cut. */
  behind(w: number, d: number, fn: () => void) {
    let q = 0; while (q < 0.9 && [-1, -0.5, 0, 0.5, 1].some((x) => this.kept(x * w, q - d, 1.7))) q += 0.05;
    const c = this.clear; this.clear = null; this.back = q; this.rigid(0, q, fn); this.back = 0; this.clear = c;
  }
  /** Lets fn build on the ground kept free for the cast. */
  over(fn: () => void) { const c = this.clear; this.clear = null; fn(); this.clear = c; }
  /** Raises everything fn adds, for castles on clouds. */
  lifted(u: number, fn: () => void) { this.lift += u; fn(); this.lift -= u; }
  /** Crenellated stretch of wall between two points. */
  rampart(x0: number, y0: number, x1: number, y1: number, h: number, t: number, wall: string, o: Opt = {}) {
    const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), m = { mat: MAT.masonry, rz: a, ...o }, N = Math.max(3, Math.round(L / (t * 1.1))), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    this.add('box', x, y, 0, L, t, h, wall, m); this.add('box', x, y, 0, L, t * 1.35, h * 0.16, shade(wall, 0.75), m); this.add('box', x, y, h, L, t * 1.25, t * 0.28, shade(wall, 1.12), m);
    for (let i = 0; i < N; i++) { const f = (i + 0.5) / N; for (const s of this.fine ? [-1, 1] : [-1]) this.add('box', x0 + (x1 - x0) * f - Math.sin(a) * s * t * 0.48, y0 + (y1 - y0) * f + Math.cos(a) * s * t * 0.48, h + t * 0.26, (L / N) * 0.58, t * 0.24, t * 0.42, wall, m); }
  }
  castle(k: number, wall: string, roof: string, hall = 1, flag = roof) {
    const m = { mat: MAT.masonry }, w = 0.52 * k, d = 0.42 * k, h = 0.42 * k, t = 0.09 * k, g = { mat: MAT.planks };
    for (const [a, b, c, e] of [[-w, -d, w, -d], [w, -d, w, d], [w, d, -w, d], [-w, d, -w, -d]]) this.rampart(a, b, c, e, h, t, wall);
    for (const [x, y] of [[-w, -d], [w, -d], [-w, d], [w, d]]) this.tower(x, y, 0.22 * k, 0.78 * k, wall, roof);
    // Gatehouse: twin turrets, arched passage, oak doors behind a portcullis, and a paved approach.
    for (const s of [-1, 1]) this.tower(s * 0.17 * k, -d - 0.03 * k, 0.13 * k, 0.56 * k, wall, roof, 0.55); this.add('box', 0, -d - 0.01 * k, 0, 0.24 * k, 0.16 * k, 0.54 * k, wall, m); const y = -d - 0.095 * k;
    this.add('box', 0, y, 0, 0.17 * k, 0.02 * k, 0.24 * k, '#1c1410', g); this.add('cyl', 0, y + 0.01 * k, 0.24 * k, 0.17 * k, 0.17 * k, 0.02 * k, '#1c1410', { ...g, rx: Math.PI / 2 }); this.add('ring', 0, y - 0.005 * k, 0.24 * k, 0.21 * k, 0.21 * k, 0.12 * k, shade(wall, 1.2), { ...m, rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) this.add('box', (i - 1.5) * 0.042 * k, y - 0.012 * k, 0, 0.009 * k, 0.01 * k, 0.29 * k, '#8a7a5a', { mat: MAT.metal }); for (let i = 1; i < 4; i++) this.add('box', 0, y - 0.012 * k, i * 0.07 * k, 0.165 * k, 0.009 * k, 0.009 * k, '#8a7a5a', { mat: MAT.metal });
    this.add('box', 0, y - 0.13 * k, 0, 0.2 * k, 0.26 * k, 0.018 * k, '#8a7458', g); for (const s of [-1, 1]) this.add('box', s * 0.36 * k, -d - 0.055 * k, 0.16 * k, 0.1 * k, 0.012 * k, 0.24 * k, roof, { mat: MAT.cloth });
    // Great hall with buttresses and lit lancets under a steep roof, then the keep.
    this.add('box', 0, 0.1 * k, 0, 0.72 * k, 0.42 * k, 0.6 * k, wall, m); this.add('roof', 0, 0.1 * k, 0.6 * k, 0.76 * k, 0.5 * k, 0.32 * k, roof); for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.15 * k; this.add('box', x, -0.115 * k, 0.34 * k, 0.045 * k, 0.02 * k, 0.17 * k, '#ffb858', { glow: 0.6 }); this.add('box', x + 0.075 * k, -0.125 * k, 0, 0.03 * k, 0.05 * k, 0.56 * k, shade(wall, 0.85), m); }
    this.tower(0, 0.14 * k, 0.34 * k, 1.3 * k * hall, wall, roof, 0.5); this.banner(0, 0.14 * k, (1.95 * hall + 0.1) * k, 0.26 * k, flag, {}, 1.7); for (const s of [-1, 1]) for (const y of [-d, d]) this.banner(s * w, y, 1.29 * k, 0.24 * k, '#c4452f', {}, 1.5);
  }
  volcano(e: number, n: number, w: number, h: number, rock: string) { this.rigid(e, n, () => this.volcanoAt(e, n, w, h, rock)); }
  dino(e: number, n: number, k: number, c: string) { this.rigid(e, n, () => this.dinoAt(e, n, k, c)); }
  /** Tyrant lizard; a is the way it walks. */
  rex(e: number, n: number, k: number, a = 0) { this.rigid(e, n, () => this.model('rex', e, n, 0, k, { rz: a })); }
  private volcanoAt(e: number, n: number, w: number, h: number, rock: string) {
    this.add('mount', e, n, 0, w * 1.5, w * 1.5, h, rock, { mat: MAT.rock, alt: '#ff6a14', altGlow: 0.95 });
    this.model('plume', e, n, h * 0.86, w * 0.85);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = w * (0.62 + 0.13 * (i % 3)), q = w * (0.08 + 0.05 * (i % 4) * 0.5); this.add('rock', e + Math.cos(a) * r, n + Math.sin(a) * r, -0.02, q, q, q * 0.8, shade(rock, 1.2)); }
  }
  /** Long-necked dinosaur. */
  private dinoAt(e: number, n: number, k: number, c: string) {
    const o = { mat: MAT.hide }, K = (q: number[][]) => q.map((v) => v.map((x) => x * k)), body = (q: number[][], sides = 12) => this.sweep(e, n, 0, K(q), c, { ...o, sides: this.fine ? sides : 6 }), dark = shade(c, 0.55);
    body([[-1.15, 0.1, 0.12, 0.012], [-0.85, 0.06, 0.22, 0.045], [-0.52, 0, 0.36, 0.1], [-0.2, 0, 0.46, 0.2], [0.1, 0, 0.47, 0.215], [0.32, 0, 0.55, 0.135], [0.48, 0, 0.78, 0.078], [0.6, 0, 1.03, 0.06], [0.72, 0, 1.22, 0.055]], 14); body([[0.7, 0, 1.25, 0.072], [0.82, 0, 1.24, 0.062], [0.94, 0, 1.2, 0.04]]);
    for (const [x, s] of [[-0.22, -1], [0.2, -1], [-0.22, 1], [0.2, 1]]) { body([[x, s * 0.12, 0.42, 0.11], [x + 0.03, s * 0.16, 0.2, 0.075], [x, s * 0.16, 0.02, 0.075]], 9); for (const t of [-0.035, 0, 0.035]) this.add('blob', e + (x + 0.07) * k, n + (s * 0.16 + t) * k, 0, 0.035 * k, 0.03 * k, 0.03 * k, '#efe4c8', { mat: MAT.porcelain }); }
    for (const s of [-1, 1]) this.add('blob', e + 0.78 * k, n + s * 0.055 * k, 1.27 * k, 0.035 * k, 0.03 * k, 0.04 * k, '#1c1410', { mat: MAT.porcelain }); for (let i = 0; i < 11; i++) { const x = -0.6 + i * 0.09; this.add('pyr', e + x * k, n, (0.44 + 0.22 * Math.exp(-(((x + 0.02) / 0.34) ** 2))) * k, 0.05 * k, 0.016 * k, 0.07 * k, dark, o); }
  }
  /** Orb web: guy lines, uneven spokes, a sagging capture spiral, hub and dew. tilt lifts the far edge. */
  web(e: number, n: number, u: number, r: number, c = '#f4efe2', tilt = 0, turn = 0) {
    const N = this.fine ? 15 : 10, T = this.fine ? 9 : 5, o = { mat: MAT.porcelain, force: true }, ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(turn), sr = Math.sin(turn);
    const at = (a: number, q: number, sag = 0) => { const x = Math.cos(a) * q * r, y = Math.sin(a) * q * r, Y = y * ct, z = y * st - sag * r; return [e + x * cr - Y * sr, n + x * sr + Y * cr, u + z]; }, spoke = Array.from({ length: N }, (_, i) => ((i + (this.rnd() - 0.5) * 0.5) / N) * Math.PI * 2), hubs = [0.05, 0.1];
    // The rim is tied down; the middle breathes along the normal of the web.
    this.moving('web', phaseOf(e, n), (X, Y, Z) => { const w = Math.max(0, 1 - (Math.hypot(X - e, Y - n, Z - u) / r) ** 2) * 0.1 * r; return [sr * st * w, -cr * st * w, ct * w]; }, () => {
    spoke.forEach((a, i) => { this.strand(at(a, 0, 0.05), at(a, i % 3 ? 1 : 1.12), 0.012, c, o); if (i % 3 === 0) this.add('blob', ...(at(a, 1.12) as [number, number, number]), 0.03, 0.03, 0.03, c, o); });
    for (let j = 0; j < T; j++) for (let i = 0; i < N; i++) { const b = spoke[(i + 1) % N] + (i === N - 1 ? Math.PI * 2 : 0), a = spoke[i], q = 0.2 + (0.76 * (j + i / N)) / T, w = q + 0.76 / T / N, m = at((a + b) / 2, (q + w) / 2 * Math.cos((b - a) / 2) * 0.93, 0.05 * (1 - q) + 0.012), p = at(a, q, 0.05 * (1 - q)); this.strand(p, m, 0.0075, c, o); this.strand(m, at(b, w, 0.05 * (1 - w)), 0.0075, c, o); if (this.fine && (i * 7 + j * 3) % 11 === 0) this.add('blob', p[0], p[1], p[2] - 0.012, 0.024, 0.024, 0.028, '#dff4ff', { mat: MAT.crystal, force: true }); }
    for (const h of hubs) for (let i = 0; i < N; i++) this.strand(at(spoke[i], h, 0.05), at(spoke[(i + 1) % N], h, 0.05), 0.009, c, o);
    });
  }
  dotsOnRing(count: number, r: number, fn: (e: number, n: number, a: number) => void) { for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2, e = Math.cos(a) * r, n = Math.sin(a) * r; if (r > 1.1) this.rigid(e, n, () => fn(e, n, a)); else fn(e, n, a); } }
}

const GREENS = ['#3f7d3a', '#5d9a3f', '#2f6a45'];

/** One hand-composed miniature per domain. */
const RECIPES: Record<number, (k: Kit) => void> = {
  1(k) { k.volcano(-0.9, 0.7, 1.5, 1.3, '#4a4a3c'); k.trees(34, 0.5, 2.6, ['#4f9a3c', '#8fc04a', '#2f6f3a'], 0.42); k.scatter(14, 0.6, 2.2, (e, n) => k.palmTree(e, n, k.range(0.45, 0.65), k.pick(['#5fae3f', '#3f8a3a']))); k.rex(0.35, -0.1, 0.95, -0.5); k.dino(-0.5, -0.9, 0.9, '#5f8f4a'); k.rex(1.5, 0.6, 0.62, 3.6); },
  2(k) { k.add('mesa', 0, 0.35, 0, 1.75, 1.5, 0.45, '#8a8468', { alt: '#6a644e' }); k.scatter(26, 0.15, 0.75, (e, n, i) => k.add(i % 3 ? 'cyl' : 'dome', e, n - 0.05, Math.hypot(e, n - 0.4) < 0.5 ? 0.43 : 0.06, 0.13, 0.13, i % 3 ? 0.03 : 0.12, ['#b8433a', '#c9a24a', '#4a6a8c', '#9aa0a0'][i % 4], { rx: k.range(-0.9, 0.9), ry: k.range(-0.6, 0.6), mat: MAT.metal })); k.add('box', 0, 0.3, 0.42, 0.5, 0.42, 0.2, '#6d6552'); k.add('box', 0, 0.48, 0.42, 0.56, 0.12, 0.95, '#5b5546'); for (const s of [-0.24, 0.24]) k.add('box', s, 0.3, 0.6, 0.1, 0.4, 0.18, '#5b5546'); for (const x of [-0.24, 0, 0.24]) k.sweep(x, 0.5, 1.3 - Math.abs(x), [[0, 0, 0, 0.035], [x * 0.25, 0.02, 0.14, 0.026], [x * 0.4, -0.03, 0.3, 0.004]], '#8a8272', { mat: MAT.metal, sides: 6 }); { const g = '#6f9a4a', o = { mat: MAT.plaster }, b = { mat: MAT.metal }; k.add('blob', 0, 0.34, 0.6, 0.3, 0.24, 0.3, g, o); k.add('blob', 0, 0.33, 0.78, 0.42, 0.26, 0.26, g, o); k.add('cyl', 0, 0.33, 0.66, 0.31, 0.25, 0.05, '#c9a24a', b); k.add('blob', 0, 0.28, 1.0, 0.17, 0.18, 0.21, g, o); k.add('leaf', 0, 0.22, 0.88, 0.17, 0.12, 0.2, '#e4e0d4', o); k.add('leaf', 0, 0.35, 1.03, 0.2, 0.17, 0.2, '#e4e0d4', o); for (const q of [-1, 1]) { k.add('blob', q * 0.035, 0.196, 1.115, 0.028, 0.02, 0.02, '#fff6c0', { glow: 0.9 }); k.add('dome', q * 0.21, 0.33, 0.92, 0.19, 0.19, 0.12, '#c9a24a', b); k.sweep(q * 0.21, 0.33, 0.92, [[0, 0, 0, 0.065], [q * 0.05, -0.06, -0.16, 0.055], [q * 0.03, -0.2, -0.14, 0.045], [q * 0.03, -0.27, -0.13, 0.04]], g, { ...o, sides: 8 }); k.sweep(q * 0.09, 0.28, 0.66, [[0, 0, 0, 0.075], [q * 0.03, -0.2, 0.02, 0.07], [q * 0.03, -0.25, -0.12, 0.05], [q * 0.03, -0.25, -0.24, 0.045]], '#4a3a5a', { mat: MAT.cloth, sides: 8 }); } } k.scatter(15, 1, 1.9, (e, n) => { const h = k.range(0.5, 1.3), r = k.range(-0.22, 0.22); k.add('box', e, n, 0, 0.24, 0.2, h, k.pick(['#6d7466', '#868a74', '#565d54']), { ry: r, mat: MAT.facade }); k.add('box', e + 0.06, n, h * 0.8, 0.12, 0.16, h * 0.35, '#565d54', { ry: r * 1.6, mat: MAT.facade }); }); },
  3(k) { k.behind(0.8, 0.7, () => k.model('citadel', 0, 0, 0, 1)); k.dotsOnRing(6, 1.5, (e, n, a) => k.model('pylon', e, n, 0, 1, { rz: a - Math.PI / 2 }));
    // What is left of Manhattan: burnt towers, snapped and leaning, close to the walls.
    k.scatter(22, 1.2, 1.9, (e, n, i) => { const h = k.range(0.3, 0.75), w = k.range(0.13, 0.19), c = ['#8a3a52', '#6d2f48', '#a04a5c'][i % 3], o = { rx: k.range(-0.14, 0.14), ry: k.range(-0.14, 0.14), mat: MAT.facade }, x = e + Math.sin(o.ry) * h, y = n - Math.sin(o.rx) * h; if (!k.add('box', e, n, -0.03, w, w, h, c, o)) return; k.add('box', x - w * 0.24, y, h - 0.05, w * 0.48, w * 0.9, h * k.range(0.15, 0.4), c, o); k.add('rock', e + w * 0.8, n - w * 0.5, -0.02, w * 1.1, w, w * 0.5, '#5a3a4a', { mat: MAT.masonry }); });
    k.city(12, 2.6, 0.1, 0.4, ['#5b4a63', '#7d6a80'], { r0: 2.0 }); },
  4(k) { const c = '#3d3550'; for (const [e, n, w, h] of [[0, 0.2, 1.25, 0.98], [1.1, -0.3, 0.75, 0.6], [-1.02, -0.4, 0.62, 0.48]]) { k.add('pyr', e, n, 0, w, w, h, c); for (const f of [0.22, 0.48, 0.72]) { const q = w * (1 - f) + 0.012; for (const r of [0, 1.5708]) { k.add('box', e, n, h * f, q, 0.02, 0.022, '#3fe07f', { rz: r, glow: 0.55 }); for (const s of [-1, 1]) k.add('box', e + (r ? s * q / 2 : 0), n + (r ? 0 : s * q / 2), h * f, q, 0.02, 0.022, '#3fe07f', { rz: r, glow: 0.55 }); } } k.add('pyr', e, n, h * 0.86, w * 0.16, w * 0.16, h * 0.16, '#a8ffc8', { glow: 0.9 }); } for (const s of [-0.3, 0.3]) { k.add('box', s, -0.85, 0, 0.12, 0.12, 0.75, '#5a4a6b'); k.add('pyr', s, -0.85, 0.75, 0.12, 0.12, 0.14, '#5dff9a', { glow: 0.8 }); } k.scatter(7, 1.25, 1.8, (e, n) => { if (n > 0) k.add('cyl', e, n, 0, 0.13, 0.13, k.range(0.7, 1.4), '#6a5f8a', { mat: MAT.metal }); }); k.add('ring', 0, 0.2, 1.35, 0.46, 0.46, 0.5, '#f7f1dc', { rx: 1.57, glow: 0.6 }); },
  5(k) { k.behind(0.6, 0.45, () => k.model('armour', 0, 0, 0, 1.2)); k.city(26, 1.65, 0.25, 1.05, ['#8a5a44', '#a8432f', '#b98a5a', '#6d3a30'], { w: 0.17, spire: '#ffcf6b', glow: 0.7, r0: 0.95 });
    // Forge towers joined by lattice walkways, with ladders of light and vented crowns.
    const T: [number, number, number][] = [[-0.95, 0.5, 1.3], [0.98, 0.45, 1.15], [0.05, 1.15, 1.6]], g = { mat: MAT.metal }; for (const [e, n, h] of T) k.rigid(e, n, () => { k.add('keep', e, n, 0, 0.36, 0.36, h, '#7d4636', { mat: MAT.masonry }); for (const u of [0.3, 0.55, 0.8]) { k.add('ring', e, n, h * u, 0.46, 0.46, 0.6, '#d9a45a', g); k.dotsOnRing(8, 0.2, (x, y, a) => k.add('box', e + x, n + y, h * (u + 0.06), 0.02, 0.05, h * 0.1, '#ffb14a', { rz: a, glow: 0.8 })); } for (let i = 0; i < 4; i++) k.add('box', e + Math.cos(i * 1.57 + 0.78) * 0.19, n + Math.sin(i * 1.57 + 0.78) * 0.19, 0, 0.035, 0.035, h * 1.04, '#4a3a34', g); k.add('cyl', e, n, h, 0.44, 0.44, 0.06, '#4a3a34', g); k.add('dome', e, n, h + 0.05, 0.36, 0.36, 0.2, '#c98a4a', g); k.add('cyl', e, n, h + 0.2, 0.1, 0.1, 0.22, '#4a3a34', g); k.add('puff', e, n, h + 0.4, 0.2, 0.18, 0.2, '#c9b8a8'); });
    k.rigid(0, 0.8, () => { k.truss([-0.95, 0.5, 0.95], [0.05, 1.15, 1.0], 0.11, '#c98a4a', 9); k.truss([0.05, 1.15, 0.8], [0.98, 0.45, 0.8], 0.11, '#c98a4a', 9); }); },
  6(k) { const wood = { mat: MAT.planks }; k.model('tumbleweed', 0, 0.45, 0, 1); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const e = -0.75 + i * 0.3, h = 0.24 + ((i * 7 + (s > 0 ? 3 : 0)) % 4) * 0.05, c = ['#b98a58', '#9a6a44', '#c9a070', '#8a5a3c'][(i + (s > 0 ? 2 : 0)) % 4]; k.add('box', e, s * 0.32 - 0.35, 0, 0.26, 0.24, h, c, wood); k.add('box', e, s * 0.19 - 0.35, h - 0.04, 0.27, 0.03, 0.15, '#d9b988', wood); k.add('box', e, s * 0.13 - 0.35, h * 0.55, 0.26, 0.1, 0.015, '#6d4630', wood); for (const x of [-0.11, 0.11]) k.add('cyl', e + x, s * 0.09 - 0.35, 0, 0.018, 0.018, h * 0.56, '#6d4630', wood); k.add('box', e, s * 0.195 - 0.35, 0, 0.06, 0.02, 0.13, '#4a2f20', wood); } k.add('box', 1.3, -0.35, -0.03, 0.22, 0.22, 0.5, '#e6d8b8', wood); k.add('pyr', 1.3, -0.35, 0.47, 0.28, 0.28, 0.34, '#7a3324', { mat: MAT.tiles }); for (let i = 0; i < 9; i++) { const a = -0.72 + i * 0.18; k.add('box', Math.sin(a) * 1.35, 1.95 - Math.cos(a) * 1.05, -0.05, 0.27, 0.17, 0.62, '#cfc6b4', { rz: a, mat: MAT.masonry }); } k.add('cyl', 0, 1.55, 0.36, 1.7, 0.95, 0.03, '#3f9aa0', { mat: MAT.crystal }); for (const [e, n, w, h] of [[-1.2, 0.85, 0.75, 0.95], [1.22, 0.9, 0.7, 0.85], [-1.55, -0.7, 0.5, 0.6]]) k.add('mesa', e, n, -0.03, w * 1.55, w * 1.4, h * 1.12, '#c46f42', { alt: '#e8b482' }); },
  7(k) { k.city(26, 1.15, 0.35, 1.25, ['#8b78a6', '#6b5a86', '#c98a5a', '#4d3f68']); k.web(0, 0, 0.8, 1.02, '#f4efe2', 0.12); k.web(0.72, 0.5, 0.62, 0.42, '#f4efe2', 1.15, -0.7); k.web(-0.74, 0.42, 0.62, 0.4, '#f4efe2', 1.1, 0.8);
    k.over(() => k.model('weaver', 0, 0, 1.12, 1)); },
  8(k) { k.add('hex', 0, 0, 0, 1.15, 1.15, 0.12, '#3a3436', { mat: MAT.masonry }); k.dotsOnRing(8, 0.48, (e, n, a) => { k.add('cyl', e, n, 0.1, 0.15, 0.15, 1, a % 1.6 < 0.8 ? '#b02a34' : '#2b2528', { mat: MAT.metal }); k.add('cyl', e, n, 0.42, 0.19, 0.19, 0.34, '#8fe0d8', { mat: MAT.crystal, glow: 0.35 }); }); k.add('box', 0, 0, 0.1, 0.42, 0.42, 1.55, '#e4e0dc', { mat: MAT.metal }); for (let i = 0; i < 4; i++) k.add('box', 0, -0.23, 1.18 + i * 0.09, 0.12 + i * 0.07, 0.04, 0.085, '#ff3a3a', { glow: 0.8 }); k.city(24, 1.8, 0.2, 0.75, ['#d39a96', '#b65a6b', '#e9cdbd', '#8a3550'], { r0: 0.95 }); },
  9(k) { k.houses(16, 0.65, 1.5, ['#efe2c2', '#e3cfa4'], ['#7a3a24', '#8f5a30'], 0.24); k.behind(0.5, 0.42, () => k.castle(0.75, '#cfc2a0', '#5a3b2a', 1, '#d8a83a')); k.trees(10, 1.4, 1.9, GREENS, 0.26); },
  10(k) { k.add('peak', 0, 0, 0.66, 2.35, 2.25, 1.05, '#8a4a6a', { rx: Math.PI, force: true }); k.scatter(12, 0.2, 0.85, (e, n, i) => k.add('cone', e, n, 0.55, 0.2, 0.2, 0.35 + (i % 3) * 0.14, i % 2 ? '#d0407c' : '#c0392e', { rx: Math.PI, mat: MAT.crystal, glow: 0.18, force: true })); k.add('hex', 0, 0, 0.6, 2.05, 1.95, 0.12, '#5fae5a', { mat: MAT.grass, force: true }); k.model('skull', -0.2, 0.3, 0.72, 0.95, { rz: 0.12 }); for (const [x, w] of [[0.3, 0.13], [0.4, 0.1], [0.48, 0.07]]) k.add('box', x, -0.9, -0.02, w, 0.05, 0.74, '#d8fbff', { mat: MAT.cloth, glow: 0.3, force: true }); k.add('puff', 0.38, -0.95, -0.02, 0.5, 0.36, 0.16, '#eefcff', { force: true }); k.tower(0.5, 0.35, 0.2, 1.35, '#5a3f78', '#d0527c'); k.scatter(12, 0.2, 0.85, (e, n, i) => k.add('gem', e, n, 0.7, 0.1, 0.1, k.range(0.18, 0.42), ['#38a89d', '#d0527c', '#f2b84b', '#7a5bb0'][i % 4], { mat: MAT.crystal, glow: 0.3, force: true })); k.trees(20, 1.3, 2, ['#38a89d', '#d0527c', '#7a5bb0'], 0.34); },
  11(k) { k.add('hex', 0, 0, 0, 1.5, 1.5, 0.4, '#6f8c74'); k.add('hex', 0, 0, 0.38, 1, 1, 0.3, '#8fae8a'); for (let i = 0; i < 5; i++) { const w = 0.66 - i * 0.095, u = 0.66 + i * 0.33; k.add('box', 0, 0, u, w * 0.74, w * 0.74, 0.27, '#b8372a', { mat: MAT.planks, rz: 0.6 }); for (let j = 0; j < 4; j++) k.add('cyl', Math.cos(1.385 + j * 1.5708) * w * 0.59, Math.sin(1.385 + j * 1.5708) * w * 0.59, u, 0.032, 0.032, 0.26, '#7a2018'); for (const r of [0.6, 2.1708]) k.add('box', 0, 0, u + 0.07, w * 0.77, w * 0.3, 0.13, '#ffc060', { rz: r, glow: 0.45 }); k.add('box', 0, 0, u - 0.01, w * 0.98, w * 0.98, 0.035, '#8a2a1e', { mat: MAT.planks, rz: 0.6 }); k.add('pagoda', 0, 0, u + 0.23, w * 1.34, w * 1.34, 0.19, '#d9a441', { rz: 0.6 }); } k.add('cone', 0, 0, 2.34, 0.05, 0.05, 0.34, '#e8c860', { mat: MAT.metal }); for (let i = 0; i < 9; i++) k.add('box', 0, -0.86 + i * 0.05, i * 0.075, 0.24, 0.06, 0.075, '#cfd4c0', { mat: MAT.masonry });
    k.dotsOnRing(7, 1.25, (e, n) => { k.add('box', e, n, 0, 0.22, 0.22, 0.2, '#b8372a', { mat: MAT.planks }); k.add('box', e, n - 0.112, 0, 0.07, 0.01, 0.14, '#ffc060', { glow: 0.5 }); k.add('pagoda', e, n, 0.18, 0.44, 0.44, 0.2, '#3f6b58'); }); for (const [e, n, w, h] of [[-0.95, 1.35, 1.1, 1.25], [0.1, 1.75, 1.3, 1.6], [1.1, 1.3, 1, 1.05], [-1.75, 0.7, 0.9, 0.85], [1.8, 0.6, 0.85, 0.8]]) k.add('peak', e, n, -0.04, w, w, h, '#7d9088', { alt: '#f4f8fa', rz: e * 3 }); },
  12(k) { k.add('cyl', 0, 0, 0, 1.5, 1.5, 0.08, '#e9e2d6', { mat: MAT.paving }); k.add('dome', 0, 0, 0.05, 0.95, 0.95, 0.5, '#d8b45a'); k.add('cyl', 0, 0, 0.5, 0.1, 0.1, 0.6, '#f5ecd8'); k.add('cap', 0, 0, 1.08, 0.2, 0.2, 0.06, '#d8b45a', { mat: MAT.metal }); k.model('beacon', 0, 0, 1.56, 1); k.dotsOnRing(9, 0.95, (e, n, a) => { const h = 0.7 + 0.35 * Math.sin(a * 2); k.add('cyl', e, n, 0, 0.17, 0.17, h, '#f1e6d6', { mat: MAT.facade }); k.add('cone', e, n, h, 0.2, 0.2, 0.3, '#8a7ad0', { mat: MAT.crystal, glow: 0.2 }); }); k.city(22, 1.9, 0.15, 0.6, ['#e9dfd2', '#c9b3c0'], { r0: 1.2 }); },
  13(k) { for (const [e, n, s, a] of [[0, 0.1, 0.62, 0.2], [1.05, 0.55, 0.44, -0.5], [-0.95, -0.3, 0.5, 0.7]]) k.rigid(e, n, () => k.model('tripod', e, n, 0, s, { rz: a })); k.scatter(9, 0.7, 1.7, (e, n) => { const w = k.range(0.2, 0.32); k.add('cyl', e, n, 0, w, w, 0.05, '#c98a5a', { mat: MAT.masonry }); k.add('dome', e, n, 0.04, w * 0.94, w * 0.94, w * 0.5, '#e08a4e'); k.add('ring', e, n, 0.05, w, w, 0.3, '#8f4a30'); k.add('cyl', e, n, w * 0.5, w * 0.2, w * 0.2, 0.06, '#ffd070', { glow: 0.6 }); }); },
  14(k) {
    // A second, lower bank under the Thors, who hover over it.
    const c = k.clear, D = 180 / Math.PI; if (c) { const E = ((c.lon - k.lon) * Math.cos(c.lat / D)) / (k.s * D), S = (c.lat - k.lat) / (k.s * D) + 0.3; k.over(() => k.rigid(E, S, () => { for (let i = 0; i < 13; i++) { const a = i * 2.4, r = i < 8 ? 0.62 : 0.24, x = E + Math.cos(a) * r, y = S + Math.sin(a) * r * 0.8, z = 0.1 + (i % 3) * 0.05; k.moving('cloud', i, (X, Y, Z) => [(X - x) * 0.2, (Y - y) * 0.2, (Z - z - 0.15) * 0.24], () => k.add('puff', x, y, z, 0.56, 0.5, 0.28, '#a9b2c0', { force: true })); } })); }
    for (let i = 0; i < 24; i++) { const a = i * 2.4, r = i < 11 ? 0.8 : 0.2 + (i % 4) * 0.16; const x = Math.cos(a) * r, y = Math.sin(a) * r, z = 0.28 + (i % 3) * 0.07; k.moving('cloud', i % 16, (X, Y, Z) => [(X - x) * 0.24, (Y - y) * 0.24, (Z - z - 0.17) * 0.3], () => k.add('puff', x, y, z, 0.62, 0.55, 0.34, '#b9bfca', { force: true })); } k.rigid(0, 0, () => { k.add('box', 0, 0, 0.55, 1.05, 0.7, 0.42, '#a9a4b4', { force: true }); for (const [e, n, w, h] of [[-0.5, -0.32, 0.22, 0.75], [0.5, -0.32, 0.22, 0.75], [-0.5, 0.32, 0.22, 0.95], [0.5, 0.32, 0.22, 0.95], [0, 0.05, 0.34, 1.45], [0.24, 0.2, 0.16, 1.2], [-0.24, 0.2, 0.16, 1.1]]) k.lifted(0.55, () => k.tower(e, n, w, h, '#c4bfcc', '#d88a9a', 0.55, { force: true })); k.lifted(0.95, () => { for (const y of [-0.35, 0.35]) k.rampart(-0.5, y, 0.5, y, 0.02, 0.06, '#c4bfcc', { force: true }); }); for (const s of [-0.24, 0.24]) k.add('box', s, -0.37, 0.6, 0.12, 0.02, 0.32, '#2f9a5a', { mat: MAT.cloth, force: true }); k.add('blob', 0, 0.05, 2.62, 0.13, 0.13, 0.22, '#c8ffd0', { glow: 1, force: true }); }); },
  15(k) { k.behind(0.6, 0.52, () => k.castle(0.95, '#e4dcc6', '#3d5f92', 1.15)); k.trees(20, 1, 1.9, ['#4d7d4a', '#6d9a52'], 0.3); k.dotsOnRing(7, 0.32, (e, n) => k.add('box', e - 1.15, n - 0.8, 0, 0.09, 0.09, 0.34, '#a9a797')); },
  16(k) { k.city(30, 1.4, 0.25, 1.15, ['#4a9a98', '#2f6a72', '#d98a5a', '#86c0b4']); k.web(0, 0.25, 0.86, 0.85, '#f8f4ea', 0.75); k.web(0.78, 0.35, 0.6, 0.45, '#f8f4ea', 1.1, -0.6); k.web(-0.8, 0.2, 0.55, 0.42, '#f8f4ea', 1, 0.7); for (const e of [-0.62, 0.62]) for (const s of [-0.1, 0.1]) k.add('box', e, -1.15 + s, 0, 0.1, 0.06, 0.9, '#3f7fa8', { mat: MAT.metal }); k.add('box', 0, -1.15, 0.3, 2, 0.2, 0.05, '#4a8ab0', { mat: MAT.metal }); for (let i = -9; i <= 9; i++) { const x = i * 0.1, y = Math.abs(x) < 0.62 ? 0.36 + 0.5 * (x / 0.62) ** 2 : 0.86 - (Math.abs(x) - 0.62) * 1.5; for (const s of [-0.1, 0.1]) k.add('box', x, -1.15 + s, 0.32, 0.012, 0.012, Math.max(0.02, y - 0.32), '#a8d8e0', { mat: MAT.metal }); } },
  17(k) { k.houses(22, 0.2, 1.45, ['#fbe7a1', '#f6b8b0', '#a9d8e6', '#c9e6a8'], ['#e0604f', '#3f8fc0', '#f0a93a'], 0.32, (e, n) => k.lots.every(([x, y]) => Math.hypot(x - e, y - n) > 0.46));
    // Trees take the free ground between houses, never a roof, and keep their distance from each other.
    const taken: number[][] = k.lots.map(([e, n]) => [e, n, 0.26]); for (let i = 0, left = 18; i < 220 && left; i++) { const a = i * 2.39996, r = 0.12 + 1.5 * Math.sqrt((i + 0.5) / 220), e = Math.cos(a) * r, n = Math.sin(a) * r, h = 0.3 + 0.08 * (i % 3), R = h * 0.5; if (k.kept(e, n) || taken.some(([x, y, q]) => Math.hypot(x - e, y - n) < q + R + 0.03)) continue; taken.push([e, n, R + 0.04]); left--; k.rigid(e, n, () => k.tree(e, n, h, i % 2 ? '#58b06a' : '#8fd06a', i % 3 !== 0)); } },
  18(k) { k.over(() => k.model('watcher', 0, 0, 0, 1.15)); k.trees(6, 0.62, 1, GREENS, 0.2); },
  19(k) {
    k.behind(0.66, 0.58, () => { k.castle(1.05, '#cfd3c2', '#1f5a3f', 1.45); for (const [e, n, h] of [[-0.28, 0.42, 1.25], [0.3, 0.42, 1.1], [0, 0.5, 1.6]]) k.tower(e, n, 0.2, h, '#bcc4b0', '#2f7a55', 0.55);
    for (let j = 0; j < 9; j++) { const a = j * 0.7; k.sweep(0, 0.1, 1.7, [0, 1, 2, 3].map((i) => [Math.cos(a + i * 0.28) * (0.08 + i * 0.2), Math.sin(a + i * 0.28) * (0.08 + i * 0.2), i * 0.22 + (i === 1 ? 0.06 : 0), 0.075 - i * 0.019]), '#8a7a5a', { mat: MAT.planks, sides: 7 }); k.add('leaf', Math.cos(a + 0.9) * 0.68, 0.1 + Math.sin(a + 0.9) * 0.68, 2.3 + (j % 3) * 0.14, 0.58, 0.55, 0.4, j % 2 ? '#3f9a5a' : '#6fc06a'); } k.add('trunk', 0, 0.14, 0.62, 0.42, 0.42, 1.5, '#7a6a4c', { mat: MAT.planks }); for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, x = Math.cos(a), y = Math.sin(a); k.sweep(0, 0.14, 0.9, [[x * 0.08, y * 0.08, 0.35, 0.05], [x * 0.2, y * 0.18, 0.02, 0.05], [x * 0.33, y * 0.26, -0.2, 0.034], [x * 0.42, y * 0.34, -0.42, 0.01]], '#7a6a4c', { mat: MAT.planks, sides: 6 }); } k.add('leaf', 0, 0.1, 2.5, 0.9, 0.85, 0.5, '#58b064'); k.add('blob', 0, 0.08, 2.2, 0.16, 0.16, 0.2, '#7dffb0', { glow: 1 }); });
    // The burning giant that stands guard beside the castle.
    k.behind(1.45, 0.1, () => { const g = -1.15, y = 0.35; k.model('devourer', g, y, 0.05, 1.12, { rz: 0.25 }); k.add('keep', g, y, 0, 0.75, 0.62, 0.07, '#8a8470', { mat: MAT.masonry }); for (let i = 0; i < 9; i++) { const a = i * 0.7; k.add('cone', g + Math.cos(a) * 0.36, y + Math.sin(a) * 0.29, 0.04, 0.1, 0.1, 0.16 + (i % 3) * 0.07, i % 2 ? '#ff5a14' : '#ff8a24', { glow: 0.8 }); } });
    // Killiseum, the arena that stands in for Helios.
    const e = 1.4, n = -0.35; k.dotsOnRing(18, 0.46, (x, y, a) => { k.add('box', e + x, n + y, 0, 0.13, 0.1, 0.34, '#d6b47c', { rz: a + 1.57 }); k.add('box', e + x * 0.8, n + y * 0.8, 0, 0.12, 0.1, 0.18, '#c49a62', { rz: a + 1.57 }); }); k.add('cyl', e, n, 0, 0.62, 0.62, 0.03, '#a83a24');
    k.houses(20, 1, 1.75, ['#d9d2b8', '#c2bf9f'], ['#2f5a44', '#4a4436'], 0.18, (x, y) => Math.hypot(x - e, y - n) > 0.72);
  },
  20(k) { k.city(46, 0.95, 0.2, 1.25, ['#d9d2c0', '#8f9aa0', '#5d6a78', '#b9a98a'], { w: 0.12, spire: '#e8e2d0' }); k.moving('float', 0, () => [0, 0, 0.09], () => { k.add('hex', 0, 0, 1.75, 0.75, 0.75, 0.08, '#c8c2b0'); k.add('peak', 0, 0, 1.79, 0.86, 0.86, 0.5, '#8a8270', { rx: Math.PI }); for (const [e, n, h] of [[0, 0, 0.5], [0.2, 0.1, 0.3], [-0.2, 0.08, 0.34], [0.02, -0.2, 0.28]]) k.add('gem', e, n, 1.8, 0.15, 0.15, h * 1.15, '#7fb8c8', { glow: 0.3 }); }); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4, r = 0.4 + (i % 3) * 0.07, q = 0.06 + (i % 4) * 0.022; k.moving('float', 3 + i * 2, () => [0, 0, 0.07], () => k.add('rock', Math.cos(a) * r, Math.sin(a) * r, 1.5 + (i % 3) * 0.09, q, q, q * 0.9, '#8a8270')); } },
  21(k) { const q: [number, number, string[]][] = [[0.6, 0.55, ['#e9c9a0', '#d98a5a']], [-0.6, 0.55, ['#8fae7a', '#c9d3a2']], [0.6, -0.55, ['#f3efe0', '#bcd6d6']], [-0.6, -0.55, ['#6b6f78', '#8f8a86']]]; for (const [e0, n0, c] of q) k.scatter(9, 0, 0.42, (e, n) => { const h = k.range(0.2, 0.85); k.building(e0 + e, n0 + n, 0.16, 0.15, h, k.pick(c), h > 0.5 ? 2 : 1); }); for (const r of [0, 1.5708]) k.add('box', 0, 0, 0, 2.1, 0.05, 0.24, '#7a6a4c', { rz: r }); },
  22(k) { k.scatter(13, 0.1, 0.7, (e, n) => { k.building(-1.1 + e, 0.1 + n, 0.18, 0.17, k.range(0.25, 0.8), k.pick(['#3f6190', '#6d8db5']), 2); k.building(1.1 + e, 0.1 + n, 0.18, 0.17, k.range(0.25, 0.9), k.pick(['#a8392c', '#d9a441']), 2); }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.add('rock', s * 0.16 + k.range(-0.05, 0.05), -1 + i * 0.27, -0.12, 0.26, 0.34, k.range(0.36, 0.56), '#a8553a'); for (let i = 0; i < 8; i++) k.add('box', 0, -0.95 + i * 0.27, 0.01, 0.12, 0.28, 0.02, '#ff7a3a', { glow: 0.55 }); k.add('ring', -1.1, 0.1, 1.15, 0.5, 0.5, 0.6, '#dfe6ee', { rx: 1.57 }); k.add('cone', 1.1, 0.1, 0.95, 0.2, 0.2, 0.5, '#ffd36b', { glow: 0.5 }); },
  23(k) { k.city(26, 1.45, 0.3, 1.25, ['#6d5a9a', '#4a4486', '#8a5aa0', '#38406e'], { r0: 0.85 }); k.behind(0.55, 0.42, () => { k.model('pub', 0, 0, 0, 1.05); k.model('drake', -0.03, 0.02, 1.02, 0.62); for (const s of [-1, 1]) { k.add('keep', s * 0.62, -0.42, 0, 0.035, 0.035, 0.52, '#2f2a3a', { mat: MAT.metal }); k.moving('flicker', s > 0 ? 11 : 2, () => [0, 0, 0], () => k.add('blob', s * 0.62, -0.42, 0.5, 0.09, 0.09, 0.11, '#ffe08a', { glow: 1 })); k.add('cyl', s * 0.62, -0.2, 0, 0.12, 0.12, 0.17, '#6a3f24', { mat: MAT.planks }); } }); },
  24(k) { for (const [e, n, r] of [[-0.7, 0.35, 0.3], [-0.8, -0.3, -0.2], [-0.2, 0.75, 0.1]]) { k.add('roof', e, n, 0, 0.56, 0.42, 0.36, '#d8cca8', { mat: MAT.plaster, rz: r }); k.add('box', e, n, 0.345, 0.6, 0.03, 0.025, '#8a6a44', { mat: MAT.planks, rz: r }); for (const q of [-1, 1]) { const x = Math.cos(r) * q, y = Math.sin(r) * q; k.add('roof', e + x * 0.276, n + y * 0.276, 0, 0.014, 0.17, 0.25, '#2a2018', { mat: MAT.plaster, rz: r }); for (const t of [-1, 1]) k.strand([e + x * 0.27 - y * t * 0.1, n + y * 0.27 + x * t * 0.1 * q, 0.19], [e + x * 0.4 - Math.sin(r) * t * 0.3, n + y * 0.4 + Math.cos(r) * t * 0.3, 0], 0.008, '#e6dcc0'); } k.banner(e, n, 0.33, 0.36, '#c4452f', {}, 1.15); } for (let i = 0; i < 9; i++) k.add('cyl', -0.35 + (i % 5) * 0.12, -0.75 - Math.floor(i / 5) * 0.12, 0, 0.1, 0.1, 0.15, i % 2 ? '#a8432f' : '#5a6a4a', { mat: MAT.metal }); k.rigid(0.45, 0.1, () => k.model('biplane', 0.4, 0.1, 0.95, 1.05, { rx: -0.1, ry: 0.16, rz: 0.35 })); k.scatter(16, 1.05, 1.75, (e, n) => k.palmTree(e, n, k.range(0.5, 0.75), k.pick(['#6d9a3a', '#7da84a', '#4f7f34']))); },
  25(k) { k.volcano(0, 0.4, 1.25, 1.35, '#3a3230'); k.volcano(-1.2, -0.1, 0.75, 0.75, '#453a34'); k.behind(0.6, 0.3, () => k.model('rex', 0.95, -0.2, 0, 1.15, { rz: -2.15 })); k.trees(16, 0.8, 1.9, ['#4d6a2f', '#6f7f34'], 0.3); },
  26(k) { k.add('hex', 0, 0, 0, 0.9, 0.9, 0.55, '#3d4a34'); k.add('hex', 0, 0, 0.5, 0.55, 0.55, 0.55, '#50603c'); k.add('dome', 0, 0, 1.03, 0.46, 0.46, 0.34, '#d8c86a'); k.add('ring', 0, 0, 1.03, 0.52, 0.52, 0.5, '#8a9a4a'); k.add('gem', 0, 0, 1.3, 0.12, 0.12, 0.42, '#e8ff8a', { glow: 0.5 }); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; const P = (r: number, t: number, z: number, w: number) => [Math.cos(a + t) * r, Math.sin(a + t) * r, z, w], q = [P(0.2, 0, 0.62, 0.11), P(0.5, 0.1, 0.72, 0.1), P(0.72, 0.3, 0.34, 0.08), P(0.95, 0.5, 0.1, 0.06), P(1.12, 0.75, 0.2, 0.042), P(1.08, 0.98, 0.4, 0.026), P(0.94, 0.96, 0.44, 0.008)]; k.sweep(0, 0, 0, q, '#6f8a3a', { sides: 9 }); for (const [r, t, z] of [[0.6, 0.18, 0.62], [0.8, 0.36, 0.3], [1.0, 0.56, 0.16]]) k.add('blob', Math.cos(a + t) * r, Math.sin(a + t) * r, z, 0.07, 0.07, 0.05, '#c8d078', { mat: MAT.porcelain }); } k.city(14, 1.4, 0.15, 0.5, ['#4a523f', '#6b6f52'], { r0: 0.85 }); },
  27(k) { k.punk(); },
  28(k) { k.add('box', 0.1, 0.1, 0, 1.7, 0.26, 0.02, '#5a5650', { rz: 0.5, mat: MAT.paving }); for (let i = 0; i < 8; i++) { const q = -0.7 + i * 0.2; k.add('box', 0.1 + q * 0.878, 0.1 + q * 0.479, 0.02, 0.1, 0.02, 0.006, '#f4ecd0', { rz: 0.5, mat: MAT.plaster }); for (const s of [-1, 1]) k.add('blob', 0.1 + q * 0.878 - s * 0.075, 0.1 + q * 0.479 + s * 0.137, 0.015, 0.025, 0.025, 0.025, '#ffd36b', { glow: 1 }); }
    for (const x of [-0.75, -0.28]) k.rigid(x, 0.75, () => { k.add('cyl', x, 1.02, 0, 0.4, 0.4, 0.56, '#c9d0cf', { rx: Math.PI / 2 }); for (let i = 0; i < 5; i++) k.add('ring', x, 0.5 + i * 0.13, 0, 0.44, 0.44, 0.34, '#8c9294', { rx: Math.PI / 2, mat: MAT.metal }); k.add('box', x, 0.47, 0, 0.27, 0.02, 0.14, '#ffd58a', { glow: 0.5 }); for (const s of [-0.1, 0, 0.1]) k.add('box', x + s, 0.455, 0, 0.012, 0.02, 0.15, '#4a5054', { mat: MAT.metal }); });
    k.rigid(0.72, -0.25, () => { k.add('keep', 0.72, -0.25, 0, 0.16, 0.16, 0.6, '#e8dcc0', { mat: MAT.plaster }); k.add('hex', 0.72, -0.25, 0.58, 0.34, 0.34, 0.03, '#8c2f33'); k.add('hex', 0.72, -0.25, 0.61, 0.28, 0.28, 0.12, '#9fd8e0', { mat: MAT.crystal, glow: 0.25 }); k.add('hex', 0.72, -0.25, 0.72, 0.34, 0.34, 0.04, '#8c2f33'); k.add('cyl', 0.72, -0.25, 0.75, 0.015, 0.015, 0.25, '#5a5650', { mat: MAT.metal }); k.add('blob', 0.72, -0.25, 0.98, 0.04, 0.04, 0.04, '#ff4a2a', { glow: 1 }); });
    k.behind(0.6, 0.35, () => k.model('hammer', 0.15, 0.55, 0.3, 0.95, { ry: 0.16, rz: 0.4 })); k.rigid(0, 0, () => { for (const [e, n, u, s] of [[0.75, -0.05, 1.72, 0.5], [0.3, 0.75, 1.62, 0.4], [-0.3, -0.2, 1.3, 0.4]]) k.model('jet', e, n, u, s, { rx: -0.42, ry: 0.35, rz: 1.15 }); }); },
  29(k) { k.behind(0.72, 0.5, () => {
    const w = { mat: MAT.plaster }, c = '#e6cfc0', g = { mat: MAT.metal }; k.add('box', 0, 0, 0, 1.3, 0.7, 0.45, c, w); k.add('box', 0, 0, 0, 1.38, 0.78, 0.06, '#b89a90', { mat: MAT.masonry }); k.add('box', 0, 0, 0.43, 1.36, 0.76, 0.05, '#f6e6da', w); k.add('cyl', 0, 0, 0.46, 0.66, 0.66, 0.1, '#f6e6da', w); k.add('dome', 0, 0, 0.55, 0.62, 0.62, 0.42, '#a8324a', { mat: MAT.tiles }); k.add('cone', 0, 0, 0.95, 0.06, 0.06, 0.2, '#e0b04a', g);
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.115; if (i % 2 === 0) k.add('keep', x, -0.4, 0.05, 0.04, 0.04, 0.38, '#fbf0e6', w); else { k.add('box', x, -0.352, 0.12, 0.06, 0.02, 0.2, '#ffc070', { glow: 0.55 }); k.add('cyl', x, -0.342, 0.32, 0.06, 0.06, 0.02, '#ffc070', { rx: Math.PI / 2, glow: 0.55 }); } }
    k.add('box', 0, -0.4, 0.41, 1.04, 0.12, 0.05, '#fbf0e6', w); for (let i = 0; i < 4; i++) k.add('box', 0, -0.44 - i * 0.04, 0, 0.5, 0.05, 0.08 - i * 0.02, '#d8c0b4', { mat: MAT.masonry }); for (const x of [-0.4, 0.4]) k.add('box', x, -0.47, 0.08, 0.1, 0.012, 0.34, '#a8324a', { mat: MAT.cloth });
    for (const e of [-0.66, 0.66]) k.tower(e, 0, 0.24, 0.8, c, '#a8324a'); const m = { ...g, glow: 0.22 }, y = -0.05; for (const q of [-1, 1]) { k.strand([q * 0.29, y, 1.12], [q * 0.29, y, 1.78], 0.1, '#e0b04a', m); k.strand([q * 0.28, y, 1.76], [0, y, 1.36], 0.095, '#e0b04a', m); k.add('box', q * 0.29, y, 1.1, 0.18, 0.12, 0.04, '#e0b04a', m); }
  }); k.houses(12, 1, 1.6, ['#f0ddcd'], ['#7a2438']); },
  30(k) { k.behind(0.6, 0.45, () => { k.add('hex', 0, 0, 0, 0.95, 0.8, 0.07, '#4a4652', { mat: MAT.masonry }); k.model('sentinel', 0, 0, 0.06, 1.2); }); k.houses(14, 0.9, 1.7, ['#7a7378', '#97909a'], ['#4d4652'], 0.24); k.dotsOnRing(16, 1.75, (e, n) => k.add('box', e, n, 0, 0.05, 0.05, 0.36, '#3d3644')); },
  31(k) { for (const [e, n, w, h] of [[-1.3, 0.8, 0.9, 0.9], [1.3, 0.6, 0.7, 1.15], [0.4, 1.4, 1, 0.65], [-1.75, -0.5, 0.6, 0.75], [2, -0.5, 0.8, 0.6]]) k.add('mesa', e, n, -0.03, w * 1.7, w * 1.5, h * 1.15, '#c06a3c', { alt: '#e8b078', rz: e * 2 }); k.behind(0.55, 0.45, () => { k.model('ultron', 0, 0.1, 0.02, 1.15, { rx: 0.1, ry: 0.3, rz: 0.15, faulty: true }); k.add('rock', 0.36, 0.2, -0.16, 0.9, 0.75, 0.3, '#c9874a', { mat: MAT.sand }); k.add('rock', -0.35, 0.3, -0.14, 0.7, 0.6, 0.24, '#c9874a', { mat: MAT.sand }); }); for (const [e, n, a] of [[-0.66, -0.15, 0.5], [0.76, -0.3, 2.6], [0.62, -1.15, 1.1], [-0.12, -1.6, 0.2], [0.98, -1.75, 2]]) k.rigid(e, n, () => k.cottage(e, n, 0.24, 0.2, a, '#a8774a', '#6b3f28')); },
  32(k) { k.behind(0.7, 0.5, () => k.model('egg', 0, 0, 0, 1.05)); k.scatter(12, 0.85, 1.6, (e, n, i) => { const h = k.range(0.5, 1.2); if (k.add('trunk', e, n, 0, 0.17, 0.17, h, '#e6f0d8', { mat: MAT.plaster })) { const c = ['#4fa588', '#f0c14a', '#e07a8a'][i % 3]; k.add('cap', e, n, h - 0.03, 0.52, 0.52, 0.26, c, { mat: MAT.porcelain }); k.add('ring', e, n, h - 0.05, 0.22, 0.22, 0.3, '#f4f6e4', { mat: MAT.cloth }); for (let j = 0; j < 5; j++) k.add('blob', e + Math.cos(j * 1.26 + i) * 0.16, n + Math.sin(j * 1.26 + i) * 0.16, h + 0.09, 0.06, 0.06, 0.05, '#fbf6e0', { mat: MAT.plaster }); } }); k.trees(12, 0.6, 1.8, ['#4fa588', '#a8d06a'], 0.24); },
  33(k) { k.behind(0.72, 0.5, () => k.mansion()); k.trees(22, 0.95, 1.75, ['#3f8a3f', '#8fbf4a', '#f0c14a'], 0.32); },
  34(k) { k.city(24, 1.75, 0.25, 0.95, ['#5d3f78', '#8a4a7d', '#3a2a4a'], { r0: 0.85 }); k.behind(0.6, 0.5, () => { k.model('thinker', 0, 0, 0.42, 1.05); k.add('hex', 0, 0, 0, 0.9, 0.9, 0.05, '#4a3560', { mat: MAT.metal }); k.add('ring', 0, 0, 0.05, 0.8, 0.8, 0.4, '#d9a441', { mat: MAT.metal }); k.dotsOnRing(8, 0.4, (e, n) => k.add('blob', e, n, 0.04, 0.05, 0.05, 0.04, '#ff9a4a', { glow: 1 })); }); },
  35(k) { k.houses(34, 0.35, 1.45, ['#f7ecd4', '#f0dcb8', '#fbf4e4'], ['#c4553a', '#d9704a', '#b8452f'], 0.24); for (const [e, n, w] of [[0, 0.1, 0.5], [0.62, 0.45, 0.32], [-0.6, 0.35, 0.36]]) { k.add('cyl', e, n, 0, w, w, w * 0.8, '#f3e6cc'); k.add('dome', e, n, w * 0.8, w * 1.06, w * 1.06, w * 0.55, '#4fa58f', { mat: MAT.tiles }); k.add('cyl', e, n, w * 1.32, w * 0.14, w * 0.14, w * 0.3, '#f3e6cc'); } for (const [e, n] of [[0.32, -0.2], [-0.32, -0.1]]) { k.add('box', e, n, 0, 0.14, 0.14, 0.85, '#f0dcb8'); k.add('pyr', e, n, 0.85, 0.18, 0.18, 0.26, '#c4553a', { mat: MAT.tiles }); } k.add('rock', 1.35, -0.95, -0.1, 0.62, 0.55, 0.42, '#b9a48a'); k.add('cyl', 1.35, -0.95, 0.25, 0.17, 0.17, 0.72, '#fbf6ea'); k.add('cyl', 1.35, -0.95, 0.5, 0.18, 0.18, 0.12, '#c4452f'); k.add('cyl', 1.35, -0.95, 0.97, 0.13, 0.13, 0.12, '#fff0a8', { glow: 1 }); k.add('cone', 1.35, -0.95, 1.09, 0.2, 0.2, 0.14, '#c4452f'); k.scatter(14, 0.9, 1.8, (e, n) => k.palmTree(e, n, k.range(0.32, 0.48), k.pick(['#4f9a5a', '#6fae4a']))); },
  36(k) { k.scatter(24, 0.05, 1.5, (e, n, i) => { const h = 1.5 - i * 0.05, o = { rx: n * 0.25, ry: e * 0.25, mat: MAT.crystal }; k.add('gem', e, n, -0.05, 0.29, 0.26, h * 0.92, i % 4 ? '#c01e38' : '#5a1030', { ...o, glow: 0.08 }); }); k.model('heart', 0, 0, 1.6, 1); for (let i = 0; i < 24; i++) { const e = -0.77 + (i % 8) * 0.22, n = -1.45 - Math.floor(i / 8) * 0.17; k.add('cyl', e, n, 0, 0.07, 0.07, 0.17, '#26263a', { mat: MAT.cloth }); k.add('blob', e, n, 0.16, 0.06, 0.06, 0.075, '#f0e6e0', { mat: MAT.plaster }); } },
  37(k) { k.behind(0.55, 0.4, () => { k.model('spire', 0, 0, 0, 1.05); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.5, r = 0.72 + (i % 2) * 0.12; k.add('box', Math.cos(a) * r, Math.sin(a) * r, 0.02, 0.17, 0.08, 0.05, ['#8a2a1c', '#c99a2a', '#5a5e60'][i % 3], { rz: a * 2.3, ry: 0.12, mat: MAT.metal }); k.add('box', Math.cos(a) * r, Math.sin(a) * r, 0.06, 0.08, 0.07, 0.04, '#241a1a', { rz: a * 2.3, ry: 0.12, mat: MAT.crystal }); } }); k.city(24, 2.1, 0.25, 0.9, ['#5a2420', '#3f1a1c', '#6b342a'], { r0: 1.15 });
    // Its fauna: grazers in the streets, climbers on broken pillars, rays and moths overhead.
    for (const [name, e, n, u, s] of [['grazer', -1.3, 0.35, 0, 1], ['grazer', 1.35, 0.75, 0, 0.85], ['climber', -0.95, 0.95, 0, 1.05], ['climber', 1.2, 0.05, 0, 0.9], ['ashray', -0.5, 0.7, 1.5, 1.1], ['ashray', 0.75, 0.5, 1.15, 0.8], ['moths', -1.1, 0.1, 0.75, 1], ['moths', 1.0, 0.9, 0.9, 1]] as const) k.over(() => k.rigid(e, n, () => k.model(name, e, n, u, s)));
    k.scatter(12, 0.95, 2.1, (e, n) => k.add('cone', e, n, 0, 0.2, 0.2, k.range(0.3, 0.8), '#2a0c12', { rx: k.range(-0.4, 0.4), ry: k.range(-0.4, 0.4), mat: MAT.crust })); },
  38(k) { k.dotsOnRing(34, 1.05, (e, n, a) => { k.add('cone', e, n, 0, 0.09, 0.09, k.range(0.4, 0.62), '#e6dfc8', { rx: k.range(-0.2, 0.2), ry: k.range(-0.2, 0.2), mat: MAT.plaster }); if (Math.floor(a * 5) % 3 === 0) k.add('box', e, n, 0.18, 0.24, 0.02, 0.2, '#7a4a3e', { rz: a + 1.57, mat: MAT.cloth }); }); for (const [e, n, r] of [[0, 0.1, 0.85], [-0.5, -0.4, 0.4], [0.55, -0.3, 0.45]]) k.add('rock', e, n, -0.1, r, r * 0.9, r * 0.8, '#5f7f9a'); k.rigid(0, 0, () => k.model('skull', 0, -0.08, 0.5, 0.78)); k.scatter(40, 1.25, 2.3, (e, n, i) => { const t = k.range(-0.25, 0.25); k.add('box', e, n, 0, 0.17, 0.06, k.range(0.2, 0.36), i % 4 ? '#8a94a0' : '#6d7a86', { rz: t, ry: t, mat: MAT.rock }); }); },
  39(k) { k.behind(0.6, 0.5, () => { k.add('hex', 0, 0, 0, 1.15, 1.15, 0.1, '#5a6266', { mat: MAT.metal }); k.add('hex', 0, 0, 0.1, 0.92, 0.92, 0.1, '#8f989e', { mat: MAT.metal }); k.add('keep', 0, 0, 0.2, 0.6, 0.6, 0.38, '#aab2b6', { mat: MAT.metal }); for (const u of [0.24, 0.5]) k.add('ring', 0, 0, u, 0.7, 0.7, 0.5, '#d3d8d8', { mat: MAT.metal }); k.dotsOnRing(8, 0.45, (e, n, a) => k.add('box', e, n, 0.12, 0.04, 0.12, 0.05, '#ff4a2a', { rz: a, glow: 0.9 })); k.model('ultron', 0, 0, 0.7, 1.02); k.sweep(0.4, -0.38, 0.16, [[0, 0, 0, 0.05], [0.01, 0.01, 0.12, 0.04], [0, 0.04, 0.2, 0.05]], '#7f9a6a', { sides: 8 }); for (let i = 0; i < 4; i++) k.sweep(0.37 + i * 0.022, -0.34, 0.35, [[0, 0, 0, 0.014], [(i - 1.5) * 0.012, 0.03, 0.06, 0.012], [(i - 1.5) * 0.016, 0.07, 0.07, 0.007]], '#7f9a6a', { sides: 5 }); });
    // Assembly halls, all alike: stepped slabs with vents, lit slots and corner posts.
    k.dotsOnRing(9, 1.32, (e, n, a) => { const h = 0.42 + 0.3 * ((Math.round(a * 7) % 3) / 2), z = { rz: a, mat: MAT.metal }; if (!k.add('box', e, n, 0, 0.42, 0.34, h, '#9aa3a8', z)) return; k.add('box', e, n, 0, 0.48, 0.4, 0.05, '#5a6266', z); k.add('box', e, n, h, 0.34, 0.26, 0.1, '#7d868c', z); k.add('box', e, n, h + 0.1, 0.22, 0.16, 0.08, '#aab2b6', z); for (const u of [0.3, 0.55, 0.8]) k.add('box', e, n, h * u, 0.43, 0.22, 0.02, '#ff4a2a', { rz: a, glow: 0.8 }); for (const s of [-1, 1]) for (const t of [-1, 1]) k.add('box', e + Math.cos(a) * s * 0.21 - Math.sin(a) * t * 0.17, n + Math.sin(a) * s * 0.21 + Math.cos(a) * t * 0.17, 0, 0.04, 0.04, h + 0.05, '#d3d8d8', z); k.add('cyl', e, n, h + 0.16, 0.05, 0.05, 0.2, '#5a6266', z); k.add('blob', e, n, h + 0.35, 0.05, 0.05, 0.05, '#ff3a24', { glow: 1 }); });
    for (const [e, n] of [[-0.78, -0.35], [0.78, -0.35], [-0.72, 0.62], [0.72, 0.62]]) k.rigid(e, n, () => { if (k.add('keep', e, n, 0, 0.2, 0.2, 0.42, '#aab2b6', { mat: MAT.metal })) k.model('ultron', e, n, 0.44, 0.3); }); },
  40(k) { k.behind(0.6, 0.42, () => { for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.24 + (i % 3) * 0.1; k.add('rock', Math.cos(a) * r, Math.sin(a) * r, -0.08, 0.42, 0.38, 0.3, i % 2 ? '#7a6494' : '#5d4a86', { mat: MAT.masonry }); } k.model('gauntlet', 0, 0, 0.14, 1.12, { ry: 0.08, rz: 0.12 }); });
    // The leaning tower and the star beetle on its flank.
    k.rigid(1.05, 0.65, () => { const o = { ry: -0.42 }, at = (u: number) => 1.15 - u * 0.447; k.add('box', at(0), 0.65, -0.05, 0.42, 0.38, 0.75, '#b79ac4', { ...o, mat: MAT.facade }); k.add('box', at(0.62), 0.65, 0.6, 0.36, 0.32, 0.6, '#d8a8c4', { ...o, mat: MAT.facade }); k.add('box', at(1.14), 0.65, 1.13, 0.26, 0.24, 0.3, '#b79ac4', { ...o, mat: MAT.facade }); for (const u of [0, 0.6, 1.13]) k.add('box', at(u), 0.65, u, 0.46 - u * 0.12, 0.42 - u * 0.12, 0.035, '#f0dcec', { ...o, mat: MAT.plaster }); k.add('cone', at(1.4), 0.65, 1.38, 0.1, 0.1, 0.5, '#e8c860', { ...o, mat: MAT.metal }); k.model('beetle', at(0.85) + 0.16, 0.6, 0.95, 0.62, { ry: 1.15, rz: 0.2 }); });
    k.scatter(15, 0.95, 1.9, (e, n) => { const w = k.range(0.18, 0.28), h = k.range(0.2, 0.75), t = { ry: k.range(-0.3, 0.3), rx: k.range(-0.25, 0.25) }; if (!k.add('box', e, n, -0.04, w, w * 0.9, h, k.pick(['#8a6fae', '#d8a8c4', '#5d4a86']), { ...t, mat: MAT.facade })) return; k.add('box', e + w * 0.2, n, h * 0.86, w * 0.5, w * 0.8, h * 0.3, '#5d4a86', { ...t, ry: t.ry + 0.2, mat: MAT.facade }); for (let i = 0; i < 3; i++) { k.add('rock', e + Math.cos(i * 2.1) * w * 0.8, n + Math.sin(i * 2.1) * w * 0.8, -0.03, w * 0.5, w * 0.45, w * 0.35, '#7a6494', { mat: MAT.plaster }); k.add('box', e + i * 0.03, n, h * 0.9, 0.008, 0.008, 0.18, '#8a5236', { ry: k.range(-0.5, 0.5), mat: MAT.metal }); } }); },
};

type Prop = (k: Kit, i: number) => void;
const tree = (c: string[], h = 0.75): Prop => (k, i) => k.tree(0, 0, k.range(0.7, 1.3) * h, k.pick(c), i % 3 === 0);
const boulder = (c: string[], mat: number = MAT.rock): Prop => (k) => { const r = k.range(0.25, 0.8); k.add('rock', 0, 0, -r * 0.25, r, r * k.range(0.7, 1.1), r * k.range(0.6, 1), k.pick(c), { rz: k.range(0, 3), mat }); };
const shardProp = (c: string[]): Prop => (k) => { for (let j = 0; j < 3; j++) k.add('gem', j * 0.16 - 0.16, 0, -0.05, 0.2, 0.2, k.range(0.35, 1), k.pick(c), { ry: (j - 1) * 0.4, rx: k.range(-0.3, 0.3), glow: 0.1 }); };
const cactus: Prop = (k) => { const h = k.range(0.5, 0.9), c = '#5f8a4a', o = { sides: 14, ribs: 1 }; k.sweep(0, 0, -0.02, [[0, 0, 0, 0.06], [0, 0, h * 0.5, 0.075], [0, 0, h, 0.05]], c, o); for (const s of [-1, 1]) { const u = h * (0.42 + s * 0.07); k.sweep(0, 0, u, [[s * 0.04, 0, 0, 0.04], [s * 0.17, 0, 0.01, 0.045], [s * 0.21, 0, 0.1, 0.045], [s * 0.21, 0, h * 0.42, 0.032]], c, { ...o, sides: 10 }); } k.add('blob', 0, 0, h, 0.05, 0.05, 0.05, '#f07a9a', { mat: MAT.cloth }); };
const hut = (w: string[], r: string[], z = 0.5): Prop => (k) => { k.cottage(0, 0, z * k.range(0.9, 1.4), z, k.range(-0.9, 0.9), k.pick(w), k.pick(r)); };
const block = (c: string[], h = 1.4): Prop => (k) => { const w = k.range(0.35, 0.6), q = k.range(0.4, h); k.building(0, 0, w, w * 0.9, q, k.pick(c), q > 0.7 ? 2 : 1); };
const dead: Prop = (k) => { const h = k.range(0.6, 1), o = { mat: MAT.planks, sides: 6 }, c = '#5a4c40', b = k.range(-0.12, 0.12); k.sweep(0, 0, -0.03, [[0, 0, 0, 0.085], [b * 0.4, 0, h * 0.3, 0.05], [b, 0.03, h * 0.65, 0.034], [b * 0.6, 0, h * 1.05, 0.005]], c, o); for (let j = 0; j < 5; j++) { const a = j * 2.3 + b * 9, u = h * (0.36 + j * 0.12), l = h * (0.42 - j * 0.045), x = Math.cos(a), y = Math.sin(a); k.sweep(b * 0.8, 0.01, u, [[0, 0, 0, 0.026], [x * l * 0.45, y * l * 0.45, l * 0.22, 0.017], [x * l * 0.75, y * l * 0.75 + 0.03, l * 0.62, 0.003]], c, { ...o, sides: 5 }); } };
/** Gutted block: storeys torn open, jagged corner walls, bare rods and rubble. */
const ruin = (c: string[]): Prop => (k) => {
  const w = k.range(0.3, 0.55), a = k.range(0, 3), t = k.pick(c), o = { rz: a, mat: MAT.facade }, h = k.range(0.25, 0.6), ca = Math.cos(a), sa = Math.sin(a), at = (x: number, y: number) => [x * ca - y * sa, x * sa + y * ca] as const; if (!k.add('box', 0, 0, -0.02, w, w * 0.8, h, t, { ...o, ry: k.range(-0.08, 0.08) })) return;
  for (const [x, y, W, D, f] of [[-0.46, 0, 0.08, 0.8, 1], [-0.2, 0.37, 0.45, 0.08, 0.62], [0.3, -0.36, 0.3, 0.08, 0.34], [-0.42, -0.25, 0.1, 0.24, 1.5]]) { const [e, n] = at(x * w, y * w); k.add('box', e, n, h - 0.02, W * w, D * w, w * f * 0.62, t, o); }
  const [e, n] = at(0.16 * w, 0.1 * w); k.add('box', e, n, h + 0.01, w * 0.5, w * 0.42, 0.02, shade(t, 0.7), { rz: a, ry: 0.22, mat: MAT.plaster }); for (let i = 0; i < 3; i++) k.add('box', e + i * 0.03, n, h, 0.008, 0.008, w * k.range(0.25, 0.6), '#8a5236', { ry: k.range(-0.5, 0.5), rx: k.range(-0.4, 0.4), mat: MAT.metal });
  for (let i = 0; i < 4; i++) { const b = i * 1.7 + a, r = w * k.range(0.6, 0.85), q = w * k.range(0.16, 0.42); k.add('rock', Math.cos(b) * r, Math.sin(b) * r, -0.03, q, q * 0.9, q * 0.7, shade(t, 0.85), { mat: MAT.plaster }); }
};
const palms = (c: string[], h = 0.85): Prop => (k) => k.palmTree(0, 0, k.range(0.8, 1.25) * h, k.pick(c));
const peak = (rock: string[], snow: string): Prop => (k) => { const w = k.range(1.3, 2.3); k.add('peak', 0, 0, -0.06, w, w * k.range(0.8, 1), w * k.range(0.6, 0.95), k.pick(rock), { alt: snow, rz: k.range(0, 6) }); };
/** Ground cover scattered over each whole domain, so the land around the monument is lived in. */
const COVER: Record<number, Prop[]> = {
  1: [tree(['#4f9a3c', '#8fc04a', '#2f6f3a'], 1), palms(['#5fae3f', '#3f8a3a'], 0.95), boulder(['#6a705a'])], 2: [ruin(['#6d7466', '#868a74']), ruin(['#565d54', '#7a7460']), boulder(['#7a7a66'])], 3: [boulder(['#4a3a5a', '#33283f']), ruin(['#4a3a56', '#5f4a68']), dead], 4: [boulder(['#8a6a8f', '#a88498']), hut(['#c9a8b0', '#a88aa0'], ['#5a4a6b'], 0.4), tree(['#6f8a5a'], 0.6)],
  5: [block(['#8a5a44', '#a8432f', '#b98a5a']), block(['#6d3a30', '#c9a070']), boulder(['#7a4a3c'])], 6: [cactus, boulder(['#b5623a', '#c9784a']), cactus], 7: [block(['#8b78a6', '#6b5a86', '#c98a5a'], 1.1)], 8: [block(['#d39a96', '#b65a6b', '#e9cdbd']), tree(['#8a9a5a'], 0.6)], 9: [tree(['#4d7d3a', '#6d8f3f'], 0.8), hut(['#efe2c2'], ['#7a3a24', '#8f5a30']), tree(['#5d7a2f'], 0.7)],
  10: [tree(['#38a89d', '#d0527c', '#7a5bb0'], 0.8), shardProp(['#d0527c', '#38a89d', '#f2b84b'])], 11: [tree(['#4f7d5a', '#7f9f6a'], 0.8), peak(['#7d9088', '#6f857c'], '#f4f8fa'), boulder(['#8a9a86']), hut(['#e6dcc4'], ['#b8372a', '#3f6b58'], 0.4)], 12: [block(['#f1e6d6', '#c9b3c0', '#b8cfe0'], 1), tree(['#7fae7a'], 0.55)], 13: [boulder(['#c9562f', '#a8432a']), boulder(['#e0784a']), shardProp(['#a83a26'])], 14: [boulder(['#8f9fae']), peak(['#7f90a4', '#8f9fb4'], '#f6f9ff'), tree(['#4a6a62', '#5f7f74'], 0.8)],
  15: [tree(['#4d7d4a', '#6d9a52'], 0.8), hut(['#efe6d0'], ['#3d5f92', '#8a5a3a'], 0.4), tree(['#5d8f4a'], 0.6)], 16: [block(['#4a9a98', '#2f6a72', '#d98a5a'], 1.2)], 17: [hut(['#fbe7a1', '#f6b8b0', '#a9d8e6'], ['#e0604f', '#3f8fc0', '#f0a93a'], 0.6), tree(['#58b06a', '#8fd06a'], 0.7)], 18: [tree(['#4f8f52'], 0.6)], 19: [tree(['#2f6b4d', '#3f7f52', '#1f5a3f'], 0.85), hut(['#d9d2b8'], ['#2f5a44', '#4a4436'], 0.45), tree(['#2f6b4d'], 0.7)],
  20: [block(['#d9d2c0', '#8f9aa0', '#b9a98a'], 1.4)], 21: [block(['#e9c9a0', '#c9d3a2', '#bcd6d6', '#8f8a86'], 1.1), tree(['#7f9a5a'], 0.5)], 22: [ruin(['#8a8f7a', '#6d7462']), tree(['#5d6a3f'], 0.6), boulder(['#77705a'])], 23: [block(['#6d5a9a', '#4a4486', '#8a5aa0'], 1.2)], 24: [palms(['#6d9a3a', '#7da84a'], 0.95), tree(['#3f5f2a'], 0.9), boulder(['#8a8260'])], 25: [tree(['#4d6a2f', '#6f7f34'], 0.8), boulder(['#4a3a34', '#5a443a']), dead],
  26: [block(['#4a523f', '#6b6f52', '#5a6246'], 1.1)], 27: [block(['#38465c', '#4a4058', '#2f5560', '#5c4a44'], 1.9), ruin(['#4a4058', '#5c4a44'])], 28: [boulder(['#c98f5a']), tree(['#8a9a4a'], 0.5), hut(['#c9d0cf'], ['#8c9294'], 0.5)], 29: [hut(['#f0ddcd'], ['#7a2438', '#a8324a'], 0.5), tree(['#6d7a4a', '#a8324a'], 0.7)], 30: [ruin(['#7a7378', '#97909a']), dead], 31: [cactus, boulder(['#b8683a', '#d58f4c']), boulder(['#a85a30'])], 32: [tree(['#4fa588', '#a8d06a', '#f0c14a'], 0.8), hut(['#eaf2dc'], ['#e07a8a', '#4fa588'], 0.5)],
  33: [tree(['#3f8a3f', '#8fbf4a', '#f0c14a'], 0.8), tree(['#3f8a3f'], 0.7), hut(['#f2dfc0'], ['#4a5560'], 0.5)], 34: [block(['#5d3f78', '#8a4a7d', '#3a2a4a'], 1.3), ruin(['#5d3f78'])], 35: [tree(['#4f9a5a', '#8fcf6a'], 0.7), palms(['#4f9a5a', '#6fae4a'], 0.7), hut(['#f7ecd4'], ['#c4553a', '#d9704a'], 0.45)], 36: [shardProp(['#c01e38', '#8c1f3f', '#5a1030'])], 37: [ruin(['#5a2420', '#3f1a1c']), dead, boulder(['#3a1414'], MAT.crust)], 38: [boulder(['#5f7f9a', '#4a6478']), dead, dead, ruin(['#6a747a'])],
  39: [block(['#aab2b6', '#7d868c'], 0.8), (k) => { k.add('box', 0, 0, 0, 0.6, 0.6, k.pick([0.12, 0.24, 0.4]), k.pick(['#aab2b6', '#8f989e']), { mat: MAT.metal }); k.add('box', 0, 0, 0.4, 0.06, 0.06, 0.06, '#ff3a24', { glow: 1 }); }], 40: [ruin(['#8a6fae', '#d8a8c4', '#5d4a86']), boulder(['#5d4a86'])],
};

export const VARY = 'varying vec3 vN, vP, vL; varying vec4 vC; varying vec2 vUv2; flat varying float vDim, vMat;';
const UNWRAPPED = /* glsl */ `vec4 a = texture(uMatA, vec3(vUv2, vMat)), b = texture(uMatB, vec3(vUv2, vMat));
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vUv2), uy = dFdy(vUv2);
    vec3 px = cross(dy, N), py = cross(N, dx), T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
    float m = inversesqrt(max(1e-20, max(dot(T, T), dot(B, B)))); vec2 g = a.xy * 2. - 1.;
    vec3 M = normalize(N + (T * m * g.x + B * m * g.y) * 1.1);`;
/** Carved surfaces have no unwrap: the texture is projected along the three axes of the model. */
const CARVED = /* glsl */ `vec3 O = normalize(N * vM), w3 = pow(abs(O), vec3(5.)); w3 /= w3.x + w3.y + w3.z; vec4 a = vec4(0.), b = vec4(0.); vec3 bump = vec3(0.);
    for (int i = 0; i < 3; i++) { vec2 uv = i == 0 ? vB.yz : i == 1 ? vB.xz : vB.xy; vec4 s = texture(uMatA, vec3(uv, vMat)); a += s * w3[i]; b += texture(uMatB, vec3(uv, vMat)) * w3[i]; vec2 g = (s.xy * 2. - 1.) * w3[i]; bump += i == 0 ? vec3(0., g) : i == 1 ? vec3(g.x, 0., g.y) : vec3(g, 0.); }
    vec3 M = normalize(N + vM * bump * .7);`;
/** Fountain water (negative alpha): -.5 is a pool, -1 a falling sheet torn into strands. vUv2 holds angle and radius, or angle and run. */
const WATER = /* glsl */ `    float wet = -vC.a, foam = 0.;
    if (wet > .1) {
      float an = vUv2.x * 6.28318, r = vUv2.y, hgt; vec2 d = vec2(cos(an), sin(an));
      if (wet > .75) { float strand = fbm3(vec3(d * 7., r * 5. - uTime * 1.9), 3), fine = vnoise(vec3(d * 26., r * 22. - uTime * 6.)); if (strand + fine * .22 < .5) discard; foam = smoothstep(.55, .85, strand + fine * .22); hgt = strand * .7 + fine * .3; }
      else { float rip = sin(r * 150. - uTime * 8. + vnoise(vec3(d * r * 30., uTime)) * 2.); hgt = .3 * rip + 1.3 * vnoise(vec3(d * r * 42., uTime * 1.6)); foam = smoothstep(.62, .85, vnoise(vec3(d * r * 90., uTime * 2.4)) + .3 * smoothstep(.05, .0, abs(r - .15))); }
      float hx = dFdx(hgt), hy = dFdy(hgt), det = dot(dx, px); hgt = wet > .75 ? .0009 : .0006; M = normalize(abs(det) * N - sign(det) * (hx * px + hy * py) * hgt);
      alb = mix(vec3(.05, .27, .34), vec3(.86, .95, .97), foam); a.z = mix(.07, .5, foam); a.w = 1.; metal = 0.; ao = 1.;
    }
`;
/** Shared by the monuments and the moon: textured PBR with tangent frames rebuilt from screen derivatives. */
export const solidFrag = (carved = false) => /* glsl */ `
  precision highp float; uniform float uTime; ${NOISE}${LIGHT}${MATERIAL}${VARY} ${carved ? 'varying vec3 vB; varying mat3 vM; varying float vAo;' : ''}
  void main() {
    if (dot(vec4(vP, 1.), uClip) < 0.) discard;
    vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
    ${carved ? CARVED : UNWRAPPED}
    int L = int(vMat + .5); float glow = max(0., vC.a);
    if (L == 12) { vec2 w = fwidth(vUv2); if (b.g < (.10 + .20 * (1. - abs(dot(N, V)))) * smoothstep(.05, .012, max(w.x, w.y))) discard; }
    vec3 alb = vC.rgb * b.r * 2. * (.86 + .28 * fbm3(vL * 90., 3)); float metal = b.b, ao = a.w * mix(.5, 1., smoothstep(-.001, .02, vL.z))${carved ? ' * vAo' : ''};
    if (L == 10) alb = mix(alb, vec3(.03, .045, .06), (1. - smoothstep(.14, .4, a.z)) * .85); // window glass
    if (L == 9) alb = mix(alb, vec3(.24, .11, .05), smoothstep(.55, .78, fbm3(vL * 60. + 3., 4)) * .6); // rust and grime
${carved ? '' : WATER}    float sss = L == 12 ? .3 : L == 13 ? .8 : L == 14 ? .7 : L == 5 ? .3 : 0.;
    float sh = sunlight(vP, N);
    vec3 col = pbr(alb, metal, a.z, M, V, ao, sh, sss, vP);
    col += flash(alb, M, vP);
    if (L == 10) col += vec3(1.5, .92, .42) * b.a * .75;
    if (L == 3) col += vec3(4., 1.0, .12) * b.a * 1.3 * smoothstep(.42, .66, fbm3(vL * 34. + 5., 4));
${carved ? '' : '    if (wet > 0.) col += (vec3(.10, .24, .28) + foam * .35) * (.35 + .65 * sh);\n'}    col += (vC.rgb + .03) * glow * glow * 2.3 * (.8 + .3 * fbm3(vL * 130. - vec3(0., 0., uTime * .9), 2));
    gl_FragColor = vec4(aerial(col * mix(1., .42, vDim), vP), 1.);
  }`;
export const LINEAR = 'vec4 lin(vec4 c) { return vec4(pow(c.rgb, vec3(2.2)), c.a); }';

type Bytes = Record<string, { a: Float32Array | Int8Array | Uint8Array; n: number }>;
function packed(k: Kit): Bytes {
  const bytes = (a: number[], scale: number) => new Uint8Array(a.map((v) => Math.round(v * scale)));
  return { position: { a: new Float32Array(k.pos), n: 3 }, normal: { a: new Int8Array(k.nor.map((v) => Math.round(v * 127))), n: 3 }, aColor: { a: bytes(k.col, 255), n: 4 }, aUv: { a: new Float32Array(k.uv), n: 2 }, aMat: { a: bytes(k.mat, 1), n: 1 }, aMove: { a: new Int8Array(k.move), n: 4 }, aGeo: { a: new Float32Array(k.geo), n: 2 }, aH: { a: bytes(k.h, 255), n: 1 }, aId: { a: bytes(k.id, 1), n: 1 } };
}
function toGeometry(d: Record<string, Bytes[string]['a']>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), set = (name: string, n: number, norm = false) => g.setAttribute(name, new THREE.BufferAttribute(d[name], n, norm));
  set('position', 3); set('normal', 3, true); set('aColor', 4, true); set('aUv', 2); set('aMat', 1); set('aMove', 4); set('aGeo', 2); set('aH', 1, true); set('aId', 1); return g;
}
/** Longest pennant, in globe radii: the colour alpha of a flag holds its length as a share of this. */
const FLAG = 0.05;
/** Clear ground the characters need: centre in degrees, radius in radians. */
export interface Clearing { n: number; lon: number; lat: number; r: number }
/** One zone (or one stretch of the wall) as plain arrays, with the placements it adds. `mesh` is null when it has no triangles. */
export interface SceneryPart { n: number; mesh: { data: Bytes; idx: Uint32Array } | null; models: Placement[] }
/**
 * Builds the scenery as data only, zone by zone in drawing order, so a worker can hand each zone over as soon as it is ready.
 * @author Pablo Contreras
 * @date 2026/12/30
 */
export function* buildScenery(field: Field, density = 1, clear: Clearing[] = []): Generator<SceneryPart> {
  const k = new Kit(field, density === 1), D = 180 / Math.PI;
  let known = 0;
  /** Takes the triangles and placements made since the last call, then empties the Kit: vertex indices restart at zero, while parts and models keep counting. */
  const flush = (n: number): SceneryPart => {
    const c = [...cut(packed(k), k.index, () => 0).values()][0], models = k.models.slice(known); known = k.models.length; k.reset();
    return { n, mesh: c ? { data: c.data as Bytes, idx: c.idx } : null, models };
  };
  for (const [key, g] of Object.entries(geo.domains)) {
    const n = +key, s = Math.min(0.12, Math.max(0.038, g.inner * 0.47));
    if (n === 41) continue;
    k.begin(n, g.lon, g.lat, s); k.clear = clear.find((c) => c.n === n) ?? null; RECIPES[n]?.(k); k.clear = null;
    const cover = COVER[n], count = Math.round(Math.min(170, Math.max(16, (g.area / 80678) * 420)) * density); let placed = 0; const spots: number[][] = [];
    for (let i = 0; cover && i < count * 8 && placed < count; i++) {
      k.begin(n, g.lon, g.lat, 0.03, i + 1); k.rnd(); k.rnd();
      const a = k.rnd() * Math.PI * 2, r = g.radius * 1.15 * Math.sqrt(k.rnd()), lat = g.lat + Math.sin(a) * r * D, lon = g.lon + (Math.cos(a) * r * D) / Math.max(0.2, Math.cos(lat / D));
      if (Math.abs(lat) > 86 || r < s * 1.75 || field.at(lon, lat) !== n || field.edge(lon, lat) < 0.021) continue;
      if (clear.some((c) => Math.hypot((lon - c.lon) * Math.cos(lat / D), lat - c.lat) / D < c.r)) continue;
      if (n === 17) { if (spots.some(([x, y]) => Math.hypot((lon - x) * Math.cos(lat / D), lat - y) / D < 0.034)) continue; spots.push([lon, lat]); }
      k.lon = lon; k.lat = lat; k.s = k.range(0.022, 0.034); cover[Math.floor(k.rnd() * cover.length)](k, i); placed++;
    }
    yield flush(n);
  }
  for (let lon = -178, i = 0; lon < 180; lon += 4, i++) {
    k.begin(41, lon, wallLatitude(lon), 0.05, i); const st = { mat: MAT.masonry }, sand = i % 3 ? '#d9b07a' : '#c99a62';
    k.add('box', 0, 0, 0, 1.44, 0.46, 0.5, sand, st); k.add('box', 0, 0, 0.48, 1.46, 0.54, 0.08, '#e6c48e', st);
    for (let j = 0; j < 6; j++) for (const y of [-0.23, 0.23]) k.add('box', -0.6 + j * 0.24, y, 0.56, 0.13, 0.07, 0.1, '#e0ba82', st);
    if (i % 2 || lon === clear.find((c) => c.n === 41)?.lon) continue;
    k.add('cyl', 0, 0, 0, 0.72, 0.72, 0.86, '#cfa468', st); k.add('cyl', 0, 0, 0.84, 0.84, 0.84, 0.12, '#e6c48e', st); for (let j = 0; j < 10; j++) { const a = j * 0.6283; k.add('box', Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.95, 0.09, 0.14, 0.11, '#e0ba82', { ...st, rz: a }); }
    const g = { mat: MAT.metal }, brass = '#e0b04a', steel = '#8d8a80', dark = '#4c4a48', level = { ...g, rx: Math.PI / 2 }; k.add('cyl', 0, 0, 0.95, 0.6, 0.6, 0.07, '#6a655c', g); k.add('ring', 0, 0, 1.0, 0.6, 0.6, 0.5, brass, g);
    // The gun looks out over the southern plagues: the carriage turns, and the barrels (mover x = 1) also rise and dip.
    k.moving('scan', (i * 7) % 16, () => [0, 0, 0], () => { k.add('cyl', 0, 0, 1.01, 0.48, 0.48, 0.1, dark, g); for (const x of [-0.23, 0.23]) { k.add('box', x, 0.02, 1.06, 0.06, 0.34, 0.34, steel, g); k.add('cyl', x + Math.sign(x) * 0.02, 0, 1.3, 0.14, 0.14, 0.05, brass, { ...g, ry: Math.PI / 2 * Math.sign(x) }); } });
    k.moving('scan', (i * 7) % 16, () => [REACH / k.s, 0, 0], () => {
      k.add('box', 0, 0.06, 1.16, 0.38, 0.42, 0.28, '#a39d8c', g); k.add('dome', 0, 0.1, 1.42, 0.34, 0.34, 0.13, steel, g); k.add('box', 0, 0.3, 1.2, 0.26, 0.12, 0.2, dark, g);
      for (const x of [-0.1, 0.1]) { k.add('cyl', x, -0.1, 1.3, 0.15, 0.15, 0.26, steel, level); k.add('cyl', x, -0.34, 1.3, 0.105, 0.105, 0.62, '#77746c', level); for (const y of [0.42, 0.62]) k.add('cyl', x, -y, 1.3, 0.135, 0.135, 0.04, brass, level); k.add('cyl', x, -0.94, 1.3, 0.16, 0.16, 0.12, brass, level); k.add('cyl', x, -1.055, 1.3, 0.09, 0.09, 0.012, '#ff7a2a', { mat: MAT.metal, glow: 0.8 }); }
      k.add('cyl', 0, -0.1, 1.47, 0.11, 0.11, 0.1, dark, level); k.add('blob', 0, -0.2, 1.42, 0.09, 0.05, 0.09, '#ff3a22', { glow: 1 });
    });
  }
  const all = packed(k), lon = all.aGeo.a, wall = [...cut(all, k.index, (v) => 100 + Math.floor(((lon[v * 2] + Math.PI) / (2 * Math.PI)) * 11.999)).values()];
  for (const { data, idx } of wall) yield { n: 41, mesh: { data, idx }, models: [] };
}

/** Materials and meshes of the scenery: its parts arrive one by one and are added with `Tiles.add`. `born` holds how far each zone has grown since it arrived, 0 to 1. */
export function createScenery(shared: Shared, born: Float32Array): Tiles {
  const vertexShader = /* glsl */ `
    ${PLACE} attribute vec4 aColor; attribute vec2 aGeo, aUv; attribute float aH, aId, aMat; attribute vec4 aMove; uniform float uTime, uBorn[${STATE_W}]; ${VARY} ${LINEAR}
    float rand(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
    void main() {
      vec4 s = stateOf(aId, 0.);
      float t = clamp((s.y - .5) / .5, 0., 1.) * uBorn[int(aId + .5)], grow = t * (1. + sin(t * PI) * .22);
      mat3 F; vec3 p = place(aGeo, 1. + (mix(.25 + (aH - .25) * .22, aH, s.y) - .25) * ${REL} + s.x, F);
      vec3 q = position, m = normal; vec4 c = aColor; float far = floor(aMat / 16.);
      if (far > .5) { // a wave runs from the pole to the tip; at uTime = 0 the flag keeps its modelled fold
        float x = far / 9., L = c.a * ${FLAG.toFixed(3)}, w = uTime * 5.5 + aGeo.x * 40. + position.x * 90., a = x * 7.5, gust = .75 + .25 * sin(uTime * .9 + aGeo.y * 30.), k = .17 * sqrt(x) * gust * min(1., uTime);
        vec3 along = vec3(.9553, -.2955, 0.), side = vec3(.2955, .9553, 0.); q += L * (side * k * (sin(a - w) - sin(a) * .6) + vec3(0., 0., .07 * x * sin(uTime * 2.3 + aGeo.x * 40. - x * 3.) * min(1., uTime)));
        m = normalize(m - along * k * 7.5 * (cos(a - w) - cos(a) * .6) * dot(m, side)); c.a = 0.;
      }
      if (aMove.w < -32.5) { // gun on watch: turns to a new bearing, holds it, and turns again
        float ph = -aMove.w - 33., T = uTime / (2.6 + .13 * ph) + ph * .37, n = floor(T), go = smoothstep(0., .42, T - n), live = min(1., uTime * .5);
        float yaw = mix(rand(n + ph * 17.) - .5, rand(n + 1. + ph * 17.) - .5, go) * 1.9 * live, tip = (mix(rand(n * 1.7 + ph), rand((n + 1.) * 1.7 + ph), go) * .34 - .24) * live * step(1., aMove.x);
        vec2 e = vec2(cos(tip), sin(tip)); vec3 o = vec3(0., 0., 0.0635); mat2 P = mat2(e.x, -e.y, e.y, e.x), R = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)); q -= o; q.yz = P * q.yz; m.yz = P * m.yz; q += o; q.xy = R * q.xy; m.xy = R * m.xy;
      }
      else if (aMove.w < -16.5) { // orb: turns on a leaning axis and hovers; aMove is the offset from its centre
        float T = uTime, live = min(1., T), r = T * .7; vec3 D = aMove.xyz / 127. * ${REACH.toFixed(3)}, ax = normalize(vec3(.28 * sin(T * .3), -.3, 1.));
        vec3 t = D * cos(r) + cross(ax, D) * sin(r) + ax * dot(ax, D) * (1. - cos(r)); m = m * cos(r) + cross(ax, m) * sin(r) + ax * dot(ax, m) * (1. - cos(r));
        q += t * (1. + .035 * sin(T * 1.9) * live) - D; q.z += .0016 * sin(T * 1.1) * live; c.rgb *= 1. + .12 * sin(T * 1.9) * live;
      }
      else if (aMove.w < -.5) { // cloud: every puff swells and drifts while the whole bank turns under the fortress
        float ph = -aMove.w - 1., T = uTime, live = min(1., T), r = T * .07 + .12 * sin(T * .23 + ph) * live; vec3 D = aMove.xyz / 127. * ${REACH.toFixed(3)};
        q += D * (.6 * sin(T * .8 + ph * 1.7) + .4 * sin(T * 1.3 + ph + dot(D, vec3(900., 700., 1100.)))) * live; q.z += .0022 * sin(T * .6 + ph * 2.3) * live;
        mat2 R = mat2(cos(r), sin(r), -sin(r), cos(r)); q.xy = R * q.xy; m.xy = R * m.xy;
      }
      if (aMove.w > .5) {
        int K = int(aMove.w / 16. + .001); float ph = aMove.w - float(K) * 16., T = uTime; vec3 D = aMove.xyz / 127. * ${REACH.toFixed(3)};
        if (K == 1) q += D * (.62 * sin(T * 1.5 + ph) + .3 * sin(T * 4.1 + ph * 2. - length(aMove.xyz) * .045) + .12 * sin(T * 7.3 - length(aMove.xyz) * .09)) * min(1., T);
        else if (K == 2) { // drifts up and down, swings about the anchor and tips a little
          float r = .22 * sin(T * .31), tip = .035 * sin(T * .7 + 1.) * min(1., T); mat2 R = mat2(cos(r), sin(r), -sin(r), cos(r)); q.xy = R * q.xy; m.xy = R * m.xy; q.z += D.z * sin(T * .95 + ph * .8) * min(1., T) + q.x * tip;
        } else if (K == 3 && T > 0.) { float f = fract(T * .6 + ph / 16.), on = smoothstep(0., .07, f) * (1. - smoothstep(.38, .55, f)); c.a *= mix(.12, 1., on); c.rgb *= mix(.42, 1., on); }
        else if (K == 4 && T > 0.) { // worn bulb: five samples a second at most, so it never flashes more than three times
          float bad = step(.45, rand(floor(T / 1.3) + ph)), off = bad * step(.55, rand(floor(T * 5.) + ph * 3.)); float on = mix(.86 + .14 * sin(T * 7. + ph), .1, off); c.a *= on; c.rgb *= mix(.45, 1., on);
        } else if (K == 5) { float a = length(D.xy) > 1e-6 ? atan(D.y, D.x) : 0., gust = (.65 + .35 * sin(T * .7 + ph)) * min(1., T); q += vec3(D.xy * sin(T * 1.7 + a * 2. + ph), D.z * (sin(T * 2.3 + a * 3. + ph) - .25)) * gust; }
        else if (K == 6) c.a = ph > .5 ? -1. : -.5;
        else if (K == 7) { float u = fract(T * 1.05 + ph / 16. + D.x * 90.); q += vec3(D.xy * u, D.z * (.95 * u - 1.95 * u * u)); }
      }
      vP = p + F * (q * grow); vN = F * m; vC = lin(c); vDim = s.w; vL = position; vUv2 = aUv; vMat = aMat - far * 16.;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`;
  const uniforms = { ...shared, uBorn: { value: born } }, look = (fragmentShader: string) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader }), tiles = new Tiles(toGeometry, look(solidFrag()), look('void main() { gl_FragColor = vec4(1.); }'), REACH, REL, true);
  tiles.group.name = 'monuments';
  return tiles;
}

/** Knowhere, 1 unit = half a head. Its geometry arrives from the carving workers; x right, y back, z up. */
export const MOON_SCALE = 2;
export function createMoon(shared: Shared): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, uGrain: { value: FREQ }, uPart: { value: Array.from({ length: PARTS }, () => new THREE.Matrix4()) } }, vertexShader: /* glsl */ `
    attribute vec4 aColor, aPar, aRig; uniform float uTime, uGrain[16]; uniform mat4 uPart[${PARTS}]; ${VARY} varying vec3 vB; varying mat3 vM; varying float vAo; ${LINEAR}
    void main() {
      mat4 M = modelMatrix * uPart[int(aRig.x + .5)]; vec3 q = position * ${MOON_SCALE.toFixed(1)}; vP = (M * vec4(position, 1.)).xyz;
      vM = mat3(normalize(M[0].xyz), normalize(M[1].xyz), normalize(M[2].xyz)); vN = vM * normal; vec4 c = lin(aColor); c.a *= 1. - aPar.z / 255. * .22 * (.5 + .5 * sin(uTime * 2.4 + position.x * 9.));
      vC = c; vMat = floor(aPar.y + .5); vAo = aPar.x / 255.; vDim = 0.; vL = position * .12 + .3; vB = q * uGrain[int(vMat)]; vUv2 = vB.xy;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`, fragmentShader: solidFrag(true) }));
  mesh.frustumCulled = false; mesh.visible = false; return mesh;
}
