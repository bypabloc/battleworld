import { MeshoptSimplifier as M } from 'three/addons/libs/meshopt_simplifier.module.js';
import type { Carved } from './carving';
import { BONES } from './figures';
import type { Baked } from './sculpt';

/**
 * Makes lighter versions of a mesh that share its vertices. Every level promises how far it may stray from the original,
 * so the renderer can pick the lightest one whose error stays under a pixel. Runs in the workers.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export interface Level { /** Largest error, in the units of the mesh. */ e: number; start: number; count: number }
type Data = Float32Array | Int8Array | Uint8Array;
/** `n` numbers per vertex; `w` says how much a change of one unit weighs against distance, per number. */
export interface Channel { a: Data; n: number; w: number[]; scale?: number }

const usable = M.supported ? M.ready.then(() => true, () => false) : Promise.resolve(false);

/** Index buffer with all the levels one after another, finest first. Without WebAssembly the mesh stays as it came. */
export async function lighten(pos: Float32Array, idx: Uint32Array, channels: Channel[], errors: number[]): Promise<{ idx: Uint32Array; levels: Level[] }> {
  if (!(await usable) || !idx.length) return { idx, levels: [{ e: 0, start: 0, count: idx.length }] };
  const N = pos.length / 3, width = channels.reduce((s, c) => s + c.n, 0), attr = new Float32Array(N * width), weights = channels.flatMap((c) => c.w); let at = 0;
  for (const c of channels) { const k = 1 / (c.scale ?? 1); for (let i = 0; i < N; i++) for (let j = 0; j < c.n; j++) attr[i * width + at + j] = c.a[i * c.n + j] * k; at += c.n; }
  const out: Uint32Array[] = [], levels: Level[] = []; let now = idx, spent = 0, start = 0;
  for (const e of errors) {
    const [next] = M.simplifyWithAttributes(now, pos, 3, attr, width, weights, null, 0, e - spent, ['ErrorAbsolute', 'Permissive', 'Prune']); now = next; spent = e;
    if (levels.length && next.length > levels[levels.length - 1].count * 0.88) continue; // not worth a level of its own
    out.push(next); levels.push({ e, start, count: next.length }); start += next.length;
  }
  const all = new Uint32Array(start); levels.forEach((l, i) => all.set(out[i], l.start)); return { idx: all, levels };
}

/** Drops the vertices no level uses, renumbering `idx` in place; returns the shorter arrays. */
export function compact<T extends Record<string, { a: Data; n: number }>>(idx: Uint32Array, data: T): { [K in keyof T]: T[K]['a'] } {
  const first = Object.values(data)[0], use = new Int32Array(first.a.length / first.n).fill(-1); let n = 0;
  for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (use[v] < 0) use[v] = n++; idx[i] = use[v]; }
  return Object.fromEntries(Object.entries(data).map(([k, { a, n: w }]) => { const b = new (a.constructor as new (n: number) => Data)(n * w); for (let v = 0; v < use.length; v++) if (use[v] >= 0) for (let j = 0; j < w; j++) b[use[v] * w + j] = a[v * w + j]; return [k, b]; })) as { [K in keyof T]: T[K]['a'] };
}

const near = (n: number, w: number) => Array<number>(n).fill(w);
/** Landmarks: one unit tall. Pieces, materials and moving parts never melt into each other. */
export async function lightenCarved(c: Carved, errors: number[]): Promise<Carved & { levels: Level[] }> {
  const { idx, levels } = await lighten(c.pos, c.idx, [{ a: c.nor, n: 4, w: [0.03, 0.03, 0.03, 0], scale: 127 }, { a: c.col, n: 4, w: [0.12, 0.12, 0.12, 0.25], scale: 255 }, { a: c.par, n: 4, w: [0.03 / 255, 1, 0.03 / 255, 0] }, { a: c.rig, n: 4, w: [1, 1, 0.1 / 255, 0] }], errors);
  return { ...compact(idx, { pos: { a: c.pos, n: 3 }, nor: { a: c.nor, n: 4 }, col: { a: c.col, n: 4 }, par: { a: c.par, n: 4 }, rig: { a: c.rig, n: 4 } }), idx, levels } as Carved & { levels: Level[] };
}
/** Figures: one unit tall. The share of each bone counts, so joints keep enough rings to bend. */
export async function lightenBaked(b: Baked, errors: number[]): Promise<Baked & { levels: Level[] }> {
  const N = b.pos.length / 3, bones = new Float32Array(N * BONES); for (let i = 0; i < N; i++) { const s = b.wei[i * 4] + b.wei[i * 4 + 1] + b.wei[i * 4 + 2] || 1; for (let j = 0; j < 3; j++) bones[i * BONES + b.bone[i * 4 + j]] += b.wei[i * 4 + j] / s; }
  const { idx, levels } = await lighten(b.pos, b.idx, [{ a: b.nor, n: 4, w: [0.03, 0.03, 0.03, 0], scale: 127 }, { a: b.col, n: 4, w: [0.1, 0.1, 0.1, 0.2], scale: 255 }, { a: b.par, n: 4, w: [0.03 / 255, 0.03 / 255, 0.05 / 255, 1] }, { a: bones, n: BONES, w: near(BONES, 0.06) }], errors);
  return { ...compact(idx, { pos: { a: b.pos, n: 3 }, nor: { a: b.nor, n: 4 }, col: { a: b.col, n: 4 }, par: { a: b.par, n: 4 }, bone: { a: b.bone, n: 4 }, wei: { a: b.wei, n: 4 } }), idx, levels } as Baked & { levels: Level[] };
}

/** Scenery (offsets in `position` from an anchor in `aGeo`) or ground (`aSide`), in globe radii. `reach` is the span of a full `aMove`. */
export async function lightenPatch({ data: d, idx, reach }: { data: Record<string, { a: Data; n: number }>; idx: Uint32Array; reach: number }) {
  const g = d.aGeo.a, N = g.length / 2, h = d.aH.a, pos = new Float32Array(N * 3);
  if (d.aSide) {
    for (let i = 0; i < N; i++) { const r = d.aSide.a[i] > 1.5 ? 0.945 : 1 + (h[i] / 255 - 0.25) * reach, c = Math.cos(g[i * 2 + 1]) * r; pos[i * 3] = c * Math.sin(g[i * 2]); pos[i * 3 + 1] = Math.sin(g[i * 2 + 1]) * r; pos[i * 3 + 2] = c * Math.cos(g[i * 2]); }
    return lighten(pos, idx, [{ a: d.aSide.a, n: 1, w: [1] }, { a: d.aN.a, n: 2, w: near(2, 0.004), scale: 127 }], [0.0001, 0.0003, 0.0007, 0.0015, 0.003]);
  }
  const p = d.position.a; for (let i = 0; i < N; i++) { pos[i * 3] = p[i * 3] + g[i * 2] * 0.7; pos[i * 3 + 1] = p[i * 3 + 1] + g[i * 2 + 1]; pos[i * 3 + 2] = p[i * 3 + 2]; }
  return lighten(pos, idx, [{ a: d.normal.a, n: 3, w: near(3, 0.001), scale: 127 }, { a: d.aColor.a, n: 4, w: [0.005, 0.005, 0.005, 0.01], scale: 255 }, { a: d.aUv.a, n: 2, w: near(2, 0.02) }, { a: d.aMat.a, n: 1, w: [1] }, { a: d.aMove.a, n: 4, w: [reach / 127, reach / 127, reach / 127, 1] }], [0.0001, 0.00025, 0.0006, 0.0012, 0.0025]);
}