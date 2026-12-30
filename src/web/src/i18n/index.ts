import i18next, { type TOptions } from 'i18next';
import type { Domain } from '../data/domains';
import type esDomains from '../../locales/es/domains.json';
import { LANG_INFO, LANGS, type Lang } from './langs';

/**
 * Every text of the site, by language. The texts live in locales/<language>/; the code only holds keys and codes.
 * @author Pablo Contreras
 * @date 2026/12/30
 */
export interface DomainText {
  /** The name of the zone in this language, when it differs from the English one. */
  alias?: string;
  earth?: string;
  based: string;
  baron: string;
  who: string[];
  series?: string;
  text: string;
  /** Known gap or conflict between sources. */
  doubt?: string;
  /** What the cast is doing on the map. */
  scene: string;
  /** Name used on screen or by the press, what is known, and what is only theory. */
  cinema?: { name: string; text: string; theory?: string };
}
interface Domains { zones: Record<keyof (typeof esDomains)['zones'], DomainText>; cast: Record<string, string> }

const KEY = 'bw:lang';
const files = import.meta.glob<{ default: object }>(['../../locales/*/ui.json', '../../locales/*/domains.json']);
const load = async (l: Lang, f: string) => (await files[`../../locales/${l}/${f}.json`]()).default;
const known = (l: string | null | undefined) => LANGS.find((x) => x === l?.slice(0, 2).toLowerCase());
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

let current: Lang = 'es', domains: Domains;
export const lang = () => current;
export const t = (key: string, o: TOptions = {}) => i18next.t(key, o) as string;

/** Loads a language and puts it in the page; the previous one stays if its files do not arrive. */
export async function setLang(l: Lang) {
  const [ui, d] = await Promise.all([load(l, 'ui'), load(l, 'domains')]);
  i18next.addResourceBundle(l, 'ui', ui); await i18next.changeLanguage(l);
  current = l; domains = d as Domains; translatePage();
}
export function saveLang(l: Lang) {
  try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
  const url = new URL(location.href); if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(null, '', url); }
}
/** Order: ?lang= in the address, the language chosen before, those of the browser, Spanish. */
export async function startI18n() {
  // Texts are escaped where they are put in the page.
  await i18next.init({ lng: 'es', fallbackLng: false, ns: 'ui', defaultNS: 'ui', resources: {}, interpolation: { escapeValue: false } });
  const l = known(new URLSearchParams(location.search).get('lang')) ?? known(saved()) ?? navigator.languages.map(known).find(Boolean) ?? 'es';
  try { await setLang(l); } catch (e) { if (l === 'es') throw e; await setLang('es'); }
}

export const textOf = (d: Domain) => domains.zones[d.slug as keyof Domains['zones']];
/** The cast is named in English in the code; a language lists only the names it changes. */
export const castName = (name: string) => domains.cast[name] ?? name;

const format = (o: Intl.DateTimeFormatOptions) => (d: Date) => new Intl.DateTimeFormat(LANG_INFO[current].tag, o).format(d);
export const monthOf = format({ month: 'long' });
export const longDate = format({ day: 'numeric', month: 'long', year: 'numeric' });
/** Reads the YYYY/MM/DD dates of the research. */
export const shortDate = (s: string) => { const [y, m, d] = s.split('/').map(Number); return d ? format({ day: 'numeric', month: 'short', year: 'numeric' })(new Date(y, m - 1, d)) : s; };

/** Fills data-i18n="key" (content) and data-i18n-attr="attribute:key ..." in index.html; vite.config.ts does the same in Spanish at build time. */
function translatePage() {
  document.documentElement.lang = LANG_INFO[current].tag;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.innerHTML = t(el.dataset.i18n!);
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-attr]')) for (const p of el.dataset.i18nAttr!.split(' ')) { const [name, key] = p.split(':'); el.setAttribute(name, t(key)); }
}
