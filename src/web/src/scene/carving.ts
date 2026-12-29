import { ball, bar, blend, clamp, clay, rgb, Sculpt, smax, smin, smooth, type Sdf, type V3 } from './sculpt';

/**
 * Carving kit for the landmarks: distance fields that know their own bounds, joined into pieces of one material each.
 * No three.js, so it runs inside a worker. Models look towards -y, stand on z = 0 and are about one unit tall.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export type Form = Sdf & { lo: V3; hi: V3 };
export type Paint = (x: number, y: number, z: number) => number[];
/** `rig` blends two moving parts: first, second, share of the second. Part 0 stands still. */
export interface Look { mat: number; color: string | Paint; glow?: number; pulse?: number; rig?: number | ((x: number, y: number, z: number) => [number, number, number]) }
export interface Piece { mat: number; pulse: number; pos: Float32Array; nor: Int8Array; col: Uint8Array; ao: Uint8Array; rig: Uint8Array | null; idx: Uint32Array }

const form = (f: Sdf, lo: V3, hi: V3): Form => Object.assign((x: number, y: number, z: number) => f(x, y, z), { lo, hi });
const grow = (a: V3, r: V3 | number, s: number) => a.map((v, i) => v + s * (typeof r === 'number' ? r : r[i])) as V3;
const least = (...a: V3[]) => [0, 1, 2].map((i) => Math.min(...a.map((v) => v[i]))) as V3, most = (...a: V3[]) => [0, 1, 2].map((i) => Math.max(...a.map((v) => v[i]))) as V3;

export const ell = (c: V3, r: V3 | number): Form => { const q = ball(c, r, 0); return form((x, y, z) => clay(q, x, y, z), grow(c, r, -1), grow(c, r, 1)); };
export const limb = (a: V3, b: V3, r0: number, r1 = r0): Form => { const q = bar(a, b, r0, r1, 0), r = Math.max(r0, r1); return form((x, y, z) => clay(q, x, y, z), grow(least(a, b), r, -1), grow(most(a, b), r, 1)); };
/** Tube through points of [x, y, z, radius]. */
export const tube = (p: number[][], k = 0.02): Form => join(k, ...p.slice(1).map((b, i) => limb(p[i].slice(0, 3) as V3, b.slice(0, 3) as V3, p[i][3], b[3])));
/** Box by half sizes, with rounded edges; `taper` shrinks x and y at the top. */
export const box = (c: V3, h: V3, r = 0.01, taper = 0): Form => {
  const f: Sdf = (x, y, z) => { const t = 1 - taper * clamp((z - c[2] + h[2]) / (2 * h[2])), a = Math.abs(x - c[0]) - h[0] * t + r, b = Math.abs(y - c[1]) - h[1] * t + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };
  const w = taper < 0 ? 1 - taper : 1; return form(f, grow(c, [h[0] * w, h[1] * w, h[2]], -1), grow(c, [h[0] * w, h[1] * w, h[2]], 1));
};
/** Cone or cylinder with flat ends. */
export const drum = (a: V3, b: V3, r0: number, r1 = r0, r = 0.006): Form => {
  const d = [0, 1, 2].map((i) => b[i] - a[i]), L = Math.hypot(...d), u = d.map((v) => v / L), R = Math.max(r0, r1);
  return form((x, y, z) => { const p = [x - a[0], y - a[1], z - a[2]], t = p[0] * u[0] + p[1] * u[1] + p[2] * u[2], q = Math.sqrt(Math.max(0, p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - t * t)), s = (r0 - r1) / L, e = (q - r0 - (r1 - r0) * clamp(t / L)) / Math.sqrt(1 + s * s) + r, g = Math.abs(t - L / 2) - L / 2 + r; return Math.hypot(Math.max(e, 0), Math.max(g, 0)) + Math.min(Math.max(e, g), 0) - r; }, grow(least(a, b), R, -1), grow(most(a, b), R, 1));
};
/** Ring about an axis (0 x, 1 y, 2 z). */
export const hoop = (c: V3, R: number, r: number, axis = 2): Form => form((x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], t = p[axis], q = Math.hypot(p[(axis + 1) % 3], p[(axis + 2) % 3]) - R; return Math.hypot(q, t) - r; }, c.map((v, i) => v - (i === axis ? r : R + r)) as V3, c.map((v, i) => v + (i === axis ? r : R + r)) as V3);
/** Distance to the bounds of a form: a cheap way to skip the ones that cannot matter. */
const apart = (f: Form, x: number, y: number, z: number) => Math.hypot(Math.max(f.lo[0] - x, x - f.hi[0], 0), Math.max(f.lo[1] - y, y - f.hi[1], 0), Math.max(f.lo[2] - z, z - f.hi[2], 0));
export const join = (k: number, ...f: Form[]): Form => form((x, y, z) => { let d = 1e3; for (const g of f) { if (apart(g, x, y, z) * 0.7 > d + k) continue; const e = g(x, y, z); d = k && d < 1e3 ? smin(d, e, k) : Math.min(d, e); } return d; }, least(...f.map((q) => q.lo)), most(...f.map((q) => q.hi)));
export const carve = (k: number, a: Form, ...cuts: Form[]): Form => form((x, y, z) => { let d = a(x, y, z); for (const c of cuts) d = k ? smax(d, -c(x, y, z), k) : Math.max(d, -c(x, y, z)); return d; }, a.lo, a.hi);
export const meet = (k: number, a: Form, b: Sdf, lo = a.lo, hi = a.hi): Form => form((x, y, z) => (k ? smax(a(x, y, z), b(x, y, z), k) : Math.max(a(x, y, z), b(x, y, z))), lo, hi);
/** Adds a shallow relief; positive values cut in. */
export const relief = (a: Form, g: Sdf, room = 0): Form => form((x, y, z) => { const d = a(x, y, z); return Math.abs(d) > 0.12 ? d : d + g(x, y, z); }, grow(a.lo, room, -1), grow(a.hi, room, 1));
export const mirror = (a: Form): Form => { const w = Math.max(a.hi[0], -a.lo[0]); return form((x, y, z) => a(Math.abs(x), y, z), [-w, a.lo[1], a.lo[2]], [w, a.hi[1], a.hi[2]]); };
/** Turns a form about the origin (x, then y, then z) and moves it to c. */
export function at(a: Form, c: V3, r: V3 = [0, 0, 0]): Form {
  const [A, B, C, D, E, F] = r.flatMap((v) => [Math.cos(v), Math.sin(v)]), m = [[C * E, B * D * E - A * F, A * D * E + B * F], [C * F, B * D * F + A * E, A * D * F - B * E], [-D, B * C, A * C]];
  const to = (p: V3) => m.map((q, i) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + c[i]) as V3, all = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => to([i & 1 ? a.hi[0] : a.lo[0], i & 2 ? a.hi[1] : a.lo[1], i & 4 ? a.hi[2] : a.lo[2]]));
  return form((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; return a(m[0][0] * x + m[1][0] * y + m[2][0] * z, m[0][1] * x + m[1][1] * y + m[2][1] * z, m[0][2] * x + m[1][2] * y + m[2][2] * z); }, least(...all), most(...all));
}
/** Bends space before measuring, for twisted buildings; `room` widens the bounds. */
export const warp = (a: Form, w: (x: number, y: number, z: number) => V3, room: number): Form => form((x, y, z) => { const q = w(x, y, z); return a(q[0], q[1], q[2]) * 0.8; }, grow(a.lo, [room, room, 0.01], -1), grow(a.hi, [room, room, 0.01], 1));
/** Narrow line where v crosses a multiple of `gap`: 1 on the line, 0 beyond `w`. */
export const seam = (v: number, gap: number, w = 0.006) => { const q = Math.abs(((v / gap) % 1 + 1.5) % 1 - 0.5) * gap; return 1 - smooth(w * 0.5, w * 1.5, q); };
export const mixed = (a: string, b: string, t: number) => blend(rgb(a), rgb(b), clamp(t));
export const dark = (c: string, k: number) => `#${rgb(c).map((v) => Math.round(clamp(v * k) * 255).toString(16).padStart(2, '0')).join('')}`;

export class Block {
  private parts: { f: Form; h: number; o: Look }[] = [];
  constructor(private coarse = 1) {}
  /** Adds a piece meshed with cells of h; the least h that keeps a feature is half its thickness. */
  add(f: Form, h: number, o: Look) { this.parts.push({ f, h, o }); return this; }
  bake(): Piece[] {
    const solid = this.parts.filter((p) => (p.o.glow ?? 0) < 0.6).map((p) => p.f);
    const near: Sdf = (x, y, z) => { let d = 9; for (const f of solid) { if (x < f.lo[0] - 0.08 || y < f.lo[1] - 0.08 || z < f.lo[2] - 0.08 || x > f.hi[0] + 0.08 || y > f.hi[1] + 0.08 || z > f.hi[2] + 0.08) continue; d = Math.min(d, f(x, y, z)); } return d; };
    return this.parts.map(({ f, h, o }) => {
      const kit = new Sculpt(), s = h * this.coarse, own = o.color; kit.occluder = near;
      kit.solid(f, grow(f.lo, s * 1.6, -1), grow(f.hi, s * 1.6, 1), s, { mat: 1, color: typeof own === 'string' ? own : (x, y, z) => own(x, y, z) as V3, glow: 1, bind: (_x, _y, _z, w) => { w[0] = w[1] = w[2] = 0; w[3] = 1; w[4] = w[5] = 0; } });
      const b = kit.bake(), n = b.pos.length / 3, ao = new Uint8Array(n), rig = o.rig === undefined ? null : new Uint8Array(n * 3);
      for (let i = 0; i < n; i++) {
        const p = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]] as V3; ao[i] = b.par[i * 4]; b.col[i * 4 + 3] = ((typeof own === 'string' ? undefined : own(...p)[3]) ?? o.glow ?? 0) * 255;
        if (rig) { const r = typeof o.rig === 'function' ? o.rig(...p) : [o.rig!, 0, 0]; rig[i * 3] = r[0]; rig[i * 3 + 1] = r[1]; rig[i * 3 + 2] = clamp(r[2]) * 255; }
      }
      return { mat: o.mat, pulse: o.pulse ?? 0, pos: b.pos, nor: b.nor, col: b.col, ao, rig, idx: b.idx };
    });
  }
}

/** One mesh ready for the map. par: occlusion, material, pulse; rig: first part, second part, share of the second. */
export interface Carved { pos: Float32Array; nor: Int8Array; col: Uint8Array; par: Uint8Array; rig: Uint8Array; idx: Uint32Array }
export function fuse(pieces: Piece[]): Carved {
  const n = pieces.reduce((s, p) => s + p.ao.length, 0), out: Carved = { pos: new Float32Array(n * 3), nor: new Int8Array(n * 4), col: new Uint8Array(n * 4), par: new Uint8Array(n * 4), rig: new Uint8Array(n * 4), idx: new Uint32Array(pieces.reduce((s, p) => s + p.idx.length, 0)) };
  let v = 0, t = 0; for (const p of pieces) {
    out.pos.set(p.pos, v * 3); out.nor.set(p.nor, v * 4); out.col.set(p.col, v * 4); p.idx.forEach((q, i) => (out.idx[t + i] = q + v)); t += p.idx.length;
    for (let i = 0; i < p.ao.length; i++, v++) { out.par.set([p.ao[i], p.mat, p.pulse * 255, 0], v * 4); if (p.rig) out.rig.set(p.rig.subarray(i * 3, i * 3 + 3), v * 4); }
  }
  return out;
}
