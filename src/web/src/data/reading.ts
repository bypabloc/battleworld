import type { Domain } from './domains';
import { esc, link, type Ui } from './zone-text';

/**
 * What to read for each zone, written for someone who has never opened a comic, with the source of every entry.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
export interface Comic { title: string; issues?: string; kind?: string; writer?: string; artist?: string; date?: string; why?: string; collected?: string | null; url?: string; status?: string }
/** first is the place in the list of the comic to start with. */
export interface Reading { first: number; checked?: string; comics: Comic[] }
/** Last public commit that touched the research of a zone. */
export interface Commit { id: string; date: string }

const REPO = 'https://github.com/bypabloc/battleworld';
const STATUS: Record<string, string> = { official: 'reading.official', 'third-party': 'reading.thirdParty' };

const cite = (ui: Ui, k: Comic) => (k.url ? `<p class="src">${ui.t('sheet.source')} ${link(k.url, new URL(k.url).hostname.replace(/^www\./, ''))} (${ui.t(STATUS[k.status ?? ''] ?? 'reading.unconfirmed')})</p>` : '');
const about = (ui: Ui, k: Comic) => esc([k.issues, k.date?.slice(0, 4), k.writer && ui.t('reading.writer', { name: k.writer }), k.artist && ui.t('reading.artist', { name: k.artist })].filter(Boolean).join(', '));
export const entry = (ui: Ui, k: Comic) => `<cite>${esc(k.title)}</cite><p class="by">${about(ui, k)}</p>${k.why ? `<p>${esc(k.why)}</p>` : ''}${k.collected ? `<p class="by">${ui.t('reading.collected', { title: esc(k.collected) })}</p>` : ''}${cite(ui, k)}`;
/** Where the text came from: the day it was checked and the public commit that holds it. */
const provenance = (ui: Ui, checked?: string, c?: Commit) => {
  const parts = [checked && ui.t('reading.checked', { date: esc(ui.shortDate(checked)) }), c && ui.t('reading.commit', { id: link(`${REPO}/commit/${c.id}`, c.id.slice(0, 7)), date: esc(ui.shortDate(c.date)) })].filter(Boolean);
  return parts.length ? `<p class="src">${ui.t('reading.data', { list: parts.join(', ') })}</p>` : '';
};
export const startOf = (r: Reading) => r.comics[r.first] ?? r.comics[0];

export function readingHtml(ui: Ui, d: Domain, r: Reading | undefined, commit?: Commit) {
  if (!r?.comics.length) return '';
  const first = startOf(r), rest = r.comics.filter((k) => k !== first);
  const group = (list: Comic[], title: string) => (list.length ? `<h4>${title}</h4><ul class="comics" role="list">${list.map((k) => `<li>${entry(ui, k)}</li>`).join('')}</ul>` : '');
  return `<section class="reading"><h3>${ui.t('reading.title')}</h3><div class="first"><p class="tag">${ui.t('reading.first')}</p>${entry(ui, first)}</div>
    ${rest.length ? `<details><summary>${ui.t('reading.more', { name: esc(d.name), n: rest.length })}</summary>${group(rest.filter((k) => k.kind === 'secret-wars-2015'), ui.t('reading.in2015'))}${group(rest.filter((k) => k.kind === 'original'), ui.t('reading.original'))}${group(rest.filter((k) => k.kind === 'after'), ui.t('reading.after'))}</details>` : ''}${provenance(ui, r.checked, commit)}</section>`;
}

/** The main story in reading order. The first two steps happen before Battleworld exists, so they have no zone. */
export const before = (ui: Ui): Comic[] => [
  { title: 'New Avengers', issues: '#1-3', date: '2013', writer: 'Jonathan Hickman', artist: 'Steve Epting', why: ui.t('guide.before.avengersWhy'), url: 'http://comicbookreadingorders.com/guides/avengers-doomsday-reading-order', status: 'third-party' },
  { title: 'Time Runs Out', issues: ui.t('guide.before.timeIssues'), date: '2014', writer: 'Jonathan Hickman', artist: ui.t('guide.before.timeArtist'), why: ui.t('guide.before.timeWhy'), collected: 'Avengers: Time Runs Out', url: 'https://redreactions.com/articles/secret-wars-2015-reading-order', status: 'third-party' },
];
export const RANKINGS = [['Comic Book Herald', 'https://www.comicbookherald.com/what-are-the-best-secret-wars-tie-ins-every-series-ranked'], ['CBR', 'https://www.cbr.com/best-secret-wars-comics'], ['Gabbing Geek', 'https://www.gabbinggeek.com/2016/03/08/the-secret-wars-power-rankings-final-standings']] as const;
/** Reader favourites: zone, comic and its place in each ranking (0 when it is not listed). */
export const FAVORITES: [slug: string, title: string, places: [number, number, number]][] = [
  ['doomgard', 'Thors', [5, 2, 2]],
  ['the-warzone', 'Civil War (2015)', [3, 7, 10]],
  ['weirdworld', 'Weirdworld', [2, 0, 14]],
  ['the-wastelands', 'Old Man Logan (2015)', [15, 1, 17]],
  ['greenland', 'Planet Hulk (2015)', [31, 6, 4]],
  ['marville', 'Giant-Size Little Marvel: AvX', [4, 0, 0]],
];
