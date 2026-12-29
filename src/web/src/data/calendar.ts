// Monthly openings: one batch on the first day of each month until Secret Wars.
export interface Batch { ym: string; title: string; safeTitle?: string; ids: number[] }

export const PREMIERE = new Date(2027, 11, 17);

export const BATCHES: Batch[] = [
  { ym: '2026-12', title: 'Lo que asoma en Doomsday', safeTitle: 'Las primeras piezas', ids: [19, 15, 1, 5] },
  { ym: '2027-01', title: 'Guerras que no terminaron', ids: [22, 29, 30] },
  { ym: '2027-02', title: 'Polvo y tiranos', ids: [31, 2, 6] },
  { ym: '2027-03', title: 'Hilos de araña', ids: [7, 8, 16] },
  { ym: '2027-04', title: 'El gen equis', ids: [3, 32, 33] },
  { ym: '2027-05', title: 'Espadas y hechizos', ids: [9, 10, 11] },
  { ym: '2027-06', title: 'Ciudades con dueño', ids: [20, 21, 12, 26] },
  { ym: '2027-07', title: 'Cielo abierto', ids: [28, 27, 35] },
  { ym: '2027-08', title: 'Monstruos de verano', ids: [25, 24, 13] },
  { ym: '2027-09', title: 'Los raros del barrio', ids: [17, 23, 34] },
  { ym: '2027-10', title: 'Dioses y demonios', ids: [37, 36, 4] },
  { ym: '2027-11', title: 'Al otro lado del muro', ids: [41, 38, 39, 40] },
  { ym: '2027-12', title: 'Los secretos de Doom', ids: [14, 18, 42] },
];

export const opensOn = (b: Batch) => { const [y, m] = b.ym.split('-').map(Number); return new Date(y, m - 1, 1); };
export const batchOf = new Map(BATCHES.flatMap((b) => b.ids.map((n) => [n, b] as const)));
export const isDue = (n: number, now: Date) => opensOn(batchOf.get(n)!) <= now;

const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthName = (b: Batch) => months[+b.ym.slice(5) - 1];
export const yearOf = (b: Batch) => b.ym.slice(0, 4);
export const daysLeft = (now: Date) =>
  Math.max(0, Math.round((PREMIERE.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5));
