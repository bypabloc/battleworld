import { expect, test } from '@playwright/test';

test('a zone lists its comics, with a first pick and sources', async ({ page }) => {
  await page.goto('./#/greenland'); await page.waitForSelector('body.ready'); await page.click('#enter-safe');
  const box = page.locator('.reading');
  await expect(box.locator('.first')).toContainText('Planet Hulk');
  await expect(box.locator('.first .src a')).toHaveAttribute('href', /^https:/);
});

test('the reading guide leads to a zone', async ({ page }) => {
  await page.goto('./'); await page.waitForSelector('body.ready'); await page.click('#enter-safe');
  await page.click('#btn-guide');
  await expect(page.locator('#route li')).toHaveCount(3);
  await expect(page.locator('#favorites li')).toHaveCount(6);
  await page.locator('#favorites [data-zone]').first().click();
  await expect(page.locator('#guide')).toBeHidden();
  await expect(page.locator('.reading .first')).toBeVisible();
});

test('the toolbar stays clear of both panels', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./#/greenland'); await page.waitForSelector('body.ready'); await page.click('#enter-safe');
  await expect(page.locator('#sheet')).toBeVisible(); await page.click('#btn-index');
  // The panels slide in, slowly on a software renderer: measure once both have arrived.
  await expect(async () => {
    const index = (await page.locator('#index').boundingBox())!, sheet = (await page.locator('#sheet').boundingBox())!;
    expect(index.x).toBeGreaterThanOrEqual(-1); expect(sheet.x + sheet.width).toBeLessThanOrEqual(1441);
    const buttons = await page.locator(':is(.tools, #travel) button:visible').all(); expect(buttons).toHaveLength(17);
    for (const b of buttons) { const q = (await b.boundingBox())!; expect(q.x).toBeGreaterThanOrEqual(index.x + index.width); expect(q.x + q.width).toBeLessThanOrEqual(sheet.x); }
  }).toPass({ timeout: 60_000 });
  await page.screenshot({ path: 'test-results/toolbar.png' });
});
