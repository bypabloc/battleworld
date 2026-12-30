import geo from './geo.json';

/** Numbers of the domains that touch a domain on the map. Built by scripts/build-geo.ts. */
export const neighborsOf = (n: number): number[] => (geo.domains as Record<string, { neighbors: number[] }>)[n]?.neighbors ?? [];
