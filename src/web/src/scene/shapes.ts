import * as THREE from 'three';

/**
 * Procedural solids for the map objects. Footprint 1 x 1 centred on the origin, base at z = 0, height 1.
 * tint is occlusion and wear baked per vertex; alt is the share of a second colour (snow, lava, strata).
 * uv holds turn fraction and length along the shape, scaled to the material when the solid is placed.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export interface Solid { p: Float32Array; n: Float32Array; round: boolean; tint?: Float32Array; alt?: Float32Array; uv?: Float32Array; girth?: number; topo?: string; same?: Uint32Array }

const TOPO = new Map<string, Uint32Array>();
/** For each corner, the number of the distinct vertex it repeats. Solids that share topo share the answer. */
export function corners(s: Solid): Uint32Array {
  const known = s.same ?? (s.topo ? TOPO.get(s.topo) : undefined); if (known) return (s.same = known);
  const seen = new Map<string, number>(), out = new Uint32Array(s.p.length / 3);
  for (let i = 0; i < out.length; i++) { const j = i * 3, k = [s.p[j], s.p[j + 1], s.p[j + 2], s.n[j], s.n[j + 1], s.n[j + 2], s.tint?.[i] ?? 0, s.alt?.[i] ?? 0, s.uv?.[i * 2] ?? 0, s.uv?.[i * 2 + 1] ?? 0].map((v) => Math.round(v * 5000)).join(); let q = seen.get(k); if (q === undefined) seen.set(k, (q = seen.size)); out[i] = q; }
  if (s.topo) TOPO.set(s.topo, out); return (s.same = out);
}

const { sin, cos, abs, min, max, hypot, PI, sqrt, floor } = Math;
const step = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, y: number, z: number) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
function noise(x: number, y: number, z = 0) {
  const i = floor(x), j = floor(y), k = floor(z), e = (q: number) => q * q * (3 - 2 * q), u = e(x - i), v = e(y - j), w = e(z - k);
  const f = (c: number) => mix(mix(hash(i, j, c), hash(i + 1, j, c), u), mix(hash(i, j + 1, c), hash(i + 1, j + 1, c), u), v);
  return mix(f(k), f(k + 1), w);
}
const fbm = (x: number, y: number, z = 0, oct = 4) => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); x = x * 2.03 + 11.7; y = y * 2.03 + 5.1; z = z * 2.03 + 3.3; a *= 0.5; } return s; };
/** Ridged fractal noise, 0..1: sharp crests with eroded gullies between them. */
const ridged = (x: number, y: number, z = 0, oct = 4) => { let s = 0, a = 0.55; for (let i = 0; i < oct; i++) { const n = 1 - abs(noise(x, y, z) * 2 - 1); s += a * n * n; x = x * 2.1 + 7.3; y = y * 2.1 + 1.9; z = z * 2.1 + 4.1; a *= 0.5; } return s; };

/** Averages face normals over vertices that share a position. */
function smoothNormals(p: Float32Array) {
  const n = new Float32Array(p.length), sum = new Map<string, THREE.Vector3>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (i: number) => `${Math.round(p[i] * 2000)},${Math.round(p[i + 1] * 2000)},${Math.round(p[i + 2] * 2000)}`;
  for (let i = 0; i < p.length; i += 9) { a.fromArray(p, i); b.fromArray(p, i + 3).sub(a); c.fromArray(p, i + 6).sub(a); b.cross(c); for (let j = 0; j < 9; j += 3) { const k = key(i + j), v = sum.get(k); if (v) v.add(b); else sum.set(k, b.clone()); } }
  for (let i = 0; i < p.length; i += 3) a.copy(sum.get(key(i))!).normalize().toArray(n, i);
  return n;
}

/** Star-shaped body: a sphere whose radius and tint depend on the direction, fitted to the unit footprint. */
function hull(detail: number, shape: (d: THREE.Vector3) => [number, number]): Solid {
  const p = new THREE.IcosahedronGeometry(1, detail).attributes.position.array as Float32Array, tint = new Float32Array(p.length / 3), d = new THREE.Vector3(), lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let i = 0; i < p.length; i += 3) { d.fromArray(p, i).normalize(); const [r, t] = shape(d); d.multiplyScalar(r).toArray(p, i); tint[i / 3] = t; for (let j = 0; j < 3; j++) { lo[j] = min(lo[j], p[i + j]); hi[j] = max(hi[j], p[i + j]); } }
  for (let i = 0; i < p.length; i += 3) for (let j = 0; j < 3; j++) p[i + j] = (p[i + j] - lo[j]) / (hi[j] - lo[j]) - (j < 2 ? 0.5 : 0);
  for (let i = 0; i < tint.length; i++) tint[i] *= mix(0.62, 1.08, step(0, 0.75, p[i * 3 + 2]));
  return { p, n: smoothNormals(p), round: false, tint };
}
const scattered = (count: number, seed: number) => Array.from({ length: count }, (_, i) => { const z = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + hash(i, seed, 1) * 1.2, r = sqrt(1 - z * z); return new THREE.Vector3(cos(a) * r, sin(a) * r, z + (hash(i, seed, 2) - 0.5) * 0.4).normalize(); });

/** Tree crown or cloud: the union of a dozen puffs, dark in the folds between them. */
export function crown(seed: number, detail: number): Solid {
  const puffs = scattered(12, seed).map((v, i) => ({ c: v.multiplyScalar(0.27 + hash(i, seed, 3) * 0.08), r: 0.2 + hash(i, seed, 4) * 0.1 }));
  return hull(detail, (d) => {
    let a = 0.24, b = 0;
    for (const { c, r } of puffs) { const t = d.dot(c), q = t * t - c.lengthSq() + r * r; if (q <= 0) continue; const e = t + sqrt(q); if (e > a) { b = a; a = e; } else if (e > b) b = e; }
    return [a * (1 + (noise(d.x * 9 + seed, d.y * 9, d.z * 9) - 0.5) * 0.14), mix(0.6, 1.08, step(0, 0.09, a - b))];
  });
}
/** Boulder split along random planes, with worn, lighter edges. */
export function boulder(seed: number, detail: number): Solid {
  const cuts = scattered(15, seed + 20).map((v, i) => ({ v, d: 0.34 + hash(i, seed, 6) * 0.17 }));
  return hull(detail, (q) => {
    let a = 9, b = 9; for (const { v, d } of cuts) { const t = q.dot(v); if (t < 0.05) continue; const e = d / t; if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    return [min(a, 0.62) * (1 + (fbm(q.x * 5 + seed, q.y * 5, q.z * 5) - 0.47) * 0.16), 1 + 0.22 * (1 - step(0, 0.045, b - a)) - 0.25 * ridged(q.x * 4, q.y * 4, q.z * 4 + seed, 2)];
  });
}

/** Surface of revolution whose rings may wander: f(ring 0..1, angle) gives radius, height, tint and second-colour share. Rings below cap are textured from above. */
function relief(rings: number, sides: number, f: (t: number, a: number) => number[], cap = 0): Solid {
  const row: number[][][] = [], p: number[] = [], uv: number[] = [], tint: number[] = [], alt: number[] = [];
  for (let i = 0; i <= rings; i++) row.push(Array.from({ length: sides + 1 }, (_, j) => { const a = ((j % sides) / sides) * 2 * PI, [r, z, t, m] = f(i / rings, a); return [cos(a) * r, sin(a) * r, z, t, m, j / sides, 0]; }));
  for (let i = 1; i <= rings; i++) for (let j = 0; j <= sides; j++) row[i][j][6] = row[i - 1][j][6] + hypot(...[0, 1, 2].map((q) => row[i][j][q] - row[i - 1][j][q]));
  const v = (q: number[], top: boolean) => { p.push(q[0], q[1], q[2]); tint.push(q[3]); alt.push(q[4]); if (top) uv.push(q[0] / 1.9, q[1]); else uv.push(q[5], -q[6]); };
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = row[i][j], b = row[i + 1][j], c = row[i + 1][j + 1], d = row[i][j + 1]; const top = i / rings < cap; for (const q of i ? [a, b, d, b, c, d] : [b, c, d]) v(q, top); }
  const P = new Float32Array(p); return { p: P, n: smoothNormals(P), round: false, tint: new Float32Array(tint), alt: new Float32Array(alt), uv: new Float32Array(uv), girth: 1.9 };
}
const ramp = (t: [number, number][], x: number) => { for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return mix(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };

/** Volcano: gullied flanks, broken rim, and lava (second colour) in the crater and down three channels. */
export const volcano = (rings: number, sides: number) => relief(rings, sides, (t, a) => {
  const r = 0.5 * t ** 1.25, x = cos(a), y = sin(a), g = ridged(x * 3.2 + 9, y * 3.2, r * 3, 3), flank = step(0.13, 0.26, r) * (1 - step(0.42, 0.5, r));
  let lava = 1 - step(0.075, 0.095, r); for (const [c, end] of [[4.4, 0.47], [5.6, 0.36], [2.2, 0.42]]) { const w = a - c - sin(r * 26 + c) * 0.13; lava = max(lava, (1 - step(0.05, 0.13, abs(w) * (0.5 + r * 1.6))) * (1 - step(end - 0.08, end, r))); }
  const z = ramp([[0, 0.86], [0.085, 0.86], [0.12, 1], [0.15, 0.84], [0.215, 0.56], [0.3, 0.32], [0.4, 0.13], [0.5, -0.02]], r) - 0.1 * step(0.085, 0.12, r) * (1 - step(0.13, 0.2, r)) * noise(x * 3, y * 3, 4);
  return [r * (1 + (g - 0.5) * 0.16 * flank), z - (0.62 - g) * 0.1 * flank - lava * 0.02 * flank, mix(0.55, 1.2, g), lava];
});
/** Mountain with knife-edge ridges; the second colour is snow lying on the gentler high ground. */
export const mountain = (seed: number, rings: number, sides: number) => relief(rings, sides, (t, a) => {
  const x = cos(a) * t, y = sin(a) * t, g = ridged(x * 2.3 + seed * 5, y * 2.3 + seed, 0, 5), k = (1 - t) ** 1.35, z = k * mix(1, 0.45 + g * 0.72, step(0, 0.3, t)) + 0.1 * g * t * (1 - t);
  return [0.5 * t * (0.86 + 0.26 * noise(cos(a) * 2 + seed, sin(a) * 2)), z - 0.03 * step(0.9, 1, t), mix(0.5, 1.2, g), step(0.36, 0.56, z + (g - 0.5) * 0.35)];
});
/** Mesa: flat cap, fluted cliff in ledges and a skirt of rubble; the second colour marks the strata. */
export const mesa = (seed: number, rings: number, sides: number) => relief(rings, sides, (t, a) => {
  const w = noise(cos(a) * 1.7 + seed * 3, sin(a) * 1.7), flute = ridged(cos(a) * 4 + seed, sin(a) * 4, t * 1.5, 3), c = step(0.28, 0.74, t);
  const z = t < 0.28 ? 1 : t < 0.74 ? 1 - 0.68 * ((t - 0.28) / 0.46) : 0.32 * (1 - (t - 0.74) / 0.26) ** 1.5 - 0.02, ledge = abs(((z * 7) % 1) - 0.5);
  const r = t < 0.28 ? t / 0.28 * 0.33 : t < 0.74 ? 0.33 + c * 0.055 + ledge * 0.022 - (flute - 0.4) * 0.05 : mix(0.385 - (flute - 0.4) * 0.05, 0.5, (t - 0.74) / 0.26);
  return [r * (0.82 + w * 0.34), z + (t < 0.28 ? (fbm(cos(a) * t * 9, sin(a) * t * 9, seed) - 0.5) * 0.04 : 0), t < 0.28 ? 1.08 : mix(0.55, 1.15, flute), t < 0.28 ? 0 : step(0.35, 0.65, noise(0.5, z * 9 + w * 0.8, seed))];
}, 0.26);

/** Conifer: drooping, ragged tiers of branches. Tips are light, the shade under each tier is dark. */
export function fir(tiers: number, sides: number): Solid {
  const p: number[] = [], n: number[] = [], tint: number[] = [];
  for (let i = 0; i < tiers; i++) {
    const q = i / tiers, z = q * 0.86 + 0.03, top = min(1, z + 1.75 / tiers), R = 0.47 * (1 - q) ** 0.9 + 0.035, twist = i * 1.9;
    const at = (j: number) => { const k = j % (sides * 2), tip = k % 2 === 0, a = twist + (k / sides) * PI, r = R * (tip ? 0.86 + hash(k, i, 1) * 0.22 : 0.62); return { a, r, z: z + (tip ? -0.045 + hash(k, i, 2) * 0.03 : 0.035), t: tip ? 1.18 : 0.68 }; };
    for (let j = 0; j < sides * 2; j++) { const a = at(j), b = at(j + 1), m = twist + ((j + 0.5) / sides) * PI; p.push(cos(a.a) * a.r, sin(a.a) * a.r, a.z, cos(b.a) * b.r, sin(b.a) * b.r, b.z, 0, 0, top); for (const v of [a.a, b.a, m]) n.push(cos(v) * 0.8, sin(v) * 0.8, 0.6); tint.push(a.t, b.t, i === tiers - 1 ? 1.1 : 0.5); }
  }
  return { p: new Float32Array(p), n: new Float32Array(n), round: true, tint: new Float32Array(tint) };
}
/** Palm crown: arched fronds with separate leaflets, spreading from (0, 0, 0.62). */
export function palm(fronds: number): Solid {
  const p: number[] = [], tint: number[] = [];
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * 2 * PI + hash(f, 1, 1) * 0.4, lift = 0.2 + hash(f, 2, 1) * 0.2, c = cos(a), s = sin(a), L = 0.5, S = 7;
    const rib = (t: number) => [t * L, 0.62 + lift * sin(t * 2.1) * 1.1 - t * t * 0.62];
    for (let i = 0; i < S; i++) { const t = (i + 0.4) / S, [r0, z0] = rib(t), [r1, z1] = rib(min(1, t + 1.25 / S)), w = 0.12 * sin(PI * min(1, t * 0.8 + 0.2)); for (const q of [-1, 1]) { p.push(c * r0, s * r0, z0, c * r1, s * r1, z1, c * (r1 + 0.03) - s * q * w, s * (r1 + 0.03) + c * q * w, z1 - 0.06); tint.push(0.65, 0.9, 1.25); } }
  }
  const P = new Float32Array(p), n = smoothNormals(P); for (let i = 0; i < n.length; i += 3) if (n[i + 2] < 0) { n[i] *= -1; n[i + 1] *= -1; n[i + 2] *= -1; }
  return { p: P, n, round: false, tint: new Float32Array(tint) };
}
/** Quartz-like prism with a bevelled, off-centre point. */
export const gem = (() => {
  const p: number[] = [], tint: number[] = [], P = (i: number, r: number, z: number) => [cos((i * PI) / 3) * r, sin((i * PI) / 3) * r, z], tip = [0.09, 0.05, 1];
  for (let i = 0; i < 6; i++) { const h = [0, 1].map((j) => 0.7 + 0.09 * sin((i + j) * 1.05 + 0.6)), a = P(i, 0.4, 0), b = P(i + 1, 0.4, 0), c = P(i + 1, 0.5, h[1]), d = P(i, 0.5, h[0]); p.push(...a, ...b, ...c, ...a, ...c, ...d, ...d, ...c, ...tip); tint.push(0.55, 0.55, 1, 0.55, 1, 1, 1.05, 1.05, 1.4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  return { p: g.attributes.position.array as Float32Array, n: g.attributes.normal.array as Float32Array, round: false, tint: new Float32Array(tint) } as Solid;
})();
/** Square temple roof: concave slopes with corners that turn up. */
export const pagoda = (() => {
  const S = 6, R = 5, p: number[] = [], tint: number[] = [];
  const at = (i: number, j: number) => { const q = i / R, side = floor(j / S) % 4, u = ((j % S) / S) * 2 - 1, [x, y] = [[u, -1], [1, u], [-u, 1], [-1, -u]][side], r = 0.5 * q; return [x * r, y * r, (1 - q) ** 1.7 * 0.92 + 0.26 * q ** 5 * abs(u) ** 3 + 0.03, mix(1.1, 0.8, q)]; };
  for (let i = 0; i < R; i++) for (let j = 0; j < S * 4; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); for (const t of i ? [[a, b, c], [a, c, d]] : [[a, b, c]]) for (const v of t) { p.push(v[0], v[1], v[2]); tint.push(v[3]); } }
  const P = new Float32Array(p); return { p: P, n: smoothNormals(P), round: false, tint: new Float32Array(tint) } as Solid;
})();
/** Cloth streaming from a pole at x = 0. */
export const flag = (() => {
  const X = 9, Z = 3, p: number[] = [], at = (i: number, j: number) => { const x = i / X, z = j / Z; return [x, 0.16 * sin(x * 7.5 + z * 0.8) * sqrt(x), mix(0.5, z, 1 - x * 0.45) - x * 0.12]; };
  for (let i = 0; i < X; i++) for (let j = 0; j < Z; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  const P = new Float32Array(p); return { p: P, n: smoothNormals(P), round: false } as Solid;
})();

/** Tube through control points [x, y, z, radius], for bodies, branches and legs. ribs flutes the section. */
export function sweep(pts: number[][], sides: number, sub: number, ribs = 0): Solid {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])), false, 'centripetal'), N = (pts.length - 1) * sub, ring: { c: THREE.Vector3; r: number; x: THREE.Vector3; y: THREE.Vector3; t: THREE.Vector3; l: number }[] = [];
  let side = new THREE.Vector3(), len = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = curve.getPoint(t), d = curve.getTangent(t), s = min(pts.length - 2, floor(t * (pts.length - 1))), f = t * (pts.length - 1) - s, e = f * f * (3 - 2 * f);
    if (!i) side = abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); else len += c.distanceTo(ring[i - 1].c);
    const x = side.addScaledVector(d, -side.dot(d)).normalize().clone(); ring.push({ c, r: mix(pts[s][3], pts[s + 1][3], e), x, y: d.clone().cross(x), t: d, l: len }); side = x.clone();
  }
  const p: number[] = [], n: number[] = [], uv: number[] = [], tint: number[] = [];
  const v = (i: number, j: number) => { const q = ring[i], a = (j / sides) * 2 * PI, k = ribs ? 1 - 0.13 * (j % 2) : 1, o = q.x.clone().multiplyScalar(cos(a)).addScaledVector(q.y, sin(a)), w = q.c.clone().addScaledVector(o, q.r * k); p.push(w.x, w.y, w.z); const g = i < N ? (q.r - ring[i + 1].r) / max(1e-5, ring[i + 1].l - q.l) : 0; o.addScaledVector(q.t, THREE.MathUtils.clamp(g, -1.5, 1.5)).normalize(); n.push(o.x, o.y, o.z); uv.push(j / sides, q.l); tint.push((ribs && j % 2 ? 0.7 : 1) * mix(0.72, 1.08, step(-0.8, 0.6, o.z))); };
  const cap = (i: number, sign: number) => { const q = ring[i]; for (let j = 0; j < sides; j++) { v(i, j); v(i, j + 1); const w = q.c.clone().addScaledVector(q.t, sign * q.r * 0.55); p.push(w.x, w.y, w.z); n.push(q.t.x * sign, q.t.y * sign, q.t.z * sign); uv.push((j + 0.5) / sides, q.l); tint.push(1); } };
  for (let i = 0; i < N; i++) for (let j = 0; j < sides; j++) { v(i, j); v(i + 1, j); v(i + 1, j + 1); v(i, j); v(i + 1, j + 1); v(i, j + 1); }
  cap(0, -1); cap(N, 1);
  return { p: new Float32Array(p), n: new Float32Array(n), round: false, uv: new Float32Array(uv), tint: new Float32Array(tint), girth: 2 * PI * max(...pts.map((q) => q[3])), topo: `${N}/${sides}` };
}
