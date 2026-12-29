// Bakes the planet: domain ids, border distances and relief.
//   public/geo/terrain.bin gzip of [ids u8][border distance u8][signed coast u8][height u8] at FW x FH; all but the ids filtered (src/predict.ts)
//   public/geo/relief.webp grayscale relief at 4096 x 2048
//   src/data/geo.json      centroid, extent and neighbours per domain
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { fbm, ridged, noise } from './noise.ts';
import { LAND, ALLOW, WATER, SEEDS, TERRAIN, WALL_HALF, wallLat } from './layout.ts';
import { fromPercent, toPercent, toSphere } from '../src/projection.ts';
import { filter } from '../src/predict.ts';

const FW = 1280, FH = 640, SS = 2, W = FW * SS, H = FH * SS;
const DMAX = 0.12; // radians encoded in the 8-bit distance channel
const lonOf = (x: number, w: number) => ((x + 0.5) / w) * 360 - 180;
const latOf = (y: number, h: number) => 90 - ((y + 0.5) / h) * 180;

const inside = (poly: [number, number][], x: number, y: number) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const seeds = SEEDS.flatMap((s) => s.pts.map(([x, y]) => {
  const [lon, lat] = fromPercent(x, y);
  return { id: s.id, v: toSphere(Math.max(-179.9, Math.min(179.9, lon)), Math.max(-89, Math.min(89, lat))) };
}));

console.time('ids');
const id = new Uint8Array(W * H);
const dirs = new Float32Array(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x;
  const v = toSphere(lonOf(x, W), latOf(y, H));
  dirs.set(v, i * 3);
  // Warp: broad bends plus a brittle, chipped edge.
  const n = (o: number) => 0.030 * fbm(v[0] * 5 + o, v[1] * 5, v[2] * 5, 3) + 0.011 * fbm(v[0] * 24 + o, v[1] * 24, v[2] * 24, 3, 0.6);
  let a = v[0] + n(0), b = v[1] + n(31), c = v[2] + n(67);
  const L = Math.hypot(a, b, c); a /= L; b /= L; c /= L;
  const lat = (Math.asin(b) * 180) / Math.PI, lon = (Math.atan2(a, c) * 180) / Math.PI;
  const trueLon = lonOf(x, W);
  if (Math.abs(latOf(y, H) - wallLat(trueLon)) < WALL_HALF) { id[i] = 41; continue; }
  const [px, py] = toPercent(lon, lat);
  const land = LAND.findIndex((p) => inside(p, px, py));
  if (land < 0 || WATER.some((p) => inside(p, px, py))) continue;
  const allow = ALLOW[land];
  const south = latOf(y, H) < wallLat(trueLon);
  let best = -9, k = 0;
  for (const s of seeds) {
    if (s.id >= 38 !== south) continue; // nothing crosses the Shield
    if (s.id === 35 && (px > 77.2 || py < 73)) continue; // Arcadia stays an island
    if (allow ? !allow.includes(s.id) : s.id === 7) continue;
    const d = s.v[0] * a + s.v[1] * b + s.v[2] * c;
    if (d > best) { best = d; k = s.id; }
  }
  id[i] = k;
}
console.timeEnd('ids');

// Keep only fragments large enough to read as a shard; small ones dissolve into sea.
{
  const seen = new Uint8Array(W * H), stack: number[] = [];
  for (let s = 0; s < W * H; s++) {
    if (seen[s]) continue;
    const k = id[s], comp: number[] = []; let area = 0;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!; comp.push(i);
      const y = (i / W) | 0, x = i % W; area += Math.cos((latOf(y, H) * Math.PI) / 180);
      for (const j of [y * W + ((x + 1) % W), y * W + ((x + W - 1) % W), y > 0 ? i - W : -1, y < H - 1 ? i + W : -1])
        if (j >= 0 && !seen[j] && id[j] === k) { seen[j] = 1; stack.push(j); }
    }
    if (area < 260) {
      const y = (comp[0] / W) | 0, x = comp[0] % W;
      const to = k === 0 ? id[y * W + ((x + W - 1) % W)] || id[Math.max(0, y - 1) * W + x] : 0;
      for (const i of comp) id[i] = to;
    }
  }
}

console.time('distance');
/** Nearest-source propagation with longitudinal wrap; returns chord distance. */
function distanceTo(isSource: (i: number) => boolean): Float32Array {
  const src = new Int32Array(W * H).fill(-1), d = new Float32Array(W * H).fill(9);
  for (let i = 0; i < W * H; i++) if (isSource(i)) { src[i] = i; d[i] = 0; }
  const relax = (i: number, j: number) => {
    const s = src[j]; if (s < 0) return;
    const e = Math.hypot(dirs[i*3]-dirs[s*3], dirs[i*3+1]-dirs[s*3+1], dirs[i*3+2]-dirs[s*3+2]);
    if (e < d[i]) { d[i] = e; src[i] = s; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) { const i = y*W+x; if (y) { relax(i, i-W); relax(i, (y-1)*W+((x+1)%W)); relax(i, (y-1)*W+((x+W-1)%W)); } relax(i, y*W+((x+W-1)%W)); }
      for (let x = W - 1; x >= 0; x--) relax(y*W+x, y*W+((x+1)%W));
    }
    for (let y = H - 1; y >= 0; y--) {
      for (let x = 0; x < W; x++) { const i = y*W+x; if (y<H-1) { relax(i, i+W); relax(i, (y+1)*W+((x+1)%W)); relax(i, (y+1)*W+((x+W-1)%W)); } relax(i, y*W+((x+W-1)%W)); }
      for (let x = W - 1; x >= 0; x--) relax(y*W+x, y*W+((x+1)%W));
    }
  }
  return d;
}
const edge = (t: (a: number, b: number) => boolean) => (i: number) => {
  const y = (i / W) | 0, x = i % W, k = id[i];
  return t(k, id[y*W+((x+1)%W)]) || t(k, id[y*W+((x+W-1)%W)]) || (y > 0 && t(k, id[i-W])) || (y < H-1 && t(k, id[i+W]));
};
const dBorder = distanceTo(edge((a, b) => a !== b));
const dCoast = distanceTo(edge((a, b) => (a === 0) !== (b === 0)));
console.timeEnd('distance');

function measure() {
const nb = new Map<number, Map<number, number>>();
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y*W+x, k = id[i]; if (!k) continue;
  const m = (meta[k] ??= { lon: 0, lat: 0, inner: -1, radius: 0, area: 0, neighbors: [] });
  const lat = latOf(y, H); m.area += Math.cos(lat * Math.PI / 180);
  // Prefer anchors away from the poles and the antimeridian, where labels read badly.
  const lon = lonOf(x, W), score = dBorder[i] * (Math.abs(lat) > 78 ? 0.3 : 1) * (Math.abs(lon) > 165 ? 0.6 : 1);
  if (score > m.inner) { m.inner = score; m.lon = +lon.toFixed(2); m.lat = +lat.toFixed(2); }
  for (const j of [y*W+((x+1)%W), y<H-1 ? i+W : i]) {
    const o = id[j]; if (!o || o === k) continue;
    for (const [a, b] of [[k,o],[o,k]]) { const t = nb.get(a) ?? nb.set(a, new Map()).get(a)!; t.set(b, (t.get(b) ?? 0) + 1); }
  }
}
for (const [k, m] of Object.entries(meta)) {
  m.neighbors = [...(nb.get(+k) ?? [])].filter(([, c]) => c > 6).map(([o]) => o).sort((a, b) => a - b);
  m.inner = +m.inner.toFixed(4); m.radius = +Math.sqrt((m.area * (2*Math.PI/W) * (Math.PI/H)) / Math.PI).toFixed(4); m.area = Math.round(m.area);
}
  for (const [k, m] of Object.entries(meta)) {
    const v = toSphere(m.lon, m.lat), s = Math.min(0.12, Math.max(0.038, m.inner * 0.47));
    pads[+k] = [...v, relief(+k, ...v, m.inner), s * (+k === 19 ? 1.9 : 1.05)];
  }
}

const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x-a)/(b-a))); return t*t*(3-2*t); };
/** Relief 0..1 at a direction; 0.25 is the flat rim every shard shares. */
function relief(k: number, x: number, y: number, z: number, d: number): number {
  if (k === 41) return 0.6;
  if (k === 0) return 0.5 + 0.5 * fbm(x * 9, y * 9, z * 9, 4);
  const [amp, f, r, terr] = TERRAIN[k];
  const o = k * 3.17;
  let h = (1 - r) * (0.5 + 0.62 * fbm(x*f+o, y*f, z*f, 5)) + r * ridged(x*f+o, y*f, z*f, 5) * 1.25;
  if (terr) { const q = h * terr, b = Math.floor(q); h = (b + sm(0.55, 0.95, q - b)) / terr; }
  h = h * amp + 0.05 * (0.5 + 0.5 * noise(x*70, y*70, z*70));
  h = Math.max(0, Math.min(1, 0.25 + 0.72 * h * sm(0.006, 0.06, d)));
  const p = pads[k];
  if (p && k !== 41) h = p[3] + (h - p[3]) * sm(p[4], p[4] * 1.7, Math.hypot(x - p[0], y - p[1], z - p[2]));
  return h;
}

// Per-domain metadata. The anchor is the most interior point (pole of inaccessibility).
type Meta = { lon: number; lat: number; inner: number; radius: number; area: number; neighbors: number[] };
const meta: Record<number, Meta> = {};
/** Level ground under each monument: [x, y, z, height, flat radius]. */
const pads: Record<number, [number, number, number, number, number]> = {};
measure();

console.time('field');
const out = Buffer.alloc(FW * FH * 4), N = FW * FH;
const enc = (d: number) => Math.round((Math.min(d, DMAX) / DMAX) * 255);
for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
  const i = y * FW + x, h0 = (y*SS)*W + x*SS;
  const four = [h0, h0+1, h0+W, h0+W+1];
  const k = id[h0]; out[i] = k;
  const mean = (a: Float32Array) => four.reduce((s, j) => s + a[j], 0) / 4;
  const db = mean(dBorder), dc = mean(dCoast);
  out[N + i] = enc(db);
  out[2*N + i] = Math.round(127.5 + (k ? 1 : -1) * (Math.min(dc, DMAX) / DMAX) * 127);
  out[3*N + i] = Math.round(relief(k, dirs[h0*3], dirs[h0*3+1], dirs[h0*3+2], db) * 255);
}
mkdirSync('public/geo', { recursive: true });
for (let c = 1; c < 4; c++) out.set(filter(out.subarray(c * N, (c + 1) * N), FW), c * N);
writeFileSync('public/geo/terrain.bin', gzipSync(out, { level: 9 }));
console.timeEnd('field');

console.time('relief');
const RW = 4096, RH = 2048, img = Buffer.alloc(RW * RH);
for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
  const v = toSphere(lonOf(x, RW), latOf(y, RH));
  const hx = Math.min(W-1, Math.floor(((x+.5)/RW)*W)), hy = Math.min(H-1, Math.floor(((y+.5)/RH)*H)), j = hy*W+hx;
  img[y*RW+x] = Math.round(relief(id[j], v[0], v[1], v[2], dBorder[j]) * 255);
}
await sharp(img, { raw: { width: RW, height: RH, channels: 1 } }).webp({ quality: 88, effort: 5 }).toFile('public/geo/relief.webp');
console.timeEnd('relief');

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/geo.json', JSON.stringify({ fw: FW, fh: FH, dmax: DMAX, domains: meta }));
const missing = Array.from({ length: 41 }, (_, i) => i + 1).filter((k) => !meta[k]);
console.log('domains', Object.keys(meta).length, 'missing', missing);

// Debug planisphere, for eyeballing the layout against the reference.
if (process.argv[2]) {
  const DW = 1770, DH = 1000, b = Buffer.alloc(DW*DH*3);
  for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) {
    const [lon, lat] = fromPercent((x/DW)*100, (y/DH)*100); if (Math.abs(lon) >= 180) continue;
    const j = Math.min(H-1, Math.floor((90-lat)/180*H))*W + Math.min(W-1, Math.floor((lon+180)/360*W));
    const k = id[j], e = dBorder[j] < 0.006, o = (y*DW+x)*3;
    const c = e ? [230,180,60] : k ? [90+(k*67)%150, 80+(k*113)%150, 80+(k*41)%150] : [30,60,80];
    b[o]=c[0]; b[o+1]=c[1]; b[o+2]=c[2];
  }
  const t = Object.entries(meta).map(([k, m]) => { const [px, py] = toPercent(m.lon, m.lat); return `<text x="${px/100*DW}" y="${py/100*DH+8}" font-size="26" font-family="Arial" font-weight="700" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="4" paint-order="stroke">${k}</text>`; }).join('');
  await sharp(b, { raw: { width: DW, height: DH, channels: 3 } }).composite([{ input: Buffer.from(`<svg width="${DW}" height="${DH}">${t}</svg>`) }]).png().toFile(process.argv[2]);
}
