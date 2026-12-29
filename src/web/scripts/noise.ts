// Seeded 3D value-gradient noise used only at build time.
const P = new Uint8Array(512);
{
  let s = 20271217;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h: number, x: number, y: number, z: number) => {
  h &= 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
};

/** Perlin noise, roughly in [-1, 1]. */
export function noise(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  x -= X; y -= Y; z -= Z;
  const u = fade(x), v = fade(y), w = fade(z);
  const a = X & 255, b = Y & 255, c = Z & 255;
  const A = P[a] + b, AA = P[A & 255] + c, AB = P[(A + 1) & 255] + c;
  const B = P[(a + 1) & 255] + b, BA = P[B & 255] + c, BB = P[(B + 1) & 255] + c;
  const l = (t: number, p: number, q: number) => p + t * (q - p);
  return l(w,
    l(v, l(u, grad(P[AA & 511], x, y, z), grad(P[BA & 511], x - 1, y, z)),
         l(u, grad(P[AB & 511], x, y - 1, z), grad(P[BB & 511], x - 1, y - 1, z))),
    l(v, l(u, grad(P[(AA + 1) & 511], x, y, z - 1), grad(P[(BA + 1) & 511], x - 1, y, z - 1)),
         l(u, grad(P[(AB + 1) & 511], x, y - 1, z - 1), grad(P[(BB + 1) & 511], x - 1, y - 1, z - 1))));
}

export function fbm(x: number, y: number, z: number, oct: number, gain = 0.5): number {
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise(x, y, z); n += a;
    a *= gain; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; z = z * 2.03 + 4.3;
  }
  return s / n;
}

/** Ridged multifractal in [0, 1]; sharp crests. */
export function ridged(x: number, y: number, z: number, oct: number): number {
  let s = 0, a = 1, n = 0, prev = 1;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(noise(x, y, z) * 1.6);
    const v = Math.max(0, r) ** 2;
    s += a * v * prev; n += a; prev = v;
    a *= 0.5; x = x * 2.1 + 5.2; y = y * 2.1 + 1.3; z = z * 2.1 - 7.7;
  }
  return s / n;
}
