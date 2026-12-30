import { byN, type Domain } from './data/domains';
import { shortDate, t } from './i18n';
import { detailOf, esc, link } from './sheet';

/**
 * What to read for each zone, written for someone who has never opened a comic, with the source of every entry.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export interface Comic { title: string; issues?: string; kind?: string; writer?: string; artist?: string; date?: string; why?: string; collected?: string | null; url?: string; status?: string }
/** first is the place in the list of the comic to start with. */
export interface Reading { first: number; checked?: string; comics: Comic[] }
/** Last commit that touched the research of each zone; filled in by vite.config.ts. */
declare const __COMMITS__: Record<string, { id: string; date: string }>;
const REPO = 'https://github.com/bypabloc/battleworld';
const STATUS: Record<string, string> = { official: 'reading.official', 'third-party': 'reading.thirdParty' };

const cite = (k: Comic) => (k.url ? `<p class="src">${t('sheet.source')} ${link(k.url, new URL(k.url).hostname.replace(/^www\./, ''))} (${t(STATUS[k.status ?? ''] ?? 'reading.unconfirmed')})</p>` : '');
const about = (k: Comic) => esc([k.issues, k.date?.slice(0, 4), k.writer && t('reading.writer', { name: k.writer }), k.artist && t('reading.artist', { name: k.artist })].filter(Boolean).join(', '));
const entry = (k: Comic) => `<cite>${esc(k.title)}</cite><p class="by">${about(k)}</p>${k.why ? `<p>${esc(k.why)}</p>` : ''}${k.collected ? `<p class="by">${t('reading.collected', { title: esc(k.collected) })}</p>` : ''}${cite(k)}`;
/** Where the text came from: the day it was checked and the public commit that holds it. */
const provenance = (slug: string, checked?: string) => {
  const c = __COMMITS__[slug], parts = [checked && t('reading.checked', { date: esc(shortDate(checked)) }), c && t('reading.commit', { id: link(`${REPO}/commit/${c.id}`, c.id.slice(0, 7)), date: esc(shortDate(c.date)) })].filter(Boolean);
  return parts.length ? `<p class="src">${t('reading.data', { list: parts.join(', ') })}</p>` : '';
};
const startOf = (r: Reading) => r.comics[r.first] ?? r.comics[0];

export function readingSection(d: Domain, r: Reading | undefined) {
  if (!r?.comics.length) return '';
  const first = startOf(r), rest = r.comics.filter((k) => k !== first);
  const group = (list: Comic[], title: string) => (list.length ? `<h4>${title}</h4><ul class="comics" role="list">${list.map((k) => `<li>${entry(k)}</li>`).join('')}</ul>` : '');
  return `<section class="reading"><h3>${t('reading.title')}</h3><div class="first"><p class="tag">${t('reading.first')}</p>${entry(first)}</div>
    ${rest.length ? `<details><summary>${t('reading.more', { name: esc(d.name), n: rest.length })}</summary>${group(rest.filter((k) => k.kind === 'secret-wars-2015'), t('reading.in2015'))}${group(rest.filter((k) => k.kind === 'original'), t('reading.original'))}${group(rest.filter((k) => k.kind === 'after'), t('reading.after'))}</details>` : ''}${provenance(d.slug, r.checked)}</section>`;
}

/** The main story in reading order. The first two steps happen before Battleworld exists, so they have no zone. */
const before = (): Comic[] => [
  { title: 'New Avengers', issues: '#1-3', date: '2013', writer: 'Jonathan Hickman', artist: 'Steve Epting', why: t('guide.before.avengersWhy'), url: 'http://comicbookreadingorders.com/guides/avengers-doomsday-reading-order', status: 'third-party' },
  { title: 'Time Runs Out', issues: t('guide.before.timeIssues'), date: '2014', writer: 'Jonathan Hickman', artist: t('guide.before.timeArtist'), why: t('guide.before.timeWhy'), collected: 'Avengers: Time Runs Out', url: 'https://redreactions.com/articles/secret-wars-2015-reading-order', status: 'third-party' },
];
const RANKINGS = [['Comic Book Herald', 'https://www.comicbookherald.com/what-are-the-best-secret-wars-tie-ins-every-series-ranked'], ['CBR', 'https://www.cbr.com/best-secret-wars-comics'], ['Gabbing Geek', 'https://www.gabbinggeek.com/2016/03/08/the-secret-wars-power-rankings-final-standings']] as const;
/** Reader favourites: zone, comic and its place in each ranking (0 when it is not listed). */
const FAVORITES: [slug: string, title: string, places: [number, number, number]][] = [
  ['doomgard', 'Thors', [5, 2, 2]],
  ['the-warzone', 'Civil War (2015)', [3, 7, 10]],
  ['weirdworld', 'Weirdworld', [2, 0, 14]],
  ['the-wastelands', 'Old Man Logan (2015)', [15, 1, 17]],
  ['greenland', 'Planet Hulk (2015)', [31, 6, 4]],
  ['marville', 'Giant-Size Little Marvel: AvX', [4, 0, 0]],
];
const zoneButton = (d: Domain) => `<button type="button" data-zone="${d.n}">${t('guide.seeZone', { name: esc(d.name) })}</button>`;
export async function fillGuide(route: HTMLElement, favorites: HTMLElement) {
  const bySlug = (slug: string) => [...byN.values()].find((d) => d.slug === slug)!;
  const [main, ...all] = await Promise.all(['doomstadt', ...FAVORITES.map(([slug]) => slug)].map((slug) => detailOf(slug)));
  const steps = before().map((k, i) => `<li><h3>${t('guide.step', { n: i + 1 })}</h3>${entry(k)}</li>`);
  if (main?.reading) steps.push(`<li><h3>${t('guide.essential', { n: 3 })}</h3>${entry(startOf(main.reading))}${zoneButton(bySlug('doomstadt'))}</li>`);
  route.innerHTML = steps.join('');
  favorites.innerHTML = FAVORITES.map(([slug, title, places], i) => {
    const k = all[i]?.reading?.comics.find((c) => c.title === title); if (!k) return '';
    const votes = RANKINGS.flatMap(([name, url], j) => (places[j] ? [t('guide.rank', { n: places[j], list: link(url, name) })] : [])).join(', ');
    return `<li><h3>${esc(t(`guide.favorites.${slug}`))}</h3>${entry(k)}<p class="src">${t('guide.ranks', { list: votes })}</p>${zoneButton(bySlug(slug))}</li>`;
  }).join('');
}
