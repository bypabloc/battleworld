import * as THREE from 'three';
import geo from '../data/geo.json';
import { SCENES, type Look, type Scene } from './cast';
import { PLACE } from './glsl';
import { MAT } from './materials';
import { Kit, LINEAR, SOLID_FRAG, toGeometry, VARY, type Clearing, type Kind, type Opt } from './monuments';
import { REL, type Field, type Shared } from './planet';
import { wallLatitude } from './wall';

/**
 * The inhabitants: original jointed miniatures that fight, chase, talk and patrol. Every figure is one height tall,
 * looks towards -y and hangs from twelve bones whose matrices live in a float texture, so a whole domain is one draw.
 */
const BONES = 12, TEXELS = BONES * 3 + 1, D = 180 / Math.PI, MOON = 42;
const TORSO = 0, HEAD = 1, ARM_L = 2, ARM_R = 3, LEG_L = 4, LEG_R = 5, CAPE = 6, FX = 7, FORE_L = 8, FORE_R = 9, SHIN_L = 10, SHIN_R = 11;
type V3 = [number, number, number];
interface Rig { pivots: V3[]; parts: (add: Add) => void }
type Add = (bone: number, kind: Kind, x: number, y: number, z: number, w: number, d: number, h: number, c: string, o?: Opt) => void;
const MATS = { cloth: MAT.cloth, metal: MAT.metal, hide: MAT.hide, rock: MAT.rock, crystal: MAT.crystal, plaster: MAT.plaster };
const HALF = Math.PI / 2;

/** Upright figure: man, woman, bulk or kid. */
function human(l: Look): Rig {
  const b = l.build ?? 'man', bulk = b === 'bulk', kid = b === 'kid', woman = b === 'woman', W = bulk ? 0.46 : woman ? 0.27 : kid ? 0.3 : 0.33, T = bulk ? 0.145 : woman ? 0.078 : 0.092;
  const hk = kid ? 1.42 : bulk ? 0.86 : 1.06, top = kid ? 0.66 : 0.765, hip = kid ? 0.36 : 0.45, knee = hip * 0.54, sh = top - 0.045, el = sh - (bulk ? 0.19 : 0.165) * (kid ? 0.8 : 1), wr = el - (bulk ? 0.17 : 0.145) * (kid ? 0.8 : 1), sx = W / 2 + T * 0.22, hx = bulk ? 0.105 : 0.066;
  const skin = l.skin ?? '#e2ad88', legs = l.legs ?? l.suit, arms = l.arms ?? l.suit, boots = l.boots ?? legs, gloves = l.gloves ?? skin, m = { mat: MATS[l.mat ?? 'cloth'] }, flesh = { mat: l.mat === 'rock' || l.mat === 'metal' || l.mat === 'crystal' ? m.mat : MAT.porcelain }, bare = (c: string) => (c === skin ? flesh : m);
  return {
    pivots: [[0, 0, hip], [0, 0.01, top], [sx, 0, sh], [-sx, 0, sh], [hx, 0, hip], [-hx, 0, hip], [0, W * 0.27, top - 0.03], [0, 0, 0], [sx, 0, el], [-sx, 0, el], [hx, 0, knee], [-hx, 0, knee]],
    parts: (add) => {
      const H = (kind: Kind, x: number, y: number, z: number, w: number, d: number, h: number, c: string, o?: Opt) => add(HEAD, kind, x * hk, y * hk, top + (z - 0.765) * hk, w * hk, d * hk, h * hk, c, o); // head space, chin at .765
      add(TORSO, 'torso', 0, 0, hip - 0.01, W, W * 0.62, top - hip + 0.03, l.suit, bare(l.suit)); add(TORSO, 'blob', 0, 0, hip - 0.07, W * (woman ? 0.86 : 0.74), W * 0.54, 0.16, legs, bare(legs));
      add(TORSO, 'cyl', 0, 0, hip + 0.035, W * 0.77, W * 0.485, 0.032, l.belt ?? '#4a3a2c', { mat: l.belt ? MAT.metal : MAT.hide }); add(TORSO, 'limb', 0, 0, top - 0.03, 0.09 * hk, 0.09 * hk, 0.09, l.mask ?? skin, flesh);
      if (l.stripe) add(TORSO, 'cyl', 0, 0, hip + (top - hip) * 0.56, W * 0.955, W * 0.6, 0.05, l.stripe, m);
      if (l.chest) add(TORSO, 'blob', 0, -W * 0.27, hip + (top - hip) * 0.62, 0.07, 0.04, 0.07, l.chest, { glow: 0.9 });
      for (const [s, ab, fb, tb, kb] of [[1, ARM_L, FORE_L, LEG_L, SHIN_L], [-1, ARM_R, FORE_R, LEG_R, SHIN_R]] as const) {
        add(ab, 'blob', s * sx, 0, sh - T * 0.72, T * 1.38, T * 1.38, T * 1.3, arms, bare(arms)); add(ab, 'limb', s * sx, 0, el - 0.015, T, T, sh - el + 0.03, arms, bare(arms));
        add(fb, 'limb', s * sx, 0, wr, T * 0.96, T * 0.96, el - wr + 0.025, l.gloves ? gloves : arms, l.gloves ? m : bare(arms)); add(fb, 'blob', s * sx, -0.008, wr - T * 0.75, T * 0.95, T * 1.05, T * 1.1, gloves, l.gloves ? m : flesh);
        if (l.gloves) add(fb, 'cyl', s * sx, 0, el - 0.04, T * 1.1, T * 1.1, 0.02, gloves, m);
        const Q = T * (bulk ? 1.05 : 1.26); add(tb, 'limb', s * hx, 0, knee - 0.02, Q, Q, hip - knee + 0.05, legs, bare(legs)); add(kb, 'limb', s * hx, 0.004, 0.045, Q * 0.88, Q * 0.88, knee - 0.02, legs, bare(legs));
        add(kb, 'limb', s * hx, 0.004, 0.03, Q * 0.96, Q * 0.96, knee * 0.66, boots, m); add(kb, 'blob', s * hx, -0.034, -0.004, Q * 0.98, Q * 1.85, 0.075, boots, m);
        if (l.pads) { add(TORSO, 'dome', s * sx, 0, sh, T * 1.9, T * 1.9, T * 0.75, l.pads, { ry: s * 0.35, mat: MAT.metal }); add(TORSO, 'ring', s * sx, 0, sh, T * 1.95, T * 1.95, 0.16, l.pads, { ry: s * 0.35, mat: MAT.metal }); }
      }
      if (l.coat) { add(TORSO, 'cone', 0, 0.012, hip * 0.42, W * 1.32, W * 1.08, hip * 1.28, l.coat, { mat: MAT.cloth }); for (const s of [-1, 1]) add(TORSO, 'box', s * W * 0.17, -W * 0.27, hip + 0.02, W * 0.13, 0.018, (top - hip) * 0.86, l.coat, { ry: s * 0.12, mat: MAT.cloth }); }
      // head
      const face = l.mask ?? skin; H('blob', 0, 0, 0.758, 0.168, 0.19, 0.222, face, l.mask ? m : flesh); if (!l.snout) H('blob', 0, -0.092, 0.838, 0.03, 0.034, 0.036, face, l.mask ? m : flesh);
      if (l.mask && l.skin) H('blob', 0, -0.036, 0.762, 0.128, 0.122, 0.07, skin, flesh);
      for (const s of [-1, 1]) { if (l.eyes) H('blob', s * 0.04, -0.079, 0.853, l.mask ? 0.056 : 0.04, 0.026, l.mask ? 0.04 : 0.026, l.eyes, { glow: l.mask ? 0.42 : 0.6, ry: s * -0.3 }); else { H('blob', s * 0.037, -0.08, 0.855, 0.034, 0.02, 0.024, '#f4efe6', { mat: MAT.porcelain }); H('blob', s * 0.036, -0.088, 0.858, 0.016, 0.014, 0.018, '#1c1613', { mat: MAT.porcelain }); H('box', s * 0.038, -0.084, 0.886, 0.042, 0.014, 0.008, l.hair?.[1] ?? '#3a2a20', { ry: s * 0.14, mat: MAT.hide }); } if (!l.mask && !l.hood) H('blob', s * 0.086, 0.004, 0.835, 0.022, 0.04, 0.052, skin, flesh); }
      if (!l.mask && !l.snout && !l.beard) H('box', 0, -0.082, 0.797, 0.044, 0.014, 0.007, '#8a3f34', { mat: MAT.hide });
      if (l.snout) { H('blob', 0, -0.1, 0.782, 0.1, 0.15, 0.085, l.snout, flesh); H('blob', 0, -0.172, 0.822, 0.034, 0.024, 0.024, '#241a18', { mat: MAT.porcelain }); }
      if (l.beard) { H('blob', 0, -0.047, 0.738, 0.135, 0.104, 0.095, l.beard, { mat: MAT.hide }); H('blob', 0, -0.09, 0.808, 0.08, 0.03, 0.02, l.beard, { mat: MAT.hide }); }
      if (l.hair) {
        const [k, c] = l.hair, o = { mat: MAT.hide };
        if (k === 'mohawk') for (let i = 0; i < 6; i++) H('cone', 0, -0.07 + i * 0.035, 0.94 - Math.abs(i - 2) * 0.012, 0.04, 0.05, 0.12, c, { rx: -0.2 + i * -0.12, ...o });
        else {
          H('leaf', 0, 0.018, 0.868, 0.192, 0.2, 0.135, c, o); H('blob', 0, 0.048, 0.795, 0.184, 0.14, 0.17, c, o); for (let i = 0; i < 4; i++) H('blob', -0.054 + i * 0.036, -0.066 + Math.abs(i - 1.5) * 0.012, 0.92, 0.056, 0.06, 0.052, c, { ry: (i - 1.5) * 0.3, ...o });
          if (k === 'bob') for (const s of [-1, 1]) H('blob', s * 0.074, 0.018, 0.768, 0.07, 0.14, 0.18, c, o);
          if (k === 'long') { H('blob', 0, 0.082, 0.6, 0.2, 0.09, 0.34, c, o); for (const s of [-1, 1]) { H('blob', s * 0.076, 0.03, 0.66, 0.064, 0.1, 0.27, c, o); H('blob', s * 0.05, 0.095, 0.54, 0.07, 0.06, 0.24, c, { ry: s * 0.14, ...o }); } }
          if (k === 'bun') H('blob', 0, 0.085, 0.93, 0.085, 0.085, 0.085, c, o);
        }
      }
      if (l.hood) { H('dome', 0, 0.026, 0.862, 0.232, 0.244, 0.142, l.hood, { mat: MAT.cloth }); H('blob', 0, 0.06, 0.752, 0.236, 0.17, 0.235, l.hood, { mat: MAT.cloth }); H('ring', 0, 0, 0.752, 0.25, 0.26, 0.5, l.hood, { mat: MAT.cloth }); }
      if (l.hat) {
        const [k, c] = l.hat, me = { mat: MAT.metal }, fur = { mat: MAT.hide };
        if (k === 'cowboy' || k === 'fedora') { const r = k === 'cowboy' ? 0.37 : 0.29; H('cyl', 0, 0, 0.922, r, r * 0.94, 0.014, c, fur); if (k === 'cowboy') for (const s of [-1, 1]) H('blob', s * 0.17, 0, 0.918, 0.05, 0.27, 0.05, c, { ry: s * 0.5, ...fur }); H('torso', 0, 0, 0.925, 0.2, 0.215, 0.115, c, fur); H('cyl', 0, 0, 0.934, 0.188, 0.205, 0.022, '#1f1814', fur); }
        if (k === 'cap') { H('dome', 0, 0.01, 0.9, 0.2, 0.216, 0.105, c, fur); H('blob', 0, -0.112, 0.9, 0.15, 0.11, 0.018, c, fur); }
        if (k === 'crown') { H('ring', 0, 0, 0.915, 0.215, 0.225, 0.3, c, { glow: 0.12, ...me }); for (let i = 0; i < 7; i++) { const a = -HALF + (i - 3) * 0.46; H('cone', Math.cos(a) * 0.094, Math.sin(a) * 0.099, 0.92, 0.032, 0.032, i === 3 ? 0.13 : 0.08, c, me); } }
        if (k === 'helm' || k === 'wings') { H('dome', 0, 0.006, 0.876, 0.205, 0.224, 0.128, c, me); H('box', 0, 0.075, 0.792, 0.16, 0.06, 0.11, c, me); for (const s of [-1, 1]) H('box', s * 0.088, -0.012, 0.786, 0.018, 0.1, 0.12, c, me); H('box', 0, -0.098, 0.88, 0.022, 0.022, 0.09, c, me); }
        if (k === 'wings') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) H('blob', s * (0.112 + i * 0.012), 0.03 + i * 0.03, 0.89, 0.014, 0.052, 0.17 - i * 0.035, '#f4f2ea', { rx: -0.25 - i * 0.2, ry: s * 0.16, mat: MAT.cloth });
        if (k === 'horns') for (const s of [-1, 1]) { H('limb', s * 0.07, -0.03, 0.92, 0.042, 0.042, 0.1, c, { ry: s * 0.75, ...me }); H('cone', s * 0.132, -0.036, 0.985, 0.034, 0.034, 0.17, c, { ry: s * -0.1, rx: 0.22, ...me }); }
        if (k === 'ears') for (const s of [-1, 1]) { H('cone', s * 0.062, 0.012, 0.93, 0.066, 0.036, 0.1, c, { ry: s * 0.24, ...fur }); }
      }
      if (l.cape) { for (let i = 0; i < 5; i++) { const u = (i - 2) / 2; add(CAPE, 'limb', u * W * 0.4, W * 0.3 + 0.012 * (i % 2), top - 0.02, W * 0.36, 0.036, top - 0.13, l.cape, { rx: Math.PI, ry: u * -0.1, mat: MAT.cloth }); } add(CAPE, 'blob', 0, W * 0.2, top - 0.065, W * 0.98, W * 0.42, 0.075, l.cape, { mat: MAT.cloth }); }
      if (l.tail) { add(CAPE, 'limb', 0, W * 0.2, hip - 0.03, 0.055, 0.055, 0.28, l.tail, { rx: -2.1, ...flesh }); add(CAPE, 'limb', 0, W * 0.2 + 0.23, hip - 0.17, 0.05, 0.05, 0.24, l.tail, { rx: -1.05, ...flesh }); }
      if (l.wings) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) add(TORSO, 'blob', s * (W * 0.3 + 0.075 + i * 0.045), W * 0.34, top - 0.12 - i * 0.03, 0.062, 0.018, 0.44 - i * 0.05, l.wings, { ry: s * (0.55 + i * 0.24), mat: MAT.cloth });
      if (l.flame) for (let i = 0; i < 9; i++) { const a = i * 2.4; add(i < 4 ? HEAD : TORSO, 'cone', Math.cos(a) * (i < 4 ? 0.05 : W * 0.44), Math.sin(a) * 0.06 + 0.02, i < 4 ? top + 0.17 : top - 0.06, 0.07, 0.07, i < 4 ? 0.2 : 0.17, l.flame, { glow: 0.8, ry: Math.cos(a) * 0.3 }); }
      if (l.shield) { const x = sx + T * 0.62, z = (el + wr) / 2, o = { ry: HALF, mat: MAT.metal }; add(FORE_L, 'cyl', x, 0, z, 0.31, 0.31, 0.022, l.shield, o); add(FORE_L, 'ring', x + 0.016, 0, z, 0.34, 0.34, 0.22, '#d8dcde', o); add(FORE_L, 'dome', x + 0.02, 0, z, 0.12, 0.12, 0.04, '#d8dcde', o); }
      if (l.hold) {
        const [k, c] = l.hold, x = -sx, z = wr - T * 0.25, f = { rx: HALF }, wood = { ...f, mat: MAT.planks }, me = { ...f, mat: MAT.metal }, R = (kind: Kind, dx: number, y: number, dz: number, w: number, d: number, h: number, col: string, o: Opt) => add(FORE_R, kind, x + dx, y, z + dz, w, d, h, col, o);
        if (k === 'hammer') { R('cyl', 0, 0.06, 0, 0.028, 0.028, 0.36, '#6a4a30', wood); R('box', 0, -0.33, -0.055, 0.2, 0.115, 0.115, c, { mat: MAT.metal }); }
        if (k === 'axe') { R('cyl', 0, 0.08, 0, 0.026, 0.026, 0.42, '#6a4a30', wood); R('pyr', 0, -0.29, 0.13, 0.03, 0.17, 0.14, c, { rx: Math.PI, mat: MAT.metal }); }
        if (k === 'sword') { R('cyl', 0, 0.05, 0, 0.026, 0.026, 0.11, '#4a3426', wood); R('box', 0, -0.055, -0.012, 0.13, 0.024, 0.024, '#d9a83a', { mat: MAT.metal }); R('box', 0, -0.07, 0, 0.014, 0.046, 0.46, c, { ...me, glow: 0.16 }); R('pyr', 0, -0.53, 0, 0.012, 0.042, 0.06, c, { ...me, glow: 0.16 }); }
        if (k === 'staff' || k === 'spear') { R('cyl', 0, 0.36, 0, 0.026, 0.026, 0.84, k === 'staff' ? c : '#7a5434', wood); if (k === 'spear') R('cone', 0, -0.47, 0, 0.055, 0.03, 0.16, c, me); else R('blob', 0, -0.5, -0.035, 0.07, 0.07, 0.07, c, { glow: 0.35, mat: MAT.metal }); }
        if (k === 'gun') { R('box', 0, -0.06, 0.0, 0.034, 0.17, 0.05, c, { mat: MAT.metal }); R('cyl', 0, -0.13, 0.034, 0.028, 0.028, 0.15, c, me); }
        if (k === 'bow') for (const s of [-1, 1]) { R('limb', 0, -0.05, 0, 0.026, 0.03, 0.27, c, { rx: s > 0 ? -0.34 : Math.PI + 0.34, mat: MAT.planks }); }
        if (k === 'claws') for (const [b2, s] of [[FORE_R, -1], [FORE_L, 1]] as const) for (let i = -1; i < 2; i++) add(b2, 'cone', s * sx + i * 0.022, -0.02, wr - T * 0.2, 0.013, 0.02, 0.2, c, { rx: 2.5, mat: MAT.metal });
      }
      effects(add, l);
    },
  };
}
/** Beam (one unit long), projectile or impact star; the bone scales it to zero while idle. */
function effects(add: Add, l: Look) {
  const c = l.fx ?? '#ffe2a0', a = l.atk ?? 'punch', g = { glow: 1 };
  if (a === 'beam') { add(FX, 'cyl', 0, 0, 0, 0.05, 0.05, 1, c, { rx: HALF, ...g }); add(FX, 'cyl', 0, 0, 0, 0.022, 0.022, 1, '#ffffff', { rx: HALF, ...g }); }
  else if (a === 'orb') { add(FX, 'blob', 0, 0, -0.06, 0.12, 0.12, 0.12, c, g); add(FX, 'cone', 0, 0, 0, 0.1, 0.1, 0.3, c, { rx: -HALF, ...g }); }
  else for (let i = 0; i < 7; i++) add(FX, 'cone', 0, 0, 0, 0.05, 0.05, 0.24, c, { ry: (i * Math.PI * 2) / 7, rx: 0.3, ...g });
}
/** Two-legged dinosaur. */
function dino(l: Look): Rig {
  const c = l.suit, o = { mat: MAT.hide }, dark = '#7a1810';
  return { pivots: [[0, 0, 0.45], [0, -0.2, 0.68], [0.12, -0.2, 0.55], [-0.12, -0.2, 0.55], [0.13, 0.02, 0.42], [-0.13, 0.02, 0.42], [0, 0.2, 0.45], [0, 0, 0], [0.12, -0.24, 0.46], [-0.12, -0.24, 0.46], [0.14, 0.02, 0.22], [-0.14, 0.02, 0.22]], parts: (add) => {
    add(TORSO, 'blob', 0, 0.04, 0.3, 0.32, 0.56, 0.36, c, { rx: 0.35, ...o }); add(TORSO, 'blob', 0, -0.15, 0.44, 0.24, 0.3, 0.34, c, { rx: -0.3, ...o });
    add(HEAD, 'blob', 0, -0.27, 0.68, 0.21, 0.3, 0.2, c, o); add(HEAD, 'blob', 0, -0.42, 0.72, 0.16, 0.28, 0.12, c, o); add(HEAD, 'blob', 0, -0.39, 0.655, 0.13, 0.25, 0.07, dark, o);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) add(HEAD, 'cone', s * 0.055, -0.5 + i * 0.045, 0.74, 0.022, 0.022, 0.05, '#f4ecd8', { rx: Math.PI, mat: MAT.porcelain });
    for (let i = 0; i < 6; i++) add(TORSO, 'cone', 0, -0.16 + i * 0.075, 0.74 - i * 0.03, 0.03, 0.08, 0.09, dark, o);
    for (const [s, a, f, t, k] of [[1, ARM_L, FORE_L, LEG_L, SHIN_L], [-1, ARM_R, FORE_R, LEG_R, SHIN_R]] as const) {
      add(HEAD, 'blob', s * 0.085, -0.33, 0.8, 0.035, 0.05, 0.045, l.eyes ?? '#ffe04a', { glow: 0.6 }); add(a, 'limb', s * 0.12, -0.22, 0.45, 0.06, 0.06, 0.12, c, o); add(f, 'limb', s * 0.12, -0.25, 0.37, 0.05, 0.05, 0.1, c, o);
      add(t, 'limb', s * 0.14, 0.02, 0.2, 0.17, 0.22, 0.28, c, o); add(k, 'limb', s * 0.14, 0.04, 0.03, 0.09, 0.1, 0.22, c, o); add(k, 'blob', s * 0.14, -0.03, 0, 0.12, 0.2, 0.07, c, o);
    }
    for (let i = 0; i < 5; i++) add(CAPE, 'blob', 0, 0.28 + i * 0.12, 0.36 + i * 0.015, 0.22 - i * 0.038, 0.22, 0.2 - i * 0.034, c, o); effects(add, l);
  } };
}
/** Flying dog in uniform. */
function dog(l: Look): Rig {
  const c = l.skin ?? '#c89a60', o = { mat: MAT.hide };
  return { pivots: [[0, 0, 0.4], [0, -0.3, 0.6], [0.1, -0.22, 0.4], [-0.1, -0.22, 0.4], [0.1, 0.24, 0.4], [-0.1, 0.24, 0.4], [0, 0.32, 0.5], [0, 0, 0], [0.1, -0.22, 0.2], [-0.1, -0.22, 0.2], [0.1, 0.24, 0.2], [-0.1, 0.24, 0.2]], parts: (add) => {
    add(TORSO, 'blob', 0, 0, 0.32, 0.3, 0.74, 0.32, l.suit, { mat: MAT.cloth }); add(TORSO, 'blob', 0, -0.2, 0.5, 0.08, 0.3, 0.08, '#ffe08a', { glow: 0.5 }); add(HEAD, 'blob', 0, -0.42, 0.56, 0.27, 0.3, 0.28, c, o); add(HEAD, 'blob', 0, -0.58, 0.58, 0.14, 0.2, 0.13, c, o); add(HEAD, 'blob', 0, -0.68, 0.65, 0.05, 0.04, 0.04, '#1c1614', o); add(HEAD, 'dome', 0, -0.4, 0.74, 0.29, 0.3, 0.13, l.hat?.[1] ?? '#c23a2e', { mat: MAT.metal });
    for (const s of [-1, 1]) { add(HEAD, 'blob', s * 0.15, -0.37, 0.56, 0.05, 0.12, 0.22, '#8a6238', o); add(HEAD, 'blob', s * 0.07, -0.545, 0.72, 0.04, 0.03, 0.04, '#1c1614', o); }
    for (const [x, y, u, d] of [[0.1, -0.22, ARM_L, FORE_L], [-0.1, -0.22, ARM_R, FORE_R], [0.1, 0.24, LEG_L, SHIN_L], [-0.1, 0.24, LEG_R, SHIN_R]]) { add(u, 'limb', x, y, 0.18, 0.12, 0.13, 0.26, l.suit, { mat: MAT.cloth }); add(d, 'limb', x, y, 0.02, 0.09, 0.09, 0.2, '#d9b04a', o); add(d, 'blob', x, y - 0.03, 0, 0.1, 0.14, 0.07, c, o); }
    add(CAPE, 'limb', 0, 0.34, 0.48, 0.07, 0.07, 0.34, c, { rx: -0.8, ...o }); effects(add, l);
  } };
}
/** A giant head on a hover chair, with short limbs. */
function giant(l: Look): Rig {
  const s = l.skin ?? '#e8b48e', me = { mat: MAT.metal }, f = { mat: MAT.hide };
  return { pivots: [[0, 0, 0.3], [0, 0, 0.3], [0.3, 0, 0.42], [-0.3, 0, 0.42], [0.1, -0.06, 0.2], [-0.1, -0.06, 0.2], [0, 0.1, 0.4], [0, 0, 0], [0.32, -0.02, 0.3], [-0.32, -0.02, 0.3], [0.1, -0.12, 0.12], [-0.1, -0.12, 0.12]], parts: (add) => {
    add(TORSO, 'dome', 0, 0, 0.3, 0.6, 0.55, 0.2, l.suit, { rx: Math.PI, ...me }); add(TORSO, 'ring', 0, 0, 0.29, 0.68, 0.62, 0.7, '#8a9298', me); add(TORSO, 'cone', 0, 0, 0, 0.3, 0.3, 0.14, '#ff9a3a', { glow: 0.8 });
    add(TORSO, 'blob', 0, 0.02, 0.28, 0.56, 0.48, 0.66, s, f); add(TORSO, 'dome', 0, 0.045, 0.7, 0.58, 0.5, 0.27, l.suit, me); add(TORSO, 'box', 0, 0.16, 0.36, 0.55, 0.24, 0.42, l.suit, me); add(TORSO, 'box', 0, -0.2, 0.72, 0.4, 0.07, 0.07, '#5a6268', me); add(TORSO, 'blob', 0, -0.24, 0.735, 0.08, 0.05, 0.07, '#ffd070', { glow: 1 });
    add(TORSO, 'blob', 0, -0.24, 0.5, 0.08, 0.1, 0.13, s, f); add(TORSO, 'box', 0, -0.205, 0.41, 0.2, 0.04, 0.05, '#5a1c1a', f); add(TORSO, 'box', 0, -0.22, 0.435, 0.18, 0.02, 0.02, '#f4ecd8', me);
    for (const [q, a, b, t, k] of [[1, ARM_L, FORE_L, LEG_L, SHIN_L], [-1, ARM_R, FORE_R, LEG_R, SHIN_R]] as const) { add(TORSO, 'blob', q * 0.11, -0.2, 0.61, 0.09, 0.05, 0.05, '#ffffff', { glow: 0.35 }); add(TORSO, 'blob', q * 0.11, -0.226, 0.62, 0.028, 0.02, 0.03, '#241814', f); add(TORSO, 'box', q * 0.11, -0.215, 0.67, 0.13, 0.03, 0.022, '#5a3a26', { ry: q * -0.3, ...f }); add(a, 'limb', q * 0.31, 0, 0.29, 0.09, 0.09, 0.15, l.legs ?? s, f); add(b, 'limb', q * 0.32, -0.02, 0.17, 0.08, 0.08, 0.14, s, f); add(t, 'limb', q * 0.1, -0.1, 0.1, 0.1, 0.1, 0.14, l.legs ?? s, f); add(k, 'blob', q * 0.1, -0.14, 0.03, 0.1, 0.17, 0.09, '#3a3440', f); }
    effects(add, l);
  } };
}

// ---- pose channels ----
const LEAN = 0, TWIST = 1, NOD = 2, LOOK = 3, AL = 4, SL = 5, EL = 6, AR = 7, SR = 8, ER = 9, LL = 10, LR = 11, KL = 12, KR = 13, UP = 14, FALL = 15, FLAP = 16, CH = 17;
type Act = 'idle' | 'go' | 'strike' | 'back' | 'cast' | 'hurt' | 'block' | 'down';
interface Actor { look: Look; name: string; row: number; i: number; pivots: V3[]; h: number; x: number; y: number; hx: number; hy: number; yaw: number; act: Act; t: number; cd: number; done: boolean; foe: number; pose: Float32Array; goal: Float32Array; phase: number; pace: number; px: number; py: number; fx: { len: number; size: number; at: number; pitch: number } | null; sx: number; sy: number }
/** Centre, figure height and, on the wall, how far above the ground they stand. */
export interface Stage { n: number; lon: number; lat: number; c: number; up: number }
interface Troupe extends Stage { scene: Scene; actors: Actor[]; mesh: THREE.Mesh; clock: number; seed: number; ready: boolean }

/** Open ground for each scene: in front of the monument when it fits, else wherever the border is farthest. */
export function planStages(field: Field): Map<number, Stage> {
  const out = new Map<number, Stage>();
  for (const [key, g] of Object.entries(geo.domains)) {
    const n = +key, s = Math.min(0.12, Math.max(0.038, g.inner * 0.47)), full = Math.min(0.044, s * 0.5); let best = -9, at: Stage = { n, lon: g.lon, lat: g.lat, c: full, up: 0 };
    if (n === 41) { const lon = -178 + 8 * Math.round((g.lon + 178) / 8); out.set(n, { n, lon, lat: wallLatitude(lon), c: 0.02, up: 0.028 }); continue; } // on the walkway, where a tower is left out
    for (const f of [1, 0.8, 0.62]) for (let a = 0; a <= 180; a += 12) for (const q of a % 180 ? [-1, 1] : [1]) for (let d = 1.05; d < 2.3; d += 0.15) {
      const t = ((q * a - 90) / D), lat = g.lat + Math.sin(t) * d * s * D, lon = g.lon + (Math.cos(t) * d * s * D) / Math.max(0.2, Math.cos(lat / D)); let edge = 9, h0 = 9, h1 = 0; const c = full * f;
      for (let i = 0; i < 12; i++) { const w = (i / 12) * Math.PI * 2, la = lat + Math.sin(w) * 1.5 * c * D, lo = lon + (Math.cos(w) * 2.5 * c * D) / Math.max(0.2, Math.cos(lat / D)), h = field.ground(lo, la); edge = Math.min(edge, field.at(lo, la) === n ? field.edge(lo, la) : -0.05); h0 = Math.min(h0, h); h1 = Math.max(h1, h); }
      const score = Math.min(edge, 0.02) * 60 - (a / 180) * 1.3 - Math.abs(d - 1.45) * 0.25 - (h1 - h0) * 0.6 - (1 - f) * 1.2; if (score > best) { best = score; at = { n, lon, lat, c, up: 0 }; }
    }
    out.set(n, at);
  }
  out.set(MOON, { n: MOON, lon: 0, lat: 0, c: 0.36, up: 0 }); return out;
}
export const clearings = (s: Map<number, Stage>): Clearing[] => [...s.values()].filter((x) => x.n !== MOON).map((x) => ({ n: x.n, lon: x.lon, lat: x.lat, r: x.c * 2.9 }));

/** Everyone on the map. Only open domains near the camera are simulated and drawn. */
export class Actors {
  readonly group = new THREE.Group();
  private troupes = new Map<number, Troupe>(); private data: Float32Array; private tex: THREE.DataTexture; private moonM = { value: new THREE.Matrix4() };
  private m = Array.from({ length: BONES }, () => new THREE.Matrix4()); private a = new THREE.Matrix4(); private b = new THREE.Matrix4(); private root = new THREE.Matrix4();

  constructor(private field: Field, shared: Shared, private stages: Map<number, Stage>, fine: boolean) {
    const rows = Object.values(SCENES).reduce((s, x) => s + x.cast.length, 0); this.data = new Float32Array(rows * TEXELS * 4); this.tex = new THREE.DataTexture(this.data, TEXELS, rows, THREE.RGBAFormat, THREE.FloatType);
    const uniforms = { ...shared, uBones: { value: this.tex }, uMoonM: this.moonM };
    const vertexShader = /* glsl */ `
      ${PLACE} attribute vec4 aColor; attribute vec2 aUv; attribute float aId, aMat, aBone, aRow; uniform sampler2D uBones; uniform mat4 uMoonM; ${VARY} ${LINEAR}
      void main() {
        int y = int(aRow + .5), b = int(aBone + .5) * 3; vec4 s = stateOf(aId, 0.), q = texelFetch(uBones, ivec2(${BONES * 3}, y), 0), v = vec4(position, 1.);
        vec4 A = texelFetch(uBones, ivec2(b, y), 0), B = texelFetch(uBones, ivec2(b + 1, y), 0), C = texelFetch(uBones, ivec2(b + 2, y), 0);
        vec3 p = vec3(dot(A, v), dot(B, v), dot(C, v)), n = vec3(dot(A.xyz, normal), dot(B.xyz, normal), dot(C.xyz, normal));
        float t = clamp((s.y - .6) / .4, 0., 1.), grow = t * (1. + sin(t * PI) * .3);
        if (aId > 41.5) { vP = (uMoonM * vec4(q.xyz + p * q.w * grow, 1.)).xyz; vN = normalize(mat3(uMoonM) * n); }
        else { mat3 F; vP = place(q.xy, 1. + (mix(.25 + (q.z - .25) * .22, q.z, s.y) - .25) * ${REL} + s.x, F) + F * (p * q.w * grow); vN = F * normalize(n + 1e-6); }
        vC = lin(aColor); vDim = s.w; vL = position * .06 + vec3(aRow * .37, 0., .008); vUv2 = aUv * 2.6; vMat = aMat;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`;
    const skin = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader: SOLID_FRAG }), depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
    let row = 0;
    for (const [key, scene] of Object.entries(SCENES)) {
      const n = +key, kit = new Kit(null, fine), bone: number[] = [], rows: number[] = [], actors: Actor[] = []; kit.begin(n, 0, 0, 1);
      scene.cast.forEach((look, i) => {
        const rig = look.build === 'dino' ? dino(look) : look.build === 'dog' ? dog(look) : look.build === 'head' ? giant(look) : human(look);
        rig.parts((q, kind, x, y, z, w, d, h, c, o) => { kit.add(kind, x, y, z, w, d, h, c, o); while (bone.length < kit.id.length) { bone.push(q); rows.push(row); } });
        const h = look.h ?? (look.build === 'kid' ? 0.72 : look.build === 'bulk' ? 1.25 : look.build === 'woman' ? 0.97 : 1);
        actors.push({ look, name: look.name, row: row++, i, pivots: rig.pivots, h, x: 0, y: 0, hx: 0, hy: 0, yaw: 0, act: 'idle', t: 0, cd: 0.4 + i * 0.9, done: false, foe: 0, pose: new Float32Array(CH), goal: new Float32Array(CH), phase: i * 1.7, pace: 0, px: 0, py: 0, fx: null, sx: 0, sy: 0 });
      });
      const g = toGeometry(kit); g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(bone), 1)); g.setAttribute('aRow', new THREE.BufferAttribute(new Uint8Array(rows), 1)); for (const x of ['aGeo', 'aH']) g.deleteAttribute(x);
      const mesh = new THREE.Mesh(g, skin); mesh.frustumCulled = false; mesh.userData.depth = depth; mesh.name = `cast-${n}`; this.group.add(mesh);
      const t: Troupe = { ...stages.get(n)!, scene, actors, mesh, clock: 0, seed: n * 7919 + 13, ready: false }; this.block(t); this.troupes.set(n, t);
    }
  }
  private rnd(t: Troupe) { t.seed = (t.seed * 48271) % 2147483647; return t.seed / 2147483647; }

  /** Opening positions. */
  private block(t: Troupe) {
    const N = t.actors.length, { kind, heroes = 1 } = t.scene;
    for (const a of t.actors) {
      const i = a.i; let x = 0, y = 0;
      if (kind === 'duel') { const pair = i >> 1, far = N > 2 ? (pair ? 1.35 : -1.35) : 0, solo = N % 2 && i === N - 1; x = solo ? 1.5 : N === 3 ? (i ? 0.65 : -0.95) : far + (i % 2 ? 0.62 : -0.62); y = solo ? 0.7 : pair ? 0.35 : -0.3; }
      if (kind === 'boss') { if (!i) y = 0.55; else { const s = [[-1.45, -0.05], [1.45, -0.05], [-0.8, -0.95], [0.95, -0.9]][i - 1]; [x, y] = s; } }
      if (kind === 'horde') { if (i < heroes) { x = (i - (heroes - 1) / 2) * 0.85; y = 0.2 - i * 0.12; } else { const q = i - heroes, k = N - heroes, w = Math.PI * (1.12 + (0.76 * q) / Math.max(1, k - 1)) + (q % 2 ? 0 : 0); x = Math.cos(w) * 2.05; y = Math.sin(w) * 1.1 + 0.3; } }
      if (kind === 'court') { if (!i) y = 0.8; else { const w = Math.PI * (1.02 + (0.96 * (i - 1)) / Math.max(1, N - 2)); x = Math.cos(w) * 1.55; y = 0.45 + Math.sin(w) * 0.95; } }
      if (kind === 'talk') { const w = Math.PI * (0.5 + (i * 2) / N) + 0.35; x = Math.cos(w) * 0.95; y = Math.sin(w) * 0.7; }
      if (kind === 'patrol' && t.n !== 41) { if (i) { x = (i - N / 2) * 0.72; y = 0.45; } else y = -0.45; }
      a.x = a.hx = a.px = x; a.y = a.hy = a.py = y; a.yaw = Math.atan2(-x, y + 0.01);
    }
  }

  // ---- behaviour ----
  private reset(a: Actor) { const g = a.goal; g.fill(0); g[SL] = g[SR] = 0.14; g[EL] = g[ER] = 0.22; }
  private face(a: Actor, x: number, y: number, dt: number, rate = 9) { const d = Math.atan2(x - a.x, -(y - a.y)) - a.yaw; a.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * rate); }
  /** Moves towards a point; true on arrival. */
  private walk(a: Actor, x: number, y: number, v: number, dt: number) { const dx = x - a.x, dy = y - a.y, L = Math.hypot(dx, dy), s = Math.min(L, v * dt); if (L > 1e-4) { a.x += (dx / L) * s; a.y += (dy / L) * s; } return L - s < 0.03; }
  private guard(a: Actor, time: number) { const g = a.goal, w = Math.sin(time * 2.4 + a.phase); g[LEAN] = 0.1; g[AL] = 0.75 + w * 0.06; g[EL] = 1.25; g[AR] = a.look.hold ? 0.45 : 0.6; g[ER] = a.look.hold ? 0.7 : 1.35; g[LL] = 0.28; g[LR] = -0.24; g[KL] = 0.24; g[KR] = 0.24; g[UP] = -0.012 + w * 0.006; if (a.look.shamble) { g[AL] = 1.25 + w * 0.12; g[AR] = 1.4 - w * 0.1; g[EL] = g[ER] = 0.2; g[NOD] = 0.2 + w * 0.15; } }
  private struck(t: Troupe, a: Actor, by: Actor, heavy: boolean) {
    if (a.act === 'down') return; const d = Math.hypot(a.x - by.x, a.y - by.y) || 1, block = a.act === 'idle' && (a.look.shield ? this.rnd(t) < 0.8 : this.rnd(t) < 0.35);
    a.sx = (a.x - by.x) / d; a.sy = (a.y - by.y) / d; a.act = block ? 'block' : heavy && a.h < 1.3 && this.rnd(t) < (t.scene.kind === 'horde' && a.i >= (t.scene.heroes ?? 1) ? 0.75 : 0.3) ? 'down' : 'hurt'; a.t = 0; a.fx = null;
  }
  private rival(t: Troupe, a: Actor) {
    const N = t.actors.length, { kind, heroes = 1 } = t.scene, any = (lo: number, hi: number) => lo + Math.floor(this.rnd(t) * (hi - lo));
    if (kind === 'duel') return a.i ^ 1 && (a.i ^ 1) < N ? a.i ^ 1 : a.i === 1 ? 0 : 1; if (kind === 'boss') return a.i ? 0 : any(1, N);
    if (a.i < heroes) return any(heroes, N); const h = any(0, heroes); return t.actors[h].look.build === 'kid' ? 0 : h;
  }
  private fight(t: Troupe, a: Actor, dt: number) {
    const g = a.goal, f = t.actors[a.foe], atk = a.look.atk ?? 'punch', far = atk === 'beam' || atk === 'orb', slow = a.look.shamble; a.t += dt; this.guard(a, t.clock); this.face(a, f.x, f.y, dt);
    const reach = 0.36 + (a.h + f.h) * 0.13 + (a.look.hold ? 0.12 : 0) + (a.look.build === 'dino' ? 0.3 : 0);
    if (a.act === 'idle') { this.walk(a, a.hx + Math.sin(t.clock * 0.5 + a.phase) * 0.12, a.hy + Math.cos(t.clock * 0.6 + a.phase) * 0.08, 0.35, dt); a.cd -= dt; if (a.cd <= 0) { a.foe = this.rival(t, a); if (t.actors[a.foe].act !== 'down') { a.act = far ? 'cast' : 'go'; a.t = 0; a.done = false; } else a.cd = 0.5; } }
    else if (a.act === 'go') { const d = Math.hypot(a.x - f.x, a.y - f.y) || 1; if (this.walk(a, f.x + ((a.x - f.x) / d) * reach, f.y + ((a.y - f.y) / d) * reach, slow ? 0.42 : 2.1, dt) || a.t > 7) { a.act = 'strike'; a.t = 0; } }
    else if (a.act === 'strike') {
      const T = atk === 'smash' ? 0.95 : 0.7, k = a.t / T, hit = 0.46;
      if (k < hit) { if (atk === 'smash') { g[AL] = g[AR] = 2.75; g[EL] = g[ER] = 0.5; g[LEAN] = -0.2; } else if (atk === 'slash') { g[AR] = 1.9; g[SR] = 1.1; g[ER] = 1; g[TWIST] = -0.75; } else { g[AR] = -0.5; g[ER] = 1.9; g[TWIST] = -0.55; g[AL] = 1.1; } }
      else if (k < 0.8) { if (atk === 'smash') { g[AL] = g[AR] = 0.75; g[EL] = g[ER] = 0.1; g[LEAN] = 0.6; g[UP] = -0.05; } else if (atk === 'slash') { g[AR] = 0.9; g[SR] = -0.7; g[ER] = 0.1; g[TWIST] = 0.8; g[LEAN] = 0.25; } else { g[AR] = 1.55; g[ER] = 0; g[TWIST] = 0.6; g[LEAN] = 0.25; } g[LL] = 0.6; g[LR] = -0.45; }
      if (k > 0.55 && !a.done) { a.done = true; this.struck(t, f, a, atk === 'smash' || this.rnd(t) < 0.4); }
      a.fx = k > 0.55 && k < 0.8 ? { len: 1, size: Math.sin(((k - 0.55) / 0.25) * Math.PI) * 1.15, at: reach / a.h, pitch: 0 } : null; if (k >= 1) { a.act = 'back'; a.t = 0; }
    }
    else if (a.act === 'back') { if (this.walk(a, a.hx, a.hy, slow ? 0.4 : 1.25, dt) || a.t > 6) { a.act = 'idle'; a.cd = 0.7 + this.rnd(t) * 2.4; } }
    else if (a.act === 'cast') {
      const T = 1.5, k = a.t / T, d = Math.max(0.3, Math.hypot(a.x - f.x, a.y - f.y) / a.h - 0.3), pitch = Math.atan2((this.lift(f, t) + 0.55 * f.h - this.lift(a, t) - 0.6 * a.h) / a.h, d); g[AR] = 1.52 + pitch; g[ER] = k < 0.3 ? 0.9 : 0; g[TWIST] = 0.25; g[AL] = atk === 'orb' ? 1.1 : 0.3; if (k > 0.3 && k < 0.4) g[LEAN] = -0.12;
      const u = (k - 0.3) / 0.35; if (atk === 'beam') { a.fx = k > 0.3 && k < 0.72 ? { len: d, size: Math.min(1, u * 9) * (0.85 + 0.25 * Math.sin(a.t * 60)), at: 0.3, pitch } : null; if (k > 0.42 && !a.done) { a.done = true; this.struck(t, f, a, false); } }
      else { a.fx = u > 0 && u < 1 ? { len: 1, size: 1.1, at: 0.3 + d * u, pitch } : k < 0.3 && k > 0.1 ? { len: 1, size: (k - 0.1) * 4, at: 0.3, pitch } : null; if (u >= 1 && !a.done) { a.done = true; this.struck(t, f, a, this.rnd(t) < 0.35); } }
      if (k >= 1) { a.act = 'idle'; a.fx = null; a.cd = 1 + this.rnd(t) * 2.6; }
    }
    else if (a.act === 'hurt') { const k = a.t / 0.6; g[LEAN] = -0.5; g[NOD] = -0.35; g[AL] = 0.3; g[AR] = 0.2; g[SL] = g[SR] = 0.7; g[LL] = 0.5; if (k < 0.5) { a.x += a.sx * dt * 0.9; a.y += a.sy * dt * 0.9; } if (k > 1) { a.act = 'back'; a.t = 0; } }
    else if (a.act === 'block') { g[AL] = 1.45; g[EL] = 1.3; g[SL] = -0.35; g[AR] = 1.2; g[ER] = 1.7; g[LEAN] = 0.2; g[UP] = -0.04; g[KL] = g[KR] = 0.5; if (a.t > 0.6) { a.act = 'idle'; a.cd = Math.min(a.cd, 0.25); } }
    else if (a.act === 'down') { g[FALL] = a.t < 1.7 ? 1.45 : 0.3; g[SL] = g[SR] = 1; g[AL] = g[AR] = 0.4; g[LL] = 0.35; g[LR] = 0.1; if (a.t < 0.35) { a.x += a.sx * dt * 1.7; a.y += a.sy * dt * 1.7; } if (a.t > 2.3) { a.act = 'back'; a.t = 0; } }
  }
  private lift(a: Actor, t: Troupe) { return a.look.fly && a.act !== 'down' ? 0.42 + Math.sin(t.clock * 1.6 + a.phase) * 0.06 : 0; }
  private speak(a: Actor, k: number, time: number) { const g = a.goal; g[AR] = 0.7 + Math.sin(time * 3.1) * 0.35 * k; g[ER] = 1.1 + Math.sin(time * 4.3) * 0.4; g[SR] = 0.35; g[AL] = 0.35 + Math.sin(time * 2.3 + 1) * 0.3; g[EL] = 0.9; g[NOD] = Math.sin(time * 5) * 0.08; }
  private act(t: Troupe, a: Actor, dt: number) {
    const { kind } = t.scene, N = t.actors.length, T = t.clock, g = a.goal; this.reset(a); g[UP] = Math.sin(T * 1.9 + a.phase) * 0.004; g[AL] = Math.sin(T * 1.1 + a.phase) * 0.05;
    if (kind === 'duel' || kind === 'boss' || kind === 'horde') return this.fight(t, a, dt);
    if (kind === 'chase') {
      const w = T * 0.95 - a.i * (a.i ? 0.62 : 0) - (a.i ? 0.55 : 0), wob = 1 + Math.sin(T * 0.7) * 0.08, big = a.look.build === 'dino' ? 1.06 : 1, x = Math.cos(w) * 1.6 * wob * big, y = Math.sin(w) * 0.85 * wob * big; a.x = x; a.y = y; a.yaw = Math.atan2(-Math.sin(w) * 1.6, -Math.cos(w) * 0.85);
      g[LEAN] = 0.26; if (a.i) { g[AR] = 1.3 + Math.sin(T * 3 + a.i) * 0.3; g[ER] = 0.3; } else { g[LOOK] = Math.sin(T * 1.3) > 0.3 ? 1 : 0; g[AL] = 0.9; }
      return;
    }
    if (kind === 'talk') { const who = Math.floor(T / 3.4) % N, s = t.actors[who]; if (a.i === who) { this.face(a, 0, 0, dt, 4); this.speak(a, 1, T); } else { this.face(a, s.x * 0.7, s.y * 0.7, dt, 4); g[NOD] = Math.max(0, Math.sin(T * 3 + a.phase * 3)) * 0.16; if (a.i % 2) { g[AL] = 0.75; g[AR] = 0.75; g[EL] = g[ER] = 1.75; g[SL] = g[SR] = -0.25; } } return; }
    if (kind === 'court') {
      const turn = 1 + (Math.floor(T / 4.5) % (N - 1)), k = (T % 4.5) / 4.5, s = t.actors[turn];
      if (!a.i) { this.face(a, s.x, s.y, dt, 3); if (k > 0.55) { g[AR] = 1.35; g[SR] = 0.4; g[ER] = 0.2; } return; }
      this.face(a, 0, 0.8, dt, 5); if (a.i === turn) { this.walk(a, a.hx * 0.55, 0.1 + a.hy * 0.4, 0.7, dt); if (k > 0.3 && k < 0.65) { g[LEAN] = 0.75; g[NOD] = 0.35; g[AR] = 0.9; g[ER] = 1.6; g[LR] = -0.5; g[KR] = 0.9; g[UP] = -0.05; } else if (k >= 0.65) this.speak(a, 1, T); } else this.walk(a, a.hx, a.hy, 0.7, dt); return;
    }
    if (t.n === 41) { const L = 1.75, p = (T * 0.42 - a.i * 0.62 + 40) % (L * 4), x = p < L * 2 ? p - L : L * 3 - p, dir = p < L * 2 ? 1 : -1; a.x = x; a.y = dir * 0.2; this.face(a, x + dir, a.y, dt, 7); if (a.look.hold) { g[AR] = 0.8; g[ER] = 1.1; } g[LOOK] = Math.sin(T * 0.8 + a.i) * 0.5; return; }
    if (!a.i) { const p = Math.sin(T * 0.42), dir = Math.cos(T * 0.42) > 0 ? 1 : -1; a.x = p * 1.35; this.face(a, a.x + dir, a.y + (Math.abs(p) < 0.9 ? 0.55 : 0), dt, 5); g[AL] = -0.35; g[EL] = 0.8; g[AR] = -0.35; g[ER] = 0.8; return; }
    const near = Math.abs(t.actors[0].x - a.x) < 0.42; this.face(a, near ? t.actors[0].x : a.x, -0.6, dt, 6); if (near) { g[AR] = 1.15; g[SR] = 0.75; g[ER] = 2.1; g[NOD] = -0.08; }
  }

  // ---- animation ----
  private bone(i: number, parent: THREE.Matrix4, p: V3, rx: number, ry = 0, rz = 0) { this.a.makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(p[0], p[1], p[2]); this.b.makeTranslation(-p[0], -p[1], -p[2]); this.m[i].copy(parent).multiply(this.a).multiply(this.b); }
  private animate(t: Troupe, a: Actor, dt: number, still: boolean) {
    const g = a.goal, q = a.pose, v = dt > 0 ? Math.min(3, Math.hypot(a.x - a.px, a.y - a.py) / dt) / a.h : 0; a.px = a.x; a.py = a.y; a.pace += (v - a.pace) * Math.min(1, dt * 8);
    const fly = this.lift(a, t), w = Math.min(1, a.pace / 0.9); a.phase += dt * (a.pace < 0.05 ? 0 : 3.2 + a.pace * 3.6);
    if (fly) { g[LL] = 0.15; g[LR] = -0.2; g[KL] = 0.7; g[KR] = 0.35; g[LEAN] += 0.12 + a.pace * 0.16; }
    else if (w > 0.05 && a.act !== 'down') { const s = Math.sin(a.phase), c = Math.cos(a.phase), A = 0.35 + Math.min(0.5, a.pace * 0.28); g[LL] = s * A * w + g[LL] * (1 - w); g[LR] = -s * A * w + g[LR] * (1 - w); g[KL] = Math.max(0, c) * 1.25 * A * w + 0.1; g[KR] = Math.max(0, -c) * 1.25 * A * w + 0.1; g[UP] += Math.abs(c) * 0.018 * w; if (a.act === 'idle' && t.scene.kind !== 'chase') { g[AL] -= s * 0.4 * w; g[AR] += s * 0.4 * w; } else if (t.scene.kind === 'chase' || a.act === 'go') { g[AL] = -s * 0.8; g[EL] = 1.3; if (!a.i || a.act === 'go') { g[AR] = s * 0.8; g[ER] = 1.3; } } g[LEAN] += Math.min(0.2, a.pace * 0.07); }
    if (a.look.build === 'dino') { g[AL] = g[AR] = 0.3; g[LEAN] *= 0.3; g[NOD] = Math.sin(t.clock * 5) * 0.12; g[TWIST] = 0; }
    if (a.look.build === 'dog') { g[AL] = fly || w > 0.05 ? -g[LL] : 0; g[AR] = -g[AL]; g[SL] = g[SR] = 0; g[EL] = g[ER] = 0.1; g[TWIST] = 0; g[LEAN] = Math.min(0.25, g[LEAN]) * (a.act === 'strike' ? -1 : 0.2); }
    g[FLAP] = 0.1 + Math.min(1.1, a.pace * 0.42) + (fly ? 0.25 : 0) + Math.sin(t.clock * 3.3 + a.i) * (0.05 + a.pace * 0.05);
    const k = still || !t.ready ? 1 : 1 - Math.exp(-dt * (a.act === 'strike' ? 26 : 12)); for (let i = 0; i < CH; i++) q[i] += (g[i] - q[i]) * k;
    const p = a.pivots, m = this.m, R = this.root.makeRotationZ(a.yaw).setPosition(0, 0, q[UP] + (fly + t.up / t.c) / a.h + Math.sin(Math.min(HALF, q[FALL])) * 0.1); R.multiply(this.a.makeRotationX(-q[FALL]));
    this.bone(TORSO, R, p[0], q[LEAN], 0, q[TWIST]); const body = m[TORSO]; this.bone(HEAD, body, p[1], q[NOD] - q[LEAN] * 0.55, 0, q[LOOK] - q[TWIST] * 0.7);
    this.bone(ARM_L, body, p[2], -q[AL], -q[SL]); this.bone(ARM_R, body, p[3], -q[AR], q[SR]); this.bone(FORE_L, m[ARM_L], p[8], -q[EL]); this.bone(FORE_R, m[ARM_R], p[9], -q[ER]);
    this.bone(LEG_L, R, p[4], -q[LL]); this.bone(LEG_R, R, p[5], -q[LR]); this.bone(SHIN_L, m[LEG_L], p[10], q[KL]); this.bone(SHIN_R, m[LEG_R], p[11], q[KR]);
    this.bone(CAPE, body, p[6], a.look.cape ? q[FLAP] - q[LEAN] * 0.6 : 0, 0, a.look.cape ? 0 : Math.sin(t.clock * 4 + a.i) * 0.25);
    const f = still ? null : a.fx, F = m[FX]; if (f && f.size > 0.01) { const long = a.look.atk === 'beam', y = f.at; F.makeRotationZ(a.yaw).setPosition(0, 0, 0.6 + fly / a.h).multiply(this.a.makeRotationX(-f.pitch)).multiply(this.b.makeTranslation(0, -y, 0)).multiply(S1.makeScale(f.size, long ? f.len : f.size, f.size)); } else F.makeScale(0, 0, 0);
    const o = a.row * TEXELS * 4, D4 = this.data; for (let i = 0; i < BONES; i++) { const e = m[i].elements; for (let r = 0; r < 3; r++) { const j = o + (i * 3 + r) * 4; D4[j] = e[r]; D4[j + 1] = e[4 + r]; D4[j + 2] = e[8 + r]; D4[j + 3] = e[12 + r]; } }
    const j = o + BONES * 12; if (t.n === MOON) { D4[j] = a.x * t.c; D4[j + 1] = -1.62 + a.y * t.c; D4[j + 2] = -1.33; } else { const [lon, lat] = this.geo(t, a); D4[j] = lon / D; D4[j + 1] = lat / D; D4[j + 2] = this.field.ground(lon, lat); } D4[j + 3] = t.c * a.h;
  }
  private geo(t: Troupe, a: { x: number; y: number }): [number, number] { const lat = t.lat + a.y * t.c * D, lon = t.lon + (a.x * t.c * D) / Math.max(0.2, Math.cos(lat / D)); return [lon, t.up ? wallLatitude(lon) + a.y * t.c * D : lat]; }

  update(dt: number, still: boolean, view: { lon: number; lat: number; zoom: number }, opened: Set<number>, selected: number, moon: THREE.Matrix4) {
    this.moonM.value.copy(moon); const span = 0.95 - 0.45 * Math.min(1, view.zoom);
    for (const t of this.troupes.values()) {
      const near = t.n === MOON ? selected === MOON : Math.hypot(Math.sin((view.lon - t.lon) / D / 2) * 2 * Math.cos(t.lat / D), (view.lat - t.lat) / D) < span;
      t.mesh.visible = opened.has(t.n) && view.zoom > 0.16 && near; if (!t.mesh.visible) continue;
      const step = still ? 0 : dt; if (still && t.ready) continue; t.clock += step;
      for (const a of t.actors) this.act(t, a, step);
      for (const a of t.actors) for (const b of t.actors) { if (a.i >= b.i || a.look.fly || b.look.fly || t.scene.kind === 'chase' || t.scene.kind === 'patrol') continue; const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, gap = (a.h + b.h) * 0.2 - L; if (gap > 0) { a.x -= (dx / L) * gap * 0.5; a.y -= (dy / L) * gap * 0.5; b.x += (dx / L) * gap * 0.5; b.y += (dy / L) * gap * 0.5; } }
      for (const a of t.actors) this.animate(t, a, step, still);
      t.ready = true; this.tex.needsUpdate = true;
    }
  }
  stage(n: number) { return this.stages.get(n)!; }
  /** Names with the spot above each head: lon/lat and height over the ground, or a point on the moon's deck. */
  tags(n: number) { const t = this.troupes.get(n); return !t?.mesh.visible ? [] : t.actors.map((a) => { const up = (this.lift(a, t) + a.h * 1.16) * t.c + t.up, [lon, lat] = this.geo(t, a); return { name: a.name, lon, lat, up, h: this.field.ground(lon, lat), deck: new THREE.Vector3(a.x * t.c, -1.62 + a.y * t.c, -1.33 + up) }; }); }
}
const E = new THREE.Euler(), S1 = new THREE.Matrix4();
