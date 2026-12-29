/**
 * Sculpting kit for the cast: signed distance fields polygonised with surface nets, plus lofts and sheets for thin
 * things. Plain arithmetic with no three.js, so it runs inside a worker.
 */
export type V3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;
/** How a surface answers to light; the numbers are read by the cast shader. */
export const SKIN = 0, SUIT = 1, CLOTH = 2, LEATHER = 3, STEEL = 4, HAIR = 5, FUR = 6, STONE = 7, GEM = 8, EYE = 9, GLOW = 10, BONE = 11, FX = 12, GLASS = 13, CRAG = 14;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** One lump of clay: an ellipsoid, or a tapered capsule when it has a second end. `cut` carves instead of adding. */
export interface Clay { a: V3; b?: V3; r: V3; k: number; bone: number; cut?: boolean }
export const ball = (a: V3, r: V3 | number, k: number, bone = 0, cut = false): Clay => ({ a, r: typeof r === 'number' ? [r, r, r] : r, k, bone, cut });
export const bar = (a: V3, b: V3, r0: number, r1: number, k: number, bone = 0, cut = false): Clay => ({ a, b, r: [r0, r1, 0], k, bone, cut });
export function clay(c: Clay, x: number, y: number, z: number): number {
  const { a, b, r } = c, px = x - a[0], py = y - a[1], pz = z - a[2];
  if (b) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r[0] - (r[1] - r[0]) * h;
  }
  if (r[0] === r[1] && r[1] === r[2]) return Math.hypot(px, py, pz) - r[0];
  const ex = px / r[0], ey = py / r[1], ez = pz / r[2], k0 = Math.sqrt(ex * ex + ey * ey + ez * ez), k1 = Math.hypot(ex / r[0], ey / r[1], ez / r[2]);
  return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
}
export function lump(parts: Clay[], x: number, y: number, z: number): number {
  let d = 1e3; for (const c of parts) { const q = clay(c, x, y, z); d = c.cut ? smax(d, -q, c.k) : d > 100 ? q : smin(d, q, c.k); } return d;
}

export type Bind = (x: number, y: number, z: number, out: number[]) => void;
/** Rigid part: a single bone. */
export const rigid = (bone: number): Bind => (_x, _y, _z, o) => { o[0] = bone; o[1] = o[2] = 0; o[3] = 1; o[4] = o[5] = 0; };
export interface Finish { mat: number; color: string | ((x: number, y: number, z: number) => V3); glow?: number; bind: Bind; sway?: (x: number, y: number, z: number) => number; hide?: (x: number, y: number, z: number) => boolean; thin?: boolean }
export const rgb = (c: string): V3 => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as V3;
export const blend = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface Baked { pos: Float32Array; nor: Int8Array; col: Uint8Array; par: Uint8Array; bone: Uint8Array; wei: Uint8Array; idx: Uint32Array }

export class Sculpt {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private par: number[] = []; private bone: number[] = []; private wei: number[] = []; private idx: number[] = [];
  /** Solid that darkens nearby creases; set before adding parts. */
  occluder: Sdf | null = null;
  row = 0;
  /** Places lofts and sheets; used for props held by a hand that was sculpted away from the body. */
  move: ((p: V3, dir: boolean) => V3) | null = null;
  private w = [0, 0, 0, 1, 0, 0];

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, f: Finish, thin: number, base: V3 | null): number {
    if (this.move) { [x, y, z] = this.move([x, y, z], false); [nx, ny, nz] = this.move([nx, ny, nz], true); }
    let ao = 1; const o = this.occluder;
    if (o && f.mat < GLOW) { let s = 0; for (const [t, k] of [[0.012, 0.3], [0.03, 0.4], [0.07, 0.45]]) s += (Math.max(0, t - Math.max(0, o(x + nx * t, y + ny * t, z + nz * t))) / t) * k; ao = clamp(1 - s, 0.12, 1); }
    const c = base ?? (f.color as Exclude<Finish['color'], string>)(x, y, z), w = this.w; f.bind(x, y, z, w);
    this.pos.push(x, y, z); this.nor.push(nx * 127, ny * 127, nz * 127, 0); this.col.push(c[0] * 255, c[1] * 255, c[2] * 255, (f.glow ?? 0) * 255);
    this.par.push(ao * 255, thin * 255, clamp(f.sway?.(x, y, z) ?? 0) * 255, f.mat); this.bone.push(w[0], w[1], w[2], this.row); this.wei.push(w[3] * 255, w[4] * 255, w[5] * 255, 0);
    return this.pos.length / 3 - 1;
  }

  /** Surface nets over a sparse grid: whole blocks far from the surface are skipped after one sample. */
  solid(f: Sdf, lo: V3, hi: V3, h: number, o: Finish) {
    const B = 4, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h / B) * B) as V3, [nx, ny, nz] = n, sx = nx + 1, sy = ny + 1, g = new Float32Array(sx * sy * (nz + 1)).fill(NaN), ids = new Int32Array(sx * sy * (nz + 1)).fill(-1);
    const at = (i: number, j: number, k: number) => { const q = i + sx * (j + sy * k); let v = g[q]; if (v !== v) { v = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); g[q] = v; } return v; };
    const base = typeof o.color === 'string' ? rgb(o.color) : null, reach = B * h * 0.87 * 1.45 + h, live: number[] = [], e = h * 0.4, hidden = new Set<number>();
    for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) {
      if (Math.abs(f(lo[0] + (a + B / 2) * h, lo[1] + (b + B / 2) * h, lo[2] + (c + B / 2) * h)) > reach) continue;
      for (let k = c; k < c + B; k++) for (let j = b; j < b + B; j++) for (let i = a; i < a + B; i++) {
        let s = 0, x = 0, y = 0, z = 0, m = 0; const v = [at(i, j, k), at(i + 1, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i, j, k + 1), at(i + 1, j, k + 1), at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1)];
        for (let q = 0; q < 8; q++) if (v[q] < 0) s |= 1 << q;
        if (!s || s === 255) continue;
        for (let q = 0; q < 8; q++) for (const d of [1, 2, 4]) { if (q & d) continue; const p = q | d; if (v[q] < 0 === v[p] < 0) continue; const t = v[q] / (v[q] - v[p]); x += (q & 1) + (d === 1 ? t : 0); y += ((q >> 1) & 1) + (d === 2 ? t : 0); z += (q >> 2) + (d === 4 ? t : 0); m++; }
        x = lo[0] + (i + x / m) * h; y = lo[1] + (j + y / m) * h; z = lo[2] + (k + z / m) * h;
        let gx = 0, gy = 0, gz = 0, d = 0;
        for (let pass = 0; pass < 2; pass++) {
          const a1 = f(x + e, y - e, z - e), a2 = f(x - e, y - e, z + e), a3 = f(x - e, y + e, z - e), a4 = f(x + e, y + e, z + e); gx = a1 - a2 - a3 + a4; gy = -a1 - a2 + a3 + a4; gz = -a1 + a2 - a3 + a4;
          const L = Math.hypot(gx, gy, gz) || 1; gx /= L; gy /= L; gz /= L; if (pass) break;
          d = clamp((a1 + a2 + a3 + a4) / 4, -h * 0.5, h * 0.5); x -= gx * d; y -= gy * d; z -= gz * d;
        }
        const thin = o.thin ? 1 - clamp(-f(x - gx * 0.022, y - gy * 0.022, z - gz * 0.022) / 0.02) : 0, id = this.vertex(x, y, z, gx, gy, gz, o, thin, base);
        ids[i + sx * (j + sy * k)] = id; if (o.hide?.(x, y, z)) hidden.add(id); live.push(i, j, k);
      }
    }
    const quad = (inside: boolean, a: number, b: number, c: number, d: number) => { if (a < 0 || b < 0 || c < 0 || d < 0 || (hidden.has(a) && hidden.has(b) && hidden.has(c) && hidden.has(d))) return; if (inside) this.idx.push(a, b, c, a, c, d); else this.idx.push(a, c, b, a, d, c); };
    for (let q = 0; q < live.length; q += 3) {
      const i = live[q], j = live[q + 1], k = live[q + 2], id = (a: number, b: number, c: number) => ids[a + sx * (b + sy * c)], v = at(i, j, k) < 0;
      if (j && k && v !== at(i + 1, j, k) < 0) quad(v, id(i, j, k), id(i, j - 1, k), id(i, j - 1, k - 1), id(i, j, k - 1));
      if (i && k && v !== at(i, j + 1, k) < 0) quad(!v, id(i, j, k), id(i - 1, j, k), id(i - 1, j, k - 1), id(i, j, k - 1));
      if (i && j && v !== at(i, j, k + 1) < 0) quad(v, id(i, j, k), id(i - 1, j, k), id(i - 1, j - 1, k), id(i, j - 1, k));
    }
  }

  /** Parametric surface with normals from its own slopes: capes, coats, brims, lofts. */
  sheet(nu: number, nv: number, fn: (u: number, v: number) => V3, o: Finish & { swayUv?: (u: number, v: number) => number; bindUv?: (u: number, v: number) => Bind }) {
    const base = typeof o.color === 'string' ? rgb(o.color) : null, first = this.pos.length / 3, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v), u0 = fn(u - e, v), u1 = fn(u + e, v), vv = clamp(v, 0.004, 0.996), v0 = fn(u, vv - e), v1 = fn(u, vv + e);
      const s = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]], t = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]]; if (Math.hypot(s[0], s[1], s[2]) < 1e-7) { const a = fn(u - e, vv), b = fn(u + e, vv); for (let q = 0; q < 3; q++) s[q] = b[q] - a[q]; }
      let x = s[1] * t[2] - s[2] * t[1], y = s[2] * t[0] - s[0] * t[2], z = s[0] * t[1] - s[1] * t[0]; const L = Math.hypot(x, y, z) || 1; x /= L; y /= L; z /= L;
      const f: Finish = o.swayUv || o.bindUv ? { ...o, sway: o.swayUv ? () => o.swayUv!(u, v) : o.sway, bind: o.bindUv ? o.bindUv(u, v) : o.bind } : o; this.vertex(p[0], p[1], p[2], x, y, z, f, 0, base);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, b = a + nu + 1; this.idx.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  /** Skin over a spine of stations [centre, half width, half depth]; `square` turns the round section into a box. */
  loft(path: [V3, number, number][], o: Finish & { swayUv?: (u: number, v: number) => number }, side: V3 = [1, 0, 0], seg = 12, square = 1, steps = 1) {
    const N = path.length - 1, cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const L = Math.hypot(...a) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };
    const frames = path.map((_, i) => { const a = path[Math.max(0, i - 1)][0], b = path[Math.min(N, i + 1)][0]; let t: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; if (Math.hypot(...t) < 1e-6) t = [0, 0, 1]; const y = unit(cross(unit(t), side)); return [unit(cross(y, unit(t))), y] as const; });
    this.sheet(seg, N * steps, (u, v) => {
      const q = clamp(v) * N, i = Math.min(N - 1, Math.floor(q)), t = q - i, a = path[i], b = path[i + 1], A = u * Math.PI * 2, c = Math.cos(A), s = Math.sin(A), k = square === 1 ? 1 : (Math.abs(c) ** (2 * square) + Math.abs(s) ** (2 * square)) ** (-1 / (2 * square));
      const w = (a[1] + (b[1] - a[1]) * t) * c * k, d = (a[2] + (b[2] - a[2]) * t) * s * k, F = frames[i], G = frames[i + 1];
      return [0, 1, 2].map((m) => a[0][m] + (b[0][m] - a[0][m]) * t + (F[0][m] + (G[0][m] - F[0][m]) * t) * w + (F[1][m] + (G[1][m] - F[1][m]) * t) * d) as V3;
    }, o);
  }
  /** Straight rod or box between two points, with closed ends. */
  rod(a: V3, b: V3, w: number, d: number, o: Finish, side: V3 = [1, 0, 0], square = 1, taper = 1) { this.loft([[a, 0, 0], [a, w, d], [b, w * taper, d * taper], [b, 0, 0]], o, side, square > 1 ? 16 : 12, square); }
  orb(c: V3, r: V3, o: Finish, seg = 14) { this.sheet(seg, Math.max(6, seg >> 1), (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI, s = Math.sin(b); return [c[0] + Math.cos(a) * s * r[0], c[1] + Math.sin(a) * s * r[1], c[2] - Math.cos(b) * r[2]]; }, o); }

  bake(): Baked {
    const use = new Int32Array(this.pos.length / 3).fill(-1), idx = new Uint32Array(this.idx.length); let n = 0; // hidden vertices are dropped here
    this.idx.forEach((v, i) => { if (use[v] < 0) use[v] = n++; idx[i] = use[v]; });
    const out: Baked = { pos: new Float32Array(n * 3), nor: new Int8Array(n * 4), col: new Uint8Array(n * 4), par: new Uint8Array(n * 4), bone: new Uint8Array(n * 4), wei: new Uint8Array(n * 4), idx };
    use.forEach((q, v) => { if (q < 0) return; for (let i = 0; i < 3; i++) out.pos[q * 3 + i] = this.pos[v * 3 + i]; for (let i = 0; i < 4; i++) { out.nor[q * 4 + i] = Math.round(this.nor[v * 4 + i]); out.col[q * 4 + i] = Math.round(this.col[v * 4 + i]); out.par[q * 4 + i] = Math.round(this.par[v * 4 + i]); out.bone[q * 4 + i] = this.bone[v * 4 + i]; out.wei[q * 4 + i] = Math.round(this.wei[v * 4 + i]); } });
    return out;
  }
}
