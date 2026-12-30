// Smoke test of a published build: node tests/live.mjs <url> <screenshot> [public]. With public, the name is looked up at
// 1.1.1.1 instead of the machine's DNS, to tell a stale local cache from a broken site.
import { chromium } from '@playwright/test';
import { Resolver } from 'node:dns/promises';
const [url, out, pub] = process.argv.slice(2), host = new URL(url).hostname, dns = new Resolver(); dns.setServers(['1.1.1.1']);
const map = pub ? [`--host-resolver-rules=MAP ${host} ${(await dns.resolve4(host))[0]}`] : [];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: [...map, '--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), bad = []; p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); }); p.on('pageerror', (e) => bad.push(String(e))); p.on('requestfailed', (r) => bad.push(r.url()));
const t = Date.now(); await p.goto(url); await p.waitForSelector('body.ready', { timeout: 60000 }); console.log('ready ms', Date.now() - t);
await p.click('#enter-all'); await p.waitForTimeout(5000); await p.click('#btn-index'); await p.click('#index [data-n="19"]'); await p.waitForTimeout(1500); await p.click('[data-scene]'); await p.waitForTimeout(3500); console.log('cast', await p.locator('#labels .who.on').allTextContents());
console.log('wasm', await p.evaluate(() => WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(() => 'ok', (e) => 'BLOCKED, every mesh is drawn whole: ' + e)));
console.log('sheet', await p.locator('#sheet h2').textContent(), 'people', await p.locator('#sheet .people li').count(), 'problems', JSON.stringify(bad)); await p.screenshot({ path: out }); await b.close();
