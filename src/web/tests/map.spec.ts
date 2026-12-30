import { expect, test, type Page } from '@playwright/test';

const enter = async (p: Page, url = '/?debug&fecha=2026-12-27', safe = false) => {
  await p.goto(url);
  await p.waitForSelector('body.ready');
  if (await p.locator('#intro').isVisible()) await p.click(safe ? '#enter-safe' : '#enter-all');
};
const sealed = (p: Page) => p.locator('#index [data-n].sealed').count();

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

test('opens only the domains due on the given date', async ({ page }) => {
  await enter(page);
  expect(await sealed(page)).toBe(38);
  await enter(page, '/?fecha=2027-06-15');
  expect(await sealed(page)).toBe(19);
  await enter(page, '/?fecha=2027-12-17');
  expect(await sealed(page)).toBe(0);
  await expect(page.locator('.count strong')).toHaveText('0');
});

test('breaking one seal persists and resealing clears it', async ({ page }) => {
  await enter(page);
  await page.click('#btn-index');
  await page.click('#index [data-n="22"]');
  await expect(page.locator('#sheet')).toContainText('1 de enero de 2027');
  await page.click('[data-break]');
  await expect(page.locator('#sheet')).toContainText('Civil War');
  await enter(page);
  expect(await sealed(page)).toBe(37);
  await page.click('#btn-all'); expect(await sealed(page)).toBe(0);
  await page.click('#btn-all'); expect(await sealed(page)).toBe(38);
});

test('the answer before entering is remembered and can be changed', async ({ page }) => {
  await enter(page, '/?debug&fecha=2026-12-27', true);
  await page.reload(); await page.waitForSelector('body.entered');
  await expect(page.locator('#intro')).toBeHidden(); await expect(page.locator('#calendar')).not.toContainText('Doomsday');
  await page.click('#btn-about'); await expect(page.locator('#mode-now')).toContainText('sin nada de la película');
  await page.click('#btn-mode'); await expect(page.locator('#intro')).toBeVisible();
  await page.waitForSelector('body.ready'); await page.click('#enter-all');
  await page.reload(); await page.waitForSelector('body.entered');
  await expect(page.locator('#intro')).toBeHidden(); await expect(page.locator('#calendar')).toContainText('Doomsday');
});

test('breaking every seal persists until they are mended', async ({ page }) => {
  await enter(page); await page.click('#btn-all');
  await page.reload(); await page.waitForSelector('body.entered');
  expect(await sealed(page)).toBe(0); await expect(page.locator('#btn-all')).toHaveText('Volver a sellar');
  await page.click('#btn-all'); await page.reload(); await page.waitForSelector('body.entered');
  expect(await sealed(page)).toBe(38);
});

test('spoiler-free mode hides everything about the film', async ({ page }) => {
  await enter(page, '/?debug&fecha=2026-12-27', true);
  for (const n of [1, 5, 15, 19]) {
    await page.evaluate((k) => (window as any).bw.select(k), n);
    await expect(page.locator('#sheet .cinema')).toHaveCount(0);
  }
  await expect(page.locator('#calendar')).not.toContainText('Doomsday');
});

test('search finds film names and ignores accents, but keeps sealed origins hidden', async ({ page }) => {
  await enter(page);
  await page.click('#btn-index');
  const visible = page.locator('#index li:not([hidden]) [data-n]:visible');
  await page.fill('#index input', 'tierra salvaje');
  await expect(visible).toHaveCount(1); await expect(visible).toContainText('Greenland');
  await page.fill('#index input', 'utópolis'); await expect(visible).toHaveCount(1);
  await page.fill('#index input', 'inferno'); await expect(visible).toHaveCount(0);
  await expect(page.locator('#index .none')).toBeVisible();
});

test('clicking the globe selects the domain under the pointer, in both projections', async ({ page }) => {
  await enter(page);
  await page.waitForTimeout(5000);
  for (const flat of [false, true]) {
    if (flat) { await page.click('#btn-flat'); await page.waitForTimeout(3500); }
    const at = await page.evaluate(() => { const w = (window as any).bw.world; w.camera.spin = false; return w.project(19); });
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('#sheet h2')).toHaveText('Doomstadt');
    await expect(page).toHaveURL(/#\/doomstadt$/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#sheet')).toBeHidden();
    await page.waitForTimeout(1800);
  }
});

test('deep links and neighbour buttons navigate', async ({ page }) => {
  await enter(page, '/?fecha=2027-12-17#/egyptia');
  await expect(page.locator('#sheet h2')).toHaveText('Egyptia');
  await page.click('#sheet [data-go="5"]');
  await expect(page.locator('#sheet h2')).toHaveText('Technopolis');
  await expect(page.locator('#sheet h2')).toBeFocused();
});

test('works with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page, '/?debug&fecha=2027-12-17#/limbo');
  await expect(page.locator('#sheet h2')).toHaveText('Limbo');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).bw.world.scatter)).toBe(0);
});

test('the about dialog lists its links and Escape closes only it', async ({ page }) => {
  await enter(page);
  await page.evaluate((k) => (window as any).bw.select(k), 19);
  await expect(page.locator('#sheet')).toBeVisible();
  await page.click('#btn-about');
  await expect(page.locator('#about')).toBeVisible();
  for (const [text, href] of [['Ko-fi', 'https://ko-fi.com/bypabloc'], ['Buy Me a Coffee', 'https://buymeacoffee.com/bypablo'], ['Instagram', 'https://www.instagram.com/bypabloc/'], ['GitHub', 'https://github.com/bypabloc'], ['Ver el repositorio', 'https://github.com/bypabloc/battleworld']]) {
    const a = page.locator('#about .links a', { hasText: text });
    await expect(a).toHaveAttribute('href', href);
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(a).toHaveAttribute('target', '_blank');
  }
  await expect(page.locator('#about .links a', { hasText: 'Todas las zonas por mes' })).toHaveAttribute('href', '/es/');
  await expect(page.locator('#about .links a')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.locator('#about')).toBeHidden();
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#btn-about')).toBeFocused();
});

test('the tools bar stays inside a 360px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await enter(page);
  const boxes = await page.locator(':is(.tools, #travel) button:visible').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right, height: r.height })));
  expect(boxes).toHaveLength(13);
  for (const b of boxes) { expect(b.left).toBeGreaterThanOrEqual(0); expect(b.right).toBeLessThanOrEqual(360); expect(b.height).toBeGreaterThanOrEqual(44); }
  await page.setViewportSize({ width: 360, height: 480 });
  await page.click('#btn-about');
  await page.locator('#about').evaluate((d) => { d.scrollTop = d.scrollHeight; });
  expect(await page.locator('#about').evaluate((d) => d.scrollTop)).toBeGreaterThan(0);
  const close = await page.locator('#about .close').boundingBox();
  expect(close!.y).toBeGreaterThanOrEqual(0); expect(close!.y + close!.height).toBeLessThanOrEqual(480);
  await page.click('#about .close');
  await expect(page.locator('#about')).toBeHidden();
});

test('only the map can be left on screen, and everything comes back', async ({ page }) => {
  await enter(page); await page.evaluate((k) => (window as any).bw.select(k), 19); await expect(page.locator('#sheet')).toBeVisible();
  const rest = ['.masthead', '#calendar', '#travel', '#btn-index', '#btn-sound', '#sheet'], all = async (seen: boolean) => { for (const s of rest) await expect(page.locator(s)).toBeVisible({ visible: seen }); };
  await page.click('#btn-bare'); await all(false); await expect(page.locator('#btn-bare')).toBeVisible(); await expect(page.locator('#btn-bare')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#labels > *:visible')).toHaveCount(0);
  await page.click('#btn-bare'); await all(true); await expect(page.locator('#sheet h2')).toHaveText('Doomstadt');
  await page.keyboard.press('h'); await all(false); await page.keyboard.press('Escape'); await all(true);
});

test('arrows walk from one domain to the next and back', async ({ page }) => {
  await enter(page); await page.evaluate((k) => (window as any).bw.select(k), 19);
  const name = page.locator('#sheet h2'); await expect(name).toHaveText('Doomstadt');
  for (const [key, back, dir] of [['ArrowRight', 'ArrowLeft', 'right'], ['ArrowUp', 'ArrowDown', 'up']]) {
    await page.locator('#stage').focus(); await page.keyboard.press(key); await expect(name).not.toHaveText('Doomstadt'); const there = await name.textContent();
    await page.keyboard.press(back); await expect(name).toHaveText('Doomstadt');
    await page.click(`[data-dir="${dir}"]`); await expect(name).toHaveText(there!);
    await page.evaluate((k) => (window as any).bw.select(k), 19); await expect(name).toHaveText('Doomstadt');
  }
  await page.click('#btn-index'); await page.locator('#index input').focus(); await page.keyboard.press('ArrowRight'); await expect(name).toHaveText('Doomstadt');
});

test('the map turns on any axis and north can be put back', async ({ page }) => {
  await enter(page); await page.waitForTimeout(4500);
  const view = () => page.evaluate(() => ({ roll: 0, ...(window as any).bw.world.camera.view })), set = (v: object) => page.evaluate((x) => { const c = (window as any).bw.world.camera; c.spin = false; c.fly = null; c.view = { zoom: 0, lat: 0, lon: 0, ...x }; }, v);
  const drag = async (dx: number, dy: number, button: 'left' | 'right' = 'left') => { const b = (await page.locator('#stage').boundingBox())!, x = b.x + b.width / 2 + (button === 'right' ? 160 : 0), y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down({ button }); await page.mouse.move(x + dx, y + dy, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up({ button }); };
  await set({ lat: 70 }); await drag(0, 220); await page.waitForTimeout(1500);
  const over = await view(); expect(Math.abs(over.lon)).toBeGreaterThan(90); expect(Math.abs(over.roll)).toBeGreaterThan(90); // went over the pole
  await page.click('#btn-north'); await expect.poll(async () => Math.abs((await view()).roll)).toBeLessThan(1);
  await set({}); await drag(0, 150, 'right'); expect(Math.abs((await view()).roll)).toBeGreaterThan(20);
  await page.click('#btn-flat'); await page.waitForTimeout(2500); await set({ zoom: 0.3 }); await drag(-200, 0); expect((await view()).lon).toBeGreaterThan(5);
});

test('lighter copies are made under the security policy of the live site', async ({ page }) => {
  const res = await page.goto('/?debug&fecha=2027-12-31'); expect(res!.headers()['content-security-policy']).toContain('wasm-unsafe-eval');
  await page.waitForSelector('body.ready');
  await expect.poll(() => page.evaluate(() => Math.max(...(window as any).bw.world.landmarks.props.map((q: any) => q.mesh.geometry.userData.levels?.length ?? 0))), { timeout: 40_000 }).toBeGreaterThan(1);
});
