import geo from './data/geo.json';

/**
 * Which domain lies next to another when moving up, down, left or right on the screen.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export type Dir = 'up' | 'right' | 'down' | 'left';
export const DIRS: Record<Dir, number> = { up: 0, right: 90, down: 180, left: -90 };
interface Spot { lon: number; lat: number }
const D = Math.PI / 180, turn = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180;
/** The moon hangs over the map, so it takes the place of whatever is under it. */
const SPOTS = new Map<number, Spot>([...Object.entries(geo.domains).map(([n, g]) => [+n, { lon: g.lon, lat: g.lat }] as [number, Spot]), [42, { lon: 47, lat: 50 }]]);

/** Distance and compass bearing between two places, in degrees. */
function course(a: Spot, b: Spot) {
  const l = (b.lon - a.lon) * D, p = a.lat * D, q = b.lat * D, x = Math.cos(q) * Math.sin(l), y = Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(l), z = Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(l);
  return { far: Math.atan2(Math.hypot(x, y), z) / D, bearing: Math.atan2(x, y) / D };
}
/** Nearest domain that way, preferring the ones straight ahead; `roll` is the bearing that points up on the screen. */
export function neighbour(from: number | Spot, dir: Dir, roll = 0): number {
  const at = typeof from === 'number' ? SPOTS.get(from)! : from; let best = Infinity, pick = 0;
  for (const [n, s] of SPOTS) {
    if (n === from) continue; const { far, bearing } = course(at, s), off = Math.abs(turn(bearing - DIRS[dir] - roll)); if (off > 75) continue;
    const cost = far * (1 + (off / 40) ** 2); if (cost < best) { best = cost; pick = n; }
  }
  return pick;
}
/** Domain closest to a place. */
export const nearest = (at: Spot) => [...SPOTS].reduce((a, b) => (course(at, b[1]).far < course(at, a[1]).far ? b : a))[0];
