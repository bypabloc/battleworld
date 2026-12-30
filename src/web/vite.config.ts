import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** Last commit of each zone's research; zones with unsaved changes are left out, since no commit holds them yet. */
function commits() {
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n');
  const slug = /research\/domains\/([^/]+)\/(?:domain|comics)\.json/, out: Record<string, { id: string; date: string }> = {};
  try {
    let id = '', date = '';
    for (const l of git('log', '--format=@%H %cd', '--date=format:%Y/%m/%d', '--name-only', '--', ':/research/domains')) {
      if (l[0] === '@') [id, date] = l.slice(1).split(' ');
      const s = slug.exec(l)?.[1]; if (s) out[s] ??= { id, date };
    }
    for (const l of git('status', '--porcelain', '-uall', '--', ':/research/domains')) { const s = slug.exec(l)?.[1]; if (s) delete out[s]; }
  } catch { /* built outside the repository */ }
  return out;
}

/** Commit the build comes from; "-dirty" when src/web has changes no commit holds yet. Empty outside the repository. */
function version() {
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).trim();
  try { return git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', '.') ? '-dirty' : ''); } catch { return ''; }
}

/** The security policy of the live site, so that the preview and its tests fail wherever the site would. */
const policy = /Content-Security-Policy: (.+)/.exec(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'))![1].trim();

/** Writes the Spanish texts into index.html, for the first paint and for readers without JavaScript; src/i18n/ swaps them later. */
function pageTexts(): Plugin {
  return { name: 'page-texts', transformIndexHtml: { order: 'pre', handler(html) {
    const ui = JSON.parse(readFileSync(new URL('./locales/es/ui.json', import.meta.url), 'utf8'));
    const text = (key: string): string => { const v = key.split('.').reduce((o, k) => o?.[k], ui); if (typeof v !== 'string') throw new Error(`index.html: no text for ${key}`); return v; };
    return html.replace(/( data-i18n="([^"]+)"[^>]*>)(?=<\/)/g, (_, tag, key) => tag + text(key))
      .replace(/ data-i18n-attr="([^"]+)"/g, (all, pairs: string) => all + pairs.split(' ').map((p) => { const [name, key] = p.split(':'); return ` ${name}="${text(key).replaceAll('"', '&quot;')}"`; }).join(''));
  } } };
}

export default defineConfig({
  plugins: [pageTexts()],
  preview: { headers: { 'Content-Security-Policy': policy } },
  base: '/',
  define: { __COMMITS__: JSON.stringify(commits()), __VERSION__: JSON.stringify(version()) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: { main: fileURLToPath(new URL('index.html', import.meta.url)), zone: fileURLToPath(new URL('zone.html', import.meta.url)) } } },
});
