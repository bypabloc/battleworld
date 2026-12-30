// Builds public/details/<language>/<slug>.json from research/domains/<slug>/ and locales/. Spanish comes from the research and is
// written to locales/es/zones; every other language must translate the same keys. locales/lock.json keeps a hash of the Spanish text
// each translation was made from, so a later change in Spanish is reported instead of leaving an old translation behind.
//   node scripts/sync-research.ts            build; stops when a translation is missing or out of date
//   node scripts/sync-research.ts --extract  only write locales/es/zones
//   node scripts/sync-research.ts --lock     accept the current translations as up to date, then build
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { LANGS } from '../src/i18n/langs.ts';

type Json = Record<string, any>;
type Texts = Record<string, string>;
const from = '../../research/domains', to = 'public/details', locales = 'locales', lockFile = `${locales}/lock.json`;
const read = (f: string): Json => JSON.parse(readFileSync(f, 'utf8'));
const save = (f: string, v: unknown) => writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`);
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const extract = process.argv.includes('--extract'), accept = process.argv.includes('--lock');

/** Research files are written in Spanish; the app only sees these codes. */
const STATUS: Record<string, string> = { verificado: 'official', tercero: 'third-party', 'por confirmar': 'unconfirmed' };
const code = (s: string | undefined, where: string) => { const c = STATUS[s ?? 'por confirmar']; if (!c) throw new Error(`${where}: unknown status "${s}"`); return c; };
/** Titles and credits stay as printed unless they carry Spanish words. */
const SPANISH = / y | serie /;

/** What the sheet shows, with every status as a code. */
function shape(slug: string): Json {
  const d = read(`${from}/${slug}/domain.json`), r = read(`${from}/${slug}/comics.json`);
  return {
    origin: { text: d.origin?.text }, places: d.places, people: d.people, timeline: d.timeline, aftermath: d.aftermath,
    doubts: (d.claims ?? []).filter((c: Json) => code(c.status, slug) === 'unconfirmed').map((c: Json) => c.text),
    sources: d.sources,
    reading: { checked: r.checked, first: Math.max(0, r.comics.findIndex((c: Json) => c.title === r.start)), comics: r.comics.map((c: Json) => ({ ...c, status: code(c.status, slug) })) },
  };
}
/** Visits every translatable text; fn returns what to leave in its place. */
function visit(d: Json, fn: (key: string, text: string) => string) {
  const at = (o: Json | undefined, k: string | number, key: string) => { if (o && typeof o[k] === 'string' && o[k]) o[k] = fn(key, o[k]); };
  at(d.origin, 'text', 'origin.text'); at(d, 'aftermath', 'aftermath');
  for (const [list, fields] of [['places', ['name', 'text']], ['people', ['name', 'role']], ['timeline', ['title', 'text']], ['sources', ['title']]] as const)
    d[list]?.forEach((o: Json, i: number) => fields.forEach((f) => at(o, f, `${list}.${i}.${f}`)));
  d.doubts.forEach((_: string, i: number) => at(d.doubts, i, `doubts.${i}`));
  d.reading.comics.forEach((c: Json, i: number) => {
    at(c, 'why', `reading.${i}.why`);
    for (const f of ['title', 'issues', 'writer', 'artist', 'collected']) if (SPANISH.test(c[f] ?? '')) at(c, f, `reading.${i}.${f}`);
  });
}
const flat = (v: unknown, path = '', out: Texts = {}) => { if (typeof v === 'string') out[path] = v; else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flat(x, path ? `${path}.${k}` : k, out); return out; };
const holes = (s: string) => [...s.matchAll(/\{\{\w+\}\}|<\/?\w+/g)].map((m) => m[0]).sort().join();
/** Plural forms differ by language; the English name of a zone needs no alias; the cast is keyed by its English name. */
const optional = (k: string) => /_(zero|one|two|few|many|other)$|\.alias$|^cast\./.test(k);

const slugs = readdirSync(from, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(`${from}/${e.name}/domain.json`)).map((e) => e.name);
const spanish = new Map<string, Texts>();
mkdirSync(`${locales}/es/zones`, { recursive: true });
for (const s of slugs) { const t: Texts = {}; visit(shape(s), (k, v) => (t[k] = v)); spanish.set(`zones/${s}`, t); save(`${locales}/es/zones/${s}.json`, t); }
for (const f of ['ui', 'domains']) if (existsSync(`${locales}/es/${f}.json`)) spanish.set(f, flat(read(`${locales}/es/${f}.json`)));
if (extract) { console.log(`${slugs.length} zones extracted`); process.exit(); }

const lock: Record<string, Texts> = existsSync(lockFile) ? read(lockFile) as Record<string, Texts> : {}, next: Record<string, Texts> = {}, problems: string[] = [];
for (const lang of LANGS) {
  if (lang === 'es') continue;
  next[lang] = {};
  for (const [file, es] of spanish) {
    const path = `${locales}/${lang}/${file}.json`, tr = existsSync(path) ? flat(read(path)) : {};
    for (const [k, v] of Object.entries(es)) {
      const id = `${file}:${k}`;
      if (!tr[k]) { if (!optional(k)) problems.push(`${lang} missing  ${id}`); continue; }
      next[lang][id] = hash(v);
      if (holes(tr[k]) !== holes(v)) problems.push(`${lang} markup   ${id}`);
      if (!accept && lock[lang]?.[id] !== next[lang][id]) problems.push(`${lang} outdated ${id}`);
    }
    for (const k of Object.keys(tr)) if (!(k in es) && !optional(k)) problems.push(`${lang} unknown  ${file}:${k}`);
  }
}
if (problems.length) { console.error(`${problems.slice(0, 60).join('\n')}\n${problems.length} problems. Fix locales/, then run: npm run i18n:lock`); process.exit(1); }
if (accept) save(lockFile, next);

rmSync(to, { recursive: true, force: true });
for (const lang of LANGS) {
  mkdirSync(`${to}/${lang}`, { recursive: true });
  for (const s of slugs) { const d = shape(s), t = read(`${locales}/${lang}/zones/${s}.json`); visit(d, (k) => t[k]); writeFileSync(`${to}/${lang}/${s}.json`, JSON.stringify(d)); }
}
console.log(`${slugs.length} zones in ${LANGS.length} languages`);
