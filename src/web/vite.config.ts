import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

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

/** The security policy of the live site, so that the preview and its tests fail wherever the site would. */
const policy = /Content-Security-Policy: (.+)/.exec(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'))![1].trim();

export default defineConfig({
  preview: { headers: { 'Content-Security-Policy': policy } },
  base: './',
  define: { __COMMITS__: JSON.stringify(commits()) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
