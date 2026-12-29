// Copies research/domains/<slug>/domain.json into public/details, dropping fields the app does not use, and adds comics.json as "reading".
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const from = '../../research/domains', to = 'public/details';
mkdirSync(to, { recursive: true });
let ok = 0;
for (const e of readdirSync(from, { withFileTypes: true })) {
  const f = `${from}/${e.name}/domain.json`, g = `${from}/${e.name}/comics.json`;
  if (!e.isDirectory() || !existsSync(f)) continue;
  const { visual: _visual, ...d } = JSON.parse(readFileSync(f, 'utf8'));
  writeFileSync(`${to}/${e.name}.json`, JSON.stringify(existsSync(g) ? { ...d, reading: JSON.parse(readFileSync(g, 'utf8')) } : d)); ok++;
}
console.log(`${ok} dominios sincronizados`);
