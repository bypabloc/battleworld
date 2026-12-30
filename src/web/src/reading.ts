import { byN, type Domain } from './data/domains';
import { before, entry, FAVORITES, RANKINGS, startOf } from './data/reading';
import { esc, link } from './data/zone-text';
import { detailOf } from './sheet';
import { t, ui } from './i18n';

/**
 * The guide of the map: the main story in reading order and the reader favourites. Zone text comes from data/reading.ts.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
const zoneButton = (d: Domain) => `<button type="button" data-zone="${d.n}">${t('guide.seeZone', { name: esc(d.name) })}</button>`;
export async function fillGuide(route: HTMLElement, favorites: HTMLElement) {
  const bySlug = (slug: string) => [...byN.values()].find((d) => d.slug === slug)!;
  const [main, ...all] = await Promise.all(['doomstadt', ...FAVORITES.map(([slug]) => slug)].map((slug) => detailOf(slug)));
  const steps = before(ui()).map((k, i) => `<li><h3>${t('guide.step', { n: i + 1 })}</h3>${entry(ui(), k)}</li>`);
  if (main?.reading) steps.push(`<li><h3>${t('guide.essential', { n: 3 })}</h3>${entry(ui(), startOf(main.reading))}${zoneButton(bySlug('doomstadt'))}</li>`);
  route.innerHTML = steps.join('');
  favorites.innerHTML = FAVORITES.map(([slug, title, places], i) => {
    const k = all[i]?.reading?.comics.find((c) => c.title === title); if (!k) return '';
    const votes = RANKINGS.flatMap(([name, url], j) => (places[j] ? [t('guide.rank', { n: places[j], list: link(url, name) })] : [])).join(', ');
    return `<li><h3>${esc(t(`guide.favorites.${slug}`))}</h3>${entry(ui(), k)}<p class="src">${t('guide.ranks', { list: votes })}</p>${zoneButton(bySlug(slug))}</li>`;
  }).join('');
}
