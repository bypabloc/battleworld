import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { DOMAINS } from '../src/data/domains';
import { SCENES } from '../src/scene/cast';

test('every domain has a cast of at least three and a line about it', () => {
  const { zones } = JSON.parse(readFileSync('locales/es/domains.json', 'utf8'));
  for (const d of DOMAINS) { const s = SCENES[d.n]; expect(zones[d.slug]?.scene, d.name).toBeTruthy(); expect(s.cast.length, d.name).toBeGreaterThanOrEqual(3); expect(new Set(s.cast.map((c) => c.name)).size).toBe(s.cast.length); }
});
test('the cast of an open domain moves, is named up close and stays hidden while sealed', async ({ page }) => {
  await page.goto('/?debug&fecha=2026-12-27'); await page.waitForSelector('body.ready'); await page.click('#enter-all'); await page.waitForTimeout(4500);
  const tags = () => page.evaluate(() => (window as any).bw.world.castTags(19).map((t: any) => [Math.round(t.x), Math.round(t.y)]).join());
  await page.evaluate(() => (window as any).bw.select(22)); await expect(page.locator('[data-scene]')).toHaveCount(0);
  await page.evaluate(() => (window as any).bw.select(19)); await page.click('[data-scene]'); await expect(page.locator('#labels .who.on').first()).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(1500); const a = await tags(); await page.waitForTimeout(3500); expect(await tags()).not.toBe(a);
});
test('the cast stands still with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/?debug&fecha=2026-12-27'); await page.waitForSelector('body.ready'); await page.click('#enter-all');
  await page.evaluate(() => (window as any).bw.select(19)); await page.click('[data-scene]'); await expect(page.locator('#labels .who.on').first()).toBeVisible();
  await page.waitForFunction((count) => (window as any).bw.world.castTags(19).length === count, SCENES[19].cast.length, { timeout: 20000 }); // figures arrive one by one from the workers
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const tags = () => page.evaluate(() => JSON.stringify((window as any).bw.world.castTags(19))); const a = await tags(); await page.waitForTimeout(800); expect(await tags()).toBe(a);
});
