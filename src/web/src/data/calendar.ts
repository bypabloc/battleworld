// Monthly openings: one batch on the first day of each month until Secret Wars.
// Titles: calendar.batches in locales/<language>/ui.json; those ending in -safe replace the ones that name the film.
export interface Batch { ym: string; spoiler?: boolean; ids: number[] }

export const PREMIERE = new Date(2027, 11, 17);

export const BATCHES: Batch[] = [
  { ym: '2026-12', spoiler: true, ids: [19, 15, 1, 5] },
  { ym: '2027-01', ids: [22, 29, 30] },
  { ym: '2027-02', ids: [31, 2, 6] },
  { ym: '2027-03', ids: [7, 8, 16] },
  { ym: '2027-04', ids: [3, 32, 33] },
  { ym: '2027-05', ids: [9, 10, 11] },
  { ym: '2027-06', ids: [20, 21, 12, 26] },
  { ym: '2027-07', ids: [28, 27, 35] },
  { ym: '2027-08', ids: [25, 24, 13] },
  { ym: '2027-09', ids: [17, 23, 34] },
  { ym: '2027-10', ids: [37, 36, 4] },
  { ym: '2027-11', ids: [41, 38, 39, 40] },
  { ym: '2027-12', ids: [14, 18, 42] },
];

export const opensOn = (b: Batch) => { const [y, m] = b.ym.split('-').map(Number); return new Date(y, m - 1, 1); };
export const batchOf = new Map(BATCHES.flatMap((b) => b.ids.map((n) => [n, b] as const)));
export const isDue = (n: number, now: Date) => opensOn(batchOf.get(n)!) <= now;
/** The day the site acts on: today, or the ?fecha=YYYY-MM-DD of the address. The map, the zone pages and the build all read it this way. */
export const dateFrom = (asked: string | null) => (asked && !Number.isNaN(Date.parse(asked)) ? new Date(`${asked}T12:00:00`) : new Date());

export const yearOf = (b: Batch) => b.ym.slice(0, 4);
export const daysLeft = (now: Date) =>
  Math.max(0, Math.round((PREMIERE.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5));
