import '@fontsource-variable/grenze-gotisch/wght.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/400-italic.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import './style.css';
import { batchOf, BATCHES, daysLeft, isDue, opensOn, yearOf, type Batch } from './data/calendar';
import { byN, DOMAINS } from './data/domains';
import { castName, lang, monthOf, saveLang, setLang, startI18n, t, textOf } from './i18n';
import { LANG_INFO, LANGS, type Lang } from './i18n/langs';
import { DIRS, nearest, neighbour, type Dir } from './navigate';
import { fillGuide } from './reading';
import { renderSheet } from './sheet';
import { anchorOf, MOON, World } from './scene/world';
import { Sound } from './sound';
import { Synth } from './sound/synth';

const texts = startI18n();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $('stage'), labels = $('labels'), sheet = $('sheet'), index = $('index'), calendar = $('calendar');
const intro = $<HTMLDialogElement>('intro'), about = $<HTMLDialogElement>('about'), guide = $<HTMLDialogElement>('guide');
const mq = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 820px)');

// ?fecha=2027-06-15 previews the map as it will look on that day.
const asked = new URLSearchParams(location.search).get('fecha');
const now = asked && !Number.isNaN(Date.parse(asked)) ? new Date(`${asked}T12:00:00`) : new Date();

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };
type Mode = 'all' | 'safe';
const store = {
  /** The answer given before entering; null until there is one. */
  get mode(): Mode | null { const m = read('bw:mode'); return m === 'all' || m === 'safe' ? m : null; },
  set mode(v: Mode | null) { write('bw:mode', v); },
  get all() { return read('bw:all') === '1'; },
  set all(v: boolean) { write('bw:all', v ? '1' : null); },
  get broken(): number[] { try { const v = JSON.parse(read('bw:broken') ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } },
  set broken(v: number[]) { write('bw:broken', JSON.stringify(v)); },
};
const broken = new Set(store.broken);
let bare = false, all = store.all, safe = false, entered = false, selected = 0, lastFocus: HTMLElement | null = null;

const isOpen = (n: number) => all || isDue(n, now) || broken.has(n);
const openSet = () => new Set(DOMAINS.filter((d) => isOpen(d.n)).map((d) => d.n));
const batchTitle = (b: Batch) => t(`calendar.batches.${b.ym}${safe && b.spoiler ? '-safe' : ''}`);
const say = (t: string) => { $('live').textContent = t; };

// ?logs=1 turns the private load log on in this browser and ?logs=0 turns it off; the parameter leaves the address either way.
const logsParam = new URLSearchParams(location.search).get('logs'), secure = location.protocol === 'https:' ? '; Secure' : '';
if (logsParam === '1' || logsParam === '0') {
  document.cookie = logsParam === '1' ? `bw_logs=1; Max-Age=31536000; Path=/${secure}; SameSite=Lax` : `bw_logs=; Max-Age=0; Path=/${secure}; SameSite=Lax`;
  if (logsParam === '0') write('bw:logs', null);
  const url = new URL(location.href); url.searchParams.delete('logs'); history.replaceState(null, '', url);
}
const logging = document.cookie.split('; ').includes('bw_logs=1') ? await import('./logs').then((m) => m.startLog()).catch((err) => { console.error(err); return null; }) : null;

const sound = new Sound();
let world: World | null = null;
try { world = new World(stage, () => mq.matches, () => {}); } catch (err) { document.body.classList.add('no-webgl'); logging?.fail(err); }
logging?.attach(world);
await texts;

// ---- selection ----
function insets() {
  if (!world) return;
  const c = world.camera.inset, open = !sheet.hidden && !bare, idx = !index.hidden, small = narrow.matches;
  c.right = open && !small ? sheet.offsetWidth + 24 : 0;
  c.left = idx && !small ? index.offsetWidth + 24 : 0;
  c.bottom = open && small ? innerHeight * 0.52 : calendar.offsetHeight + (small ? 0 : 8);
  c.top = small ? 90 : 20;
  if (bare) c.bottom = c.top = 0;
  document.body.style.setProperty('--calendar', `${calendar.offsetHeight}px`);
}
function select(n: number, o: { fly?: boolean; focus?: boolean; hash?: boolean } = {}) {
  const d = byN.get(n); if (!d) return;
  sound.ui(isOpen(n) ? 'select' : 'sealed');
  if (!selected) lastFocus = document.activeElement as HTMLElement;
  selected = n;
  if (narrow.matches) toggleIndex(false);
  renderSheet(sheet, d, { open: isOpen(n), safe, now, onGo: (m) => select(m, { focus: true }), onClose: close, onScene: () => { if (!world) return; sound.ui('approach'); const v = world.sceneView(n); world.camera.flyTo(v, 1.4); if (narrow.matches) sheet.scrollTop = 0; }, onBreak: () => { sound.ui('break'); broken.add(n); store.broken = [...broken]; refresh(); select(n, { fly: false, focus: true }); say(t('say.sealBroken', { name: d.name })); } });
  sheet.hidden = false; sheet.scrollTop = 0;
  if (o.hash !== false) history.replaceState(null, '', `#/${d.slug}`);
  document.title = `${d.name} · Battleworld`;
  if (world) {
    world.selected = n; insets();
    // The demon of Limbo towers over its domain: seen lower, so that its face shows.
    if (o.fly !== false) { const a = anchorOf(n), v = isOpen(n) && n !== MOON ? world.sceneView(n) : a, t = n === 41 ? 1 : n === 37 ? 0 : 0.45, demon = n === 37 && isOpen(n); world.camera.flyTo({ lon: a.lon + (v.lon - a.lon) * t, lat: Math.max(-72, Math.min(74, a.lat + (v.lat - a.lat) * t)), alt: n === MOON ? a.r - 1.02 : demon ? 0.12 : 0, zoom: n === MOON ? 0.72 : demon ? 0.8 : isOpen(n) ? Math.max(0.5, Math.min(0.94, 1 - a.radius * 0.95)) : 0.42 }); }
  }
  markCurrent();
  if (o.focus !== false) sheet.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
}
function close() {
  if (!selected) return;
  sound.ui('close'); selected = 0; sheet.hidden = true; if (world) world.selected = 0; insets();
  history.replaceState(null, '', location.pathname + location.search);
  document.title = t('meta.title');
  world?.camera.flyTo({ zoom: Math.min(world.camera.view.zoom, 0.22) }, 1.2);
  markCurrent(); (lastFocus?.isConnected ? lastFocus : stage).focus({ preventScroll: true });
}

// ---- travel ----
let came: { from: number; to: number; dir: Dir } | null = null;
/** Goes to the domain on that side of the screen; turning back returns to the one just left. */
function travel(dir: Dir) {
  if (!entered) return; const v = world?.camera.view ?? { lon: 0, lat: 0 }, back = came && selected === came.to && Math.abs(DIRS[dir] - DIRS[came.dir]) === 180;
  const from = selected, to = back ? came!.from : from ? neighbour(from, dir, world?.camera.view.roll) : nearest(v); if (!to) return;
  came = from ? { from, to, dir } : null; select(to, { focus: false }); say(byN.get(to)!.name);
}
function turnMap(deg: number) { if (!world) return; sound.ui('tick'); world.camera.spin = false; world.camera.orbit(deg); }
const needle = $('btn-north').querySelector('svg')!;
$('travel').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.dir) travel(b.dataset.dir as Dir); else if (b?.dataset.turn) turnMap(+b.dataset.turn); });
$('btn-north').addEventListener('click', () => { sound.ui('tick'); world?.camera.bearing(0); });
addEventListener('keydown', (e) => {
  const at = document.activeElement as HTMLElement, dir = ({ ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' } as Record<string, Dir>)[e.key];
  if (!entered || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]') || at.closest('input, #index')) return;
  if (dir && !(sheet.contains(at) && (dir === 'up' || dir === 'down'))) { e.preventDefault(); travel(dir); } // up and down still scroll the sheet being read
  else if (e.key === 'h' || e.key === 'H') setBare(!bare); else if (e.key === 'q' || e.key === 'Q') turnMap(-30); else if (e.key === 'e' || e.key === 'E') turnMap(30);
});

/** Leaves only the map on screen; the chosen domain stays chosen and its sheet comes back with the rest. */
function setBare(on: boolean) {
  if (!entered || !world || on === bare) return;
  if (on && !index.hidden) toggleIndex(false);
  bare = on; document.body.classList.toggle('bare', on); sound.ui(on ? 'close' : 'open'); insets();
  const b = $('btn-bare'); b.setAttribute('aria-pressed', String(on)); b.title = t(on ? 'tools.bareOff' : 'tools.bareOn'); b.focus({ preventScroll: true });
  say(t(on ? 'say.bareOn' : 'say.bareOff'));
}
$('btn-bare').addEventListener('click', () => setBare(!bare));

// ---- index ----
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let haystack = new Map<number, { open: string; closed: string; cinema: string }>();
function buildIndex() {
  haystack = new Map(DOMAINS.map((d) => { const x = textOf(d); return [d.n, { open: fold([d.name, x.alias, x.earth, x.based, x.baron, ...x.who, x.series].join(' ')), closed: fold(`${d.name} ${x.alias ?? ''}`), cinema: fold(x.cinema?.name ?? '') }]; }));
  index.innerHTML = `<div class="panel-head"><h2 tabindex="-1">${t('index.title')}</h2><button type="button" class="close" aria-label="${t('index.close')}">×</button></div>
    <label class="search"><span>${t('index.search')}</span><input type="search" autocomplete="off" spellcheck="false"></label>
    <p class="none" hidden>${t('index.none')}</p>
    ${BATCHES.map((b) => `<section data-ym="${b.ym}"><h3>${batchTitle(b)} <small>${monthOf(opensOn(b))} ${yearOf(b)}</small></h3><ul role="list">${b.ids.map((n) => { const d = byN.get(n)!; return `<li><button type="button" data-n="${n}"><i style="--a:${d.ramp[1]};--b:${d.ramp[2]}"></i><b>${d.name}</b><span></span></button></li>`; }).join('')}</ul></section>`).join('')}`;
  index.querySelector('.close')!.addEventListener('click', () => { toggleIndex(false); $('btn-index').focus(); });
  index.querySelector('input')!.addEventListener('input', (e) => {
    sound.ui('type');
    const q = fold((e.target as HTMLInputElement).value.trim()); let hits = 0;
    for (const s of index.querySelectorAll<HTMLElement>('section')) {
      let any = false;
      for (const b of s.querySelectorAll<HTMLElement>('[data-n]')) { const n = +b.dataset.n!, h = haystack.get(n)!; const ok = (isOpen(n) ? h.open : h.closed).includes(q) || (!safe && h.cinema !== '' && h.cinema.includes(q)); b.parentElement!.hidden = !ok; if (ok) { any = true; hits++; } }
      s.hidden = !any;
    }
    index.querySelector<HTMLElement>('.none')!.hidden = hits > 0;
  });
}
index.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]'); if (b) select(+b.dataset.n!); });
function toggleIndex(on: boolean) { if (index.hidden === on) sound.ui(on ? 'open' : 'close'); index.hidden = !on; $('btn-index').setAttribute('aria-expanded', String(on)); if (on && narrow.matches && selected) close(); insets(); if (on) index.querySelector<HTMLElement>('input')!.focus(); }

// ---- calendar ----
function buildCalendar() {
  const next = BATCHES.find((b) => opensOn(b) > now);
  calendar.innerHTML = `<p class="count"><strong>${daysLeft(now)}</strong> <span>${t('calendar.days', { count: daysLeft(now) })}</span></p><ol role="list">${BATCHES.map((b) => `<li><button type="button" data-ym="${b.ym}" class="${opensOn(b) <= now ? 'due' : b === next ? 'next' : ''}"><span class="m">${monthOf(opensOn(b))}</span><span class="pips" aria-hidden="true">${b.ids.map((n) => `<i data-pip="${n}" style="--c:${byN.get(n)!.ramp[1]}"></i>`).join('')}</span><span class="t">${batchTitle(b)}</span></button></li>`).join('')}</ol>`;
  calendar.querySelector('.due:last-of-type')?.scrollIntoView?.({ inline: 'start', block: 'nearest' });
}
calendar.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ym]'); if (!b) return;
  const batch = BATCHES.find((x) => x.ym === b.dataset.ym)!; const i = batch.ids.indexOf(selected);
  select(batch.ids[(i + 1) % batch.ids.length], { focus: false });
});

function markCurrent() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-n]')) b.toggleAttribute('data-current', +b.dataset.n! === selected);
  const ym = selected ? batchOf.get(selected)!.ym : '';
  for (const b of calendar.querySelectorAll<HTMLElement>('[data-ym]')) { if (b.dataset.ym === ym) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
}
function refresh(instant = false) {
  const s = openSet(); world?.setOpened(s, instant);
  for (const b of index.querySelectorAll<HTMLElement>('[data-n]')) {
    const n = +b.dataset.n!, d = byN.get(n)!, on = s.has(n);
    b.classList.toggle('sealed', !on); b.querySelector('span')!.textContent = on ? textOf(d).based : t('index.sealed');
  }
  for (const i of calendar.querySelectorAll<HTMLElement>('[data-pip]')) i.classList.toggle('on', s.has(+i.dataset.pip!));
  for (const [n, el] of tag) el.classList.toggle('sealed', !s.has(n));
  $('btn-all').setAttribute('aria-pressed', String(all));
  $('btn-all').textContent = t(all ? 'tools.mend' : 'tools.breakAll');
}

// ---- labels ----
const tag = new Map<number, HTMLElement>();
for (const d of DOMAINS) { const el = document.createElement('span'); el.textContent = d.name; labels.append(el); tag.set(d.n, el); }
const size = new Map<number, [number, number]>();
document.fonts.ready.then(() => size.clear());
const names: HTMLElement[] = [];
/** Name plates over the cast of the selected domain once the figures are big enough to tell apart. */
function layoutCast(boxes: number[][]) {
  const cast = entered && selected && isOpen(selected) ? world!.castTags(selected).filter((c) => c.size > (narrow.matches ? 34 : 58)) : [];
  cast.forEach((c, i) => {
    let el = names[i]; if (!el) { el = document.createElement('span'); el.className = 'who'; labels.append(el); names.push(el); }
    const name = castName(c.name); if (el.textContent !== name) { el.textContent = name; el.dataset.w = String(el.offsetWidth); }
    const w = +el.dataset.w! || 60, y = c.y - 20, b = [c.x - w / 2 - 3, y, c.x + w / 2 + 3, y + 18], show = !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    if (show) { boxes.push(b); el.style.transform = `translate(${(c.x - w / 2).toFixed(1)}px,${y.toFixed(1)}px)`; } el.classList.toggle('on', show);
  });
  for (let i = cast.length; i < names.length; i++) names[i].classList.remove('on');
}
function layoutLabels() {
  if (!world || bare) return;
  const z = world.camera.view.zoom, open = world.opened, boxes: number[][] = []; layoutCast(boxes); const castShown = boxes.length > 0;
  const rank = (n: number) => (n === selected ? 9 : 0) + (n === world!.hovered ? 8 : 0) + (open.has(n) ? 2 : 0) + anchorOf(n).radius;
  const order = DOMAINS.map((d) => [rank(d.n), d.n]).sort((a, b) => b[0] - a[0]);
  for (const [, n] of order) {
    const el = tag.get(n)!; let show = entered && world.scatter < 0.05;
    const p = world.project(n), r = anchorOf(n).radius;
    show &&= p.visible && (n === selected || n === world.hovered || open.has(n) || r * (1 + z * 5) > (narrow.matches ? 0.5 : 0.27));
    if (n === selected && castShown) show = false;
    if (show) {
      let s = size.get(n); if (!s) { s = [el.offsetWidth, el.offsetHeight]; size.set(n, s); }
      const y = p.y + 10 + z * 72, b = [p.x - s[0] / 2 - 5, y - 2, p.x + s[0] / 2 + 5, y + s[1] + 2];
      show = !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
      if (show) { boxes.push(b); el.style.transform = `translate(${(p.x - s[0] / 2).toFixed(1)}px,${y.toFixed(1)}px)`; }
    }
    el.classList.toggle('on', show); el.classList.toggle('sel', n === selected || n === world.hovered);
  }
}

// ---- wiring ----
stage.addEventListener('pointermove', (e) => { if (!world || e.pointerType !== 'mouse' || e.buttons) return; const was = world.hovered; world.hovered = entered ? world.domainAt(e.clientX, e.clientY) : 0; if (world.hovered && world.hovered !== was) sound.ui('hover'); stage.style.cursor = world.hovered ? 'pointer' : ''; });
stage.addEventListener('pointerleave', () => { if (world) world.hovered = 0; });
stage.addEventListener('click', (e) => { if (!world || world.camera.moved > 7) return; const n = world.domainAt(e.clientX, e.clientY); if (n) select(n, { focus: false }); else close(); });
$('btn-index').addEventListener('click', () => toggleIndex(!!index.hidden));
$('btn-flat').addEventListener('click', (e) => { if (!world) return; const on = !world.camera.flatTarget; sound.ui(on ? 'unroll' : 'roll'); world.camera.flatTarget = on ? 1 : 0; const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(on)); b.textContent = t(on ? 'tools.globe' : 'tools.flat'); if (!selected) world.camera.flyTo({ zoom: 0 }); });
$('btn-all').addEventListener('click', () => { all = !all; store.all = all; sound.ui(all ? 'breakAll' : 'mend'); if (!all) { broken.clear(); store.broken = []; } refresh(); if (selected) select(selected, { fly: false, focus: false }); else world?.camera.flyTo({ zoom: 0 }); say(t(all ? 'say.allOpen' : 'say.resealed')); });
$('zoom-in').addEventListener('click', () => sound.ui('zoomIn'));
$('zoom-out').addEventListener('click', () => sound.ui('zoomOut'));
$('zoom-in').addEventListener('click', () => world?.camera.flyTo({ zoom: Math.min(1.5, world.camera.view.zoom + 0.2) }, 0.6));
$('zoom-out').addEventListener('click', () => world?.camera.flyTo({ zoom: Math.max(0, world.camera.view.zoom - 0.2) }, 0.6));
$('btn-about').addEventListener('click', () => { sound.ui('open'); about.showModal(); });
about.addEventListener('close', () => sound.ui('close'));
about.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('a')) sound.ui('tick'); });
about.querySelector('.close')!.addEventListener('click', () => about.close());
$('btn-guide').addEventListener('click', () => { sound.ui('open'); guide.showModal(); guide.scrollTop = 0; void fillGuide($('route'), $('favorites')); });
guide.addEventListener('close', () => sound.ui('close'));
guide.querySelector('.close')!.addEventListener('click', () => guide.close());
guide.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-zone]'); if (b) { guide.close(); select(+b.dataset.zone!); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !intro.open && !about.open && !guide.open) { if (bare) setBare(false); else if (selected) close(); else if (!index.hidden) { toggleIndex(false); $('btn-index').focus(); } } });
addEventListener('resize', () => { size.clear(); insets(); });
const fromHash = () => { const d = DOMAINS.find((x) => `#/${x.slug}` === location.hash); if (d) select(d.n, { hash: false }); };
addEventListener('hashchange', () => { if (entered) fromHash(); });

// ---- sound ----
function showSound() { const b = $('btn-sound'); b.setAttribute('aria-pressed', String(sound.on)); b.title = t(sound.on ? 'tools.soundOff' : 'tools.soundOn'); world?.listen(sound.on ? (c, gain, pan) => sound.scene(c, gain, pan) : null); }
$('btn-sound').addEventListener('click', () => { sound.toggle(); showSound(); say(t(sound.on ? 'say.soundOn' : 'say.soundOff')); });
showSound();
const seen = { lon: 0, lat: 0, zoom: 0, at: 0 };
/** Wind for any camera move, whether dragged, scrolled or flown; the idle spin stays silent. */
function blow() {
  if (!world || !sound.on) return; const v = world.camera.view, now = performance.now(), dt = Math.max(0.008, (now - seen.at) / 1000), turn = Math.abs(((v.lon - seen.lon + 540) % 360) - 180) * Math.cos((v.lat * Math.PI) / 180) + Math.abs(v.lat - seen.lat);
  sound.wind(!entered || world.camera.spin || dt > 0.3 ? 0 : (turn / dt / 70) * (1 + v.zoom * 2) + Math.abs(v.zoom - seen.zoom) / dt / 1.6); Object.assign(seen, { lon: v.lon, lat: v.lat, zoom: v.zoom, at: now });
}

// ---- language ----
const showMode = () => { $('mode-now').textContent = t(safe ? 'about.modeSafe' : 'about.modeAll'); };
const langBox = intro.querySelector<HTMLElement>('.langs')!, langPick = $('pick-lang'), langButton = $('btn-lang'), langMenu = $('lang-menu');
langBox.innerHTML = LANGS.map((l) => `<button type="button" data-lang="${l}" lang="${LANG_INFO[l].tag}">${LANG_INFO[l].name}</button>`).join('');
langBox.addEventListener('click', (e) => { const l = (e.target as HTMLElement).closest<HTMLElement>('[data-lang]')?.dataset.lang as Lang | undefined; if (l && l !== lang()) void speak(l); });
langMenu.innerHTML = LANGS.map((l) => `<button type="button" role="menuitemradio" tabindex="-1" data-lang="${l}" lang="${LANG_INFO[l].tag}">${LANG_INFO[l].name}</button>`).join('');
const langItems = [...langMenu.querySelectorAll<HTMLElement>('button')];
const openLangs = (on: boolean, focus = true) => {
  langMenu.hidden = !on; langButton.setAttribute('aria-expanded', String(on));
  if (focus) (on ? langItems.find((b) => b.dataset.lang === lang())! : langButton).focus();
};
langButton.addEventListener('click', () => openLangs(!!langMenu.hidden));
langMenu.addEventListener('click', (e) => { const l = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.lang as Lang | undefined; if (!l) return; openLangs(false); if (l !== lang()) void speak(l); });
// The keys of the open menu stay in it: outside, the arrows travel the map and Escape closes the sheet.
langPick.addEventListener('keydown', (e) => {
  const at = langItems.indexOf(document.activeElement as HTMLElement), last = langItems.length - 1;
  if (langMenu.hidden) { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; openLangs(true); }
  else if (e.key === 'Escape') openLangs(false);
  else if (e.key === 'Tab') { openLangs(false); return; }
  else if (e.key === 'ArrowDown') langItems[at >= last ? 0 : at + 1].focus();
  else if (e.key === 'ArrowUp') langItems[at <= 0 ? last : at - 1].focus();
  else if (e.key === 'Home') langItems[0].focus();
  else if (e.key === 'End') langItems[last].focus();
  else return;
  e.preventDefault(); e.stopPropagation();
});
addEventListener('pointerdown', (e) => { if (!langMenu.hidden && !langPick.contains(e.target as Node)) openLangs(false, false); }, { capture: true });
const markLang = () => { langButton.querySelector('span')!.textContent = lang().toUpperCase(); langButton.setAttribute('aria-label', `${t('tools.language')}: ${LANG_INFO[lang()].name}`); for (const b of langItems) b.setAttribute('aria-checked', String(b.dataset.lang === lang())); for (const b of langBox.querySelectorAll<HTMLElement>('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang())); };
/** Changes the language in place: the planet, the open seals and the chosen domain stay as they are. */
async function speak(l: Lang) {
  sound.ui('tick'); try { await setLang(l); } catch (e) { console.error(e); markLang(); return; }
  saveLang(l); markLang(); showSound(); $('btn-flat').textContent = t(world?.camera.flatTarget ? 'tools.globe' : 'tools.flat'); size.clear();
  if (!entered) return;
  showMode(); buildIndex(); buildCalendar(); refresh();
  if (selected) select(selected, { fly: false, focus: false, hash: false }); else insets();
}
markLang();

function enter(spoilerFree: boolean) {
  sound.ui('enter');
  safe = spoilerFree; entered = true; intro.close(); showMode(); document.body.classList.add('entered');
  buildIndex(); buildCalendar(); refresh(); insets();
  if (world) { world.assembled = true; world.camera.view = { lon: -62, lat: 20, zoom: 0 }; world.camera.flyTo({ lon: -14, lat: 14, zoom: 0 }, 2.8); setTimeout(() => { if (world && !selected) world.camera.spin = !world.camera.moved; }, 4200); }
  if (location.hash.length > 2) setTimeout(fromHash, mq.matches ? 0 : 2200);
  if (!world) toggleIndex(true);
}
$('enter-all').addEventListener('click', () => { store.mode = 'all'; enter(false); });
$('enter-safe').addEventListener('click', () => { store.mode = 'safe'; enter(true); });
$('btn-mode').addEventListener('click', () => { store.mode = null; location.reload(); });
intro.addEventListener('cancel', (e) => { e.preventDefault(); enter(true); });
// Whoever already answered goes straight in, once there is a planet to show.
const known = store.mode, resume = () => { if (known && !entered) enter(known === 'safe'); };
logging?.mount();
if (!known) intro.showModal(); else if (!world) resume();

if (world) {
  world.onFrame = () => { layoutLabels(); blow(); logging?.frame(); needle.style.transform = `rotate(${(-(world!.camera.view.roll ?? 0)).toFixed(1)}deg)`; };
  world.load(logging?.stage, logging?.scenery).then(() => { logging?.done(); showSound(); document.body.classList.add('ready'); resume(); }).catch((err) => { console.error(err); logging?.fail(err); document.body.classList.add('no-webgl'); world = null; if (entered) toggleIndex(true); else resume(); });
}
if (import.meta.env.DEV || asked || new URLSearchParams(location.search).has('debug')) Object.assign(window, { bw: { get world() { return world; }, select, MOON, sound, Synth } });
