import * as THREE from 'three';
import { DEMON, REX } from './landmarks';
import { ROAMING } from './roaming';

/**
 * Moves the numbered parts of the carved landmarks. Pure functions of time: at t = 0 they give the still pose.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
type Motion = (t: number, m: THREE.Matrix4[]) => void;
const { sin, cos, PI } = Math, step = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b), fract = (x: number) => x - Math.floor(x);
const A = new THREE.Matrix4(), Q = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'ZYX'), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), HIP = new THREE.Vector3(), KNEE = new THREE.Vector3(), FOOT = new THREE.Vector3(), OUT = new THREE.Vector3();
/** out = base, then a turn about a pivot given in the model's own space. */
const hinge = (out: THREE.Matrix4, base: THREE.Matrix4 | null, p: readonly number[], rx: number, ry: number, rz: number) => { A.makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(p[0], p[1], p[2]).multiply(Q.makeTranslation(-p[0], -p[1], -p[2])); if (base) out.multiplyMatrices(base, A); else out.copy(A); };
/** Bone hanging along -z, stretched from a to b, with its x axis kept level. */
const bone = (out: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3) => { Z.subVectors(a, b); const L = Z.length(); Z.divideScalar(L); X.set(-OUT.y, OUT.x, 0); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); out.makeBasis(X, Y, Z.multiplyScalar(L)).setPosition(a); };

const rex: Motion = (t, m) => {
  const c = t % 9.5, roar = step(0.6, 1.1, c) * (1 - step(2.7, 3.4, c)), tremble = roar * sin(t * 38) * 0.018, stomp = (at: number) => { const q = (c - at) / 0.9; return q > 0 && q < 1 ? sin(q * PI) ** 2 : 0; }, r = stomp(5), l = stomp(6.1);
  hinge(m[0], null, REX.hip, (l - r) * 0.05, 0.03 * sin(t * 1.3) - roar * 0.13, 0.05 * sin(t * 0.5));
  hinge(m[1], m[0], REX.head, 0, 0.07 * sin(t * 1.1) - roar * 0.3, (1 - roar) * 0.42 * sin(t * 0.55) + tremble); hinge(m[2], m[1], REX.jaw, 0, 0.05 + 0.05 * sin(t * 1.7) + roar * 0.42 + tremble, 0);
  hinge(m[3], m[0], REX.tail, 0, -roar * 0.12, 0.26 * sin(t * 1.25)); hinge(m[4], m[3], REX.tip, 0, 0, 0.42 * sin(t * 1.25 - 0.9));
  for (const [i, q] of [[5, r], [6, l]]) { hinge(m[i], null, REX.hip, 0, -0.55 * q, 0); hinge(m[i + 2], m[i], REX.knee, 0, 0.75 * q, 0); } hinge(m[9], m[0], REX.arm, 0, 0.16 * sin(t * 2.1) - roar * 0.5, 0);
};
/** Feet stay planted while the machine sways past them, then swing one at a time. */
const tripod: Motion = (t, m) => {
  const P = 3.1, H = 1.72, path = (s: number) => [0.34 * sin(s * 0.42), 0.26 * sin(s * 0.29)], [cx, cy] = path(t), B = m[1];
  B.makeRotationFromEuler(E.set(0.05 * sin(t * 0.9), 0.05 * sin(t * 0.7), 0.35 * sin(t * 0.23))).setPosition(cx, cy, H + 0.035 * sin((t / P) * PI * 6)); hinge(m[2], B, [0, 0, -0.12], 0.3 * sin(t * 1.3), 0.3 * sin(t * 1.05), 0.5 * sin(t * 0.8));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.0944 + 0.5236, f = t / P + i / 3, n = Math.floor(f), swing = step(0.62, 1, f - n), plant = (k: number) => path((k - i / 3 + 0.3) * P), p0 = plant(n), p1 = plant(n + 1);
    FOOT.set(cos(a) * 0.78 + p0[0] + (p1[0] - p0[0]) * swing, sin(a) * 0.78 + p0[1] + (p1[1] - p0[1]) * swing, 0.02 + 0.28 * sin(swing * PI)); HIP.set(cos(a) * 0.3, sin(a) * 0.3, -0.1).applyMatrix4(B); OUT.set(cos(a), sin(a), 0);
    const T = 1, L = 1.12, d = Math.min(HIP.distanceTo(FOOT), T + L - 0.01), k = (T * T - L * L + d * d) / (2 * d), h = Math.sqrt(Math.max(0, T * T - k * k)); Z.subVectors(FOOT, HIP).normalize(); Y.copy(OUT).addScaledVector(Z, -OUT.dot(Z)).normalize(); KNEE.copy(HIP).addScaledVector(Z, k).addScaledVector(Y, h);
    bone(m[3 + i], HIP, KNEE); bone(m[6 + i], KNEE, FOOT);
  }
  const q = fract(t / 6.5 + 0.02), on = Math.max(1e-4, step(0.55, 0.57, q) * (1 - step(0.74, 0.76, q))), rx = -0.75 + 0.35 * step(0.55, 0.76, q);
  m[9].makeRotationX(rx).multiply(A.makeScale(on, on, on > 0.01 ? (H - 0.2) / cos(rx) : 1e-4)).setPosition(0, -0.63, -0.2).premultiply(B);
};
const plume: Motion = (t, m) => {
  for (let i = 0; i < 5; i++) { const u = fract(t * 0.075 + i / 5), s = (0.13 + 0.26 * u) * step(0, 0.12, u) * (1 - step(0.72, 1, u)); m[i + 1].makeRotationZ(t * 0.12 + i * 2).scale(X.setScalar(Math.max(1e-4, s))).setPosition(0.42 * u * u + 0.04 * sin(i * 2 + t * 0.5), 0.2 * u * u, 0.02 + 1.15 * u); }
  for (let i = 0; i < 4; i++) { const f = t * 0.42 + i * 0.27, u = fract(f), a = (Math.floor(f) * 2.4 + i * 1.9) % (2 * PI), s = 0.034 * step(0, 0.08, u) * (1 - step(0.85, 1, u)); m[i + 6].makeRotationX(u * 7).scale(X.setScalar(Math.max(1e-4, s))).setPosition(cos(a) * 0.55 * u, sin(a) * 0.55 * u, 1.7 * u - 2.2 * u * u); }
};
const hover = (lift: number, roll: number, rate: number): Motion => (t, m) => { m[0].makeRotationFromEuler(E.set(roll * 0.4 * sin(t * rate * 0.8), roll * sin(t * rate), 0)).setPosition(0, 0, lift * sin(t * rate * 1.3)); };
const glide = hover(0.03, 0.12, 0.9);
/** Two shuttles circle the skull, banking into the turn; one flies high and the other low. */
const shuttles: Motion = (t, m) => { for (const [i, R, H, w, tilt] of [[1, 0.82, 0.34, 0.32, 0.22], [2, 0.95, -0.3, -0.21, -0.14]]) { const a = t * w + i * 2.3; m[i].makeRotationFromEuler(E.set(0, w > 0 ? -0.45 : 0.45, a + (w > 0 ? PI : 0), 'ZYX')).setPosition(cos(a) * R, 0.05 + sin(a) * R * 0.95, H + tilt * sin(a + 0.6)); } };
/** The diamond turns and floats; its splinters circle it on two tilted tracks, one each way. */
const heart: Motion = (t, m) => {
  m[1].makeRotationZ(t * 0.75).setPosition(0, 0, 0.05 * sin(t * 1.2));
  for (let i = 0; i < 6; i++) { const w = i % 2 ? -0.62 : 0.85, a = t * w + i * 1.047, R = i % 2 ? 0.33 : 0.27; m[i + 2].makeRotationFromEuler(E.set(0.35 * sin(t + i), 0.3, t * 1.6 + i)).setPosition(cos(a) * R, sin(a) * R, 0.05 * sin(t * 1.2) + (i % 2 ? -0.09 : 0.09) + 0.1 * sin(a + i)); }
};
/** The lamp spins inside two rings that tumble about different axes. */
const beacon: Motion = (t, m) => { m[1].makeRotationFromEuler(E.set(0.3, 0, t * 0.9)); m[3].makeRotationFromEuler(E.set(1.2 + t * 0.35, 0.25, 0)); m[2].makeRotationFromEuler(E.set(0.35, 0, -t * 0.55)); };
/** Straw balls cross the town with the wind, in gusts and hops: along the street, behind the houses and in front of them. */
const LANES = [[-0.8, 0.075, 11, 0.3, -1.2, 0.015], [-0.245, 0.09, 17, 0.62, -1.9, 0.015], [-1.68, 0.095, 15, 0.86, -1.9, 0.05]]; // lane, radius, seconds, start, first x, sway
const tumble: Motion = (t, m) => {
  LANES.forEach(([lane, r, period, at, from, sway], i) => {
    const u = fract(t / period + at), x = from + (1.9 - from) * (u + 0.022 * sin(u * 25)), y = lane + sway * sin(u * 9 + i * 2) - (i ? 0 : 0.26 * step(0.93, 1.1, x)), hop = Math.abs(sin(u * 19 + i)) ** 0.8 * r * (0.7 + 0.6 * sin(u * 7 + i)), s = r * 2 * step(0, 0.05, u) * (1 - step(0.95, 1, u));
    m[i + 1].makeRotationFromEuler(E.set(0.35 * sin(u * 8 + i), x / r, 0)).scale(X.setScalar(Math.max(1e-4, s))).setPosition(x, y, r * 0.95 + hop - 0.02 * (x * x + y * y));
  });
};
/** The demon of Limbo looks round over its tower; now and then it leans out and roars. */
const demon: Motion = (t, m) => {
  const c = t % 11, roar = step(6, 6.7, c) * (1 - step(8.6, 9.6, c)), tremble = roar * sin(t * 36) * 0.012;
  hinge(m[1], null, DEMON.neck, 0.14 + 0.04 * sin(t * 0.9) + roar * 0.12, 0.05 * sin(t * 0.6), (1 - roar) * 0.4 * sin(t * 0.42) + tremble); hinge(m[2], m[1], DEMON.jaw, 0.05 * sin(t * 1.4) + roar * 0.3 + tremble, 0, 0);
};
export const MOTION: Record<string, Motion> = { ...ROAMING, spire: demon, tumbleweed: tumble, heart, beacon,  knowhere: shuttles, rex, tripod, plume, jet: glide, thinker: hover(0.035, 0.03, 0.9), biplane: (t, m) => { glide(t, m); m[1].copy(m[0]).multiply(A.makeRotationY(t * 23)); } };
