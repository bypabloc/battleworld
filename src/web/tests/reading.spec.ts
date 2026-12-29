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
  await expect(page.locator('#route li')).toHaveCount(5);
  await page.locator('#route [data-zone]').nth(1).click();
  await expect(page.locator('#guide')).toBeHidden();
  await expect(page.locator('.reading .first')).toBeVisible();
});
