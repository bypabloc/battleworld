import * as THREE from 'three';
import type { Bolts } from './bolts';
import type { V3 } from './sculpt';

/**
 * What the Thors do with their lightning: the blows of a fight and the games of Doomgard.
 * Bolts change shape about eleven times a second but their brightness only rises once and fades, so nothing strobes.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export interface Spark { /** Head of the hammer. */ tip: V3; /** Middle of the body. */ mid: V3; h: number }
export interface Flash { at: V3; power: number }
const { sin, cos, PI, min, max, floor } = Math, step = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
/** Rises from a to b, then fades until c. */
const swell = (x: number, a: number, b: number, c: number) => step(a, b, x) * (1 - step(b, c, x));
const rnd = (n: number) => { const x = sin(n * 91.7 + 3.1) * 43758.5453; return x - floor(x); };
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const off = (a: V3, r: number, s: number, tall = 1): V3 => { const z = rnd(s) * 2 - 1, w = rnd(s + 0.37) * PI * 2, q = Math.sqrt(1 - z * z); return [a[0] + cos(w) * q * r, a[1] + sin(w) * q * r, a[2] + z * r * tall]; };
const shape = (t: number, salt: number) => floor(t * 11 + salt * 0.31) * 7.3 + salt * 31;

/** Short arcs that crawl over a hammer or a body. */
export function crawl(B: Bolts, at: V3, r: number, t: number, salt: number, lum: number, n = 3, tall = 1) { if (lum > 0.03) for (let i = 0; i < n; i++) { const s = shape(t, salt + i * 3.7); B.add(off(at, r, s, tall), off(at, r, s + 5, tall), { width: 0.022 + r * 0.05, jag: 0.4, lum, seed: s }); } }
/** From the sky into a raised hammer. */
export function sky(B: Bolts, tip: V3, t: number, salt: number, lum: number, width = 0.08, forks = 5) { const s = shape(t, salt), d = floor(s / 60); B.add([tip[0] + (rnd(d) - 0.5) * 1.6, tip[1] + 0.5 + rnd(d + 1) * 0.8, tip[2] + 5.5], tip, { width, jag: 0.12, lum, seed: s, forks }); }
/** Out over the ground from wherever the hammer lands. */
function star(B: Bolts, at: V3, r: number, t: number, salt: number, lum: number, n = 7) { for (let i = 0; i < n; i++) { const s = shape(t, salt + i * 1.9), w = (i / n) * PI * 2 + rnd(i + salt), q = r * (0.6 + 0.4 * rnd(i * 3 + salt)); B.add(at, [at[0] + cos(w) * q, at[1] + sin(w) * q, at[2] + 0.03], { width: 0.04, jag: 0.3, lum, seed: s, forks: 1 }); } }

/** Overhead blow: the sky charges the hammer, then it lands. k runs from 0 to 1. */
export function smite(B: Bolts, a: Spark, foe: Spark, t: number, k: number, salt: number): Flash | null {
  const up = swell(k, 0.08, 0.2, 0.55), hit = swell(k, 0.54, 0.58, 1); sky(B, a.tip, t, salt, up); crawl(B, a.tip, 0.14 * a.h, t, salt, max(up, hit) * 0.9, 4);
  if (hit > 0) { const at: V3 = [foe.mid[0], foe.mid[1], max(0.04, foe.mid[2] - 0.42 * foe.h)]; B.add(a.tip, foe.mid, { width: 0.09, jag: 0.25, lum: hit, seed: shape(t, salt + 9), forks: 4 }); star(B, at, 0.95, t, salt, hit); return { at: foe.mid, power: hit * 1.1 }; }
  return up > 0 ? { at: a.tip, power: up * 0.6 } : null;
}
/** Bolt thrown from the hammer at someone out of reach. */
export function hurl(B: Bolts, a: Spark, foe: Spark, t: number, k: number, salt: number): Flash | null {
  const up = swell(k, 0.05, 0.3, 0.5), go = swell(k, 0.46, 0.5, 0.86); sky(B, a.tip, t, salt, up * 0.8, 0.06, 3); crawl(B, a.tip, 0.15 * a.h, t, salt, max(up, go), 4);
  if (go > 0) { const s = shape(t, salt + 4); B.add(a.tip, foe.mid, { width: 0.12, jag: 0.16, lum: go, seed: s, forks: 6 }); B.add(a.tip, foe.mid, { width: 0.05, jag: 0.3, lum: go * 0.7, seed: s + 3 }); return { at: mix(a.tip, foe.mid, 0.8), power: go * 1.2 }; }
  return up > 0 ? { at: a.tip, power: up * 0.45 } : null;
}

// ---- the games of Doomgard ----
export const GAMES = { round: 32, pass: 4, hop: 0.7, hops: 12, ring: 17, prank: 27 };
/** Which game is on, and the seconds since it began. */
export function game(clock: number): { kind: 'talk' | 'pass' | 'ring' | 'prank'; t: number } {
  const c = clock % GAMES.round, G = GAMES; if (c >= G.prank) return { kind: 'prank', t: c - G.prank }; if (c >= G.ring && c < G.ring + 6) return { kind: 'ring', t: c - G.ring }; if (c >= G.pass && c < G.pass + G.hop * G.hops + 0.8) return { kind: 'pass', t: c - G.pass }; return { kind: 'talk', t: c };
}
export function play(B: Bolts, all: Spark[], clock: number): Flash | null {
  const { kind, t } = game(clock), N = all.length;
  all.forEach((a, i) => crawl(B, a.tip, 0.12 * a.h, clock, i * 11, kind === 'talk' ? 0.8 * step(0.35, 0.8, sin(clock * 0.9 + i * 1.7)) : 0.55, 2));
  if (kind === 'pass') { // a ball of lightning goes round from hammer to hammer
    const { hop, hops } = GAMES, q = min(hops, t / hop), n = min(hops - 1, floor(q)), f = q - n, from = all[n % N], to = all[(n + 1) % N], burst = max(0, t - hop * hops) / 0.8;
    const at = mix(from.tip, to.tip, f * f * (3 - 2 * f)), grow = 0.1 + 0.07 * (q / hops), lum = min(1, t * 2) * (1 - burst); at[2] += sin(f * PI) * 0.4;
    crawl(B, at, grow, clock, 71, lum, 8); crawl(B, at, grow * 0.45, clock, 97, lum, 3); if (f < 0.45) B.add(from.tip, at, { width: 0.05, lum: lum * (1 - f / 0.45), seed: shape(clock, 5), forks: 2 }); if (f > 0.6) B.add(at, to.tip, { width: 0.05, lum: lum * step(0.6, 0.9, f), seed: shape(clock, 6), forks: 2 });
    if (burst > 0) for (let i = 0; i < 9; i++) B.add(at, off(at, 0.5 + burst * 0.5, i * 4.1), { width: 0.045, jag: 0.3, lum: (1 - burst) ** 2, seed: shape(clock, i), forks: 1 }); return { at, power: lum * 0.5 };
  }
  if (kind === 'ring') { // four hammers feed one knot, which then leaves for the sky
    const load = step(0.5, 3.4, t) * (1 - step(3.6, 4.6, t)), go = swell(t, 3.5, 3.62, 4.9), high = max(...all.map((a) => a.tip[2])) + 0.45, c: V3 = [0, 0, high];
    for (let i = 0; i < N; i++) { const a = all[i]; B.add(a.tip, c, { width: 0.045 + load * 0.04, jag: 0.2, lum: load * (0.75 + 0.25 * sin(clock * 5 + i * 2)), seed: shape(clock, i * 5), forks: 2 }); if (load > 0.55) B.add(a.tip, all[(i + 1) % N].tip, { width: 0.035, jag: 0.16, lum: (load - 0.55) * 1.8, seed: shape(clock, 40 + i), forks: 1 }); }
    crawl(B, c, 0.08 + load * 0.16, clock, 61, load, 9); if (go > 0) { for (let i = 0; i < 3; i++) B.add(c, [(rnd(i) - 0.5) * 2, 0.6 + rnd(i + 4), high + 6], { width: 0.13 - i * 0.03, jag: 0.12, lum: go, seed: shape(clock, 80 + i), forks: 5 }); }
    return { at: c, power: max(load * 0.7, go * 1.6) };
  }
  if (kind === 'prank') { // the smallest one calls the largest bolt, and it splashes on everyone
    const me = all[N - 1], go = swell(t, 1.5, 1.62, 3), after = swell(t, 1.6, 2, 4.6); crawl(B, me.tip, 0.12, clock, 33, swell(t, 0.5, 1.4, 1.9), 4); sky(B, me.tip, clock, 21, go, 0.17, 8); if (go > 0) sky(B, me.tip, clock, 22, go * 0.7, 0.08, 3);
    for (let i = 0; i < N - 1; i++) { if (go > 0) B.add(me.tip, all[i].tip, { width: 0.06, jag: 0.24, lum: go, seed: shape(clock, 50 + i), forks: 3 }); crawl(B, all[i].mid, 0.24 * all[i].h, clock, 90 + i * 7, after * 0.6, 3, 1.6); } crawl(B, me.mid, 0.26 * me.h, clock, 130, after, 4, 1.5);
    return go > 0 ? { at: me.tip, power: go * 1.7 } : { at: me.tip, power: after * 0.25 };
  }
  return null;
}
