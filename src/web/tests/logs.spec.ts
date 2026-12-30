import { expect, test, type Page } from '@playwright/test';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const url = '/?debug&fecha=2026-12-27';
const ready = async (p: Page, to: string) => { await p.goto(to); await p.waitForSelector('body.ready'); };
const stored = (p: Page) => p.evaluate(() => localStorage.getItem('bw:logs'));
const copy = async (p: Page, sel = '#btn-logs') => { await p.click(sel); await expect(p.locator(sel)).toHaveText('Copiado'); return p.evaluate(() => navigator.clipboard.readText()); };
const noWebgl = () => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type: string, ...a: unknown[]) { return type.includes('webgl') ? null : get.call(this, type, ...a); } as any;
};

test('without the cookie nothing is logged, the log is not downloaded and there is no button', async ({ page }) => {
  const chunk: string[] = [];
  page.on('request', (r) => { if (/\/assets\/logs-/.test(r.url())) chunk.push(r.url()); });
  await ready(page, url);
  await expect(page.locator('#btn-logs')).toHaveCount(0);
  expect(await stored(page)).toBeNull();
  expect(chunk).toEqual([]);
});

test('?logs=1 turns it on, keeps the other parameters and the hash, and ?logs=0 turns it off', async ({ page, context }) => {
  await ready(page, '/?debug&fecha=2026-12-27&logs=1#/doomstadt');
  await expect(page.locator('#btn-logs')).toBeVisible();
  const u = new URL(page.url());
  expect(u.searchParams.has('logs')).toBe(false); expect(u.searchParams.get('fecha')).toBe('2026-12-27'); expect(u.searchParams.has('debug')).toBe(true); expect(u.hash).toBe('#/doomstadt');
  await page.reload(); await page.waitForSelector('body.ready');
  await expect(page.locator('#btn-logs')).toBeVisible();
  expect((await context.cookies()).map((c) => c.name)).toContain('bw_logs');
  await ready(page, '/?logs=0');
  await expect(page.locator('#btn-logs')).toHaveCount(0);
  expect(await stored(page)).toBeNull();
  expect((await context.cookies()).find((c) => c.name === 'bw_logs')).toBeUndefined();
});

test('the copied text has the four stages, the browser, the screen, the GPU, both files with times and the version', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  const text = await copy(page);
  for (const s of ['materiales y mapa', 'escena', 'programas', 'planeta listo']) expect(text).toMatch(new RegExp(`${s}: \\d+ ms → \\d+ ms`));
  expect(text).toMatch(/Registro de carga · \d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}/);
  expect(text).toMatch(/Navegador: Mozilla/);
  expect(text).toMatch(/Pantalla: \d+x\d+ @\d/);
  expect(text).toMatch(/GPU: (?!sin dato)\S/);
  expect(text).toMatch(/terrain\.bin: \d+ ms, \d+ KB/);
  expect(text).toMatch(/relief\.webp: \d+ ms, \d+ KB/);
  expect(text).toMatch(/Versión publicada: [0-9a-f]{7,}(-dirty)?/);
});

test('a load left before it ends is shown as "no terminó" with its last stage on the next visit', async ({ page }) => {
  await page.route('**/geo/terrain.bin', () => {});
  await page.goto(`${url}&logs=1`, { waitUntil: 'commit' });
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('bw:logs') ?? '[]')[0]?.stages.length ?? 0)).toBeGreaterThan(0);
  await page.goto('about:blank');
  await page.unroute('**/geo/terrain.bin');
  await ready(page, url);
  expect(await copy(page)).toMatch(/no terminó \(última etapa: materiales y mapa\)/);
});

test('a tab killed without pagehide is shown as "no terminó"', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  await page.evaluate(() => localStorage.setItem('bw:logs', JSON.stringify([{ page: 'dead0000', at: Date.now() - 600_000, seen: Date.now() - 300_000, done: null, left: false, url: location.href, version: 'old', ua: 'Navegador viejo', screen: '800x600 @1', cores: 4, memory: 8, gpu: null, quality: [], stages: [['map', 120, null]], ready: null, pause: null, files: {}, fps: { frames: 0, secs: 0, low: null }, errors: [] }])));
  await page.reload(); await page.waitForSelector('body.ready');
  const text = await copy(page);
  expect(text).toContain('Navegador viejo');
  expect(text).toMatch(/no terminó \(última etapa: materiales y mapa\)/);
});

test('without WebGL the button works and the error is in the copied text', async ({ page }) => {
  await page.addInitScript(noWebgl);
  await page.goto(`${url}&logs=1`); await page.waitForSelector('body.no-webgl');
  const text = await copy(page);
  expect(text).toContain('falló');
  expect(text).toMatch(/Errores:\r?\n {2}(?!ninguno)\S.*WebGL/);
});

test('with terrain.bin missing (404) the button works and the error is in the copied text', async ({ page }) => {
  await page.route('**/geo/terrain.bin', (r) => r.fulfill({ status: 404, body: 'not found' }));
  await page.goto(`${url}&logs=1`); await page.waitForSelector('body.no-webgl');
  const text = await copy(page);
  expect(text).toContain('falló');
  expect(text).toMatch(/Errores:\r?\n {2}(?!ninguno)\S/);
});

test('a returning visitor sees the button while the planet loads, and a click works then', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  await page.evaluate(() => localStorage.setItem('bw:mode', 'all'));
  await page.route('**/geo/terrain.bin', () => {});
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('#btn-logs')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/ready/);
  expect(await copy(page)).toContain('en curso');
});

test('the button works in the intro, in the about dialog and in the guide', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  await expect(page.locator('#intro')).toBeVisible();
  await expect(page.locator('#intro #btn-logs')).toHaveCount(1);
  await copy(page);
  await expect(page.locator('#btn-logs')).toHaveText('Copiar logs');
  await page.click('#enter-all'); await page.waitForSelector('body.entered');
  await page.click('#btn-about'); await expect(page.locator('#about #btn-logs')).toHaveCount(1);
  await copy(page);
  await page.keyboard.press('Escape'); await expect(page.locator('#about')).toBeHidden();
  await expect(page.locator('#btn-logs')).toHaveText('Copiar logs');
  await page.click('#btn-guide'); await expect(page.locator('#guide #btn-logs')).toHaveCount(1);
  await copy(page);
});

test('when the clipboard refuses, the text is selected in a box and the map keys stay out of it', async ({ page }) => {
  await page.addInitScript(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('refused', 'NotAllowedError')); });
  await ready(page, `${url}&logs=1`);
  await page.click('#enter-all');
  await page.evaluate(() => (window as any).bw.select(19));
  await page.waitForTimeout(2500);
  await page.evaluate(() => { (window as any).bw.world.camera.spin = false; });
  await page.click('#btn-logs');
  await expect(page.locator('.logs-box')).toBeVisible();
  const area = page.locator('.logs-box textarea');
  await expect(area).toBeFocused();
  const sel = () => area.evaluate((a: HTMLTextAreaElement) => [a.selectionStart, a.selectionEnd, a.value.length]);
  const full = await sel();
  expect(full[0]).toBe(0); expect(full[1]).toBe(full[2]); expect(full[2]).toBeGreaterThan(100);
  const state = () => page.evaluate(() => JSON.stringify([(window as any).bw.world.camera.view, document.querySelector('#sheet h2')?.textContent, document.body.className]));
  const before = await state();
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'h', 'q', 'e']) await page.keyboard.press(k);
  await page.waitForTimeout(500);
  expect(await state()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('.logs-box')).toBeHidden();
  await expect(page.locator('#sheet')).toBeVisible(); await expect(page.locator('#sheet h2')).toHaveText('Doomstadt');
});

test('only the last five loads are kept', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('bw:logs')!)[0];
    localStorage.setItem('bw:logs', JSON.stringify(Array.from({ length: 7 }, (_, i) => ({ ...base, page: `old${i}`, at: 1e12 + i, seen: 1e12 + i, done: 'ready' }))));
  });
  await page.reload(); await page.waitForSelector('body.ready');
  const list = JSON.parse((await stored(page))!);
  const pages: string[] = list.map((l: { page: string }) => l.page);
  expect(list).toHaveLength(5);
  for (const old of ['old0', 'old1', 'old2']) expect(pages).not.toContain(old);
  for (const kept of ['old3', 'old6']) expect(pages).toContain(kept);
});

test('when the log script cannot be downloaded the map still becomes ready', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  await page.route(/\/assets\/logs-.*\.js/, (r) => r.abort());
  await page.evaluate(() => localStorage.removeItem('bw:logs'));
  await ready(page, url);
  await expect(page.locator('#btn-logs')).toHaveCount(0);
  expect(await stored(page)).toBeNull();
});

test('losing the WebGL context is recorded', async ({ page }) => {
  await ready(page, `${url}&logs=1`);
  await page.evaluate(() => { (window as any).bw.world.renderer.getContext().getExtension('WEBGL_lose_context').loseContext(); });
  await expect.poll(() => stored(page)).toContain('webglcontextlost');
});
