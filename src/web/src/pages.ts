/**
 * Writes the zone pages, the monthly lists, the zone texts, the 404 page, the sitemap and robots.txt into dist/.
 * Runs after the site is built (npm run build). Stops with a message when a text is missing for a zone or language.
 * BW_FECHA=YYYY-MM-DD builds as if that day were today, like ?fecha= on the map.
 * @author Pablo Contreras
 * @date 2026/12/30
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import i18next from 'i18next';
import { BATCHES, batchOf, dateFrom, isDue, opensOn } from './data/calendar';
import { byN, DOMAINS, type Domain } from './data/domains';
import { neighborsOf } from './data/neighbors';
import { readingHtml, type Commit } from './data/reading';
import { aliasHtml, detailHtml, type Detail, type DomainText, esc, footHtml, leadHtml, neighborsHtml, originHtml, rulerHtml, type Ui } from './data/zone-text';
import { LANG_INFO, LANGS, type Lang } from './i18n/langs';
import uiEs from '../locales/es/ui.json';
import uiEn from '../locales/en/ui.json';
import uiPt from '../locales/pt/ui.json';
import domEs from '../locales/es/domains.json';
import domEn from '../locales/en/domains.json';
import domPt from '../locales/pt/domains.json';

/** Last public commit of each zone's research, filled in by vite.config.ts. */
declare const __COMMITS__: Record<string, Commit>;

const SITE = 'https://battleworld.the-full-stack.com', DIST = 'dist';
const OG_LOCALE: Record<Lang, string> = { es: 'es_LA', en: 'en_US', pt: 'pt_BR' };
const UI: Record<Lang, object> = { es: uiEs, en: uiEn, pt: uiPt };
const ZONES: Record<Lang, { zones: Record<string, DomainText> }> = { es: domEs, en: domEn, pt: domPt };
const now = dateFrom(process.env.BW_FECHA ?? null);

async function uiOf(l: Lang): Promise<Ui> {
  const inst = i18next.createInstance();
  await inst.init({ lng: l, fallbackLng: false, ns: 'ui', defaultNS: 'ui', resources: { [l]: { ui: UI[l] } }, interpolation: { escapeValue: false } });
  const t = (key: string, o: Record<string, unknown> = {}) => {
    if (!inst.exists(key, o)) throw new Error(`Missing text "${key}" in locales/${l}/ui.json`);
    return inst.t(key, o) as string;
  };
  const day = (o: Intl.DateTimeFormatOptions) => (d: Date) => new Intl.DateTimeFormat(LANG_INFO[l].tag, o).format(d);
  const date = day({ day: 'numeric', month: 'long', year: 'numeric' });
  return { t, date, shortDate: (s) => { const [y, m, d] = s.split('/').map(Number); return d ? day({ day: 'numeric', month: 'short', year: 'numeric' })(new Date(y, m - 1, d)) : s; } };
}

const zoneText = (l: Lang, slug: string): DomainText => {
  const x = ZONES[l].zones[slug] as DomainText | undefined;
  if (!x?.text || !x.based || !x.baron || !Array.isArray(x.who)) throw new Error(`Missing zone text for ${slug} in locales/${l}/domains.json`);
  return x;
};
const detailOf = (l: Lang, slug: string): Detail => {
  const file = join('public', 'details', l, `${slug}.json`);
  if (!existsSync(file)) throw new Error(`Missing research text ${file}`);
  return JSON.parse(readFileSync(file, 'utf8'));
};
const write = (path: string, text: string) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const hreflang = (slug: string | null, l: Lang) => `${SITE}/${l}/${slug ? `${slug}/` : ''}`;

function footer(l: Lang, ui: Ui, slug: string | null) {
  const others = LANGS.filter((m) => m !== l).map((m) => `<a href="/${m}/${slug ? `${slug}/` : ''}" hreflang="${m}" lang="${m}">${LANG_INFO[m].name}</a>`).join(' · ');
  return `<footer class="site-foot">
    <p>${esc(ui.t('about.text'))}</p>
    <p><a href="/${l}/">${esc(ui.t('zone.allZones'))}</a> · <a href="/?lang=${l}">${esc(ui.t('zone.map'))}</a></p>
    <p><span>${esc(ui.t('zone.languages'))}:</span> ${others}</p>
  </footer>`;
}

function zonePage(l: Lang, ui: Ui, d: Domain) {
  const due = opensOn(batchOf.get(d.n)!), open = isDue(d.n, now), x = zoneText(l, d.slug), det = detailOf(l, d.slug);
  const name = esc(d.name), date = ui.date(due);
  const near = neighborsHtml(ui, neighborsOf(d.n), (n) => `<a href="/${l}/${byN.get(n)!.slug}/">${esc(byN.get(n)!.name)}</a>`);
  const body = `${aliasHtml(x)}${originHtml(ui, x)}${leadHtml(x)}${readingHtml(ui, d, det.reading, __COMMITS__[d.slug])}${rulerHtml(ui, x)}<div class="detail">${detailHtml(ui, x, det)}</div>${near}<div class="foot">${footHtml(ui, d, x, det, true)}</div>`;
  const title = `${d.name} · Battleworld`;
  const desc = open ? ui.t('zone.metaOpen', { name: d.name }) : ui.t('zone.metaSealed', { name: d.name, date });
  const head = `<meta name="description" content="${esc(desc)}">${open ? '' : '<meta name="robots" content="noindex">'}
<link rel="canonical" href="${hreflang(d.slug, l)}">
${LANGS.map((m) => `<link rel="alternate" hreflang="${m}" href="${hreflang(d.slug, m)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${hreflang(d.slug, 'es')}">
${og(l, title, desc, hreflang(d.slug, l))}`;
  const main = `<main id="zone" data-n="${d.n}" data-slug="${d.slug}" data-lang="${l}" data-state="${open ? 'open' : 'sealed'}" data-since="${esc(ui.t('zone.openedOn', { date }))}" data-opened="${esc(ui.t('zone.opened'))}" data-error="${esc(ui.t('zone.loadError'))}">
    <p class="date">${esc(open ? ui.t('zone.openedOn', { date }) : ui.t('zone.sealedOn', { date }))}</p>
    <div id="zone-text">${open ? body : ''}</div>
    <p class="status" role="status" aria-live="polite"></p>
    <p class="actions">${open ? '' : `<button type="button" class="primary" id="break" hidden>${esc(ui.t('sheet.break'))}</button>`}<a class="button" href="/?lang=${l}#/${d.slug}">${esc(ui.t('zone.seeOnMap'))}</a></p>
    ${open ? '' : `<noscript><p class="status">${esc(ui.t('zone.needsJs'))}</p></noscript>`}
    <p class="notice">${esc(ui.t('zone.filmNotice'))}</p>
  </main>`;
  const header = `<header class="masthead"><p class="crumbs"><a href="/${l}/">${esc(ui.t('zone.allZones'))}</a></p><h1 tabindex="-1">${name}</h1></header>`;
  return { head, body: `${header}${main}${footer(l, ui, d.slug)}`, text: body };
}

function og(l: Lang, title: string, desc: string, url: string) {
  return `<meta property="og:type" content="website">
<meta property="og:site_name" content="Battleworld">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${OG_LOCALE[l]}">
<meta name="twitter:card" content="summary_large_image">`;
}

function listPage(l: Lang, ui: Ui) {
  const sections = BATCHES.map((b) => {
    const due = opensOn(b), month = new Intl.DateTimeFormat(LANG_INFO[l].tag, { month: 'long', year: 'numeric' }).format(due);
    const items = b.ids.map((n) => {
      const d = byN.get(n)!;
      return `<li><a href="/${l}/${d.slug}/">${esc(d.name)}</a>${isDue(n, now) ? '' : `<span>${esc(ui.date(due))}</span>`}</li>`;
    });
    return `<section><h2>${esc(month)}</h2><ul class="zones" role="list">${items.join('')}</ul></section>`;
  }).join('');
  const title = `${ui.t('zone.listTitle')} · Battleworld`;
  const head = `<meta name="description" content="${esc(ui.t('zone.listIntro'))}">
${LANGS.map((m) => `<link rel="alternate" hreflang="${m}" href="${hreflang(null, m)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${hreflang(null, 'es')}">
<link rel="canonical" href="${hreflang(null, l)}">
${og(l, title, ui.t('zone.listIntro'), hreflang(null, l))}`;
  const body = `<header class="masthead"><h1 tabindex="-1">${esc(ui.t('zone.listTitle'))}</h1><p>${esc(ui.t('zone.listIntro'))}</p></header><main id="zone-list">${sections}</main>${footer(l, ui, null)}`;
  return { head, body, title };
}

const page = (l: Lang, title: string, head: string, body: string) => ({ title, head, body, lang: l });
const shell = (template: string, p: { lang: string; title: string; head: string; body: string }) =>
  template.replace('__LANG__', () => p.lang).replace('__TITLE__', () => esc(p.title)).replace('__HEAD__', () => p.head).replace('__BODY__', () => p.body);

async function main() {
  const tpl = join(DIST, 'zone.html');
  if (!existsSync(tpl)) throw new Error('dist/zone.html is missing: run vite build first');
  const template = readFileSync(tpl, 'utf8');
  const urls: string[] = [`${SITE}/`];
  for (const l of LANGS) {
    const ui = await uiOf(l);
    const list = listPage(l, ui);
    write(join(DIST, l, 'index.html'), shell(template, page(l, list.title, list.head, list.body)));
    urls.push(`${SITE}/${l}/`);
    for (const d of DOMAINS) {
      const z = zonePage(l, ui, d);
      const title = `${d.name} · Battleworld`;
      write(join(DIST, l, d.slug, 'index.html'), shell(template, page(l, title, z.head, z.body)));
      write(join(DIST, 'zone-text', l, `${d.slug}.txt`), z.text);
      if (isDue(d.n, now)) urls.push(`${SITE}/${l}/${d.slug}/`);
    }
    console.log(`${l}: list + ${DOMAINS.length} zone pages`);
  }
  const uis = await Promise.all(LANGS.map(async (m) => [m, await uiOf(m)] as const)), notFound = await uiOf('es');
  const nf = `<meta name="robots" content="noindex">`;
  const body404 = `<header class="masthead"><h1 tabindex="-1">${esc(notFound.t('zone.notFoundTitle'))}</h1><p>${esc(notFound.t('zone.notFoundText'))}</p></header>
<main id="zone-list"><p class="actions"><a class="button" href="/">${esc(notFound.t('zone.map'))}</a></p><ul class="langs" role="list">${uis.map(([m, ui]) => `<li><a href="/${m}/" hreflang="${m}" lang="${m}">${esc(ui.t('zone.allZones'))} (${esc(LANG_INFO[m].name)})</a></li>`).join('')}</ul></main>`;
  write(join(DIST, '404.html'), shell(template, page('es', `${notFound.t('zone.notFoundTitle')} · Battleworld`, nf, body404)));
  write(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  write(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  rmSync(tpl);
  console.log(`sitemap: ${urls.length} urls, ${now.toISOString().slice(0, 10)}`);
}

await main();
