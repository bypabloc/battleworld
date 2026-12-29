import type { Look } from './cast';
import { ball, bar, blend, BONE, clamp, clay, CLOTH, EYE, FUR, FX, GEM, GLOW, HAIR, LEATHER, lump, rgb, rigid, Sculpt, SKIN, smax, smin, smooth, STEEL, STONE, SUIT, type Bind, type Clay, type Finish, type Sdf, type V3 } from './sculpt';

/**
 * Original figures sculpted from a Look: anatomy, face, hair, layered clothes, armour, capes and props. One height
 * tall, looking towards -y. Arms are sculpted away from the body and swung down by `swing` when posed.
 */
export const TORSO = 0, HEAD = 1, ARM_L = 2, ARM_R = 3, LEG_L = 4, LEG_R = 5, CAPE = 6, FXB = 7, FORE_L = 8, FORE_R = 9, SHIN_L = 10, SHIN_R = 11;
export interface Skeleton { pivots: V3[]; swing: number; shoulder: V3 }

const BUILD = {
  man: { w: 1, l: 1, leg: 1, dep: 1, waist: 1, hip: 0.5, top: 0.835, hs: 0.165, arm: 1, splay: 0.08 },
  woman: { w: 0.82, l: 0.76, leg: 0.9, dep: 0.86, waist: 0.8, hip: 0.51, top: 0.84, hs: 0.16, arm: 0.95, splay: 0.05 },
  bulk: { w: 1.42, l: 1.55, leg: 1.36, dep: 1.4, waist: 1.36, hip: 0.46, top: 0.84, hs: 0.155, arm: 1.12, splay: 0.3 },
  kid: { w: 0.84, l: 0.86, leg: 0.88, dep: 0.95, waist: 1.02, hip: 0.4, top: 0.755, hs: 0.24, arm: 0.86, splay: 0.1 },
};
const ANGLE = 0.9, DIR: V3 = [Math.sin(ANGLE), 0, -Math.cos(ANGLE)];
type Shape = (typeof BUILD)['man'] & { S: V3; T: number; upper: number; fore: number; knee: number };
function shape(l: Look): Shape {
  const b = BUILD[(l.build ?? 'man') as keyof typeof BUILD], T = (b.top - b.hip) / 0.335;
  return { ...b, T, S: [0.108 * b.w, 0.004, b.hip + 0.293 * T], upper: 0.155 * b.arm, fore: 0.13 * b.arm, knee: b.hip * 0.55 };
}
/** Turns a point about a shoulder, in the plane of the arms. */
export function turn(p: V3, S: V3, a: number, dir = false): V3 { const o = dir ? [0, 0, 0] : S, c = Math.cos(a), s = Math.sin(a), x = p[0] - o[0], z = p[2] - o[2]; return [o[0] + x * c + z * s, p[1], o[2] - x * s + z * c]; }

export function skeleton(l: Look): Skeleton {
  if (l.build === 'dino') return { swing: 0, shoulder: [0, 0, 0], pivots: [[0, 0, 0.45], [0, -0.2, 0.68], [0.1, -0.2, 0.52], [-0.1, -0.2, 0.52], [0.1, 0.02, 0.42], [-0.1, 0.02, 0.42], [0, 0.2, 0.45], [0, 0, 0], [0.11, -0.24, 0.43], [-0.11, -0.24, 0.43], [0.12, 0, 0.23], [-0.12, 0, 0.23]] };
  if (l.build === 'dog') return { swing: 0, shoulder: [0, 0, 0], pivots: [[0, 0, 0.45], [0, -0.3, 0.6], [0.09, -0.22, 0.42], [-0.09, -0.22, 0.42], [0.09, 0.24, 0.42], [-0.09, 0.24, 0.42], [0, 0.32, 0.52], [0, 0, 0], [0.09, -0.22, 0.2], [-0.09, -0.22, 0.2], [0.09, 0.24, 0.2], [-0.09, 0.24, 0.2]] };
  if (l.build === 'head') return { swing: 0, shoulder: [0, 0, 0], pivots: [[0, 0, 0.3], [0, 0, 0.3], [0.27, 0, 0.42], [-0.27, 0, 0.42], [0.1, -0.06, 0.2], [-0.1, -0.06, 0.2], [0, 0.1, 0.4], [0, 0, 0], [0.32, -0.02, 0.3], [-0.32, -0.02, 0.3], [0.1, -0.12, 0.12], [-0.1, -0.12, 0.12]] };
  const s = shape(l), swing = ANGLE - s.splay, el = turn([s.S[0] + DIR[0] * s.upper, 0, s.S[2] + DIR[2] * s.upper], s.S, swing), hx = 0.05 * s.leg, m = (p: V3): V3 => [-p[0], p[1], p[2]], leg: V3 = [hx, 0, s.hip], knee: V3 = [hx, 0, s.knee];
  return { swing, shoulder: s.S, pivots: [[0, 0, s.hip], [0, 0.012, s.top - 0.012], s.S, m(s.S), leg, m(leg), [0, 0.05 * s.dep, s.top - 0.03], [0, 0, 0], el, m(el), knee, m(knee)] };
}

const same = (a: V3): Finish['color'] => () => a;
const shade = (c: string, k: number) => { const q = rgb(c).map((v) => clamp(v * k)); return '#' + q.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); };
const grey = (c: string) => { const q = rgb(c); return Math.max(...q) - Math.min(...q) < 0.13; };

export function build(k: Sculpt, l: Look, fine: boolean) { effects(k, l); (l.build === 'dino' ? dino : l.build === 'dog' ? dog : l.build === 'head' ? giant : human)(k, l, fine); }

/** Beam (one unit long), projectile or impact star; the bone scales it to zero while idle. */
function effects(k: Sculpt, l: Look) {
  const c = l.fx ?? '#ffe2a0', a = l.atk ?? 'punch', o: Finish = { mat: FX, color: c, glow: 1, bind: rigid(FXB) }, core = { ...o, color: '#ffffff' };
  if (a === 'beam') { k.rod([0, 0, 0], [0, -1, 0], 0.03, 0.03, o); k.rod([0, 0, 0], [0, -1, 0], 0.011, 0.011, core); }
  else if (a === 'orb') { k.orb([0, 0, 0], [0.055, 0.055, 0.055], core); k.loft([[[0, -0.06, 0], 0, 0], [[0, -0.02, 0], 0.07, 0.07], [[0, 0.08, 0], 0.045, 0.045], [[0, 0.28, 0], 0, 0]], o); }
  else for (let i = 0; i < 9; i++) { const q = (i * Math.PI * 2) / 9, r = i % 2 ? 0.2 : 0.3; k.rod([0, 0, 0], [Math.cos(q) * r, -0.05, Math.sin(q) * r], 0.02, 0.02, o, [0, 1, 0], 1, 0.05); }
}

// ---- head: units of one head, chin at z = 0, crown at z = 1 ----
interface Place { hs: number; z: number; y: number; bind: Bind }
function head(k: Sculpt, l: Look, at: Place, fine: boolean, skinMat: number): Sdf {
  const { hs } = at, b = l.build ?? 'man', kid = b === 'kid', fem = b === 'woman', big = b === 'bulk' || b === 'head', skin = rgb(l.skin ?? '#e2ad88');
  const L = (f: Sdf): Sdf => (x, y, z) => f(x / hs, (y - at.y) / hs, (z - at.z) / hs) * hs, P = (x: number, y: number, z: number): V3 => [x * hs, y * hs + at.y, z * hs + at.z];
  const make = (f: Sdf, lo: V3, hi: V3, o: Omit<Finish, 'bind'> & { bind?: Bind }, h = fine ? 0.026 : 0.042) => k.solid(L(f), P(...lo), P(...hi), h * hs, { bind: at.bind, ...o }), on = (o: Omit<Finish, 'bind'>): Finish => ({ bind: at.bind, ...o });
  const jw = fem ? 0.235 : kid ? 0.28 : big ? 0.31 : 0.265, er = kid ? 0.105 : fem ? 0.092 : big ? 0.075 : 0.084, ex = kid ? 0.16 : 0.148, ez = kid ? 0.44 : 0.5, E: V3 = [ex, -0.262 - (0.084 - er) * 0.6, ez];
  const skull = [ball([0, 0.06, 0.63], [0.345, 0.42, 0.37], 0.01), ball([0, -0.1, 0.36], [jw, 0.29, 0.34], 0.12), ball([0, -0.28, 0.09], big ? 0.12 : fem ? 0.07 : 0.09, 0.1), ball([jw - 0.055, -0.03, 0.22], big ? 0.12 : 0.08, 0.12), bar([0, 0.09, 0.2], [0, 0.13, -0.3], fem ? 0.17 : big ? 0.27 : 0.2, fem ? 0.175 : big ? 0.32 : 0.215, 0.08)];
  const nose = kid ? [ball([0, -0.4, 0.33], 0.045, 0.06)] : [bar([0, -0.33, 0.53], [0, -0.44, 0.36], 0.026, fem ? 0.034 : 0.044, 0.05), ball([0.038, -0.395, 0.345], fem ? 0.026 : 0.034, 0.03)];
  const flesh = [...skull, ...(fem || kid ? [] : [bar([0, -0.335, 0.585], [0.21, -0.255, 0.585], 0.04, 0.035, 0.06)]), ball([0.2, -0.22, 0.385], 0.075, 0.09), ball([ex, -0.375, ez], [er + 0.018, 0.075, 0.062], 0.05, 0, true), ...(l.snout ? [] : nose),
    ...(l.snout ? [] : [ball([0, -0.375, 0.232], [0.088, 0.032, 0.021], 0.02), ball([0, -0.368, 0.188], [0.075, 0.034, 0.026], 0.02), bar([0, -0.408, 0.211], [0.085, -0.365, 0.213], 0.007, 0.004, 0.012, 0, true)]), ball([0.35, 0.03, 0.44], [0.032, 0.07, 0.105], 0.03)];
  const bare = lumpM(flesh), lid = (x: number, y: number, z: number) => { const d = Math.hypot(Math.abs(x) - E[0], y - E[1], z - E[2]) - er - 0.014, c = z - E[2] + (y - E[1]) * 0.12; return smax(d, Math.min(0.036 - c, c + 0.044), 0.01); };
  const hidden = l.mask === l.skin ? undefined : l.mask, skully = !!l.eyes && rgb(l.eyes)[0] < 0.2, full = !!hidden && (!l.skin || l.mat === 'metal' || skully), cowl = !!hidden && !full;
  const solid: Sdf = (x, y, z) => smin(bare(x, y, z), lid(x, y, z), 0.012), shellBase = lumpM([...skull, ball([0.2, -0.22, 0.385], 0.07, 0.09), ...(l.mat === 'metal' || l.snout ? [] : nose)]);
  const inHair = !!l.hair && !hidden && !l.hood, cover: Sdf | null = cowl ? (x, y, z) => -clay(LOWER, x, y, z) : null;
  if (!full) {
    const lip = rgb(fem ? '#a8323a' : '#9a4a40'), warm = blend(skin, [0.78, 0.25, 0.2], 0.3), flat = skinMat !== SKIN;
    make(solid, [-0.46, -0.56, -0.3], [0.46, 0.53, 1.04], { mat: skinMat, thin: true, hide: (x, y, z) => { const p = local(x, y, z); return (!!cover && cover(...p) < -0.05) || (inHair && scalp(...p) < -0.05); }, color: (x, y, z) => {
      const [px, py, pz] = local(x, y, z), ax = Math.abs(px); if (flat) return skin; let c = blend(skin, warm, 0.75 * Math.exp(-((ax - 0.2) ** 2 + (pz - 0.35) ** 2) * 60) * (py < 0 ? 1 : 0) + (py < -0.4 ? 0.5 : 0) + (ax > 0.33 && py < 0.12 ? 0.6 : 0));
      if (!l.snout) c = blend(c, lip, (fem ? 0.85 : 0.5) * smooth(0.1, 0.05, ax) * smooth(0.055, 0.03, Math.abs(pz - 0.21)) * (py < -0.33 ? 1 : 0)); return blend(c, [skin[0] * 0.55, skin[1] * 0.4, skin[2] * 0.4], 0.45 * Math.exp(-(((ax - ex) / 0.11) ** 2 + ((pz - ez) / 0.07) ** 2)) * (py < -0.2 ? 1 : 0));
    } });
  }
  function local(x: number, y: number, z: number): V3 { return [x / hs, (y - at.y) / hs, (z - at.z) / hs]; }
  // eyes
  const glowing = l.eyes && !l.visor;
  if (l.visor) make((x, y, z) => smax(shellBase(x, y, z) - 0.05, Math.max(Math.abs(z - 0.505) - 0.05 + Math.max(0, Math.abs(x) - 0.12) * 0.06, y - 0.02), 0.02), [-0.5, -0.56, 0.4], [0.5, 0.1, 0.62], { mat: GLOW, color: l.visor, glow: 0.55 });
  else if (!hidden) for (const s of [-1, 1]) k.orb(P(s * E[0], E[1], E[2]), [er * hs, er * hs, er * hs], on(glowing ? { mat: GLOW, color: l.eyes!, glow: 0.42 } : { mat: EYE, color: iris(l) }), 16);
  if (!hidden && !l.visor && !l.snout) for (const s of [-1, 1]) { const y = fem || kid ? -0.335 : -0.375, c = l.hair?.[1] ?? l.beard ?? shade(l.skin ?? '#8a6a50', 0.35), t = fem ? 0.012 : 0.02; k.loft([[P(s * 0.06, y - 0.004, ez + 0.112), 0, 0], [P(s * 0.08, y, ez + 0.118), t * hs, 0.016 * hs], [P(s * 0.16, y + 0.022, ez + 0.137), t * hs * 0.9, 0.015 * hs], [P(s * 0.235, y + 0.085, ez + 0.112), 0, 0]], on({ mat: HAIR, color: shade(c, 0.75) }), [0, 0, 1], 6, 1, 2); }
  if (fem && !hidden && !glowing && !l.visor) for (const s of [-1, 1]) k.loft([[P(s * (ex - er * 0.8), -0.32, ez + 0.02), 0, 0], [P(s * ex, -0.262 - er - 0.018, ez + 0.042), 0.008 * hs, 0.008 * hs], [P(s * (ex + er * 1.05), -0.275, ez + 0.03), 0, 0]], on({ mat: HAIR, color: '#1a1210' }), [0, 0, 1], 5, 1, 3);
  // masks
  if (hidden) {
    const metal = l.mat === 'metal', M: Sdf = (x, y, z) => {
      let d = shellBase(x, y, z) - 0.026; const ax = Math.abs(x);
      if (cowl) return Math.max(smax(d, -clay(LOWER, x, y, z), 0.02), -shellBase(x, y, z) - 0.02);
      if (skully) { d = smax(d, -clay(ball([0.145, -0.42, 0.49], [0.1, 0.14, 0.085], 0), ax, y, z), 0.03); d = smax(d, -clay(ball([0, -0.45, 0.34], [0.035, 0.08, 0.05], 0), ax, y, z), 0.02); if (y < -0.2 && z < 0.27) d += 0.02 * smooth(0.6, 1, Math.abs(Math.sin(x * 36))) * smooth(0.17, 0.12, ax) * smooth(0.06, 0.03, Math.abs(z - 0.19)); return d; }
      if (!metal) return d;
      const jaw = Math.abs(ax - 0.2 - (z - 0.2) * 0.12); if (y < -0.1 && z < 0.76) { d += 0.022 * smooth(0.02, 0.006, jaw) * (z > 0.02 ? 1 : 0) + 0.022 * smooth(0.02, 0.006, Math.abs(z - 0.74 + ax * 0.3)) * (ax < 0.26 ? 1 : 0); d += 0.05 * smooth(0.06, 0.03, Math.abs(z - 0.49)) * smooth(0.27, 0.23, ax) * smooth(0.03, 0.05, ax); d += 0.025 * smooth(0.016, 0.006, Math.abs(z - 0.2)) * smooth(0.13, 0.1, ax); d -= 0.03 * smooth(0.05, 0.02, Math.abs(z - 0.565 - ax * 0.15)) * smooth(0.3, 0.24, ax); }
      return d - 0.035 * smooth(0.12, 0.08, Math.hypot(y - 0.03, z - 0.45)) * (ax > 0.2 ? 1 : 0);
    };
    make(M, [-0.48, -0.58, -0.3], [0.48, 0.56, 1.08], { mat: metal ? STEEL : skully ? BONE : SUIT, color: hidden });
    if (l.eyes && !skully) { const r = metal ? [0.092, 0.024] : cowl ? [0.085, 0.04] : [0.125, 0.082], tilt = metal ? 0.12 : 0.38; make((x, y, z) => { const u = Math.abs(x) - 0.155, v = z - 0.505, a = u * Math.cos(tilt) + v * Math.sin(tilt), c = v * Math.cos(tilt) - u * Math.sin(tilt); return smax(shellBase(x, y, z) - (metal ? 0.008 : 0.044), Math.max((Math.hypot(a / r[0], c / r[1]) - 1) * r[1], y), 0.012); }, [-0.4, -0.56, 0.36], [0.4, 0, 0.66], { mat: GLOW, color: l.eyes, glow: metal ? 0.6 : 0.3 }, fine ? 0.02 : 0.034);
      if (!metal && !cowl) make((x, y, z) => { const u = Math.abs(x) - 0.155, v = z - 0.505, a = u * Math.cos(tilt) + v * Math.sin(tilt), c = v * Math.cos(tilt) - u * Math.sin(tilt); return smax(shellBase(x, y, z) - 0.036, Math.max((Math.hypot(a / 0.15, c / 0.105) - 1) * 0.105, y), 0.012); }, [-0.42, -0.56, 0.34], [0.42, 0, 0.68], { mat: SUIT, color: '#0c0c10' }, fine ? 0.022 : 0.036); }
  }
  if (l.snout) {
    const c = l.snout, beak = b !== 'kid' && !l.tail && l.mask === undefined && !!l.wings, f = lumpM(beak ? [bar([0, -0.28, 0.4], [0, -0.68, 0.24], 0.13, 0.02, 0.02)] : [bar([0, -0.2, 0.32], [0, kid ? -0.5 : -0.6, 0.27], 0.2, 0.115, 0.05), bar([0, -0.2, 0.17], [0, kid ? -0.42 : -0.5, 0.15], 0.14, 0.08, 0.02)]);
    make(f, [-0.3, -0.8, 0], [0.3, 0.05, 0.6], { mat: beak ? BONE : skinMat === FUR ? FUR : SKIN, color: c }); if (!beak) k.orb(P(0, kid ? -0.6 : -0.69, 0.33), [0.06 * hs, 0.04 * hs, 0.045 * hs], on({ mat: BONE, color: '#1a1212' }));
  }
  // hair
  function scalp(x: number, y: number, z: number) { return Math.min((0.82 - (y + 0.4) * 0.86 - z) / 1.32, Math.max(0.06 - y, 0.14 - z)); }
  const comb = (x: number, y: number, z: number, n = 17) => 0.013 * Math.sin(Math.atan2(x, y + 0.02) * n + Math.sin(z * 8 + x * 5) * 1.3) + 0.006 * Math.sin(Math.atan2(x, y) * n * 2.3 + z * 6);
  if (l.hair && !l.hood && !full) {
    const [style, c] = l.hair, dome = [skull[0], skull[1]], under = !!l.hat && l.hat[0] !== 'crown' && l.hat[0] !== 'horns' && l.hat[0] !== 'ears', o = { mat: HAIR, color: c }, cap = lumpM(dome), mop: Clay[] = [];
    if (style === 'short') mop.push(bar([0.03, -0.3, 0.93], [0.1, 0.06, 1.03], 0.085, 0.08, 0.06), bar([0.2, -0.2, 0.88], [0.24, 0.12, 0.88], 0.07, 0.09, 0.07));
    if (style === 'long') mop.push(bar([0.15, 0.24, 0.72], [0.17, 0.36, 0.05], 0.24, 0.2, 0.08), bar([0.17, 0.36, 0.05], [0.13, 0.42, -0.62], 0.2, 0.08, 0.06), bar([0.33, -0.06, 0.66], [0.38, -0.03, 0.12], 0.085, 0.09, 0.05), bar([0.38, -0.03, 0.12], [0.33, -0.16, -0.42], 0.09, 0.03, 0.05), bar([0.05, -0.27, 0.95], [0.27, -0.23, 0.76], 0.08, 0.07, 0.05));
    if (style === 'bob') mop.push(bar([0.13, 0.22, 0.72], [0.15, 0.27, 0.12], 0.25, 0.2, 0.08), bar([0.33, -0.02, 0.66], [0.35, -0.08, 0.1], 0.1, 0.105, 0.06), bar([0.04, -0.28, 0.93], [0.27, -0.25, 0.74], 0.085, 0.08, 0.05));
    if (style === 'bun') mop.push(ball([0, 0.4, 0.98], 0.17, 0.05), bar([0.03, -0.28, 0.93], [0.2, 0.1, 0.98], 0.07, 0.07, 0.06));
    const locks = mop.length ? lumpM(mop) : null, thick = style === 'mohawk' ? 0.014 : 0.042;
    make((x, y, z) => { let d = smax(cap(x, y, z) - thick, scalp(x, y, z), 0.03); if (locks) { let m = locks(x, y, z); if (under) m = smax(m, z - 0.72, 0.05); d = smin(d, m, 0.05); } return d + comb(x, y, z) * (style === 'mohawk' ? 0.2 : 1); }, [-0.56, -0.5, style === 'long' ? -0.78 : -0.16], [0.56, 0.7, 1.18], o);
    if (style === 'mohawk') make((x, y, z) => smax(Math.abs(x) - 0.05 + z * 0.012, Math.hypot(y - 0.06, z - 0.6) - 0.64 - 0.05 * Math.sin(Math.atan2(y - 0.06, z - 0.6) * 15), 0.05) + 0.01 * Math.sin(Math.atan2(y, z - 0.5) * 34), [-0.12, -0.6, 0.78], [0.12, 0.8, 1.34], o);
  }
  if (l.beard) { const f = lumpM([skull[1], skull[2], skull[3]]), chin = l.build === 'bulk' ? bar([0, -0.27, 0.08], [0, -0.33, -0.14], 0.17, 0.06, 0.08) : bar([0, -0.28, 0.08], [0, -0.31, -0.02], 0.12, 0.06, 0.08), lipM = ball([0, -0.42, 0.2], [0.09, 0.1, 0.034], 0), tash = bar([0, -0.4, 0.268], [0.11, -0.345, 0.225], 0.03, 0.018, 0.02);
    make((x, y, z) => { const ax = Math.abs(x); let d = smax(f(x, y, z) - 0.03, Math.max(z - 0.23 - ax * 0.75 - (ax > 0.2 ? 0.12 : 0), y - 0.03), 0.03); d = smin(d, clay(chin, ax, y, z), 0.06); d = smax(d, -clay(lipM, ax, y, z), 0.02); return smin(d, clay(tash, ax, y, z), 0.02) + 0.008 * Math.sin(ax * 60 + z * 14); }, [-0.4, -0.56, -0.28], [0.4, 0.08, 0.52], { mat: HAIR, color: l.beard }); }
  // headwear
  if (l.hood) { const bell = [ball([0, 0.1, 0.6], [0.45, 0.53, 0.53], 0.01), bar([0, 0.13, 0.15], [0, 0.1, -0.32], 0.4, 0.6, 0.2)], o = lumpM(bell), open = ball([0, -0.62, 0.5], [0.33, 0.6, 0.47], 0);
    make((x, y, z) => { const d = o(x, y, z) + 0.012 * Math.sin(Math.atan2(x, -y) * 7 + z * 5) * smooth(0.6, 0, z); return Math.max(smax(smax(d, -d - 0.1, 0.02), -clay(open, x, y, z), 0.05), -0.36 - z); }, [-0.78, -0.72, -0.4], [0.78, 0.86, 1.2], { mat: CLOTH, color: l.hood, bind: (x, y, z, w) => { const t = smooth(-0.3, 0.1, local(x, y, z)[2]); w[0] = HEAD; w[1] = TORSO; w[2] = 0; w[3] = t; w[4] = 1 - t; w[5] = 0; } }, fine ? 0.034 : 0.055); }
  if (l.hat) {
    const [h, c] = l.hat, me = { mat: STEEL, color: c }, felt = { mat: LEATHER, color: c }, dome = lumpM([skull[0], skull[1]]);
    if (h === 'cowboy' || h === 'fedora') { const R = h === 'cowboy' ? 0.82 : 0.6, curl = h === 'cowboy' ? 0.26 : 0.05;
      k.sheet(32, 5, (u, v) => { const a = -u * Math.PI * 2, r = 0.33 + (R - 0.33) * v; return P(Math.cos(a) * r, 0.04 + Math.sin(a) * r * 1.02, 0.8 + curl * v * v * Math.cos(a) ** 2 - 0.05 * v * Math.sin(a) ** 2); }, on(felt));
      make((x, y, z) => smax(Math.hypot(x / 0.98, (y - 0.04) / 1.1) - 0.39 + (z - 0.8) * 0.16, Math.max(0.78 - z, z - 1.24 + 0.12 * Math.exp(-x * x * 90) + Math.abs(x) * 0.12), 0.08), [-0.5, -0.5, 0.72], [0.5, 0.58, 1.34], felt); make((x, y, z) => Math.max(Math.hypot(x / 0.98, (y - 0.04) / 1.1) - 0.405, Math.abs(z - 0.85) - 0.04), [-0.5, -0.5, 0.76], [0.5, 0.58, 0.94], { mat: LEATHER, color: '#17110d' }); }
    if (h === 'cap') { make((x, y, z) => smax(dome(x, y, z) - 0.065, 0.74 - z - y * 0.12, 0.02), [-0.48, -0.5, 0.6], [0.48, 0.62, 1.14], felt); k.sheet(16, 4, (u, v) => { const a = -Math.PI * (0.12 + 0.76 * u); return P(Math.cos(a) * 0.36 * (1 + v * 0.05), -0.02 + Math.sin(a) * (0.36 + 0.3 * v), 0.77 - v * 0.07 - Math.cos(a) ** 2 * 0.06); }, on(felt)); }
    if (h === 'crown') { k.sheet(56, 4, (u, v) => { const a = -u * Math.PI * 2, peak = 0.13 + 0.2 * Math.abs(Math.cos(a * 4)) ** 3 * (0.65 + 0.35 * -Math.sin(a)); return P(Math.cos(a) * (0.4 + v * 0.035), 0.04 + Math.sin(a) * (0.46 + v * 0.035), 0.76 + v * peak); }, on(me)); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2; k.orb(P(Math.cos(a) * 0.425, 0.04 + Math.sin(a) * 0.485, 0.82), [0.03 * hs, 0.03 * hs, 0.035 * hs], on({ mat: GEM, color: '#d83a4a', glow: 0.1 }), 8); } }
    if (h === 'helm' || h === 'wings') { make((x, y, z) => { const d = dome(x, y, z), ax = Math.abs(x), edge = Math.min((0.67 - z) / 1, Math.max(y + 0.06 + (0.4 - z) * 0.35, 0.12 - z)); let q = smax(smax(d - 0.075, -d + 0.012, 0.01), edge, 0.02); q = smin(q, smax(d - 0.11, Math.max(ax - 0.035, 0.66 - z), 0.02), 0.02); return smin(q, smax(d - 0.1, Math.abs(edge + 0.028) - 0.022, 0.015), 0.012); }, [-0.52, -0.56, 0.04], [0.52, 0.64, 1.16], me); }
    if (h === 'wings') for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.loft([[P(s * 0.4, -0.02 + i * 0.05, 0.62), 0, 0], [P(s * (0.44 + i * 0.01), 0.06 + i * 0.09, 0.82 - i * 0.03), 0.055 * hs, 0.014 * hs], [P(s * (0.5 + i * 0.015), 0.2 + i * 0.13, 1.12 - i * 0.09), 0.05 * hs, 0.01 * hs], [P(s * (0.5 + i * 0.02), 0.34 + i * 0.13, 1.36 - i * 0.15), 0, 0]], on({ mat: CLOTH, color: '#f2efe6' }), [0, 1, 0], 8, 1, 2);
    if (h === 'horns') for (const s of [-1, 1]) k.loft([[P(s * 0.17, -0.24, 0.84), 0.075 * hs, 0.075 * hs], [P(s * 0.3, -0.36, 1.02), 0.066 * hs, 0.066 * hs], [P(s * 0.36, -0.34, 1.24), 0.052 * hs, 0.052 * hs], [P(s * 0.33, -0.16, 1.45), 0.034 * hs, 0.034 * hs], [P(s * 0.27, 0.06, 1.58), 0, 0]], on({ mat: BONE, color: c }), [0, 1, 0], 10, 1, 3);
    if (h === 'ears') for (const s of [-1, 1]) k.loft([[P(s * 0.2, 0.04, 0.8), 0.13 * hs, 0.1 * hs], [P(s * 0.25, 0.03, 1.02), 0.09 * hs, 0.06 * hs], [P(s * 0.27, 0.02, 1.25), 0, 0]], on({ mat: hidden ? SUIT : skinMat === FUR ? FUR : SKIN, color: c }), [1, 0, 0], 10, 1, 3);
  }
  const all = lumpM(skull); return L(all);
}
const LOWER = ball([0, -0.46, 0.17], [0.23, 0.36, 0.235], 0);
const lumpM = (c: Clay[]): Sdf => (x, y, z) => lump(c, Math.abs(x), y, z);
const iris = (l: Look) => ['#5a3a22', '#3a6a8a', '#4a6a3a', '#6a4a2a'][(l.suit.charCodeAt(2) + l.suit.charCodeAt(4)) % 4];

// ---- body ----
function human(k: Sculpt, l: Look, fine: boolean) {
  const s = shape(l), b = l.build ?? 'man', bulk = b === 'bulk', fem = b === 'woman', kid = b === 'kid', { S, T, w, dep, hip, top, knee, upper, fore } = s, t = s.l, g = s.leg, hx = 0.05 * g, Z = (q: number) => hip + (q - 0.5) * T, A = (q: number, y = 0, off = 0): V3 => [S[0] + DIR[0] * q + DIR[2] * off, S[1] + y, S[2] + DIR[2] * q - DIR[0] * off];
  const wrist = upper + fore, V = knee / 0.275, metal = l.mat === 'metal', armoured = metal && !!l.mask && l.mask !== l.skin, steel = metal && !armoured && !!l.skin && grey(l.skin), plated = metal && !steel, furry = !!l.tail && (!!l.snout || l.hat?.[0] === 'ears');
  const skinMat = steel ? STEEL : l.mat === 'crystal' ? GEM : l.mat === 'rock' ? STONE : furry ? FUR : SKIN, cloth = l.coat || l.shamble ? CLOTH : SUIT;
  const torso: Clay[] = [ball([0, 0.004, Z(0.505)], [0.088 * (fem ? 1 : (w + 1) / 2) * (fem ? 1 : 0.96), 0.062 * dep, 0.062 * T], 0.02), ball([0, 0, Z(0.605)], [0.072 * s.waist, 0.052 * dep, 0.085 * T], 0.06), ball([0, 0.004, Z(0.715)], [0.1 * w, 0.068 * dep, 0.105 * T], 0.055), ball([0.072 * w, 0.02 * dep, Z(0.7)], [0.036 * w, 0.044 * dep, 0.075 * T], 0.04),
    bar([0, 0.022, Z(0.845)], [0.088 * w, 0.014, Z(0.803)], 0.03 * dep, 0.026 * t ** 0.6, 0.035), ball([0.041 * g, 0.022 * dep, Z(0.488)], [0.043 * g, 0.041 * dep ** 0.7, 0.052], 0.04), bar([0, 0.014, Z(0.79)], [0, 0.004, top + 0.03], (fem ? 0.027 : bulk ? 0.05 : 0.033) * (kid ? 1.05 : 1), (fem ? 0.026 : bulk ? 0.045 : 0.032) * (kid ? 1.05 : 1), 0.03),
    fem ? ball([0.036, -0.052, Z(0.728)], [0.031, 0.034, 0.033], 0.022) : ball([0.046 * w, -0.04 * dep, Z(0.748)], [0.047 * w, 0.03 * dep, 0.036 * T], 0.016)];
  if (!fem && !kid) for (const [z, r] of [[0.66, 0.019], [0.625, 0.018], [0.59, 0.017]]) torso.push(ball([0.021 * s.waist, -0.044 * dep, Z(z)], [r * s.waist, 0.014 * dep, 0.018 * T], 0.009));
  const R = 0.7 + 0.3 * t, arm: Clay[] = [bar(A(-0.004), A(0.05), 0.04 * t ** 0.8, 0.032 * t, 0.012, ARM_L), bar(A(0.045, -0.009), A(upper * 0.8, -0.006), 0.026 * t, 0.024 * t, 0.018, ARM_L), bar(A(0.04, 0.012), A(upper, 0.005), 0.024 * t, 0.021 * t, 0.018, ARM_L), bar(A(upper), A(upper + fore * 0.36, -0.002), 0.023 * t, 0.027 * t, 0.018, FORE_L), bar(A(upper + fore * 0.36, -0.002), A(wrist), 0.027 * t, 0.0165 * R, 0.014, FORE_L)];
  const leg: Clay[] = [bar([hx, 0.004, hip - 0.03 * V], [hx * 1.04, -0.004, knee + 0.03 * V], 0.051 * g, 0.033 * g, 0.012, LEG_L), bar([hx * 1.2, -0.012, hip - 0.06 * V], [hx * 1.1, -0.014, knee + 0.06 * V], 0.032 * g, 0.026 * g, 0.03, LEG_L), ball([hx * 1.04, -0.01, knee], 0.031 * g, 0.022, SHIN_L), bar([hx * 1.08, 0.014 * g, knee - 0.055 * V], [hx * 1.08, 0.008, 0.085 * V], 0.034 * g, 0.02 * g, 0.022, SHIN_L), bar([hx * 1.05, -0.004, knee - 0.02 * V], [hx * 1.08, 0.002, 0.06], 0.026 * g, 0.018 * g, 0.018, SHIN_L),
    bar([hx * 1.08, 0.02, 0.024], [hx * 1.12, -0.03 * R, 0.026], 0.022 * g, 0.024 * g, 0.02, SHIN_L), bar([hx * 1.12, -0.03 * R, 0.022], [hx * 1.2, -0.078 * R, 0.013], 0.022 * g, 0.016 * g, 0.016, SHIN_L)];
  // last sample, shared with the garment regions
  let dT = 0, dA = 0, dL = 0, q = 0, X = 0;
  const body: Sdf = (x, y, z) => { X = Math.abs(x); dT = lump(torso, X, y, z); dA = lump(arm, X, y, z); dL = smax(lump(leg, X, y, z), 0.002 - z, 0.008); q = (X - S[0]) * DIR[0] + (z - S[2]) * DIR[2]; return smin(smin(dT, dA, 0.028 * R), dL, 0.026); };
  const acc = new Float32Array(12), bind: Bind = (x, y, z, o) => {
    acc.fill(0); const f = 1 / (0.013 * (bulk ? 1.5 : 1)), add = (c: Clay, px: number, bone: number) => { acc[bone] += Math.exp(-Math.max(-0.03, clay(c, px, y, z)) * f); }; for (const c of torso) { add(c, x, TORSO); add(c, -x, TORSO); }
    const side = x > 0 ? 0 : 1; for (const c of arm) add(c, Math.abs(x), c.bone + side); for (const c of leg) { add(c, x, c.bone); add(c, -x, c.bone + 1); } let sum = 0;
    for (let i = 0; i < 3; i++) { let m = 0; for (let j = 1; j < 12; j++) if (acc[j] > acc[m]) m = j; o[i] = m; o[i + 3] = acc[m]; sum += acc[m]; acc[m] = 0; } for (let i = 3; i < 6; i++) o[i] /= sum || 1;
  };
  const reach = A(wrist)[0] + 0.05, lo: V3 = [-reach, -0.115 * dep - 0.03, -0.02], hi: V3 = [reach, 0.09 * dep + 0.045, top + 0.05], H = fine ? 0.0105 : 0.0155, face: Place = { hs: s.hs, z: top + (kid ? 0 : 0.002), y: -0.006, bind: (_x, _y, z, o) => { const v = smooth(top - 0.03, top + 0.012, z); o[0] = HEAD; o[1] = TORSO; o[2] = 0; o[3] = v; o[4] = 1 - v; o[5] = 0; } };
  const skullAt = (x: number, y: number, z: number) => Math.hypot(x / 0.36, (y - face.y - 0.02 * s.hs) / 0.43, (z - top - 0.55 * s.hs) / 0.5) * 0.38 - 0.38 * s.hs; k.occluder = (x, y, z) => Math.min(body(x, y, z), skullAt(x, y, z));
  // clothes: every region is a signed distance that is negative where the garment covers the body
  const skin = l.skin ?? '#e2ad88', suit = l.suit, arms = l.arms ?? suit, legs = l.legs ?? suit, boots = l.boots ?? (legs === skin ? skin : shade(legs, 0.55)), gloves = l.gloves ?? skin, bareC = (c: string) => c === skin && !armoured, waist = Z(0.552), bootTop = l.boots ? knee * 0.74 : knee * 0.34, gloveAt = upper + fore * 0.42, collar = l.mask && l.mask !== l.skin ? top + 0.028 : Z(0.822);
  const throat = fem ? 0.028 : bulk ? 0.05 : 0.035, neckline = (z: number, y: number) => (z - collar - y * 0.35 - 2.2 * Math.max(0, Math.hypot(X, y - 0.008) - throat)) * 0.6; // a cone: low at the throat, clear of the shoulders
  const inArm = (e = 0) => Math.max(0.014 - e - q, (dA - dT) * 0.5), reg = {
    torso: (z: number, y: number, e: number) => Math.max(-inArm(), waist - e - z, neckline(z, y)), arm: (_z: number, _y: number, e: number) => Math.max(inArm(e), q - (l.gloves && !bareC(gloves) ? gloveAt + 0.012 : wrist - 0.006)), leg: (z: number, _y: number, e: number) => Math.max(z - waist - e, bareC(boots) ? 0.05 - z : bootTop - 0.012 - z, -inArm()),
  }, covers: ((x: number, y: number, z: number) => number)[] = [];
  const gowned = !!l.coat && (fem || kid), under = (x: number, y: number, z: number) => gowned && z < waist - 0.03 && z > 0.13 && (body(x, y, z), inArm() > 0); // legs a closed skirt hides for good
  const wear = (off: number, region: (z: number, y: number, x: number) => number, o: Omit<Finish, 'bind'>, box: [V3, V3] = [lo, hi], h = H, e = 0.004) => { k.solid((x, y, z) => { const d = body(x, y, z); return smax(d - off, region(z, y, x), e); }, box[0], box[1], h, { bind, hide: (x, y, z) => body(x, y, z) < off - 0.011 || under(x, y, z), ...o }); if (o.mat !== GLOW) covers.push((x, y, z) => { body(x, y, z); return region(z, y, x); }); };
  const zone = (z0: number, z1: number): [V3, V3] => [[lo[0], lo[1], z0], [hi[0], hi[1], z1]], groups = new Map<string, ('torso' | 'arm' | 'leg')[]>(); for (const [n, c] of [['torso', suit], ['arm', arms], ['leg', legs]] as const) if (!bareC(c)) groups.set(c, [...(groups.get(c) ?? []), n]);
  if (plated) {
    const has = (n: 'torso' | 'arm' | 'leg') => !bareC({ torso: suit, arm: arms, leg: legs }[n]), parts = (['torso', 'arm', 'leg'] as const).filter(has); wear(0.002, (z, y) => Math.min(...parts.map((n) => reg[n](z, y, 0.012))), { mat: SUIT, color: '#1d2026' });
    const pl = (c: string): Omit<Finish, 'bind'> => ({ mat: STEEL, color: c }), e = 0.007, gap = 0.005;
    if (has('torso')) { wear(0.014, (z, y) => Math.max(-inArm(), Z(0.665) - X * 0.25 - z, z - Z(0.812) - y * 0.3, gap * 0.6 - X), pl(suit), zone(Z(0.6), hi[2]), H, e); wear(0.009, (z) => Math.max(-inArm(), Math.abs(z - Z(0.61)) - 0.045 * T, 0.004 - Math.abs(z - Z(0.61))), pl(shade(arms === skin ? suit : arms, 0.9)), zone(Z(0.52), Z(0.7)), H, e); }
    if (has('leg')) { wear(0.013, (z) => Math.max(z - Z(0.548), hip - 0.035 - X * 0.5 - z, -inArm()), pl(suit), zone(hip - 0.09, Z(0.6)), H, e); wear(0.011, (z) => Math.max(z - hip + 0.045 + X * 0.45, knee + 0.035 - z, -inArm()), pl(legs), zone(knee, hip + 0.02), H, e); wear(0.017, (z, y) => Math.max(Math.abs(z - knee) - 0.024, y - 0.004), pl(boots), zone(knee - 0.05, knee + 0.05), H, e); wear(0.014, (z) => Math.max(z - knee + 0.03, 0.062 - z), pl(boots), zone(0, knee), H, e); }
    if (has('arm')) { wear(0.018, () => Math.max(inArm(0.05), q - 0.052), pl(suit), zone(S[2] - 0.12, hi[2]), H, e); wear(0.009, () => Math.max(inArm(), 0.062 - q, q - upper + 0.018), pl(arms), zone(S[2] - 0.25, hi[2]), H, e); wear(0.014, () => Math.max(inArm(), upper + 0.02 - q, q - wrist + 0.004), pl(gloves === skin ? arms : gloves), zone(S[2] - 0.35, hi[2]), H, e); }
  } else for (const [c, parts] of groups) wear(0.0045, (z, y) => Math.min(...parts.map((n) => reg[n](z, y, parts.length > 1 ? 0.01 : 0))), { mat: cloth, color: c });
  if (!bareC(boots)) { const o = { mat: plated ? STEEL : LEATHER, color: boots }; wear(plated ? 0.012 : 0.0085, (z) => z - (plated ? 0.055 : bootTop), o, zone(lo[2], bootTop + 0.03)); if (l.boots && !plated) wear(0.014, (z) => Math.abs(z - bootTop + 0.008) - 0.011, o, zone(bootTop - 0.05, bootTop + 0.04)); wear(0.0125, (z) => z - 0.009, { mat: LEATHER, color: shade(boots, 0.35) }, zone(lo[2], 0.04)); }
  if (l.gloves && !bareC(gloves) && !plated) { wear(0.0075, () => Math.max(inArm(), gloveAt - q, q - wrist - 0.004), { mat: LEATHER, color: gloves }); wear(0.0125, () => Math.max(inArm(), Math.abs(q - gloveAt - 0.01) - 0.01), { mat: LEATHER, color: gloves }); }
  if (l.belt || (suit !== legs && !plated && !l.coat)) { const c = l.belt ?? '#3a2a1e', z0 = waist + 0.002; wear(0.013, (z) => Math.max(Math.abs(z - z0) - 0.013, -inArm()), { mat: LEATHER, color: l.belt ? shade(c, 0.8) : c }, zone(z0 - 0.05, z0 + 0.05)); const y = front(0, z0) - 0.013; k.rod([0, y + 0.006, z0], [0, y - 0.007, z0], 0.021 * R, 0.015, { mat: STEEL, color: l.belt ?? '#b09a60', bind: rigid(TORSO) }, [1, 0, 0], 4); }
  if (l.stripe && !plated) { const v = (z: number) => Z(0.7) + X * 0.42 - z; wear(0.0085, (z, y) => Math.max(-inArm(), Math.abs(v(z)) - 0.0135, z - collar - y * 0.35), { mat: cloth, color: l.stripe }, zone(Z(0.62), Z(0.84)), fine ? 0.008 : 0.013); }
  if (l.pads) for (const [o, r] of [[0.027, 0.045], [0.019, 0.075]]) wear(o, () => Math.max(inArm(0.06), -0.045 - q, q - r), { mat: STEEL, color: l.pads }, zone(S[2] - 0.14, hi[2]), H, 0.006);
  function front(x: number, z: number) { let y = -0.2 * dep; for (let i = 0; i < 24; i++) { const d = body(x, y, z); if (d < 0.0008) break; y += d * 0.8; } return y; }
  if (l.chest) { const z = Z(0.745), y = front(0, z) - (plated ? 0.013 : 0.005), r = 0.021 * R; k.orb([0, y + 0.002, z], [r, 0.007, r], { mat: GLOW, color: l.chest, glow: 0.75, bind: rigid(TORSO) }); k.sheet(24, 6, (u, v) => { const a = -u * Math.PI * 2, c = v * Math.PI * 2, m = r * 1.15 + Math.cos(c) * 0.0045; return [Math.cos(a) * m, y + 0.001 + Math.sin(c) * 0.0065, z + Math.sin(a) * m]; }, { mat: STEEL, color: plated ? '#8a9096' : '#c9a24a', bind: rigid(TORSO) }); }
  // skin that still shows
  k.solid(body, lo, hi, H, { mat: skinMat, color: same(rgb(skin)), bind, thin: true, hide: (x, y, z) => under(x, y, z) || covers.some((c) => c(x, y, z) < -0.007) });
  hands(k, s, l, fine, plated || steel ? STEEL : !bareC(gloves) ? LEATHER : skinMat, gloves, bind);
  k.occluder = body; const skull = head(k, l, face, fine, skinMat); k.occluder = (x, y, z) => Math.min(body(x, y, z), skull(x, y, z));
  // cloth that hangs
  if (l.cape) {
    const c = l.cape, W = 0.128 * w + (kid ? 0.01 : 0), back = 0.062 * dep + 0.016, z0 = top - 0.022, drop = z0 - (l.fly ? 0.1 : 0.05);
    k.sheet(fine ? 40 : 24, fine ? 26 : 14, (u, v) => { const a = u * 2 - 1, m = smooth(0, 0.5, v), f = Math.cos(a * 11 + v * 1.5) * 0.6 + Math.cos(a * 19 + 1) * 0.25; return [a * W * (0.8 + 0.2 * smooth(0, 0.12, v) + v * 0.42) + Math.sin(a * 11) * 0.006 * m, back - 0.03 * (1 - smooth(0, 0.14, v)) - a * a * 0.062 * dep * (1 - v * 0.75) + v * 0.055 + f * 0.0135 * m, z0 + 0.008 - Math.abs(a) ** 2.4 * 0.04 * (1 - v) - v * drop - Math.abs(f) * 0.006 * v]; },
      { mat: CLOTH, color: c, bind: rigid(CAPE), bindUv: (_u, v) => (_x, _y, _z, o) => { const m = smooth(0.02, 0.22, v); o[0] = CAPE; o[1] = TORSO; o[2] = 0; o[3] = m; o[4] = 1 - m; o[5] = 0; }, swayUv: (_u, v) => v * v });
    wear(0.017, (z, y) => Math.max(-inArm(0.03), Z(0.8) + X * 0.05 - Math.max(y * 0.35, y * 1.5) - z, z - top + 0.004), { mat: CLOTH, color: c }, zone(Z(0.62), hi[2])); for (const m of [-1, 1]) k.orb([m * 0.05 * w, front(0.05 * w, Z(0.8)) - 0.017, Z(0.8)], [0.012, 0.007, 0.012], { mat: STEEL, color: '#d0a648', bind: rigid(TORSO) }, 10);
  }
  if (l.coat) {
    const c = l.coat, gown = fem || kid, z0 = waist + 0.018, hem = gown ? 0.045 : knee * 0.62, R0 = 0.079 * s.waist + 0.012, R1 = gown ? 0.165 : 0.118 * g + 0.035, gap = gown ? 0 : 0.2;
    k.sheet(fine ? 60 : 36, fine ? 20 : 11, (u, v) => { const a = gap * (0.3 + v) + u * (Math.PI * 2 - 2 * gap * (0.3 + v)), m = smooth(0.08, 0.7, v), r = R0 + (0.106 * g + 0.012 - R0) * smooth(0, 0.24, v) + (R1 - 0.106 * g - 0.012) * v ** 1.3, f = Math.cos(a * 9) * 0.6 + Math.cos(a * 15 + 2) * 0.3; const z = z0 - v * (z0 - hem); let x = -Math.sin(a) * (r + f * 0.011 * m), y = -Math.cos(a) * (r * (0.92 + 0.04 * v) * (dep * 0.4 + 0.62) + f * 0.011 * m) + 0.004; if (v < 0.6) for (let i = 0; i < 6; i++) { const d = 0.017 - (body(x, y, z), Math.min(dT, dL)); if (d <= 0) break; x -= Math.sin(a) * d; y -= Math.cos(a) * d; } return [x, y, z]; },
      { mat: CLOTH, color: c, bind: rigid(TORSO), swayUv: (_u, v) => v * 0.45, bindUv: (_u, v) => (x, _y, _z, o) => { const m = smooth(0.08, 0.55, v) * 0.9, r = smooth(-0.07, 0.07, x); o[0] = LEG_L; o[1] = LEG_R; o[2] = TORSO; o[3] = m * r; o[4] = m * (1 - r); o[5] = 1 - m; } });
  }
  if (l.tail) { const y = 0.075 * dep, z = hip, o: Finish = { mat: furry ? FUR : skinMat, color: l.tail, bind: rigid(CAPE) }, r = furry ? 1.5 : 1; k.loft([[[0, y - 0.04, z], 0.016, 0.016], [[0, y + 0.05, z - 0.05], 0.018 * r, 0.018 * r], [[0, y + 0.13, z - 0.16], 0.02 * r, 0.02 * r], [[0, y + 0.22, z - 0.2], 0.016 * r, 0.016 * r], [[0, y + 0.3, z - 0.13], 0, 0]], { ...o, swayUv: (_u, v) => v }, [1, 0, 0], 10, 1, 4); }
  if (l.wings) for (const m of [-1, 1]) for (let i = 0; i < 8; i++) { const a = 0.5 + i * 0.2, x = m * (0.04 + i * 0.008), y = 0.07 * dep + 0.012, z = Z(0.77), len = 0.44 - i * 0.025, dx = m * Math.sin(a), dz = Math.cos(a) * -1 + 0.55; k.loft([[[x, y, z], 0.006, 0.004], [[x + dx * len * 0.35, y + 0.03, z + dz * len * 0.35 + 0.03], 0.026, 0.004], [[x + dx * len * 0.8, y + 0.045, z + dz * len * 0.8], 0.024, 0.003], [[x + dx * len, y + 0.05, z + dz * len - 0.02], 0, 0]], { mat: BONE, color: i % 2 ? l.wings : shade(l.wings, 0.82), bind: rigid(TORSO), swayUv: (_u, v) => v * 0.35 }, [m * -dz, 0, dx * m], 8, 1, 3); }
  if (l.flame) for (let i = 0; i < 16; i++) { const a = i * 2.4, up = i < 7, r = up ? 0.045 : 0.09 * w, z = up ? top + s.hs * 0.82 : Z(0.8) - (i % 3) * 0.05, h = up ? 0.13 : 0.1, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.8 + 0.015; k.loft([[[x, y, z], 0.012, 0.012], [[x * 1.15, y * 1.15 + 0.01, z + h * 0.35], 0.022, 0.022], [[x * 1.05, y + 0.03, z + h * 0.75], 0.011, 0.011], [[x * 1.2, y + 0.05, z + h], 0, 0]], { mat: FX, color: i % 3 ? l.flame : '#ffd060', glow: 0.8, bind: rigid(up ? HEAD : TORSO), swayUv: (_u, v) => v }, [1, 0, 0], 8, 1, 2); }
  props(k, s, l);
}

function hands(k: Sculpt, s: Shape, l: Look, fine: boolean, mat: number, color: string, bind: Bind) {
  const r = (0.55 + 0.45 * s.l) * (l.build === 'kid' ? 1.12 : 1.08), w = s.upper + s.fore, { S } = s, A = (q: number, y: number, inward: number): V3 => [S[0] + DIR[0] * (w + q * r) + DIR[2] * inward * r, S[1] + y * r, S[2] + DIR[2] * (w + q * r) - DIR[0] * inward * r];
  const c: Clay[] = [bar(A(-0.012, 0, 0), A(0.012, 0, 0), 0.0165 * r, 0.0165 * r, 0.01), bar(A(0.018, -0.01, 0), A(0.046, -0.012, 0), 0.0145 * r, 0.013 * r, 0.014), bar(A(0.018, 0.009, 0), A(0.046, 0.012, 0), 0.0145 * r, 0.012 * r, 0.014)], F: Clay[] = [];
  for (let i = 0; i < 4; i++) { const y = -0.0215 + i * 0.0143, e = i === 0 || i === 3 ? 0.9 : 1; F.push(bar(A(0.046, y, -0.002), A(0.068 * e, y, 0.008), 0.0078 * r, 0.0074 * r, 0.004), bar(A(0.068 * e, y, 0.008), A(0.066 * e, y, 0.028), 0.0074 * r, 0.007 * r, 0.004), bar(A(0.066 * e, y, 0.028), A(0.046, y, 0.031), 0.007 * r, 0.006 * r, 0.004)); }
  F.push(bar(A(0.012, -0.016, 0.004), A(0.034, -0.032, 0.014), 0.0098 * r, 0.0086 * r, 0.008), bar(A(0.034, -0.032, 0.014), A(0.052, -0.026, 0.032), 0.0086 * r, 0.0066 * r, 0.004)); const g = mat === SKIN || mat === FUR ? 0 : 0.0015;
  const f: Sdf = (x, y, z) => { const a = Math.abs(x), p = lump(c, a, y, z); let d = 1; for (const q of F) d = Math.min(d, clay(q, a, y, z)); return smin(p, d, 0.007 * r) - g; }, C = A(0.032, 0, 0.012), m = 0.062 * r;
  for (const q of [1, -1]) k.solid(f, [q * C[0] - m, C[1] - m, C[2] - m], [q * C[0] + m, C[1] + m, C[2] + m], (fine ? 0.0045 : 0.0075) * r, { mat, color, bind, thin: true });
}

/** Weapons and shields, laid out for a hanging arm with the grip along y and carried back to where the hand was sculpted. */
function props(k: Sculpt, s: Shape, l: Look) {
  const a = ANGLE - s.splay, w = s.upper + s.fore, r = 0.55 + 0.45 * s.l, hang = turn([s.S[0] + DIR[0] * (w + 0.045 * r) + DIR[2] * 0.014 * r, 0, s.S[2] + DIR[2] * (w + 0.045 * r) - DIR[0] * 0.014 * r], s.S, a), occ = k.occluder; k.occluder = null;
  const hold = (left: boolean) => { const S: V3 = left ? s.S : [-s.S[0], s.S[1], s.S[2]]; k.move = (p, d) => turn(p, S, left ? -a : a, d); }, [hx, , hz] = hang;
  if (l.shield) {
    hold(true); const x0 = hx + 0.042 + 0.012 * s.l, z0 = hz + 0.09, R = 0.158, disc = (r0: number, r1: number, c: string, lift = 0) => k.sheet(48, 5, (u, v) => { const t = -u * Math.PI * 2, q = r0 + (r1 - r0) * v; return [x0 + lift + 0.042 * (1 - q * q), Math.cos(t) * q * R, z0 + Math.sin(t) * q * R]; }, { mat: STEEL, color: c, bind: rigid(FORE_L) });
    const pale = '#d5d9dc'; disc(0, 0.26, pale, 0.004); disc(0.26, 0.54, l.shield); disc(0.54, 0.76, pale); disc(0.76, 0.97, l.shield); k.sheet(48, 6, (u, v) => { const t = -u * Math.PI * 2, c = v * Math.PI * 2, m = R * 0.985 + Math.cos(c) * 0.005; return [x0 + 0.002 + Math.sin(c) * 0.005, Math.cos(t) * m, z0 + Math.sin(t) * m]; }, { mat: STEEL, color: pale, bind: rigid(FORE_L) });
  }
  if (l.hold) {
    const [kind, c] = l.hold; hold(false); const o = (mat: number, color: string, glow = 0): Finish => ({ mat, color, glow, bind: rigid(FORE_R) }), p = (y: number, z = 0, x = 0): V3 => [-hx + x, y, hz + z], wood = o(LEATHER, '#5f3f26'), me = o(STEEL, c), gold = o(STEEL, '#cfa040'), wrap = (y0: number, y1: number, rad: number) => { for (let i = 0; i < 6; i++) { const y = y0 + ((y1 - y0) * i) / 5; k.rod(p(y), p(y - 0.006), rad, rad, o(LEATHER, '#2a1c12')); } };
    if (kind === 'hammer') { k.rod(p(0.085), p(-0.33), 0.0115, 0.0115, wood); wrap(0.06, -0.06, 0.0135); k.orb(p(0.09), [0.016, 0.014, 0.016], gold, 10); k.rod(p(-0.345, -0.085), p(-0.345, 0.085), 0.05, 0.056, me, [1, 0, 0], 5); for (const z of [-0.062, 0.05]) k.rod(p(-0.345, z), p(-0.345, z + 0.012), 0.054, 0.06, gold, [1, 0, 0], 5); }
    if (kind === 'axe') { k.rod(p(0.1), p(-0.34), 0.011, 0.011, wood); wrap(0.07, -0.05, 0.013); for (const q of [1, -0.45]) k.loft([[p(-0.29, 0), 0.026, 0.012], [p(-0.29, 0.05 * q), 0.034, 0.008], [p(-0.285, 0.1 * q), 0.07, 0.004], [p(-0.28, 0.13 * q), 0.082, 0.0008]], me, [0, 1, 0], 14, 1, 2); }
    if (kind === 'sword') { k.rod(p(0.055), p(-0.05), 0.0105, 0.0105, o(LEATHER, '#3a261a')); k.orb(p(0.062), [0.014, 0.014, 0.014], gold, 10); k.rod(p(-0.052, -0.062), p(-0.052, 0.062), 0.008, 0.011, gold); k.loft([[p(-0.055), 0.021, 0.0062], [p(-0.4), 0.018, 0.0055], [p(-0.5), 0.014, 0.004], [p(-0.57), 0, 0]], o(STEEL, c, 0.1), [0, 0, 1], 8, 0.55, 2); }
    if (kind === 'staff' || kind === 'spear') { k.rod(p(0.38), p(-0.47), 0.0105, 0.0105, kind === 'staff' ? me : wood); wrap(0.05, -0.05, 0.0125); if (kind === 'spear') { k.loft([[p(-0.46), 0.008, 0.008], [p(-0.5), 0.028, 0.007], [p(-0.62), 0, 0]], me, [0, 0, 1], 8, 0.55, 3); k.rod(p(-0.45), p(-0.47), 0.015, 0.015, gold); } else { k.orb(p(-0.5), [0.03, 0.03, 0.03], o(GEM, c, 0.35)); for (let i = 0; i < 3; i++) { const t = (i * Math.PI * 2) / 3, x = Math.cos(t), z = Math.sin(t); k.loft([[p(-0.45, z * 0.008, x * 0.008), 0.006, 0.006], [p(-0.49, z * 0.037, x * 0.037), 0.005, 0.005], [p(-0.545, z * 0.018, x * 0.018), 0, 0]], me, [x, 0, z], 6, 1, 3); } } }
    if (kind === 'gun') { k.rod(p(0.02, 0.028), p(-0.13, 0.028), 0.013, 0.021, me, [1, 0, 0], 4); k.rod(p(-0.12, 0.034), p(-0.235, 0.034), 0.0075, 0.0075, o(STEEL, shade(c, 0.7))); k.rod(p(-0.225, 0.034), p(-0.25, 0.034), 0.011, 0.011, me); k.rod(p(0.006, 0.02), p(0.02, -0.045), 0.0105, 0.016, o(LEATHER, '#2a2220'), [1, 0, 0], 3); k.rod(p(-0.055, 0.016), p(-0.055, -0.045), 0.009, 0.014, o(STEEL, shade(c, 0.6)), [1, 0, 0], 3); k.rod(p(-0.01, 0.058), p(-0.08, 0.058), 0.007, 0.007, o(STEEL, '#22262a')); }
    if (kind === 'bow') { for (const q of [1, -1]) k.loft([[p(0, 0), 0.0115, 0.0115], [p(-0.03, 0.09 * q), 0.0105, 0.008], [p(0.01, 0.2 * q), 0.008, 0.006], [p(0.08, 0.28 * q), 0.005, 0.004], [p(0.07, 0.31 * q), 0, 0]], o(LEATHER, c), [1, 0, 0], 8, 1, 3); k.rod(p(0.08, -0.28), p(0.08, 0.28), 0.0014, 0.0014, o(BONE, '#efe8d8'), [1, 0, 0]); }
    if (kind === 'claws') for (const left of [true, false]) { hold(left); const m = left ? 1 : -1; for (let i = -1; i < 2; i++) k.loft([[[m * (hx + 0.012), i * 0.0165 * r, hz - 0.012 * r], 0.0042, 0.0042], [[m * (hx + 0.012), i * 0.019 * r - 0.008, hz - 0.075 * r], 0.0056, 0.0032], [[m * (hx + 0.002), i * 0.021 * r - 0.03, hz - 0.17 * r], 0, 0]], { mat: STEEL, color: c, bind: rigid(left ? FORE_L : FORE_R) }, [0, 1, 0], 6, 1, 3); }
  }
  k.move = null; k.occluder = occ;
}

// ---- creatures ----
/** Sculpts mirrored clay; parts with a left bone get their right twin's bone across the middle. */
function creature(k: Sculpt, parts: Clay[], lo: V3, hi: V3, h: number, o: Omit<Finish, 'bind'>) {
  const f = lumpM(parts), acc = new Float32Array(12), bind: Bind = (x, y, z, w) => { acc.fill(0); for (const c of parts) { if (c.cut) continue; const e = (px: number) => Math.exp(-Math.max(-0.05, clay(c, px, y, z)) / 0.022), two = [ARM_L, LEG_L, FORE_L, SHIN_L].includes(c.bone); acc[c.bone] += e(x); acc[c.bone + (two ? 1 : 0)] += e(-x); } let sum = 0; for (let i = 0; i < 3; i++) { let m = 0; for (let j = 1; j < 12; j++) if (acc[j] > acc[m]) m = j; w[i] = m; w[i + 3] = acc[m]; sum += acc[m]; acc[m] = 0; } for (let i = 3; i < 6; i++) w[i] /= sum || 1; };
  k.occluder = f; k.solid(f, lo, hi, h, { bind, ...o });
}
/** Two-legged dinosaur. */
function dino(k: Sculpt, l: Look, fine: boolean) {
  const red = rgb(l.suit), dark = rgb('#4a0d0a'), pale = rgb('#d98a5a'), hd = rigid(HEAD);
  creature(k, [ball([0, 0.04, 0.48], [0.13, 0.25, 0.155], 0.05, TORSO), ball([0, -0.13, 0.55], [0.115, 0.15, 0.14], 0.08, TORSO), bar([0, -0.18, 0.62], [0, -0.27, 0.75], 0.095, 0.085, 0.07, TORSO), ball([0, -0.31, 0.79], [0.092, 0.125, 0.09], 0.05, HEAD), bar([0, -0.36, 0.785], [0, -0.53, 0.755], 0.075, 0.048, 0.04, HEAD), bar([0, -0.3, 0.7], [0, -0.49, 0.665], 0.052, 0.034, 0.012, HEAD), bar([0.045, -0.26, 0.86], [0.05, -0.38, 0.845], 0.024, 0.018, 0.02, HEAD), ball([0.07, -0.355, 0.815], 0.024, 0.015, HEAD, true),
    bar([0.1, -0.2, 0.52], [0.115, -0.25, 0.43], 0.036, 0.024, 0.03, ARM_L), bar([0.115, -0.25, 0.43], [0.105, -0.32, 0.4], 0.022, 0.016, 0.015, FORE_L), bar([0.095, 0.03, 0.42], [0.125, -0.02, 0.24], 0.105, 0.058, 0.05, LEG_L), bar([0.12, 0, 0.24], [0.125, 0.07, 0.11], 0.052, 0.03, 0.03, SHIN_L), bar([0.125, 0.07, 0.11], [0.125, 0.02, 0.035], 0.03, 0.032, 0.02, SHIN_L), bar([0.125, 0.01, 0.03], [0.125, -0.1, 0.02], 0.034, 0.02, 0.02, SHIN_L), bar([0.13, 0, 0.03], [0.185, -0.075, 0.018], 0.028, 0.016, 0.015, SHIN_L),
    bar([0, 0.2, 0.47], [0, 0.48, 0.44], 0.115, 0.066, 0.08, CAPE), bar([0, 0.48, 0.44], [0, 0.82, 0.5], 0.066, 0.012, 0.04, CAPE)], [-0.26, -0.62, -0.02], [0.26, 0.86, 0.92], fine ? 0.0125 : 0.019,
    { mat: FUR + 0, color: (x, y, z) => { const belly = smooth(0.42, 0.3, z - Math.abs(y) * 0.1) * smooth(0.1, 0.02, Math.abs(x)), band = smooth(0.35, 0.8, Math.sin(y * 34 + Math.sin(x * 20) * 0.7)) * smooth(0.48, 0.62, z) * 0.75; return blend(blend(red, pale, belly * 0.6), dark, band); } });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = -0.375 - i * 0.021, w = 0.056 - Math.max(0, i - 3) * 0.006; k.rod([s * w, y, 0.728], [s * w * 0.97, y, 0.694 + (i % 2) * 0.008], 0.0068, 0.0068, { mat: BONE, color: '#f2ead2', bind: hd }, [1, 0, 0], 1, 0.1); }
  for (const s of [-1, 1]) { k.orb([s * 0.07, -0.352, 0.815], [0.02, 0.022, 0.02], { mat: GLOW, color: l.eyes ?? '#ffe04a', glow: 0.35, bind: hd }); for (let i = 0; i < 3; i++) { k.rod([s * (0.105 + i * 0.022), -0.095 + i * 0.012, 0.018], [s * (0.108 + i * 0.03), -0.15 + i * 0.02, 0.006], 0.012, 0.012, { mat: BONE, color: '#e8dcc0', bind: rigid(s > 0 ? SHIN_L : SHIN_R) }, [1, 0, 0], 1, 0.1); if (i < 2) k.rod([s * (0.098 + i * 0.016), -0.325, 0.395], [s * (0.098 + i * 0.016), -0.355, 0.37], 0.007, 0.007, { mat: BONE, color: '#e8dcc0', bind: rigid(s > 0 ? FORE_L : FORE_R) }, [1, 0, 0], 1, 0.1); } }
  for (let i = 0; i < 15; i++) { const u = i / 14, y = -0.24 + u * 0.92, z = u < 0.12 ? 0.8 : u < 0.45 ? 0.66 - (u - 0.12) * 0.25 : 0.55 - (u - 0.45) * 0.09, h = 0.062 * (1 - u * 0.65); k.loft([[[0, y, z - 0.03], 0.034 * (1 - u * 0.5), 0.009], [[0, y + 0.012, z + h * 0.4], 0.02, 0.006], [[0, y + 0.035, z + h], 0, 0]], { mat: FUR, color: '#5a120c', bind: rigid(u < 0.12 ? HEAD : u < 0.46 ? TORSO : CAPE) }, [0, 1, 0], 8, 1, 2); }
}
/** Flying dog in uniform. */
function dog(k: Sculpt, l: Look, fine: boolean) {
  const c = rgb(l.skin ?? '#c89a60'), suit = rgb(l.suit), hd = rigid(HEAD), o = { mat: SUIT, color: (x: number, y: number, z: number): V3 => (y < -0.3 && z > 0.52 ? c : z < 0.1 ? c : z < 0.2 ? rgb('#d9b04a') : y > 0.36 ? c : suit) };
  creature(k, [ball([0, -0.1, 0.5], [0.13, 0.22, 0.15], 0.05, TORSO), ball([0, 0.17, 0.51], [0.105, 0.2, 0.115], 0.09, TORSO), bar([0, -0.26, 0.58], [0, -0.36, 0.68], 0.095, 0.085, 0.06, TORSO), ball([0, -0.42, 0.73], [0.115, 0.125, 0.115], 0.04, HEAD), bar([0, -0.48, 0.7], [0, -0.63, 0.675], 0.066, 0.046, 0.04, HEAD), ball([0.05, -0.53, 0.755], 0.024, 0.02, HEAD, true), bar([0.1, -0.38, 0.8], [0.15, -0.34, 0.64], 0.03, 0.042, 0.02, HEAD),
    bar([0.08, -0.22, 0.45], [0.09, -0.22, 0.22], 0.066, 0.04, 0.04, ARM_L), bar([0.09, -0.22, 0.22], [0.09, -0.23, 0.05], 0.037, 0.03, 0.02, FORE_L), ball([0.09, -0.255, 0.03], [0.042, 0.06, 0.032], 0.02, FORE_L), bar([0.075, 0.22, 0.46], [0.09, 0.2, 0.24], 0.085, 0.042, 0.04, LEG_L), bar([0.09, 0.2, 0.24], [0.09, 0.25, 0.06], 0.038, 0.03, 0.02, SHIN_L), ball([0.09, 0.225, 0.03], [0.042, 0.06, 0.032], 0.02, SHIN_L), bar([0, 0.34, 0.55], [0, 0.56, 0.76], 0.035, 0.014, 0.03, CAPE)], [-0.23, -0.72, -0.02], [0.23, 0.62, 0.9], fine ? 0.013 : 0.02, o);
  for (const s of [-1, 1]) k.orb([s * 0.05, -0.515, 0.755], [0.021, 0.021, 0.021], { mat: EYE, color: '#4a2c16', bind: hd }); k.orb([0, -0.675, 0.7], [0.026, 0.02, 0.02], { mat: BONE, color: '#17110f', bind: hd });
  k.solid((x, y, z) => smax(Math.hypot(x / 0.13, (y + 0.41) / 0.14, (z - 0.74) / 0.13) * 0.13 - 0.13, 0.8 - z + (y + 0.4) * 0.25, 0.01), [-0.16, -0.58, 0.72], [0.16, -0.22, 0.9], 0.012, { mat: STEEL, color: l.hat?.[1] ?? '#c23a2e', bind: hd }); if (l.chest) k.orb([0, -0.325, 0.5], [0.035, 0.012, 0.035], { mat: GLOW, color: l.chest, glow: 0.7, bind: rigid(TORSO) });
}
/** A giant head on a hover chair, with short limbs. */
function giant(k: Sculpt, l: Look, fine: boolean) {
  const skin = l.skin ?? '#e8b48e', me = (c: string): Finish => ({ mat: STEEL, color: c, bind: rigid(TORSO) }), tone: Finish = { mat: SKIN, color: skin, bind: rigid(TORSO) }, at: Place = { hs: 0.62, z: 0.31, y: 0, bind: rigid(TORSO) };
  k.occluder = null; k.occluder = head(k, { ...l, eyes: undefined, hair: undefined }, at, fine, SKIN);
  k.solid((x, y, z) => { const d = Math.hypot(x / 0.255, (y - 0.04) / 0.3, (z - 0.68) / 0.29) * 0.255 - 0.255; return smax(smax(d, -d - 0.06, 0.01), Math.min(0.8 - z, -0.02 - y), 0.012); }, [-0.3, -0.32, 0.3], [0.3, 0.4, 1.02], fine ? 0.016 : 0.024, me(l.suit)); k.rod([-0.2, -0.235, 0.815], [0.2, -0.235, 0.815], 0.03, 0.022, me('#4a5058'), [0, 0, 1], 4); k.orb([0, -0.275, 0.82], [0.04, 0.025, 0.036], { mat: GLOW, color: '#ffd070', glow: 0.75, bind: rigid(TORSO) });
  k.loft([[[0, 0, 0.1], 0, 0], [[0, 0, 0.11], 0.15, 0.14], [[0, 0, 0.18], 0.26, 0.24], [[0, 0, 0.29], 0.31, 0.29], [[0, 0, 0.34], 0.32, 0.3], [[0, 0, 0.345], 0.2, 0.2]], me(l.suit), [1, 0, 0], 36, 1, 3); k.loft([[[0, 0, 0.262], 0.31, 0.29], [[0, 0, 0.27], 0.332, 0.312], [[0, 0, 0.295], 0.332, 0.312], [[0, 0, 0.303], 0.31, 0.29]], me('#7a828a'), [1, 0, 0], 36);
  k.loft([[[0, 0, 0.11], 0.11, 0.11], [[0, 0, 0.05], 0.085, 0.085], [[0, 0, -0.05], 0, 0]], { mat: FX, color: '#ff9a3a', glow: 0.8, bind: rigid(TORSO), swayUv: (_u, v) => v }, [1, 0, 0], 14, 1, 3);
  for (const s of [-1, 1]) { const L = s > 0, b = (n: number) => ({ ...tone, bind: rigid(L ? n : n + 1) }), sleeve = (n: number): Finish => ({ mat: SUIT, color: l.legs ?? skin, bind: rigid(L ? n : n + 1) }); k.loft([[[s * 0.25, 0, 0.46], 0, 0], [[s * 0.27, 0, 0.44], 0.045, 0.045], [[s * 0.32, -0.01, 0.31], 0.038, 0.038], [[s * 0.32, -0.015, 0.29], 0, 0]], sleeve(ARM_L), [0, 1, 0], 12, 1, 3); k.loft([[[s * 0.32, -0.01, 0.32], 0, 0], [[s * 0.32, -0.015, 0.3], 0.034, 0.034], [[s * 0.32, -0.03, 0.2], 0.026, 0.026], [[s * 0.32, -0.035, 0.16], 0.036, 0.036], [[s * 0.32, -0.035, 0.12], 0, 0]], b(FORE_L), [0, 1, 0], 12, 1, 3); k.rod([s * 0.1, -0.2, 0.2], [s * 0.11, -0.3, 0.1], 0.042, 0.042, sleeve(LEG_L)); k.orb([s * 0.11, -0.33, 0.075], [0.05, 0.075, 0.042], { mat: LEATHER, color: '#2e2834', bind: rigid(L ? SHIN_L : SHIN_R) }); }
}
