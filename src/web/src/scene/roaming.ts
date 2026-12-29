import * as THREE from 'three';
import { CLIMBER, COURIER, GRAZER, HIPS, LID } from './creatures';

/**
 * Moves the creatures of `creatures.ts`. Pure functions of time, like `motion.ts`, which lists them.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
type Motion = (t: number, m: THREE.Matrix4[]) => void;
const { sin, cos, PI } = Math, step = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
const A = new THREE.Matrix4(), Q = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'ZYX'), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/** A part modelled about its own joint: placed at p in the space of its parent, then turned. */
const set = (out: THREE.Matrix4, parent: THREE.Matrix4 | null, p: readonly number[], rx = 0, ry = 0, rz = 0) => { out.makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(p[0], p[1], p[2]); if (parent) out.premultiply(parent); };
/** A part modelled in place: turned about a pivot. */
const hinge = (out: THREE.Matrix4, p: readonly number[], rx: number, ry: number, rz: number) => { set(out, null, p, rx, ry, rz); out.multiply(Q.makeTranslation(-p[0], -p[1], -p[2])); };
/** Yaw that points -y along (x, y). */
const towards = (x: number, y: number) => Math.atan2(x, -y);

/** How far each creature strays from its anchor, in model units, so it is not culled while in view. */
export const STRAY: Record<string, number> = { grazer: 0.8, ashray: 1.2, moths: 0.9, courier: 2, watcher: 1.4 };

/** Breathes, shifts its weight, and lifts one leg at a time to feel the web. */
const weaver: Motion = (t, m) => {
  const beat = t / 1.15, n = Math.floor(beat), tap = sin(step(0.1, 0.8, beat - n) * PI), leg = (n * 5) % 8, start = Math.min(1, t);
  hinge(m[1], [0, -0.1, 0], 0.035 * sin(t * 1.3), 0.03 * sin(t * 0.8), 0.07 * sin(t * 0.55)); A.makeTranslation(0, 0, 0.014 * sin(t * 1.9)); m[1].premultiply(A);
  HIPS.forEach((p, i) => { const s = p[0] > 0 ? 1 : -1, up = i === leg ? tap * start : 0; hinge(m[i + 2], p, 0.02 * sin(t * 1.3 + i), -s * (0.3 * up + 0.018 * sin(t * 1.9 + i)), s * (i % 4 < 2 ? -0.16 : 0.16) * up); });
};
/** The eye wanders and the lids follow its height; every few seconds they close over it and open again. */
const watcher: Motion = (t, m) => {
  const c = t % 7.5, blink = step(5.6, 5.9, c) * (1 - step(6.05, 6.6, c)), z = LID.centre, up = -0.34 + 0.12 * sin(t * 0.63), open = (0.7 + 0.05 * sin(t * 0.9)) * (1 - blink);
  set(m[1], null, [0, 0, z], up, 0, 0.36 * sin(t * 0.41) + 0.12 * sin(t * 1.1)); set(m[2], null, [0, 0, z], -open + up * (1 - blink)); set(m[3], null, [0, 0, z], open * 0.95 + up * (1 - blink));
  for (const [i, R, w, tilt] of [[4, 0.72, 0.5, 0.3], [5, 0.66, -0.72, -0.42]]) { const a = t * w + i * 2; set(m[i], null, [cos(a) * R, sin(a) * R, z + tilt * R * sin(a + 0.8)], tilt, 0.5, t); }
};
/** Paces round the ruins, stops now and then and lowers its head. */
const grazer: Motion = (t, m) => {
  const P = 9, n = Math.floor(t / P), u = t - n * P, gone = Math.min(u, 6.2), go = step(0, 0.5, u) * (1 - step(5.7, 6.3, u)), a = (n * 6.2 + gone) * 0.3, R = 0.3, f = (n * 6.2 + gone) * 4.4, low = step(6.3, 7.1, u) * (1 - step(8.2, 9, u));
  set(m[1], null, [cos(a) * R, sin(a) * R, GRAZER.tall + 0.008 * go * Math.abs(cos(f))], 0.05 * low, 0.04 * go * sin(f), towards(-sin(a), cos(a)));
  GRAZER.hips.forEach((p, i) => set(m[i + 2], m[1], p, 0.42 * go * sin(f + (i === 0 || i === 3 ? 0 : PI)))); set(m[6], m[1], GRAZER.neck, 0.12 * sin(t * 1.4) + 1.25 * low, 0, 0.35 * sin(t * 0.7) * (1 - low));
};
/** Winds up and down the pillar, always head first. */
const climber: Motion = (t, m) => {
  const w = 0.42, r = CLIMBER.radius, a = t * 0.5 - PI / 2, z = 0.47 + 0.27 * sin(t * w), side = 0.5 * r, rise = 0.27 * w * cos(t * w), L = Math.hypot(side, rise), f = t * 9;
  Z.set(cos(a), sin(a), 0); Y.set(sin(a) * side, -cos(a) * side, -rise).divideScalar(L); X.crossVectors(Y, Z); m[1].makeBasis(X, Y, Z).setPosition(cos(a) * r, sin(a) * r, z);
  set(m[2], m[1], CLIMBER.tail, 0.15 * sin(t * 2), 0, 0.35 * sin(t * 2.7)); CLIMBER.limbs.forEach((p, i) => { const s = p[0] > 0 ? 1 : -1, q = f + (i % 2 ? PI : 0); set(m[i + 3], m[1], p, 0, -s * 0.22 * Math.max(0, cos(q)), s * 0.38 * sin(q)); });
};
/** Wide banked circles with slow strokes, and a dive between the towers. */
const ashray: Motion = (t, m) => {
  const a = t * 0.45, R = 0.72 + 0.12 * sin(t * 0.23), dive = Math.max(0, sin(t * 0.31)) ** 6, beat = sin(t * 3.1) * (1 - 0.8 * dive);
  set(m[1], null, [cos(a) * R, sin(a) * R, 0.08 * sin(t * 0.7) - 0.45 * dive + 0.012 * beat], 0.1 * sin(t * 0.7) - 0.25 * dive * cos(t * 0.31), -0.32, towards(-sin(a), cos(a)));
  set(m[2], m[1], [0.03, 0, 0], 0, -0.1 - 0.42 * beat, 0); set(m[3], m[1], [-0.03, 0, 0], 0, 0.1 + 0.42 * beat, 0); set(m[4], m[1], [0, 0.11, 0], 0.12 * sin(t * 2.2), 0, 0.3 * sin(t * 1.6));
};
/** A loose cloud of moths that gathers, scatters and swoops. */
const moths: Motion = (t, m) => {
  const wide = 0.2 + 0.16 * sin(t * 0.37), at = (i: number, s: number) => [0.3 * sin(s * 0.31) + wide * sin(s * (0.9 + i * 0.07) + i * 2.4), 0.3 * cos(s * 0.27) + wide * cos(s * (0.8 + i * 0.09) + i * 1.7), 0.14 * sin(s * (1.3 + i * 0.05) + i)];
  for (let i = 0; i < 8; i++) { const p = at(i, t), q = at(i, t + 0.05); set(m[i + 1], null, p, 0, 0.7 * sin(t * 21 + i * 2), towards(q[0] - p[0], q[1] - p[1])); }
};

/** Ring the courier flies: radius and height of the masts, length of the line, number of swings. */
export const RING = { radius: 0.8, top: 1.62, line: 0.62, swings: 6 };
/** One swing per mast, then a tucked somersault to the next line. */
const courier: Motion = (t, m) => {
  const { radius: R, top, line, swings: N } = RING, u = t / 2.1 + 0.32, n = Math.floor(u), k = u - n, W = 0.95, share = 0.66, sector = (2 * PI) / N, half = (line * sin(W)) / R, mid = (n % N) * sector, held = k < share;
  let ang: number, z: number, lean: number, spin = 0; const low = top - line * cos(W);
  if (held) { const th = -W * cos((k / share) * PI); ang = mid + (line * sin(th)) / R; z = top - line * cos(th); lean = th; }
  else { const q = (k - share) / (1 - share); ang = mid + half + (sector - 2 * half) * q; z = low + 0.62 * q * (1 - q); lean = W * (1 - 2 * q); spin = step(0.05, 0.95, q) * 2 * PI; }
  const x = cos(ang) * R, y = sin(ang) * R, yaw = towards(-sin(ang), cos(ang)), H = COURIER.hand, tuck = held ? 0 : sin(((k - share) / (1 - share)) * PI), kick = held ? sin((k / share) * PI) : 0;
  // The hand stays on the line while held; the body hangs from it.
  A.makeRotationFromEuler(E.set(-lean + spin, 0, yaw)); X.set(H[0], H[1], H[2]).applyMatrix4(A); m[2].copy(A).setPosition(x - X.x, y - X.y, z - X.z);
  if (held) { X.set(cos(mid) * R, sin(mid) * R, top).sub(Y.set(x, y, z)); const L = X.length(); Z.copy(X).divideScalar(L); X.set(cos(ang), sin(ang), 0); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); m[1].makeBasis(X, Y, Z.multiplyScalar(L)).setPosition(x, y, z); } else m[1].makeScale(1e-4, 1e-4, 1e-4).setPosition(x, y, z);
  COURIER.hips.forEach((p, i) => set(m[i + 3], m[2], p, -0.25 - 1.5 * tuck - (i ? 0.75 : 0.2) * kick)); set(m[5], m[2], COURIER.shoulder, -0.5 * kick - 1.2 * tuck, 0.5, 0); set(m[6], m[2], COURIER.nape, 0.35 + 0.15 * sin(t * 9), 0, 0.25 * sin(t * 7));
};
export const ROAMING: Record<string, Motion> = { weaver, watcher, grazer, climber, ashray, moths, courier };
