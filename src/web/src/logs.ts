import type { LoadStage, World } from './scene/world';
import { t } from './i18n';

/**
 * Private load log, on only in browsers that carry the bw_logs cookie. It keeps the last loads in localStorage and copies them as text; nothing is sent anywhere.
 * Every export swallows its own errors: a failing log must never stop the map.
 * @author Pablo Contreras
 * @date 2026/12/30
 */
declare const __VERSION__: string;

const KEY = 'bw:logs', KEEP = 5, BEAT = 3000, STALE = 10000, MAX_ERRORS = 10, FILES = ['terrain.bin', 'relief.webp'];
const pageId = Math.random().toString(36).slice(2, 10);

/** Times are ms since the page opened; `at` and `seen` are wall-clock ms. `left` is set when the page is hidden before its load ends. */
interface Load {
  page: string; at: number; seen: number; done: 'ready' | 'failed' | null; left: boolean;
  url: string; version: string; ua: string; screen: string; cores: number | null; memory: number | null; gpu: string | null;
  quality: [number, number][];
  stages: [LoadStage, number, number | null][];
  ready: number | null; pause: number | null; scenery?: { first: number | null; last: number | null };
  files: Record<string, [number, number | null]>;
  fps: { frames: number; secs: number; low: number | null };
  errors: string[];
}

const show = (v: unknown) => (v === null || v === undefined || v === '' ? t('logs.none') : String(v));
const ms = (v: number | null | undefined) => (v == null ? t('logs.none') : `${Math.round(v)} ms`);
const stamp = (at: number) => {
  const d = new Date(at), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
/** Wraps a hook so that a bug in the log is reported and then ignored. */
const safe = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A): R | undefined => {
  try { return fn(...a); } catch (e) { console.error('load log', e); return undefined; }
};

function stored(): Load[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

function describe(l: Load, now: number) {
  const last = l.stages.at(-1), mine = l.page === pageId;
  const interrupted = l.done === null && (l.left || (!mine && now - l.seen > STALE));
  const state = l.done === 'ready' ? t('logs.done') : l.done === 'failed' ? t('logs.failed')
    : interrupted ? `${t('logs.interrupted')} (${t('logs.lastStage')}: ${last ? t(`logs.stage.${last[0]}`) : t('logs.none')})` : t('logs.running');
  const stages = l.stages.length ? l.stages.map(([name, start, end]) => `  ${t(`logs.stage.${name}`)}: ${ms(start)} → ${ms(end)}`) : [`  ${t('logs.none')}`];
  const quality = l.quality.map(([at, q], i) => (i ? `${q} (${ms(at)})` : `${q}`)).join(' → ') || t('logs.none');
  const files = FILES.map((f) => { const d = l.files[f]; return `  ${f}: ${ms(d?.[0])}, ${d?.[1] ? `${Math.round(d[1] / 1024)} KB` : t('logs.none')}`; });
  const fps = l.fps.secs ? `${t('logs.average')} ${Math.round(l.fps.frames / l.fps.secs)}, ${t('logs.lowest')} ${l.fps.low}` : t('logs.none');
  const errors = l.errors.length ? l.errors.map((e) => `  ${e}`) : [`  ${t('logs.noErrors')}`];
  return [
    `${stamp(l.at)} · ${state}`,
    `${t('logs.url')}: ${show(l.url)}`,
    `${t('logs.version')}: ${show(l.version)}`,
    `${t('logs.browser')}: ${show(l.ua)}`,
    `${t('logs.screen')}: ${show(l.screen)} · ${t('logs.cores')}: ${show(l.cores)} · ${t('logs.memory')}: ${l.memory == null ? t('logs.none') : `${l.memory} GB`} · ${t('logs.gpu')}: ${show(l.gpu)}`,
    `${t('logs.stages')}:`, ...stages,
    `${t('logs.ready')}: ${ms(l.ready)} · ${t('logs.pause')}: ${ms(l.pause)}`,
    `${t('logs.zoneFirst')}: ${ms(l.scenery?.first)}, ${t('logs.zoneLast')}: ${ms(l.scenery?.last)}`,
    `${t('logs.files')}:`, ...files,
    `${t('logs.quality')}: ${quality}`,
    `${t('logs.fps')}: ${fps}`,
    `${t('logs.errors')}:`, ...errors,
  ].join('\n');
}

/** Starts this page's load record. Called before World exists, so that start-up failures are kept too. */
export function startLog() {
  const cur: Load = {
    page: pageId, at: Date.now(), seen: Date.now(), done: null, left: false, url: location.href, version: __VERSION__, ua: navigator.userAgent,
    screen: `${screen.width}x${screen.height} @${devicePixelRatio}`, cores: navigator.hardwareConcurrency ?? null,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null, gpu: null,
    quality: [], stages: [], ready: null, pause: null, scenery: { first: null, last: null }, files: {}, fps: { frames: 0, secs: 0, low: null }, errors: [],
  };
  let frames = 0;

  /** Writes this page's record next to the other tabs' records, keeping the newest KEEP loads. */
  const save = () => {
    let list: Load[] = [];
    try {
      list = [cur, ...stored().filter((l) => l.page !== pageId)].sort((a, b) => b.at - a.at).slice(0, KEEP);
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch { /* private mode: the copy still has this page's load */ }
    return list;
  };
  const note = (msg: string) => {
    const m = msg.slice(0, 300);
    if (m && m !== cur.errors.at(-1) && cur.errors.length < MAX_ERRORS) { cur.errors.push(m); save(); }
  };
  const readFiles = () => {
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (const f of FILES) { const e = res.filter((r) => r.name.endsWith(`/geo/${f}`)).at(-1); if (e) cur.files[f] = [Math.round(e.duration), e.encodedBodySize || null]; }
  };
  const end = (at: number) => { const s = cur.stages.at(-1); if (s && s[2] === null) s[2] = at; };
  const finish = (state: 'ready' | 'failed') => {
    if (cur.done) return;
    const at = performance.now(); end(at); cur.done = state; cur.seen = Date.now(); frames = 0;
    if (state === 'ready') cur.ready = at;
    readFiles(); save();
  };

  save();
  // From beforeunload on, the browser aborts the pending downloads: those aborts are the interruption, not errors.
  let leaving = false;
  const leave = () => { leaving = true; if (!cur.done) { cur.left = true; save(); } };
  addEventListener('beforeunload', leave);
  addEventListener('pagehide', leave);
  addEventListener('pageshow', (e) => { leaving = false; if (e.persisted && !cur.done) { cur.left = false; save(); } });
  const error = console.error;
  console.error = (...args: unknown[]) => { if (!leaving) note(args.map(String).join(' ')); error(...args); };
  addEventListener('error', (e) => note(e.message || String(e.error)));
  addEventListener('unhandledrejection', (e) => note(String(e.reason)));
  // Worker errors reach console.error through each worker's onerror; a message that cannot be read only fires messageerror.
  const Native = Worker;
  window.Worker = class extends Native {
    constructor(url: string | URL, options?: WorkerOptions) { super(url, options); this.addEventListener('messageerror', () => note('worker: message could not be read')); }
  } as typeof Worker;
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) cur.pause = Math.max(cur.pause ?? 0, Math.round(e.duration)); })
      .observe({ type: 'longtask', buffered: true });
  } catch { /* not supported: the copy says sin dato */ }
  const beat = () => { if (!cur.done) { cur.seen = Date.now(); save(); } };
  setInterval(beat, BEAT);
  setInterval(() => {
    if (cur.done === 'ready' && !document.hidden) {
      cur.fps.secs++; cur.fps.frames += frames;
      cur.fps.low = cur.fps.low === null ? frames : Math.min(cur.fps.low, frames);
    }
    frames = 0;
  }, 1000);

  const text = () => { const now = Date.now(); return [`${t('logs.title')} · ${stamp(now)}`, ...save().map((l) => describe(l, now))].join('\n\n'); };

  const mount = () => {
    const tools = document.querySelector<HTMLElement>('.tools')!, box = document.createElement('div');
    box.id = 'logs'; box.className = 'logs';
    box.innerHTML = `<button type="button" id="btn-logs" data-i18n="logs.copy">${t('logs.copy')}</button><div class="logs-box" hidden><p data-i18n="logs.manual">${t('logs.manual')}</p><textarea readonly rows="14" aria-label="${t('logs.title')}"></textarea><button type="button" class="logs-close" data-i18n="tools.close">${t('tools.close')}</button></div>`;
    const button = box.querySelector('button')!, panel = box.querySelector<HTMLElement>('.logs-box')!, area = box.querySelector('textarea')!;
    button.addEventListener('click', async () => {
      const body = text();
      try { await navigator.clipboard.writeText(body); button.textContent = t('logs.copied'); setTimeout(() => { button.textContent = t('logs.copy'); }, 2000); }
      catch { area.value = body; panel.hidden = false; area.focus({ preventScroll: true }); area.select(); area.scrollTop = 0; }
    });
    const close = () => { panel.hidden = true; button.focus(); };
    box.querySelector('.logs-close')!.addEventListener('click', close);
    // The panel keeps its keys to itself: the map's arrows, H, Q and E would otherwise move the map while the text is read.
    panel.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    // Where the button lives: fixed in the corner before the map is entered, in the tools bar after, and inside any open dialog, since a modal dialog makes everything outside it inert.
    const dock = () => {
      const open = document.querySelector('dialog[open]'), entered = document.body.classList.contains('entered');
      box.classList.toggle('docked', !!open);
      box.classList.toggle('float', !open && !entered);
      if (open) open.append(box);
      else if (entered) { if (box.parentElement !== tools) tools.prepend(box); }
      else if (box.parentElement !== document.body) document.body.append(box);
    };
    for (const d of document.querySelectorAll('dialog')) new MutationObserver(dock).observe(d, { attributes: true, attributeFilter: ['open'] });
    new MutationObserver(dock).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    dock();
  };

  return {
    mount: safe(mount),
    stage: safe((name: LoadStage) => { const at = performance.now(); end(at); readFiles(); cur.stages.push([name, at, null]); save(); }),
    frame: safe(() => { frames++; }),
    attach: safe((w: World | null) => {
      if (!w) return;
      cur.quality.push([performance.now(), w.quality]);
      const gl = w.renderer.getContext(), debug = gl.getExtension('WEBGL_debug_renderer_info');
      cur.gpu = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null;
      w.renderer.domElement.addEventListener('webglcontextlost', () => note('webglcontextlost'));
      w.onQuality = safe((q: number) => { cur.quality.push([performance.now(), q]); save(); }) as (q: number) => void;
      save();
    }),
    scenery: safe((what: 'first' | 'last') => { cur.scenery = { first: null, last: null, ...cur.scenery, [what]: performance.now() }; save(); }),
    done: safe(() => finish('ready')),
    fail: safe((err: unknown) => { if (leaving) return; note(String(err)); finish('failed'); }),
  };
}
