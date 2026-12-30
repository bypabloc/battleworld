import { batchOf, opensOn } from './data/calendar';
import { byN, type Domain } from './data/domains';
import { readingHtml } from './data/reading';
import { neighborsOf } from './data/neighbors';
import { aliasHtml, detailHtml, type Detail, esc, footHtml, leadHtml, link, neighborsHtml, originHtml, rulerHtml, sealText } from './data/zone-text';
import { lang, t, textOf, ui } from './i18n';

/** Last public commit of each zone's research, filled in by vite.config.ts. */
declare const __COMMITS__: Record<string, { id: string; date: string }>;
interface Ctx { open: boolean; safe: boolean; now: Date; onGo(n: number): void; onClose(): void; onBreak(): void; onScene(): void }

const cache = new Map<string, Promise<Detail | null>>();
export const detailOf = (slug: string) => {
  const file = `${lang()}/${slug}`; let p = cache.get(file);
  if (!p) { p = fetch(`./details/${file}.json`).then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null)).catch(() => null); cache.set(file, p); }
  return p;
};
let token = 0;

export function renderSheet(el: HTMLElement, d: Domain, c: Ctx) {
  const mine = ++token, b = batchOf.get(d.n)!, due = opensOn(b), x = textOf(d), film = x.cinema;
  const head = `<div class="panel-head"><h2 tabindex="-1">${esc(d.name)}</h2><button type="button" class="close" aria-label="${t('sheet.close')}">×</button></div>${aliasHtml(x)}<p class="page-link"><a href="/${lang()}/${d.slug}/">${t('zone.openPage')}</a></p>`;
  const neighbors = neighborsHtml(ui(), neighborsOf(d.n), (n) => `<button type="button" data-go="${n}">${esc(byN.get(n)!.name)}</button>`);
  el.classList.toggle('sealed', !c.open);
  if (!c.open) {
    el.innerHTML = `${head}<p class="seal">${sealText(ui(), due, c.now)}</p><button type="button" class="primary" data-break>${t('sheet.break')}</button><div class="read"></div>${neighbors}`;
  } else {
    const cin = d.cinema && film && !c.safe ? `<section class="cinema"><h3>${t('sheet.cinema', { name: esc(film.name) })}</h3><p class="cert">${t(d.cinema.certainty === 'film' ? 'sheet.film' : 'sheet.press')}</p><p>${esc(film.text)}</p>${film.theory ? `<p><b>${t('sheet.theory')}</b> ${esc(film.theory)}</p>` : ''}<p class="src">${t('sheet.source')} ${link(d.cinema.url, d.cinema.source)}</p></section>` : '';
    const scene = `<section class="scene"><h3>${t('sheet.scene')}</h3><p>${esc(x.scene)}</p><button type="button" class="primary" data-scene>${t('sheet.approach')}</button></section>`;
    el.innerHTML = `${head}
      ${originHtml(ui(), x)}
      ${leadHtml(x)}
      ${scene}
      <div class="read"></div>
      ${cin}
      ${rulerHtml(ui(), x)}
      <div class="detail" aria-busy="true"></div>
      ${neighbors}
      <div class="foot"></div>`;
  }
  void detailOf(d.slug).then((more) => { if (mine !== token) return; el.querySelector('.read')!.innerHTML = readingHtml(ui(), d, more?.reading, __COMMITS__[d.slug]); if (c.open) fill(el, d, more); });
  el.querySelector('.close')!.addEventListener('click', c.onClose);
  el.querySelector('[data-scene]')?.addEventListener('click', c.onScene);
  el.querySelector('[data-break]')?.addEventListener('click', c.onBreak);
  el.onclick = (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-go]'); if (t) c.onGo(+t.dataset.go!); };
}

function fill(el: HTMLElement, d: Domain, x: Detail | null) {
  const box = el.querySelector('.detail')!, own = textOf(d); box.removeAttribute('aria-busy');
  box.innerHTML = detailHtml(ui(), own, x);
  el.querySelector('.foot')!.innerHTML = footHtml(ui(), d, own, x, false);
}
