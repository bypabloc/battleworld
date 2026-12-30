import { at, Block, box, carve, drum, ell, hoop, join, limb, meet, mirror, mixed, relief, seam, tube, type Form, type Look } from './carving';
import { MAT } from './materials';
import { rgb, smooth, type V3 } from './sculpt';

/**
 * Living things of the map, all original designs. Parts that move are modelled about their own joint and placed by `roaming.ts`.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
const { sin, cos, abs, max, hypot, atan2, PI } = Math;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const wave = (x: number, y: number, z: number) => sin(x * 1.7 + sin(z * 2.3)) * sin(y * 2.1 + sin(x * 1.3)) * sin(z * 1.9 + sin(y * 1.7));
const lit = (color: string, rig: number, pulse = 0): Look => ({ mat: MAT.plaster, color, glow: 1, pulse, rig });

/** Hips of the giant spider, by leg: right side first, front to back. */
export const HIPS: V3[] = [1, -1].flatMap((s) => range(4).map((i): V3 => [s * 0.1, -0.2 + i * 0.06, 0]));
/** Giant spider: body with eyes and fangs (part 1) and eight legs (2-9). Its feet rest on the web below. */
export function weaver(b: Block) {
  const blue = '#4a6a86', deep = '#2f4860', hair = (x: number, y: number, z: number) => 0.004 * sin(x * 90 + sin(z * 40)) * sin(y * 80 + z * 60);
  b.add(relief(join(0.05, ell([0, 0.22, 0.1], [0.25, 0.31, 0.22]), ell([0, -0.14, 0.02], [0.15, 0.17, 0.115]), ell([0, -0.3, 0.02], [0.1, 0.09, 0.08])), hair), 0.0135, { mat: MAT.hide, rig: 1, color: (x, y, z) => { const band = y > 0.02 ? seam(y - 0.04 + abs(x) * 0.5, 0.11, 0.02) * smooth(0.12, 0.2, z) * smooth(0.15, 0.09, abs(x)) : 0; return mixed(mixHex(blue, deep, smooth(0.0, -0.1, y) + 0.4 * wave(x * 9, y * 9, z * 9)), '#e8a03a', band); } });
  b.add(mirror(join(0, ...[[0.035, 0.06, 0.026], [0.075, 0.045, 0.019], [0.03, 0.022, 0.015], [0.064, 0.014, 0.013]].map(([x, z, r]) => ell([x, -0.378 + x * 0.35, z], r)))), 0.006, lit('#ff5a3a', 1, 1));
  b.add(mirror(tube([[0.05, -0.36, 0, 0.032], [0.075, -0.43, -0.02, 0.022], [0.05, -0.45, -0.12, 0.003]])), 0.0085, { mat: MAT.porcelain, color: '#1f2c3a', rig: 1 });
  HIPS.forEach(([hx, hy], j) => {
    const i = j % 4, a = -0.95 + i * 0.6, x = cos(a) * (hx > 0 ? 1 : -1), y = sin(a), L = i % 3 ? 0.82 : 0.95, on = (r: number, z: number, w: number) => [hx + x * r * L, hy + y * r * L, z, w];
    b.add(relief(tube([on(0, 0, 0.036), on(0.24, 0.24, 0.036), on(0.52, 0.26, 0.025), on(0.74, -0.06, 0.018), on(0.88, -0.32, 0.007)], 0.02), hair), 0.0105, { mat: MAT.hide, rig: j + 2, color: (px, py) => mixed(i % 2 ? blue : deep, '#16202c', 0.7 * seam(hypot(px - hx, py - hy), 0.19, 0.035)) });
  });
}
const mixHex = (a: string, b: string, t: number) => `#${mixed(a, b, t).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

/** Gate of the eye: a round gilded frame on steps with an almond socket, an eye (part 1), two lids (2, 3) and two small moons (4, 5). */
export const LID = { centre: 0.84 };
export function watcher(b: Block) {
  const C = LID.centre, gold = (x: number, y: number, z: number) => mixed('#ffd060', '#b87a24', 0.3 + 0.5 * wave(x * 11, y * 11, z * 11)), gilt: Look = { mat: MAT.metal, color: gold }, polar = (r: number, a: number, y = 0): V3 => [cos(a) * r, y, C + sin(a) * r];
  b.add(join(0, ...range(4).map((i) => box([0, 0, i * 0.05 - 0.02], [0.5 - i * 0.07, 0.34 - i * 0.055, 0.035], 0.008))), 0.013, { mat: MAT.masonry, color: (x, y, z) => mixed('#d8ccb4', '#7a7484', 0.4 + 0.5 * wave(x * 7, y * 7, z * 9)) });
  b.add(join(0.03, box([0, 0, 0.25], [0.1, 0.075, 0.13], 0.02, 0.25), mirror(tube([[0.3, 0, 0.12, 0.04], [0.36, 0, 0.3, 0.03], [0.31, 0, 0.52, 0.035]], 0.02))), 0.012, gilt);
  // Frame: two rims with a dark band of invented strokes between them, and studs on the rays of the clock.
  b.add(join(0, hoop([0, 0, C], 0.5, 0.034, 1), hoop([0, 0, C], 0.385, 0.024, 1)), 0.0105, gilt);
  b.add(meet(0, box([0, 0.004, C], [0.5, 0.02, 0.5], 0.004), (x, _y, z) => max(hypot(x, z - C) - 0.5, 0.385 - hypot(x, z - C))), 0.0095, { mat: MAT.metal, pulse: 1, color: (x, y, z) => { const a = atan2(z - C, x), r = hypot(x, z - C), k = Math.floor((a + PI) * 24 / (2 * PI)), on = y < 0 ? max(seam(a, PI / 12, 0.014) * smooth(0.405, 0.415, r) * smooth(0.45 + (k % 3) * 0.01, 0.44, r), seam(r - 0.437 - 0.012 * sin(k * 2.4), 1, 0.006)) : 0; return [...mixed('#2a2030', '#8affb0', on), 0.8 * on]; } });
  b.add(join(0, ...range(12).map((i) => { const a = i * PI / 6; return i % 3 ? ell(polar(0.5, a, -0.03), 0.022) : limb(polar(0.5, a), polar(i === 9 ? 0.53 : 0.63, a), 0.04, 0.006); })), 0.009, gilt);
  // Almond socket: the space between two arcs, cut out of a disc of rays.
  const almond = (x: number, z: number) => max(hypot(x, z - C + 0.16) - 0.37, hypot(x, z - C - 0.16) - 0.37), disc: Form = meet(0.006, box([0, 0.03, C], [0.39, 0.03, 0.39], 0.006), (x, _y, z) => max(hypot(x, z - C) - 0.39, -almond(x, z) * 0.9));
  b.add(relief(disc, (x, _y, z) => 0.007 * seam(atan2(z - C, x), PI / 18, 0.03) * smooth(0.03, 0.07, almond(x, z))), 0.0105, gilt);
  b.add(meet(0.008, box([0, -0.005, C], [0.36, 0.036, 0.25], 0.008), (x, _y, z) => abs(almond(x, z) - 0.012) - 0.015), 0.0095, { ...gilt, color: '#f0c860' });
  b.add(meet(0, box([0, 0.075, C], [0.38, 0.012, 0.38], 0.004), (x, _y, z) => hypot(x, z - C) - 0.37), 0.012, { mat: MAT.metal, color: '#1a1420' });
  // Iris of fine rays with a round pupil; it looks towards -y.
  b.add(ell([0, 0, 0], 0.185), 0.0085, { mat: MAT.porcelain, rig: 1, pulse: 1, color: (x, y, z) => {
    const r = hypot(x, z); if (y > -0.04) return [...rgb('#4a3a2a'), 0]; if (r < 0.04) return [0.01, 0.02, 0.01, 0]; if (r > 0.118) return [...rgb('#f4ecd8'), 0.15]; if (r > 0.108) return [...rgb('#0c3a26'), 0];
    return [...mixed('#f4ff8a', '#1fb86a', smooth(0.045, 0.1, r) + 0.25 * sin(atan2(z, x) * 26)), 0.75];
  } });
  for (const s of [1, -1]) b.add(relief(meet(0.006, carve(0, ell([0, 0, 0], 0.222), ell([0, 0, 0], 0.196)), (_x, y, z) => max(-z * s, y - 0.03)), (x, _y, z) => 0.004 * seam(hypot(x, z * 1.3), 0.045, 0.008)), 0.0092, { ...gilt, rig: s > 0 ? 2 : 3 });
  for (const [i, c] of [[4, '#8affb0'], [5, '#ffd27a']] as const) { b.add(ell([0, 0, 0], 0.032), 0.007, lit(c, i)); b.add(hoop([0, 0, 0], 0.054, 0.006), 0.0055, { ...gilt, rig: i }); }
}

/** Lantern grazer of Limbo: rib cage around an ember (part 1), four stilts (2-5) and a blind, beaked head on a long neck (6). */
export const GRAZER = { hips: [[-0.05, -0.08, -0.01], [0.05, -0.08, -0.01], [-0.05, 0.09, 0], [0.05, 0.09, 0]] as V3[], neck: [0, -0.13, 0.04] as V3, tall: 0.31 };
export function grazer(b: Block) {
  const bone = (x: number, y: number, z: number) => mixed('#d9cdb4', '#6a5f58', 0.45 + 0.6 * wave(x * 24, y * 24, z * 24)), o: Look = { mat: MAT.porcelain, color: bone };
  b.add(join(0.012, tube([[0, -0.14, 0.04, 0.022], [0, 0, 0.075, 0.028], [0, 0.12, 0.05, 0.022], [0, 0.25, -0.03, 0.004]]), ...range(5).map((i) => { const y = -0.1 + i * 0.05, w = 0.075 - abs(i - 2) * 0.009; return mirror(tube([[0, y, 0.07, 0.011], [w, y, 0.03, 0.01], [w * 0.75, y - 0.01, -0.045, 0.008], [0.008, y - 0.015, -0.065, 0.006]], 0.01)); })), 0.006, { ...o, rig: 1 });
  b.add(ell([0, 0, 0], [0.044, 0.085, 0.04]), 0.0075, lit('#ff9a3c', 1, 1));
  b.add(join(0, ...range(5).map((i) => limb([0, -0.1 + i * 0.05, 0.09], [0, -0.085 + i * 0.055, 0.155 - abs(i - 2) * 0.016], 0.011, 0.001))), 0.0055, { mat: MAT.crust, color: '#3a3038', rig: 1 });
  for (const i of range(4)) { const s = i % 2 ? 1 : -1, f = i < 2 ? -1 : 1; b.add(join(0.01, tube([[0, 0, 0, 0.022], [s * 0.035, f * 0.03, -0.13, 0.013], [s * 0.03, f * 0.005, -0.29, 0.009]], 0.012), ...[-1, 0, 1].map((q) => limb([s * 0.03, f * 0.005, -0.285], [s * 0.03 + q * 0.02, f * 0.005 - 0.03, -0.302], 0.008, 0.003))), 0.0058, { ...o, rig: i + 2 }); }
  b.add(join(0.014, tube([[0, 0, 0, 0.022], [0, -0.05, 0.08, 0.016], [0, -0.07, 0.15, 0.015]], 0.02), ell([0, -0.1, 0.17], [0.028, 0.05, 0.026]), tube([[0, -0.13, 0.17, 0.018], [0, -0.19, 0.145, 0.004]]), mirror(tube([[0.015, -0.07, 0.185, 0.009], [0.055, -0.04, 0.22, 0.006], [0.05, -0.08, 0.265, 0.001]], 0.01))), 0.0055, { ...o, rig: 6 });
}

/** Broken pillar of Limbo (still) with a plated climber on it: body (1), tail (2) and six limbs (3-8). */
export const CLIMBER = { radius: 0.105, limbs: [1, -1].flatMap((s) => range(3).map((i): V3 => [s * 0.028, -0.055 + i * 0.05, 0])), tail: [0, 0.085, 0] as V3 };
export function climber(b: Block) {
  b.add(relief(join(0.02, drum([0, 0, -0.06], [0, 0, 0.98], 0.1, 0.088), drum([0, 0, -0.06], [0, 0, 0.07], 0.15, 0.12), drum([0, 0, 0.9], [0, 0, 0.97], 0.115, 0.12)), (x, y, z) => 0.006 * seam(atan2(y, x), PI / 6, 0.12) + 0.012 * max(0, wave(x * 16, y * 16, z * 11)) + 0.07 * smooth(0.9, 1.0, z + x * 0.8), 0.01), 0.0115, { mat: MAT.masonry, color: (x, y, z) => mixed('#6a4a44', '#2c1a1e', 0.5 + 0.6 * wave(x * 9, y * 9, z * 6)) });
  const hide = (x: number, y: number, z: number) => mixed('#3f8f9a', '#122a34', smooth(0.03, 0.0, z) + 0.5 * seam(y, 0.028, 0.004) + 0.3 * wave(x * 30, y * 30, z * 30)), o: Look = { mat: MAT.hide, color: hide };
  b.add(relief(join(0.012, tube([[0, -0.07, 0.022, 0.03], [0, 0.0, 0.028, 0.038], [0, 0.085, 0.02, 0.02]]), ell([0, -0.115, 0.022], [0.034, 0.04, 0.02])), (_x, y) => 0.004 * seam(y, 0.028, 0.004)), 0.0055, { ...o, rig: 1 }); b.add(mirror(ell([0.02, -0.135, 0.034], 0.008)), 0.0038, lit('#ffe86a', 1));
  b.add(join(0, ...range(5).map((i) => limb([0, -0.06 + i * 0.032, 0.05], [0, -0.045 + i * 0.032, 0.085 - i * 0.004], 0.009, 0.001))), 0.0045, { mat: MAT.porcelain, color: '#e8d8b0', rig: 1 });
  b.add(tube([[0, 0, 0.02, 0.019], [0.015, 0.07, 0.014, 0.012], [-0.01, 0.14, 0.016, 0.007], [0.02, 0.2, 0.03, 0.001]], 0.012), 0.005, { ...o, rig: 2 });
  CLIMBER.limbs.forEach(([x, y], i) => { const s = Math.sign(x), f = y < 0 ? -0.03 : 0.025; b.add(join(0.006, tube([[0, 0, 0.022, 0.014], [s * 0.045, f * 0.4, 0.042, 0.009], [s * 0.075, f, 0.0, 0.008]], 0.008), ...[-1, 0, 1].map((q) => limb([s * 0.075, f, 0.002], [s * 0.094, f + q * 0.016 - 0.006, -0.003], 0.005, 0.002))), 0.0045, { ...o, rig: i + 3 }); });
}

/** Ash ray that glides over Limbo: body (1), two wings with an ember hem (2, 3) and a barbed tail (4). */
export function ashray(b: Block) {
  const ash = (x: number, y: number, z: number) => mixed('#4a4658', '#17151f', 0.5 + 0.6 * wave(x * 15, y * 15, z * 15));
  b.add(join(0.02, ell([0, 0, 0], [0.055, 0.13, 0.035]), mirror(tube([[0.03, -0.1, 0, 0.017], [0.045, -0.17, -0.005, 0.01], [0.022, -0.2, -0.01, 0.002]]))), 0.0075, { mat: MAT.hide, color: ash, rig: 1 }); b.add(mirror(ell([0.036, -0.08, 0.018], [0.01, 0.014, 0.008])), 0.005, lit('#8affd8', 1));
  for (const s of [1, -1]) { const wing = meet(0.006, ell([0, 0, 0], [0.36, 0.17, 0.016]), (x, y) => max(-x * s, (y - 0.13 + abs(x) * 0.22 + 0.02 * sin(abs(x) * 55)) * 0.8)); b.add(relief(wing, (x, y) => -0.004 * seam(atan2(y + 0.05, abs(x) + 0.03), 0.3, 0.05)), 0.0078, { mat: MAT.hide, rig: s > 0 ? 2 : 3, color: (x, y, z) => { const hem = smooth(0.035, 0.006, 0.13 - abs(x) * 0.22 - 0.02 * sin(abs(x) * 55) - y); return [...mixed(mixHex('#4a4658', '#17151f', 0.5 + 0.6 * wave(x * 15, y * 15, z * 15)), '#ff7a34', hem), hem * 0.7]; } }); }
  b.add(join(0.006, tube([[0, 0, 0, 0.018], [0, 0.14, 0, 0.008], [0, 0.3, 0.012, 0.004]]), mirror(limb([0, 0.27, 0.01], [0.03, 0.31, 0.012], 0.005, 0.001))), 0.005, { mat: MAT.hide, color: ash, rig: 4 });
}

/** Eight cinder moths (parts 1-8), each a coal with four stiff wings. */
export function moths(b: Block) { for (const i of range(8)) { b.add(ell([0, 0, 0], [0.012, 0.021, 0.012]), 0.0048, lit(i % 2 ? '#ffb04a' : '#ff6a3a', i + 1)); b.add(mirror(join(0, at(ell([0.034, 0, 0], [0.032, 0.017, 0.0045]), [0, -0.006, 0.004], [0, -0.35, 0.25]), at(ell([0.026, 0, 0], [0.024, 0.013, 0.0045]), [0, 0.012, 0.002], [0, -0.2, -0.35]))), 0.0045, { mat: MAT.hide, color: '#8a7a86', rig: i + 1 }); } }

/** Rooftop courier of 2099, an original acrobat on a power line: cable (1, one unit up), torso (2), legs (3, 4), free arm (5), scarf (6). */
export const COURIER = { hand: [0.035, 0, 0.2] as V3, hips: [[-0.022, 0, -0.055], [0.022, 0, -0.055]] as V3[], shoulder: [-0.045, 0, 0.055] as V3, nape: [0, 0.03, 0.07] as V3 };
export function courier(b: Block) {
  const RED = '#ff2233', NIGHT = '#1b2a78', suit = (red: (x: number, y: number, z: number) => number): Look => ({ mat: MAT.hide, color: (x, y, z) => mixed(NIGHT, RED, red(x, y, z)) });
  b.add(limb([0, 0, 0], [0, 0, 1], 0.006), 0.0055, lit(RED, 1));
  // Red yoke over the shoulders and two darts down the front.
  b.add(join(0.014, ell([0, 0, 0.03], [0.048, 0.032, 0.05]), ell([0, 0, -0.04], [0.032, 0.026, 0.03]), tube([[0.043, 0, 0.055, 0.018], [0.056, -0.01, 0.125, 0.014], [0.035, 0, 0.2, 0.012]], 0.01)), 0.0052, { ...suit((x, y, z) => max(smooth(0.04, 0.05, z - max(0, 0.022 - abs(x))) * smooth(0.125, 0.11, z), y < 0 ? smooth(0.0065, 0.003, abs(abs(x) - 0.008 - max(0, 0.05 - z) * 0.16)) * smooth(-0.05, -0.03, z) : 0)), rig: 2 });
  b.add(ell([0, -0.004, 0.115], [0.029, 0.033, 0.036]), 0.005, { ...suit((x, y, z) => (y < 0 ? smooth(0.006, 0.003, abs(abs(x) - 0.007 - max(0, z - 0.1) * 0.12)) * smooth(0.118, 0.11, z) : 0)), rig: 2 });
  b.add(mirror(at(ell([0, 0, 0], [0.0125, 0.012, 0.0062]), [0.0135, -0.03, 0.121], [0, -0.5, 0.35])), 0.0036, lit(RED, 2));
  b.add(at(ell([0, 0, 0], [0.004, 0.011, 0.046]), [0.066, 0.012, 0.128], [0.3, 0.35, 0]), 0.004, lit(RED, 2));
  for (const i of [0, 1]) { b.add(tube([[0, 0, 0, 0.022], [0, -0.022, -0.075, 0.017], [0, 0.012, -0.15, 0.012]], 0.012), 0.005, { ...suit((x, y, z) => (y < -0.015 ? smooth(0.006, 0.003, abs(z + 0.078 - abs(x) * 1.4)) : 0)), rig: i + 3 }); b.add(box([0, -0.004, -0.162], [0.013, 0.028, 0.012], 0.007), 0.005, { mat: MAT.hide, color: (_x, _y, z) => mixed(RED, NIGHT, smooth(-0.169, -0.165, z)), rig: i + 3 }); }
  b.add(tube([[0, 0, 0, 0.017], [-0.03, 0.01, -0.055, 0.013], [-0.045, -0.02, -0.11, 0.012]], 0.01), 0.005, { ...suit((_x, _y, z) => smooth(-0.03, -0.018, z)), rig: 5 }); b.add(at(ell([0, 0, 0], [0.004, 0.011, 0.046]), [-0.058, 0.012, -0.05], [-0.25, 0.3, 0]), 0.004, lit(RED, 5));
  b.add(tube([[0, 0, 0, 0.012], [0.01, 0.07, 0.006, 0.01], [-0.012, 0.15, -0.004, 0.005]], 0.012), 0.0055, { mat: MAT.hide, color: RED, rig: 6 });
}
