import { Synth, type SceneCue, type UiCue } from './synth';

const KEY = 'bw:sound';

/** The sound switch. Off until the visitor turns it on; the audio engine does not even exist before that. */
export class Sound {
  on = false; private ctx: AudioContext | null = null; private synth: Synth | null = null; private blow: ((v: number) => void) | null = null; private lastUi = 0; private recent: number[] = []; private sleep = 0;
  constructor() {
    try { this.on = localStorage.getItem(KEY) === '1'; } catch { /* private mode */ }
    // A returning visitor skips the entrance, so the first touch anywhere is what lets the browser play.
    for (const e of ['pointerup', 'keydown']) document.addEventListener(e, () => { if (this.on) this.wake(); }, { once: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else if (this.on) void this.ctx.resume(); });
  }
  toggle() {
    if (this.on) { this.ui('off'); this.blow?.(0); } this.on = !this.on; clearTimeout(this.sleep);
    try { localStorage.setItem(KEY, this.on ? '1' : '0'); } catch { /* private mode */ }
    if (this.on) { this.lastUi = 0; this.ui('on'); } else this.sleep = window.setTimeout(() => void this.ctx?.suspend(), 260);
    return this.on;
  }
  /** Browsers only let audio start from a gesture, so the engine is built on the first cue after one. */
  private wake() {
    if (!this.on || document.hidden) return null;
    if (!this.ctx) { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null; try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.synth = new Synth(this.ctx); this.blow = this.synth.wind(); } catch { this.on = false; return null; } }
    if (this.ctx.state !== 'running') void this.ctx.resume(); return this.synth;
  }
  /** One gesture can trigger several steps of the interface; the first cue speaks for all of them. */
  ui(c: UiCue) { const now = performance.now(); if (now - this.lastUi < 60) return; const s = this.wake(); if (!s) return; this.lastUi = now; s.ui(c); }
  scene(c: SceneCue, gain: number, pan: number) {
    if (gain < 0.03 || this.ctx?.state !== 'running') return; const now = performance.now(); this.recent = this.recent.filter((t) => now - t < 250);
    if (this.recent.length >= (c.k === 'step' ? 5 : 10)) return; this.recent.push(now); this.wake()?.scene(c, gain, pan);
  }
  wind(v: number) { if (this.on && this.ctx?.state === 'running') this.blow?.(Math.min(1, v)); }
}
