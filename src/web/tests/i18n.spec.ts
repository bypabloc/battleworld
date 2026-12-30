import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { DOMAINS } from '../src/data/domains';
import { LANG_INFO, LANGS } from '../src/i18n/langs';

const ui = (l: string) => JSON.parse(readFileSync(`locales/${l}/ui.json`, 'utf8'));
const zones = (l: string) => JSON.parse(readFileSync(`locales/${l}/domains.json`, 'utf8')).zones;
const open = async (p: Page, url: string) => { await p.goto(url); await p.waitForSelector('body.ready'); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); };
/** A key without text is shown as the key itself. */
const KEY = new RegExp(`\\b(${Object.keys(ui('es')).join('|')})\\.[a-z][A-Za-z]+\\b|\\{\\{`);

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

for (const l of LANGS) test(`every part of the page speaks ${l}`, async ({ page }) => {
  await open(page, `/?debug&fecha=2026-12-27&lang=${l}`); const x = ui(l);
  await expect(page.locator('html')).toHaveAttribute('lang', LANG_INFO[l].tag); await expect(page).toHaveTitle(x.meta.title);
  await expect(page.locator('#btn-guide')).toHaveText(x.tools.guide); await expect(page.locator('#stage')).toHaveAttribute('aria-label', x.meta.stage);
  await page.evaluate(() => (window as any).bw.select(22));
  await expect(page.locator('#sheet .seal')).toContainText({ es: '1 de enero de 2027, en 5 días', en: 'January 1, 2027, in 5 days', pt: '1 de janeiro de 2027, daqui a 5 dias' }[l]);
  for (const d of [DOMAINS.find((k) => k.n === 19)!, DOMAINS.find((k) => k.n === 1)!]) {
    await page.evaluate((n) => (window as any).bw.select(n), d.n);
    await expect(page.locator('#sheet .lead')).toHaveText(zones(l)[d.slug].text); await expect(page.locator('#sheet .plot li').first()).toBeVisible();
    expect(await page.locator('#sheet').innerText()).not.toMatch(KEY);
  }
  await page.click('#btn-guide'); await expect(page.locator('#favorites li')).toHaveCount(6);
  expect(await page.locator('body').innerText()).not.toMatch(KEY);
});

test('changing the language keeps the chosen domain and is remembered', async ({ page }) => {
  await open(page, '/?debug&fecha=2026-12-27&lang=es'); await page.evaluate(() => (window as any).bw.select(19));
  await page.click('#btn-lang'); await page.click('#lang-menu [data-lang="en"]'); await expect(page.locator('#lang-menu')).toBeHidden();
  await expect(page.locator('#btn-guide')).toHaveText(ui('en').tools.guide); await expect(page.locator('#btn-lang')).toHaveText('EN');
  await expect(page.locator('#sheet h2')).toHaveText('Doomstadt'); await expect(page.locator('#sheet .lead')).toHaveText(zones('en').doomstadt.text);
  await expect(page).toHaveURL(/fecha=2026-12-27#\/doomstadt$/);
  await page.reload(); await page.waitForSelector('body.entered'); await expect(page.locator('#btn-guide')).toHaveText(ui('en').tools.guide);
});

test('the language menu works with the keyboard and leaves the map alone', async ({ page }) => {
  await open(page, '/?debug&fecha=2026-12-27&lang=es'); await page.evaluate(() => (window as any).bw.select(19));
  const menu = page.locator('#lang-menu'), item = (l: string) => menu.locator(`[data-lang="${l}"]`);
  await page.focus('#btn-lang'); await page.keyboard.press('Enter'); await expect(item('es')).toBeFocused(); await expect(item('es')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowUp'); await expect(item('pt')).toBeFocused();
  await page.keyboard.press('Escape'); await expect(menu).toBeHidden(); await expect(page.locator('#btn-lang')).toBeFocused(); await expect(page.locator('#sheet h2')).toHaveText('Doomstadt');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await expect(page.locator('#btn-guide')).toHaveText(ui('en').tools.guide); await expect(page.locator('#sheet h2')).toHaveText('Doomstadt');
  await page.click('#btn-lang'); await expect(menu).toBeVisible(); await page.locator('#sheet h2').click(); await expect(menu).toBeHidden();
});

test('the browser language is used on the first visit, and Spanish when it is not offered', async ({ browser }) => {
  for (const [locale, l] of [['pt-PT', 'pt'], ['en-GB', 'en'], ['fr-FR', 'es']]) {
    const c = await browser.newContext({ locale }), p = await c.newPage(); await p.goto('http://localhost:4173/');
    await expect(p.locator('#intro-title')).toHaveText(ui(l).intro.title); await c.close();
  }
});

test('the tools fit a 360px screen in every language', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const l of LANGS) {
    await open(page, `/?debug&fecha=2026-12-27&lang=${l}`);
    await page.click('#btn-lang');
    const boxes = await page.locator(':is(.tools, #travel) button:visible, #lang-menu').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right })));
    for (const b of boxes) { expect(b.left, l).toBeGreaterThanOrEqual(0); expect(b.right, l).toBeLessThanOrEqual(360); }
  }
});
