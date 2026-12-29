/**
 * Lossless filter for smooth byte maps: every cell keeps only its difference from what its neighbours suggest
 * (left + up - corner), which gzip packs much tighter. Undone in place.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export function filter(a: Uint8Array, w: number): Uint8Array {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) { const x = i % w, up = i >= w; out[i] = a[i] - (x ? a[i - 1] : 0) - (up ? a[i - w] : 0) + (x && up ? a[i - w - 1] : 0); }
  return out;
}
export function unfilter(a: Uint8Array, w: number): void {
  for (let i = 1; i < w; i++) a[i] += a[i - 1];
  for (let r = w; r < a.length; r += w) { a[r] += a[r - w]; for (let i = r + 1; i < r + w; i++) a[i] += a[i - 1] + a[i - w] - a[i - w - 1]; }
}
