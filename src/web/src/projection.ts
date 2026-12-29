// Shared by the geo build and the runtime. The flat map is an oval pseudo-cylindrical
// projection measured on the 2015 planisphere: latitude is linear in y and the
// half-width shrinks to ~44% at the poles.

/** Relative half-width (0..1) of the oval at a latitude in degrees. */
export const halfWidth = (lat: number) => 1 - 0.56 * Math.pow(Math.min(1, Math.abs(lat) / 90), 2.2);

/** Flat map half extents in world units (globe radius = 1). */
export const FLAT_W = 2.35;
export const FLAT_H = FLAT_W / 1.77;

/** lon/lat (degrees) to percent coordinates on the oval, 0,0 = top left. */
export function toPercent(lon: number, lat: number): [number, number] {
  return [50 + (lon / 180) * 50 * halfWidth(lat), 50 - (lat / 90) * 50];
}

/** Percent coordinates on the oval to lon/lat (degrees). */
export function fromPercent(px: number, py: number): [number, number] {
  const lat = 90 - (py / 100) * 180;
  return [((px - 50) / 50 / halfWidth(lat)) * 180, lat];
}

export function toSphere(lon: number, lat: number): [number, number, number] {
  const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180, c = Math.cos(b);
  return [c * Math.sin(a), Math.sin(b), c * Math.cos(a)];
}
