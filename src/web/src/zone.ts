/**
 * Script of the zone pages. Opens a sealed page when its date has come, when the zone was broken on the map or when every zone is open,
 * and breaks the seal from the page. Uses only the calendar rule; it never loads the map.
 * @author Pablo Contreras
 * @date 2026/12/30
 */
import { dateFrom, isDue } from './data/calendar';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const main = document.getElementById('zone');
if (main) {
  const n = +main.dataset.n!, lang = main.dataset.lang!, slug = main.dataset.slug!;
  const text = document.getElementById('zone-text')!, status = main.querySelector<HTMLElement>('.status')!, date = main.querySelector<HTMLElement>('.date')!, title = document.querySelector<HTMLElement>('h1');
  const button = document.getElementById('break') as HTMLButtonElement | null;
  const due = isDue(n, dateFrom(new URLSearchParams(location.search).get('fecha')));
  const broken = (): number[] => { try { const v = JSON.parse(read('bw:broken') ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const load = async () => { const r = await fetch(`/zone-text/${lang}/${slug}.txt`); if (!r.ok) throw new Error(`zone text ${r.status}`); return r.text(); };
  const show = (html: string) => { text.innerHTML = html; main!.dataset.state = 'open'; status.textContent = ''; if (due) date.textContent = main!.dataset.since!; else date.hidden = true; if (button) button.hidden = true; };
  const fail = () => { status.textContent = main!.dataset.error!; if (button) button.hidden = false; };

  if (main.dataset.state === 'sealed') {
    if (due || broken().includes(n) || read('bw:all') === '1') {
      load().then(show, fail);
    } else if (button) {
      button.hidden = false;
    }
  }
  button?.addEventListener('click', () => {
    load().then((html) => {
      show(html);
      write('bw:broken', JSON.stringify([...new Set([...broken(), n])]));
      status.textContent = main.dataset.opened!;
      title?.focus();
    }, fail);
  });
}
