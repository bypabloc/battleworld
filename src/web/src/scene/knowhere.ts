import { at, box, carve, dark, drum, ell, hoop, join, limb, meet, mirror, mixed, relief, seam, tube, type Block, type Form, type Look, type Paint } from './carving';
import { MAT } from './materials';
import { smooth, type V3 } from './sculpt';

/**
 * Knowhere: the hollow metal skull of a dead giant, with a city growing out of its broken crown and a dock below the chin.
 * Original design. It looks towards -y; the cast stands on the deck, whose top is z = -0.665.
 * Moving parts: 1 and 2 are shuttles built about the origin.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
const { sin, cos, abs, max, hypot, atan2, floor, PI } = Math;
const steel = (color: Look['color'], o: Partial<Look> = {}): Look => ({ mat: MAT.metal, color, ...o }), lit = (color: string, glow = 1, o: Partial<Look> = {}): Look => ({ mat: MAT.plaster, color, glow, ...o });
const range = (n: number) => Array.from({ length: n }, (_, i) => i), chance = (n: number) => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - floor(v); };
const wave = (x: number, y: number, z: number) => sin(x * 1.7 + sin(z * 2.3)) * sin(y * 2.1 + sin(x * 1.3)) * sin(z * 1.9 + sin(y * 1.7));
const GOLD = '#d0a044', BONE = '#c8c0b2', PATINA = '#4f6a70', IRON = '#4a4852';

/** Ragged hole in the crown, over the left eye of the giant; negative inside. */
const breach = (x: number, y: number, z: number) => { const u = x - 0.27, v = y + 0.13, a = atan2(v, u); return hypot(u, v, (z - 0.52) * 0.8) - 0.27 - 0.035 * (abs(((a * 1.6) % 1 + 1) % 1 - 0.5) * 4 - 1) - 0.018 * sin(a * 11 + 1); };
/** Rows of windows; about a third of them are lit, most warm and a few cold. */
const windows = (base: string, seed: number): Paint => (x, y, z) => {
  const u = abs(((x + 9) / 0.026) % 1 - 0.5) < 0.31 && abs(((y + 9) / 0.026) % 1 - 0.5) < 0.31 ? 0 : 1, row = abs(((z + 9) / 0.03) % 1 - 0.5) < 0.27, r = chance(floor((x + 9) / 0.026) * 3.1 + floor((y + 9) / 0.026) * 7.7 + floor((z + 9) / 0.03) * 13.3 + seed);
  return row && !u && r > 0.52 ? [...mixed('#ffb04a', '#7fd4ff', r > 0.9 ? 1 : 0), 0.75] : [...mixed(base, '#1c1a24', row ? 0.45 : 0), 0];
};

export function knowhere(b: Block) {
  // Skull: a thin shell with the face fused to it, so the sockets and the breach open into the city.
  const crown = ell([0, 0.08, 0.18], [0.44, 0.53, 0.45]), hollow = join(0.04, ell([0, 0.08, 0.18], [0.385, 0.475, 0.395]), ell([0, -0.16, -0.02], [0.25, 0.23, 0.16]));
  const face = join(0.06, crown, box([0, -0.24, -0.02], [0.29, 0.19, 0.22], 0.11), box([0, -0.36, -0.17], [0.185, 0.13, 0.09], 0.05), mirror(tube([[0.02, -0.475, 0.13, 0.045], [0.16, -0.475, 0.185, 0.058], [0.32, -0.36, 0.15, 0.05], [0.42, -0.17, 0.05, 0.045]], 0.03)), mirror(tube([[0.09, -0.47, -0.1, 0.045], [0.25, -0.425, -0.095, 0.058], [0.375, -0.25, -0.07, 0.045], [0.43, -0.02, -0.03, 0.05]], 0.03)));
  const sockets = mirror(at(ell([0, 0, 0], [0.118, 0.24, 0.092]), [0.17, -0.44, 0.045], [0, 0.2, 0])), nose = mirror(at(ell([0, 0, 0], [0.028, 0.12, 0.075]), [0.03, -0.51, -0.055], [0, 0.28, 0])), temples = mirror(ell([0.5, -0.17, 0.06], [0.095, 0.15, 0.1]));
  const plates = (x: number, y: number, z: number) => {
    const a = abs(x), top = smooth(0.2, 0.26, z), side = smooth(0.2, 0.28, a) * smooth(-0.3, -0.2, y);
    return max(top * seam(a - 0.2 - y * 0.12, 0.9, 0.007), top * seam(y - 0.06, 0.24, 0.007), side * seam(z - 0.02 - y * 0.2, 0.17, 0.007), seam(a - 0.1, 0.9, 0.006) * smooth(-0.1, -0.13, z) * (y < -0.4 ? 1 : 0));
  };
  const scar = (x: number, y: number, z: number) => abs(x + 0.21 + (z - 0.4) * 0.45 + 0.022 * (abs(((z * 9) % 1 + 1) % 1 - 0.5) * 4 - 1)) + (y > 0.05 || z < 0.24 ? 1 : 0);
  const patina: Paint = (x, y, z) => mixed(BONE, PATINA, 0.18 + 0.5 * smooth(-0.1, 0.7, wave(x * 7, y * 7, z * 6)) + 0.35 * smooth(0.05, -0.25, z) + 0.7 * plates(x, y, z) + 0.8 * (1 - smooth(0.006, 0.024, scar(x, y, z)))).map((v) => v * (1 - 0.55 * smooth(0.03, 0, breach(x, y, z))));
  const shell = carve(0.018, face, sockets, nose, temples, hollow), open: Form = Object.assign((x: number, y: number, z: number) => max(shell(x, y, z), -breach(x, y, z) * 0.8), { lo: shell.lo, hi: shell.hi });
  b.add(relief(open, (x, y, z) => 0.008 * plates(x, y, z) + 0.018 * (1 - smooth(0.003, 0.016, scar(x, y, z))) + 0.003 * wave(x * 19, y * 19, z * 19)), 0.0118, steel(patina));
  // Struts that hold the broken edge, and rings that brace the sockets.
  b.add(join(0, ...range(14).flatMap((i) => { const a = i * 0.45 + 0.2, r = 0.29, x = 0.27 + cos(a) * r, y = -0.13 + sin(a) * r, k = hypot(x / 0.42, (y - 0.08) / 0.51); return k < 0.93 ? [limb([x, y, 0.18 + 0.42 * Math.sqrt(1 - k * k)], [0.2 + cos(a) * 0.12, -0.07 + sin(a) * 0.12, 0.14], 0.009)] : []; })), 0.0085, steel(IRON));
  b.add(mirror(at(hoop([0, 0, 0], 0.1, 0.0135, 1), [0.17, -0.42, 0.045], [0.05, 0.2, 0.42])), 0.0085, steel(dark(GOLD, 0.8)));
  // Furnace light in the sockets, with a hot core each.
  b.add(mirror(carve(0.004, drum([0.17, -0.2, 0.045], [0.17, -0.37, 0.045], 0.132, 0.124), drum([0.17, -0.235, 0.045], [0.17, -0.42, 0.045], 0.106, 0.116))), 0.011, lit('#ff6a12', 0.6, { pulse: 1 })); b.add(mirror(ell([0.17, -0.245, 0.045], [0.034, 0.02, 0.03])), 0.0085, lit('#ffc060', 0.9));

  // Gilded helm: crest, brow band, ear drums with their fins; the left fin is snapped.
  const band = (f: (x: number, y: number, z: number) => number): Form => { const o = ell([0, 0.08, 0.18], [0.468, 0.558, 0.478]); return Object.assign((x: number, y: number, z: number) => max(o(x, y, z), f(x, y, z), -breach(x, y, z) - 0.012), { lo: o.lo, hi: o.hi }); };
  b.add(relief(band((x, y, z) => max(abs(x) - 0.052 - 0.02 * smooth(-0.4, 0.4, y), 0.2 - z - max(0, y) * 0.8)), (x, y, z) => 0.007 * max(seam(abs(x) - 0.03, 0.9, 0.006), seam(atan2(z - 0.18, y - 0.08), PI / 14, 0.012) * (abs(x) < 0.03 ? 1 : 0))), 0.0115, steel((x, y, z) => mixed(GOLD, '#6a4a1c', 0.25 + 0.4 * wave(x * 9, y * 9, z * 9))));
  b.add(relief(band((x, y, z) => max(abs(z - 0.255 - abs(x) * 0.1) - 0.026, y - 0.1)), (x, y) => 0.006 * seam(atan2(x, -y), PI / 18, 0.012)), 0.0115, steel(dark(GOLD, 0.9)));
  b.add(mirror(join(0, drum([0.38, 0.06, 0.06], [0.5, 0.06, 0.06], 0.155, 0.135, 0.012), hoop([0.5, 0.06, 0.06], 0.112, 0.016, 0), ...range(8).map((i) => ell([0.505, 0.06 + cos(i * PI / 4) * 0.07, 0.06 + sin(i * PI / 4) * 0.07], 0.012)))), 0.0098, steel(GOLD)); b.add(mirror(ell([0.5, 0.06, 0.06], [0.022, 0.042, 0.042])), 0.0085, lit('#7fd4ff', 0.9, { pulse: 1 }));
  const fin = (h: number, tip: number) => box([0, 0, h / 2], [0.022, 0.07, h / 2], 0.01, tip);
  b.add(join(0.008, at(fin(0.72, 0.82), [-0.47, 0.09, 0.12], [-0.2, -0.13, 0]), at(fin(0.4, 0.75), [-0.47, 0.2, 0.08], [-0.75, -0.1, 0]), at(carve(0, fin(0.34, 0.3), at(box([0, 0, 0], [0.1, 0.12, 0.06], 0.004), [0, -0.03, 0.36], [0.55, 0, 0])), [0.47, 0.09, 0.12], [-0.2, 0.13, 0]), at(fin(0.4, 0.75), [0.47, 0.2, 0.08], [-0.75, 0.1, 0])), 0.0098, steel((x, y, z) => mixed(GOLD, '#6a4a1c', 0.2 + 0.5 * wave(x * 8, y * 8, z * 8))));

  // Teeth, jaw and the pistons that keep the mouth open for the ships.
  const arch = (i: number, n: number, w: number, y0: number) => { const x = (i - (n - 1) / 2) * w; return [x, y0 + x * x * 1.7] as const; };
  b.add(join(0, ...range(8).map((i) => { const [x, y] = arch(i, 8, 0.043, -0.475); return box([x, y, -0.268 + abs(i - 3.5) * 0.004], [0.019, 0.026, 0.044], 0.01, -0.12); }), ...range(8).filter((i) => i !== 5).map((i) => { const [x, y] = arch(i, 8, 0.041, -0.455); return box([x, y, -0.448], [0.018, 0.024, 0.036], 0.009, 0.12); })), 0.0082, steel('#e4dcc6'));
  const jaw = join(0.03, mirror(tube([[0.4, 0.02, -0.08, 0.055], [0.37, -0.03, -0.3, 0.06], [0.27, -0.24, -0.46, 0.056], [0.13, -0.41, -0.52, 0.06], [0, -0.435, -0.525, 0.062]], 0.04)), box([0, -0.43, -0.55], [0.1, 0.055, 0.06], 0.03));
  b.add(relief(jaw, (x, y, z) => 0.008 * max(seam(abs(x) - 0.085, 0.9, 0.006), seam(z + 0.36, 0.9, 0.007), seam(abs(x) - 0.235, 0.9, 0.007)) + 0.003 * wave(x * 19, y * 19, z * 19)), 0.0115, steel(patina));
  b.add(mirror(join(0, limb([0.31, -0.29, -0.13], [0.3, -0.24, -0.29], 0.021), limb([0.3, -0.24, -0.29], [0.285, -0.2, -0.43], 0.012), hoop([0.31, -0.29, -0.13], 0.024, 0.01, 0), limb([0.37, -0.1, -0.1], [0.35, -0.08, -0.33], 0.014))), 0.0085, steel('#8d949c'));
  // Hangar inside the mouth.
  b.add(box([0, -0.15, -0.36], [0.165, 0.19, 0.012], 0.004), 0.011, steel(IRON)); b.add(box([0, -0.05, -0.3], [0.16, 0.014, 0.085], 0.01), 0.011, { mat: MAT.plaster, color: (x, _y, z) => (abs(((x + 9) / 0.06) % 1 - 0.5) < 0.36 && abs(z + 0.3) < 0.065 ? [0.5, 0.82, 1, 0.8] : [0.1, 0.1, 0.13, 0]) });

  // City: a floor inside the skull and towers that climb out of the breach.
  b.add(drum([0, 0.06, -0.1], [0, 0.06, -0.075], 0.35, 0.36), 0.0125, steel(IRON));
  const towers = range(30).map((i) => { const a = i * 2.4, r = 0.045 * Math.sqrt(i) * 1.02, x = 0.2 + cos(a) * r, y = -0.07 + sin(a) * r, inside = hypot(x / 0.36, (y - 0.08) / 0.44); return { x, y, w: 0.024 + chance(i) * 0.02, top: inside > 0.86 ? 0 : 0.36 + (1 - r / 0.26) * 0.34 + chance(i + 40) * 0.17, i }; }).filter((t) => t.top > 0);
  for (const k of [0, 1, 2]) {
    const own = towers.filter((t) => t.i % 3 === k); b.add(join(0, ...own.flatMap(({ x, y, w, top }, j) => { const h = top + 0.08, q = top - h * 0.24; return [box([x, y, (q - 0.08) / 2], [w, w, (q + 0.08) / 2], 0.003), box([x, y, (q + top) / 2], [w * 0.66, w * 0.66, (top - q) / 2 + 0.004], 0.003, j % 2 ? 0.55 : 0)]; })), 0.0082, steel(windows(['#5a5668', '#6b5a58', '#48566a'][k], k * 19)));
    b.add(join(0, ...own.map(({ x, y, w, top }) => box([x, y, top - (top + 0.08) * 0.24], [w * 1.16, w * 1.16, 0.006], 0.002)), ...own.filter((_t, j) => j % 2).map(({ x, y, top }) => limb([x, y, top - 0.01], [x, y, top + 0.09], 0.005, 0.003))), 0.006, steel(k ? '#8d8794' : GOLD));
  }
  b.add(join(0, ...towers.filter((t) => t.i % 6 === 1).map(({ x, y, top }) => ell([x, y, top + 0.092], 0.009))), 0.0055, lit('#ff4a30', 1, { pulse: 1 }));
  // Shanty towns clinging to the nape and around the ears.
  const huts = range(44).map((i) => { const s = i % 2 ? 1 : -1, a = 0.35 + chance(i) * 1.25, z = -0.2 + chance(i + 60) * 0.36, R = Math.sqrt(max(0.05, 1 - ((z - 0.18) / 0.45) ** 2)); return { x: s * cos(a) * 0.44 * R, y: 0.08 + sin(a) * 0.53 * R, z, w: 0.026 + chance(i + 9) * 0.024, h: 0.03 + chance(i + 21) * 0.06, a: s > 0 ? a : PI - a }; });
  b.add(join(0, ...huts.map((q) => at(box([0, 0, 0], [q.w, q.w * 0.9, q.h], 0.004), [q.x, q.y, q.z], [0, 0, q.a]))), 0.0085, steel(windows('#6a5f62', 5))); b.add(join(0, ...huts.filter((_q, i) => i % 3 === 0).flatMap((q) => [limb([q.x, q.y, q.z + q.h], [q.x * 1.02, q.y * 1.02, q.z + q.h + 0.09], 0.0055), drum([q.x, q.y, q.z + q.h - 0.002], [q.x, q.y, q.z + q.h + 0.022], q.w * 0.6)])), 0.0068, steel('#8a5a3c'));

  // Severed neck: spine, torn collar and hanging conduits with live ends.
  const drop = (i: number) => 0.62 + 0.36 * chance(i + 3), cable = (i: number) => { const a = i * 2.4 + 0.4, r = 0.07 + 0.17 * chance(i + 30), c = cos(a), s = sin(a), L = drop(i), k = 1.1 + 0.6 * chance(i + 80); return [[c * r, 0.16 + s * r, -0.16], [c * r * 1.1, 0.16 + s * r * 1.1, -0.4], [c * r * k, 0.16 + s * r * k, -0.4 - L * 0.4], [c * r * k * 0.85 + 0.05 * sin(i * 3), 0.16 + s * r * k, -0.4 - L * 0.72]]; };
  b.add(relief(join(0.012, ...range(8).map((i) => drum([0, 0.17 + i * 0.006, -0.24 - i * 0.082], [0, 0.17 + i * 0.006, -0.3 - i * 0.082], 0.092 - i * 0.004, 0.082 - i * 0.004, 0.014)), limb([0, 0.16, -0.15], [0, 0.22, -0.9], 0.052, 0.036), ...range(7).map((i) => limb([0, 0.24, -0.28 - i * 0.082], [0, 0.34 - i * 0.008, -0.31 - i * 0.082], 0.03, 0.01))), (x, y, z) => 0.003 * wave(x * 22, y * 22, z * 22)), 0.0105, steel((x, y, z) => mixed('#a79f94', PATINA, 0.3 + 0.5 * wave(x * 9, y * 9, z * 9))));
  for (const k of [0, 1]) b.add(relief(join(0.004, ...range(18).filter((i) => i % 2 === k).map((i) => { const w = 0.017 + 0.014 * chance(i + 12); return tube(cable(i).map((p, j) => [...p, w * (1 - j * 0.1)]), 0.012); })), (_x, _y, z) => (k ? 0.004 * sin(z * 260) : 0.005 * seam(z, 0.11, 0.008))), 0.0095, k ? { mat: MAT.hide, color: '#3a3440' } : steel((x, y, z) => mixed('#8a4a34', '#4a4654', smooth(-0.3, 0.5, wave(x * 12, y * 12, z * 3)))));
  b.add(join(0, ...range(18).filter((i) => i % 3 === 0).map((i) => { const p = cable(i)[3]; return ell([p[0], p[1], p[2] - 0.012], [0.02, 0.02, 0.026]); })), 0.0078, lit('#8adcff', 1, { pulse: 1 }));
  b.add(relief(meet(0.004, carve(0.004, drum([0, 0.13, -0.14], [0, 0.14, -0.31], 0.33, 0.285, 0.01), drum([0, 0.13, -0.1], [0, 0.14, -0.4], 0.29, 0.25)), (x, y, z) => -z - 0.285 - 0.03 * sin(atan2(y - 0.13, x) * 7) - 0.014 * sin(atan2(y - 0.13, x) * 17)), (x, y) => 0.007 * seam(atan2(y - 0.13, x), PI / 9, 0.02)), 0.0105, steel((x, y, z) => mixed(GOLD, '#4c3a2a', 0.35 + 0.5 * smooth(-0.22, -0.31, z) + 0.3 * wave(x * 9, y * 9, z * 9))));

  // Dock: oval deck, gilded rim, guide lights and the bridge into the mouth.
  const oval = (x: number, y: number) => (hypot(x / 0.525, (y + 0.81) / 0.425) - 1) * 0.425, slab = (z0: number, z1: number, grow: number): Form => Object.assign((x: number, y: number, z: number) => max(oval(x, y) - grow, z - z1, z0 - z) * 0.9, { lo: [-0.56 - grow, -1.27 - grow, z0 - 0.01] as V3, hi: [0.56 + grow, -0.36 + grow, z1 + 0.01] as V3 });
  b.add(relief(slab(-0.7, -0.665, 0), (x, y, z) => (z > -0.68 ? 0.003 * max(seam(x, 0.13, 0.004), seam(y, 0.13, 0.004)) : 0)), 0.0105, steel((x, y, z) => {
    if (z < -0.675) return mixed(IRON, '#26242c', 0.3); const r = hypot(x, y + 0.81), a = atan2(y + 0.81, x), ring = abs(r - 0.3) < 0.011 || (abs(r - 0.335) < 0.008 && ((a / PI) * 12 + 24) % 1 < 0.5), lane = abs(x) < 0.09 && y > -0.52 && ((y * 14 + abs(x) * 9 + 20) % 1) < 0.35;
    return ring || lane ? mixed('#e8b43c', '#8a6a34', 0.4 * abs(wave(x * 20, y * 20, 1))) : mixed('#77727e', '#4a4650', 0.35 + 0.4 * wave(x * 9, y * 9, 2) + 0.5 * max(seam(x, 0.13, 0.004), seam(y, 0.13, 0.004)));
  }));
  b.add(carve(0, slab(-0.715, -0.65, 0.022), slab(-0.69, -0.6, -0.004)), 0.0088, steel(GOLD)); b.add(relief(slab(-0.77, -0.71, -0.09), (x, y) => 0.01 * seam(atan2(y + 0.81, x), PI / 12, 0.02)), 0.0115, steel(dark(IRON, 0.8)));
  const rim = range(22).map((i) => { const a = (i / 22) * 2 * PI + 0.14; return [cos(a) * 0.535, -0.81 + sin(a) * 0.435] as const; }).filter(([x, y]) => y < -0.45 || abs(x) > 0.16); b.add(join(0, ...rim.map(([x, y]) => ell([x, y, -0.645], [0.012, 0.012, 0.01]))), 0.0062, lit('#ffc45a', 1, { pulse: 1 }));
  b.add(join(0.006, box([0, -0.42, -0.655], [0.085, 0.09, 0.014], 0.005), mirror(limb([0.1, -0.46, -0.72], [0.12, -0.36, -0.54], 0.02)), mirror(limb([0.3, -0.62, -0.74], [0.26, -0.25, -0.48], 0.017)), limb([0, -0.75, -0.77], [0, -0.3, -0.56], 0.026), drum([0, -0.81, -0.84], [0, -0.81, -0.76], 0.05, 0.16)), 0.0098, steel('#5f5a68')); b.add(ell([0, -0.81, -0.85], [0.035, 0.035, 0.03]), 0.0085, lit('#7fd4ff', 1, { pulse: 1 }));
  // Cargo and lamp posts at the edges, clear of the cast.
  b.add(join(0, ...([[-0.4, -0.62, 0.03], [-0.345, -0.6, 0.022], [-0.4, -0.62, 0.082], [0.41, -0.64, 0.034], [0.36, -0.59, 0.024]] as const).map(([x, y, z], i) => box([x, y, -0.665 + z], [0.026, 0.024, i === 2 ? 0.022 : z], 0.004))), 0.0068, steel((x) => (x < -0.37 ? mixed('#b8562c', '#4a2a1c', 0.2) : mixed('#4a7a6a', '#1c3a34', 0.2)))); b.add(mirror(join(0, limb([0.27, -0.485, -0.665], [0.27, -0.485, -0.5], 0.0075), limb([0.27, -0.485, -0.5], [0.24, -0.53, -0.485], 0.006))), 0.006, steel('#8d8794')); b.add(mirror(ell([0.238, -0.534, -0.493], [0.013, 0.013, 0.01])), 0.0058, lit('#ffe0a0', 1));

  // Shuttles, nose towards -y.
  [['#c8553a', '#ffb04a'], ['#d8d4c4', '#7fd4ff']].forEach(([hull, flame], i) => {
    const rig = i + 1; b.add(join(0.008, ell([0, 0, 0], [0.026, 0.075, 0.02]), mirror(at(box([0.04, 0.025, 0], [0.035, 0.022, 0.0055], 0.004), [0, 0, 0], [0, 0.2, -0.3])), mirror(drum([0.026, 0.02, 0.004], [0.026, 0.07, 0.004], 0.0125))), 0.0056, steel(hull, { rig }));
    b.add(ell([0, -0.035, 0.012], [0.013, 0.026, 0.012]), 0.0046, { mat: MAT.crystal, color: '#1c3a56', rig }); b.add(mirror(limb([0.026, 0.07, 0.004], [0.026, 0.115, 0.004], 0.0095, 0.002)), 0.0046, lit(flame, 1, { rig, pulse: 1 }));
  });
}
