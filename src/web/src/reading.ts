import { byN, type Domain } from './data/domains';
import { detailOf, esc, link } from './sheet';

/**
 * What to read for each zone, written for someone who has never opened a comic, with the source of every entry.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export interface Comic { title: string; issues?: string; kind?: string; writer?: string; artist?: string; date?: string; why?: string; collected?: string | null; url?: string; status?: string }
export interface Reading { start: string; checked?: string; comics: Comic[] }
/** Last commit that touched the research of each zone; filled in by vite.config.ts. */
declare const __COMMITS__: Record<string, { id: string; date: string }>;
const REPO = 'https://github.com/bypabloc/battleworld';
const STATUS: Record<string, string> = { verificado: 'fuente oficial', tercero: 'según terceros' };

const cite = (k: Comic) => (k.url ? `<p class="src">Fuente: ${link(k.url, new URL(k.url).hostname.replace(/^www\./, ''))} (${STATUS[k.status ?? ''] ?? 'por confirmar'})</p>` : '');
const about = (k: Comic) => esc([k.issues, k.date?.slice(0, 4), k.writer && `guion de ${k.writer}`, k.artist && `dibujo de ${k.artist}`].filter(Boolean).join(', '));
const entry = (k: Comic) => `<cite>${esc(k.title)}</cite><p class="by">${about(k)}</p>${k.why ? `<p>${esc(k.why)}</p>` : ''}${k.collected ? `<p class="by">En un solo tomo: ${esc(k.collected)}</p>` : ''}${cite(k)}`;
/** Where the text came from: the day it was checked and the public commit that holds it. */
const provenance = (slug: string, checked?: string) => {
  const c = __COMMITS__[slug], parts = [checked && `consultado el ${esc(checked)}`, c && `commit ${link(`${REPO}/commit/${c.id}`, c.id.slice(0, 7))} del ${esc(c.date)}`].filter(Boolean);
  return parts.length ? `<p class="src">Datos: ${parts.join(', ')}.</p>` : '';
};
const startOf = (r: Reading) => r.comics.find((k) => k.title === r.start) ?? r.comics[0];

export function readingSection(d: Domain, r: Reading | undefined) {
  if (!r?.comics.length) return '';
  const first = startOf(r), rest = r.comics.filter((k) => k !== first);
  const group = (list: Comic[], title: string) => (list.length ? `<h4>${title}</h4><ul class="comics" role="list">${list.map((k) => `<li>${entry(k)}</li>`).join('')}</ul>` : '');
  return `<section class="reading"><h3>Qué leer de esta zona</h3><div class="first"><p class="tag">Empieza por aquí</p>${entry(first)}</div>
    ${rest.length ? `<details><summary>Más cómics de ${esc(d.name)} (${rest.length})</summary>${group(rest.filter((k) => k.kind === 'secret-wars-2015'), 'En Battleworld, 2015')}${group(rest.filter((k) => k.kind === 'original'), 'La historia que la inspiró')}${group(rest.filter((k) => k.kind === 'after'), 'Qué pasó después')}</details>` : ''}${provenance(d.slug, r.checked)}</section>`;
}

/** The main story in reading order. The first two steps happen before Battleworld exists, so they have no zone. */
const BEFORE: Comic[] = [
  { title: 'New Avengers', issues: '#1-3', date: '2013', writer: 'Jonathan Hickman', artist: 'Steve Epting', why: 'Black Panther descubre que los universos chocan entre sí, y los héroes más listos se reúnen en secreto para impedirlo.', url: 'http://comicbookreadingorders.com/guides/avengers-doomsday-reading-order', status: 'tercero' },
  { title: 'Time Runs Out', issues: 'Avengers #35-44 y New Avengers #24-33, alternados', date: '2014', writer: 'Jonathan Hickman', artist: 'Stefano Caselli, Kev Walker y otros', why: 'Los últimos días antes de que todo se acabe. Salta ocho meses hacia adelante, así que puedes entrar por aquí.', collected: 'Avengers: Time Runs Out', url: 'https://redreactions.com/articles/secret-wars-2015-reading-order', status: 'tercero' },
];
const RANKINGS = [['Comic Book Herald', 'https://www.comicbookherald.com/what-are-the-best-secret-wars-tie-ins-every-series-ranked'], ['CBR', 'https://www.cbr.com/best-secret-wars-comics'], ['Gabbing Geek', 'https://www.gabbinggeek.com/2016/03/08/the-secret-wars-power-rankings-final-standings']] as const;
/** Reader favourites: zone, comic, who it suits and its place in each ranking (0 when it is not listed). */
const FAVORITES: [slug: string, title: string, label: string, places: [number, number, number]][] = [
  ['doomgard', 'Thors', 'Si te gustan los policiales', [5, 2, 2]],
  ['the-warzone', 'Civil War (2015)', 'Si viste Capitán América: Civil War', [3, 7, 10]],
  ['weirdworld', 'Weirdworld', 'Si buscas fantasía y un dibujo distinto', [2, 0, 14]],
  ['the-wastelands', 'Old Man Logan (2015)', 'Si te gusta Wolverine y quieres recorrer el mapa', [15, 1, 17]],
  ['greenland', 'Planet Hulk (2015)', 'Si quieres gladiadores, hulks y un dinosaurio', [31, 6, 4]],
  ['marville', 'Giant-Size Little Marvel: AvX', 'Si lees con niños o quieres reírte', [4, 0, 0]],
];
const zoneButton = (d: Domain) => `<button type="button" data-zone="${d.n}">Ver ${esc(d.name)} en el mapa</button>`;
export async function fillGuide(route: HTMLElement, favorites: HTMLElement) {
  const bySlug = (slug: string) => [...byN.values()].find((d) => d.slug === slug)!;
  const [main, ...all] = await Promise.all(['doomstadt', ...FAVORITES.map(([slug]) => slug)].map((slug) => detailOf(slug)));
  const steps = BEFORE.map((k, i) => `<li><h3>Paso ${i + 1}</h3>${entry(k)}</li>`);
  if (main?.reading) steps.push(`<li><h3>Paso 3: lo esencial</h3>${entry(startOf(main.reading))}${zoneButton(bySlug('doomstadt'))}</li>`);
  route.innerHTML = steps.join('');
  favorites.innerHTML = FAVORITES.map(([slug, title, label, places], i) => {
    const k = all[i]?.reading?.comics.find((c) => c.title === title); if (!k) return '';
    const votes = RANKINGS.flatMap(([name, url], j) => (places[j] ? [`puesto ${places[j]} en ${link(url, name)}`] : [])).join(', ');
    return `<li><h3>${esc(label)}</h3>${entry(k)}<p class="src">Entre lectores: ${votes}.</p>${zoneButton(bySlug(slug))}</li>`;
  }).join('');
}
