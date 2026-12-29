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

/** A first route through the map: the main story and then the zones newcomers ask for. */
const ROUTE: [string, string][] = [['doomstadt', 'La historia central'], ['greenland', 'Hulks y gladiadores'], ['doomgard', 'El ejército de Thors'], ['the-wastelands', 'El viejo Logan'], ['perfection', 'Ultron contra los zombis']];
export async function fillGuide(el: HTMLElement) {
  const all = await Promise.all(ROUTE.map(([slug]) => detailOf(slug)));
  el.innerHTML = ROUTE.map(([slug, label], i) => {
    const r = all[i]?.reading, d = [...byN.values()].find((x) => x.slug === slug);
    return r && d ? `<li><h3>${esc(label)}</h3>${entry(startOf(r))}<button type="button" data-zone="${d.n}">Ver ${esc(d.name)} en el mapa</button></li>` : '';
  }).join('');
}
