import { expect, test, type Page } from '@playwright/test';

const open = async (p: Page, url = '/?debug&fecha=2027-12-17') => { await p.goto(url); await p.waitForSelector('body.ready'); if (await p.locator('#intro').isVisible()) await p.click('#enter-all'); };
/** Counts what reaches the synthesizer. */
const spy = (p: Page) => p.evaluate(() => { const w = window as any, log: string[] = (w.heard = []), S = w.bw.Synth.prototype, { ui, scene } = S; S.ui = function (c: string) { log.push(c); ui.call(this, c); }; S.scene = function (c: any, g: number, x: number) { log.push(`${c.k}`); if (!(g > 0 && g <= 1 && Math.abs(x) <= 1)) throw new Error(`bad mix ${g} ${x}`); scene.call(this, c, g, x); }; });
const heard = (p: Page) => p.evaluate(() => (window as any).heard as string[]);

test('sound is off by default and creates no audio engine', async ({ page }) => {
  await page.addInitScript(() => { const A = window.AudioContext; (window as any).made = 0; window.AudioContext = class extends A { constructor(o?: AudioContextOptions) { super(o); (window as any).made++; } }; });
  await open(page); await spy(page); await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
  await page.click('#btn-index'); await page.click('#index [data-n="22"]'); await page.click('[data-scene]'); await page.waitForTimeout(3000);
  expect(await heard(page)).toEqual([]); expect(await page.evaluate(() => (window as any).made)).toBe(0);
  await page.click('#btn-sound'); await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'true'); expect(await page.evaluate(() => (window as any).made)).toBe(1);
});
test('the interface and the fight sound once it is on, and stop when it is off', async ({ page }) => {
  await open(page, '/?debug&fecha=2026-12-27'); await spy(page); await page.click('#btn-sound');
  const step = async (act: () => Promise<unknown>, cue: string) => { await page.waitForTimeout(90); await act(); expect(await heard(page)).toContain(cue); };
  await step(() => page.click('#btn-index'), 'open'); await step(() => page.fill('#index input', 'war'), 'type'); await step(() => page.click('#index [data-n="22"]'), 'sealed');
  await step(() => page.click('[data-break]'), 'break'); await step(() => page.click('[data-scene]'), 'approach');
  await page.waitForFunction(() => ['step', 'swing'].every((k) => (window as any).heard.includes(k)) && ['hit', 'block'].some((k) => (window as any).heard.includes(k)), undefined, { timeout: 25000 });
  await step(() => page.click('#sheet .close'), 'close'); await step(() => page.click('#btn-flat'), 'unroll'); await step(() => page.click('#zoom-in'), 'zoomIn'); await step(() => page.click('#btn-all'), 'breakAll');
  await page.waitForTimeout(90); await page.click('#btn-sound'); const n = (await heard(page)).length; expect((await heard(page)).at(-1)).toBe('off');
  await page.evaluate(() => (window as any).bw.select(22)); await page.waitForTimeout(2500); expect((await heard(page)).length).toBe(n);
});
test('the choice is remembered on the next visit', async ({ page }) => {
  await open(page); await page.click('#btn-sound'); await open(page); await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'true'); await page.mouse.click(700, 450);
  await expect.poll(() => page.evaluate(() => (window as any).bw.sound.ctx?.state)).toBe('running');
});
test('every cue is audible, finite and does not clip', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(async () => {
    const { Synth } = (window as any).bw, res: { name: string; peak: number; secs: number }[] = [];
    const run = async (name: string, play: (s: any) => void) => { const c = new OfflineAudioContext(2, 48000 * 6, 48000); const s = new Synth(c); void c.suspend(0.5).then(() => { play(s); void c.resume(); }); const b = await c.startRendering(); let peak = 0, end = 0; for (const x of [b.getChannelData(0), b.getChannelData(1)]) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (!(v <= peak)) peak = v; if (v > 0.003) end = Math.max(end, i); } res.push({ name, peak, secs: +(end / 48000 - 0.5).toFixed(2) }); };
    for (const c of ['on', 'off', 'enter', 'tick', 'hover', 'type', 'open', 'close', 'select', 'sealed', 'break', 'breakAll', 'mend', 'unroll', 'roll', 'zoomIn', 'zoomOut', 'approach']) await run(c, (s) => s.ui(c));
    const man = { suit: '#000000' }, all: Record<string, any> = { man, metal: { ...man, mat: 'metal', mask: '#ffffff', atk: 'beam', fx: '#a8ecff', fly: true }, hammer: { ...man, build: 'bulk', hold: ['hammer', '#ffffff'], atk: 'smash' }, sword: { ...man, hold: ['sword', '#ffffff'], atk: 'slash' }, gun: { ...man, hold: ['gun', '#ffffff'], atk: 'orb', fx: '#ffd080' }, bow: { ...man, hold: ['bow', '#ffffff'], atk: 'orb' }, fire: { ...man, atk: 'orb', fx: '#ff8a2a' }, magic: { ...man, atk: 'orb', fx: '#d86aff' }, dino: { ...man, build: 'dino' }, dog: { ...man, build: 'dog' }, kid: { ...man, build: 'kid' }, shield: { ...man, shield: '#ffffff' }, crystal: { ...man, mat: 'crystal' }, rock: { ...man, mat: 'rock' } };
    for (const [n, by] of Object.entries(all)) for (const k of ['step', 'dash', 'swing', 'hit', 'charge', 'launch', 'beam', 'fall', 'word', 'cloth', 'salute', 'cry']) await run(`${n} ${k}`, (s) => s.scene({ k, by, to: all.metal, h: by.build === 'dino' ? 1.5 : by.build === 'kid' ? 0.6 : 1 }, 1, 0));
    for (const pow of ['optic', 'fire', 'web', 'lightning', 'psychic', 'magnet', 'sonic', 'ice', 'magic', 'bomb', 'spark', 'light', 'plasma', 'hair']) for (const k of ['charge', 'launch', 'beam', 'hit']) await run(`${pow} ${k}`, (s) => s.scene({ k, by: { ...man, atk: 'orb', pow }, to: all.metal, h: 1 }, 1, 0));
    for (const n of ['man', 'shield', 'crystal', 'rock', 'metal']) for (const k of ['hit', 'block']) await run(`${k} on ${n}`, (s) => s.scene({ k, by: man, to: all[n], h: 1 }, 1, 0));
    return res;
  });
  console.log(out.map((o) => `${o.name}: ${o.peak.toFixed(3)} ${o.secs}s`).join('\n'));
  for (const o of out) { expect(o.peak, o.name).toBeGreaterThan(0.005); expect(o.peak, o.name).toBeLessThan(1); }
});
