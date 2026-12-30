import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { batchOf, dateFrom, isDue, opensOn } from '../src/data/calendar';
import { DOMAINS, type Domain } from '../src/data/domains';
import { isFilmDoubt } from '../src/data/zone-text';
import { LANGS } from '../src/i18n/langs';

// Checks the built dist/ (npm run build) and the zone pages in the browser. Open and sealed zones come from calendar.ts for today.
const SITE = 'https://battleworld.the-full-stack.com';
const OG_LOCALE: Record<string, string> = { es: 'es_LA', en: 'en_US', pt: 'pt_BR' };
const VOID = ['br', 'img', 'input', 'link', 'meta', 'hr', 'source', 'wbr'];
const dist = (...p: string[]) => join('dist', ...p);
const read = (p: string) => readFileSync(p, 'utf8');
const ui = (l: string) => JSON.parse(read(`locales/${l}/ui.json`));
const zones = (l: string) => JSON.parse(read(`locales/${l}/domains.json`)).zones;
const detail = (l: string, slug: string) => JSON.parse(read(`public/details/${l}/${slug}.json`));
const pageOf = (l: string, slug: string) => dist(l, slug, 'index.html');
const html = (l: string, slug: string) => read(pageOf(l, slug));
const txt = (l: string, slug: string) => read(dist('zone-text', l, `${slug}.txt`));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const state = (h: string) => /data-state="(open|sealed)"/.exec(h)![1];
const dueNow = (d: Domain) => isDue(d.n, dateFrom(null));
const openNow = DOMAINS.filter(dueNow), sealedNow = DOMAINS.filter((d) => !dueNow(d));
const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const openedOn = (d: Domain) => ymd(opensOn(batchOf.get(d.n)!));
/** Every string of a zone's texts long enough to be a sentence: the translated text, the research and the cinema note. */
const strings = (v: unknown): string[] => (typeof v === 'string' ? (v.length >= 25 ? [v] : []) : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const zoneStrings = (slug: string) => LANGS.flatMap((l) => [...strings(zones(l)[slug]), ...strings(detail(l, slug))]);
const openMap = async (p: Page, url: string) => { await p.goto(url); await p.waitForSelector('body.ready'); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); };
const broken = (p: Page) => p.evaluate(() => localStorage.getItem('bw:broken'));

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('the build writes 42 zone pages, one list and 42 texts per language, and removes the template', () => {
  for (const l of LANGS) {
    expect(DOMAINS.filter((d) => existsSync(pageOf(l, d.slug))).length, l).toBe(42);
    expect(readdirSync(dist(l)).length, l).toBe(43);
    expect(existsSync(dist(l, 'index.html')), l).toBe(true);
    expect(readdirSync(dist('zone-text', l)).filter((f) => f.endsWith('.txt')).length, l).toBe(42);
    const list = read(dist(l, 'index.html'));
    expect((list.match(/<li>/g) ?? []).length, l).toBe(42);
    for (const d of DOMAINS) expect(list).toContain(esc(d.name));
  }
  expect(existsSync(dist('zone.html'))).toBe(false);
  expect(existsSync(dist('404.html'))).toBe(true);
});

test('no sealed page or list shows a sentence of any zone text, in any of the three languages', () => {
  for (const d of DOMAINS) {
    const all = zoneStrings(d.slug);
    for (const l of LANGS) {
      const h = html(l, d.slug);
      expect(state(h), `${l}/${d.slug}`).toBe(dueNow(d) ? 'open' : 'sealed');
      if (state(h) !== 'sealed') continue;
      const leaks = all.filter((s) => h.includes(s) || h.includes(esc(s)));
      expect(leaks.map((s) => s.slice(0, 50)), `${l}/${d.slug}`).toEqual([]);
      const alias = zones(l)[d.slug].alias;
      if (alias && alias !== d.name) expect(h, `${l}/${d.slug}`).not.toContain(esc(alias));
    }
  }
  const everyZone = DOMAINS.flatMap((d) => zoneStrings(d.slug));
  for (const l of LANGS) {
    const list = read(dist(l, 'index.html'));
    const leaks = everyZone.filter((s) => list.includes(s) || list.includes(esc(s)));
    expect(leaks.map((s) => s.slice(0, 50)), `list ${l}`).toEqual([]);
  }
});

test('the film text stays off every zone page and text file, and the doubts the film takes out are the same in every language', () => {
  for (const d of DOMAINS) {
    const doubts = LANGS.map((l) => [zones(l)[d.slug].doubt, ...(detail(l, d.slug).doubts ?? [])] as (string | undefined)[]);
    const dropped = doubts.map((all) => all.flatMap((s, i) => (s && isFilmDoubt(s) ? [i] : [])));
    for (const x of dropped) expect(x, d.slug).toEqual(dropped[0]);
    LANGS.forEach((l, k) => {
      const cin = zones(l)[d.slug].cinema;
      for (const s of [cin?.text, cin?.theory].filter((v): v is string => !!v)) {
        expect(html(l, d.slug), `${l}/${d.slug}`).not.toContain(esc(s));
        expect(txt(l, d.slug), `${l}/${d.slug}`).not.toContain(esc(s));
      }
      if (dueNow(d)) for (const s of doubts[k].filter((v): v is string => !!v && !isFilmDoubt(v))) expect(html(l, d.slug), `${l}/${d.slug}`).toContain(esc(s));
      if (dueNow(d)) for (const s of doubts[k].filter((v): v is string => !!v && isFilmDoubt(v))) expect(html(l, d.slug), `${l}/${d.slug}`).not.toContain(esc(s));
    });
  }
});

test('a sealed page opens by itself when its date has come, when the zone was broken on the map, or when every zone is open', async ({ page }) => {
  const d = sealedNow[0], url = `/es/${d.slug}/`;
  await page.goto(`${url}?fecha=${openedOn(d)}`);
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('#zone-text .lead')).toHaveText(zones('es')[d.slug].text);
  await expect(page.locator('.date')).toHaveText(/^Abierta desde el /);
  await expect(page.locator('#break')).toBeHidden();
  for (const [k, v] of [['bw:broken', JSON.stringify([d.n])], ['bw:all', '1']]) {
    await page.goto(url);
    await page.evaluate(([key, value]) => { localStorage.clear(); localStorage.setItem(key, value); }, [k, v]);
    await page.reload();
    await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
    await expect(page.locator('#zone-text .lead')).toHaveText(zones('es')[d.slug].text);
    await expect(page.locator('.date')).toBeHidden();
    expect(await page.locator('main').innerText(), k).not.toMatch(/Sellad|Se abre/);
  }
});

test('breaking the seal on the page opens it, keeps the zones broken before, moves focus to the title and announces it; the map then shows it open', async ({ page }) => {
  const [d, other] = sealedNow;
  await page.goto(`/es/${d.slug}/`);
  await page.evaluate((n) => localStorage.setItem('bw:broken', JSON.stringify([n])), other.n);
  await page.reload();
  await page.click('#break');
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('#zone-text .lead')).toHaveText(zones('es')[d.slug].text);
  expect(JSON.parse((await broken(page))!).sort()).toEqual([other.n, d.n].sort());
  await expect(page.locator('h1')).toBeFocused();
  await expect(page.locator('.status')).toHaveText(ui('es').zone.opened);
  await expect(page.locator('.date')).toBeHidden();
  await openMap(page, '/?debug&lang=es');
  for (const n of [d.n, other.n]) {
    await page.evaluate((x) => (window as any).bw.select(x), n);
    await expect(page.locator('#sheet')).not.toHaveClass(/sealed/);
    await expect(page.locator('#sheet .seal')).toHaveCount(0);
  }
});

test('breaking the seal on the map opens the zone page', async ({ page }) => {
  const d = sealedNow[2];
  await openMap(page, '/?debug&lang=es');
  await page.evaluate((n) => (window as any).bw.select(n), d.n);
  await page.click('#sheet [data-break]');
  await expect(page.locator('#sheet')).not.toHaveClass(/sealed/);
  expect(JSON.parse((await broken(page))!)).toContain(d.n);
  await page.goto(`/es/${d.slug}/`);
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('#zone-text .lead')).toHaveText(zones('es')[d.slug].text);
});

test('a text that does not load keeps the seal, says so, and the button retries', async ({ page }) => {
  const d = sealedNow[0], url = `/es/${d.slug}/`, route = `**/zone-text/es/${d.slug}.txt`;
  await page.goto(url);
  for (const fail of ['500', 'abort']) {
    await page.route(route, (r) => (fail === 'abort' ? r.abort() : r.fulfill({ status: 500, body: 'error' })));
    await page.click('#break');
    await expect(page.locator('.status'), fail).toHaveText(ui('es').zone.loadError);
    await expect(page.locator('#zone'), fail).toHaveAttribute('data-state', 'sealed');
    await expect(page.locator('#break'), fail).toBeVisible();
    expect(await broken(page), fail).toBeNull();
    await page.unroute(route);
  }
  await page.click('#break');
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  expect(JSON.parse((await broken(page))!)).toEqual([d.n]);
  await page.route(route, (r) => r.fulfill({ status: 500, body: 'error' }));
  await page.goto(`${url}?fecha=${openedOn(d)}`);
  await expect(page.locator('.status')).toHaveText(ui('es').zone.loadError);
  await expect(page.locator('#break')).toBeVisible();
  await page.unroute(route);
  await page.click('#break');
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
});

test('a browser that blocks localStorage, or a corrupt bw:broken, does not stop the page', async ({ page }) => {
  const d = sealedNow[0], url = `/es/${d.slug}/`;
  await page.addInitScript(() => { const fail = () => { throw new Error('blocked'); }; Storage.prototype.getItem = fail; Storage.prototype.setItem = fail; });
  await page.goto(url);
  await expect(page.locator('#break')).toBeVisible();
  await page.click('#break');
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('#zone-text .lead')).toHaveText(zones('es')[d.slug].text);
});

test('corrupt bw:broken values are read as nothing broken and the map still loads', async ({ page }) => {
  const d = sealedNow[0], url = `/es/${d.slug}/`;
  await page.goto(url);
  for (const bad of ['{nope', '{"a":1}', '"x"']) {
    await page.evaluate((v) => localStorage.setItem('bw:broken', v), bad);
    await page.reload();
    await expect(page.locator('#zone'), bad).toHaveAttribute('data-state', 'sealed');
    await page.click('#break');
    await expect(page.locator('#zone'), bad).toHaveAttribute('data-state', 'open');
    expect(JSON.parse((await broken(page))!), bad).toEqual([d.n]);
    await page.goto(url);
  }
  await page.evaluate(() => localStorage.setItem('bw:broken', '{nope'));
  await openMap(page, '/?debug&lang=es');
});

test('without JavaScript an open page reads in full, and a sealed one has no dead button and links to the map', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, locale: 'es-419' }), p = await context.newPage();
  const d = openNow[0], s = sealedNow[0];
  await p.goto(`/es/${d.slug}/`);
  await expect(p.locator('#zone-text .lead')).toHaveText(zones('es')[d.slug].text);
  await expect(p.locator('#zone-text h3').first()).toBeVisible();
  await expect(p.locator('#zone-text details summary').first()).toBeVisible();
  await p.goto(`/es/${s.slug}/`);
  await expect(p.locator('#break')).toBeHidden();
  expect(await p.locator('main button:visible').count()).toBe(0);
  await expect(p.locator('main a', { hasText: ui('es').zone.seeOnMap })).toHaveAttribute('href', `/?lang=es#/${s.slug}`);
  await expect(p.locator('noscript p')).toHaveText(ui('es').zone.needsJs);
  await context.close();
});

test('the largest open page weighs under 150 KB over the wire and loads no three.js or map data', async ({ page }) => {
  const big = openNow.flatMap((d) => LANGS.map((l) => ({ l, slug: d.slug }))).sort((a, b) => html(b.l, b.slug).length - html(a.l, a.slug).length)[0];
  const urls: string[] = [], sizes: [number, number][] = [], pending: Promise<void>[] = [];
  page.on('response', (r) => { urls.push(new URL(r.url()).pathname); pending.push(r.body().then((b) => { sizes.push([b.length, gzipSync(b).length]); }, () => {})); });
  await page.goto(`/${big.l}/${big.slug}/`);
  await page.waitForLoadState('networkidle');
  await Promise.all(pending);
  const raw = sizes.reduce((s, [r]) => s + r, 0), gz = sizes.reduce((s, [, g]) => s + g, 0);
  console.log(`page ${big.l}/${big.slug}: ${urls.length} requests, ${(raw / 1024).toFixed(1)} KB raw, ${(gz / 1024).toFixed(1)} KB gzip`);
  expect(gz).toBeLessThan(150 * 1024);
  expect(urls.filter((u) => /\/assets\/(main|i18n|domains|ui|logs|figures|landmarks|scenery|patches)-|\.worker-|\/geo\//.test(u))).toEqual([]);
});

test('#/slug links still open the zone on the map, and the links between the map and the pages keep the language', async ({ page }) => {
  const d = DOMAINS.find((x) => x.slug === 'weirdworld')!;
  for (const l of LANGS) {
    await openMap(page, `/?debug&lang=${l}#/${d.slug}`);
    await expect(page.locator('#sheet h2')).toHaveText(d.name);
    await expect(page.locator('#sheet .page-link a')).toHaveAttribute('href', `/${l}/${d.slug}/`);
    await expect(page.locator('#sheet .page-link a')).toHaveText(ui(l).zone.openPage);
    await page.click('#btn-about');
    await expect(page.locator('#link-list')).toHaveAttribute('href', `/${l}/`);
    await expect(page.locator('#link-list')).toHaveText(ui(l).zone.allZones);
    await page.goto(`/${l}/${d.slug}/`);
    await page.locator('a.button', { hasText: ui(l).zone.seeOnMap }).click();
    await expect(page.locator('#btn-guide')).toHaveText(ui(l).tools.guide);
    await expect(page.locator('#sheet h2')).toHaveText(d.name);
  }
});

test('open, sealed, list and 404 pages log no errors and break no security rule', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy|Refused to/.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  for (const url of ['/es/', '/en/', '/pt/', '/404.html', `/es/${openNow[0].slug}/`, `/es/${sealedNow[0].slug}/`]) { await page.goto(url); await page.waitForLoadState('networkidle'); }
  await page.goto(`/en/${sealedNow[1].slug}/`);
  await page.click('#break');
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  await page.goto(`/pt/${sealedNow[2].slug}/?fecha=${openedOn(sealedNow[2])}`);
  await expect(page.locator('#zone')).toHaveAttribute('data-state', 'open');
  expect(problems).toEqual([]);
});

test('every page has its own title and description, canonical to itself, hreflang for the three languages and x-default, and og data; only sealed pages and the 404 say noindex', () => {
  for (const l of LANGS) {
    const titles: string[] = [], descs: string[] = [];
    const pages = [{ file: dist(l, 'index.html'), path: `/${l}/`, slug: '', state: 'list' }, ...DOMAINS.map((d) => ({ file: pageOf(l, d.slug), path: `/${l}/${d.slug}/`, slug: d.slug, state: dueNow(d) ? 'open' : 'sealed' }))];
    for (const p of pages) {
      const h = read(p.file), id = `${l}${p.path}`;
      const title = /<title>(.*?)<\/title>/.exec(h)![1], desc = /<meta name="description" content="([^"]*)"/.exec(h)![1];
      const canonical = /<link rel="canonical" href="([^"]+)"/.exec(h)![1];
      const hreflang = Object.fromEntries([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
      const og = Object.fromEntries([...h.matchAll(/<meta property="og:(\w+)" content="([^"]*)"/g)].map((m) => [m[1], m[2]]));
      titles.push(title); descs.push(desc);
      expect(canonical, id).toBe(`${SITE}${p.path}`);
      expect(hreflang, id).toEqual({ es: `${SITE}/es/${p.slug}${p.slug ? '/' : ''}`, en: `${SITE}/en/${p.slug}${p.slug ? '/' : ''}`, pt: `${SITE}/pt/${p.slug}${p.slug ? '/' : ''}`, 'x-default': `${SITE}/es/${p.slug}${p.slug ? '/' : ''}` });
      expect(og, id).toMatchObject({ url: canonical, locale: OG_LOCALE[l], image: `${SITE}/share.jpg`, title, description: desc });
      expect(/name="robots"/.test(h), id).toBe(p.state === 'sealed');
      if (p.slug) expect(title, id).toContain(esc(DOMAINS.find((d) => d.slug === p.slug)!.name));
    }
    expect(new Set(titles).size, l).toBe(titles.length);
    expect(new Set(descs).size, l).toBe(descs.length);
  }
  expect(read(dist('404.html'))).toContain('<meta name="robots" content="noindex">');
});

test('the sitemap lists the home, the three lists and the open zones only; robots.txt blocks nothing; deploy files send noindex and the 404 page', () => {
  const locs = [...read(dist('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = [`${SITE}/`, ...LANGS.map((l) => `${SITE}/${l}/`), ...LANGS.flatMap((l) => openNow.map((d) => `${SITE}/${l}/${d.slug}/`))];
  expect(locs.sort()).toEqual(expected.sort());
  expect(read(dist('robots.txt'))).not.toMatch(/^Disallow:/m);
  const headers = read(dist('_headers'));
  for (const path of ['/zone-text/*', '/details/*']) expect(headers).toMatch(new RegExp(`${path.replace('*', '\\*')}\\r?\\n  X-Robots-Tag: noindex`));
  expect(read('wrangler.jsonc')).toContain('"not_found_handling": "404-page"');
});

test('every internal link of the generated pages resolves to a file, and every page parses with no element moved or added', async ({ page }) => {
  const files = [...LANGS.flatMap((l) => [dist(l, 'index.html'), ...DOMAINS.map((d) => pageOf(l, d.slug))]), dist('404.html')];
  const broken: string[] = [];
  for (const f of files) for (const [, u] of read(f).matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const path = u.split(/[?#]/)[0];
    if (!existsSync(dist(path.endsWith('/') ? `${path}index.html` : path))) broken.push(`${f}: ${u}`);
  }
  expect(broken).toEqual([]);
  const bodies = files.map((f) => { const h = read(f); return h.slice(h.indexOf('<body>') + 6, h.lastIndexOf('</body>')); });
  const issues = await page.evaluate(({ bodies, VOID }) => bodies.map((b) => {
    const count = (re: RegExp) => { const c: Record<string, number> = {}; for (const m of b.matchAll(re)) { const k = m[1].toLowerCase(); c[k] = (c[k] ?? 0) + 1; } return c; };
    const opened = count(/<([a-zA-Z][\w-]*)[\s>/]/g), closed = count(/<\/([a-zA-Z][\w-]*)>/g);
    const t = document.createElement('template'); t.innerHTML = b;
    const parsed: Record<string, number> = {};
    for (const el of t.content.querySelectorAll('*')) parsed[el.localName] = (parsed[el.localName] ?? 0) + 1;
    const bad: string[] = [];
    for (const name of new Set([...Object.keys(opened), ...Object.keys(closed), ...Object.keys(parsed)])) {
      const want = opened[name] ?? 0;
      if (want !== (parsed[name] ?? 0) || (!VOID.includes(name) && want !== (closed[name] ?? 0))) bad.push(`${name}: opened ${opened[name] ?? 0}, closed ${closed[name] ?? 0}, parsed ${parsed[name] ?? 0}`);
    }
    return bad;
  }), { bodies, VOID });
  expect(files.flatMap((f, i) => issues[i].map((x) => `${f}: ${x}`))).toEqual([]);
});
