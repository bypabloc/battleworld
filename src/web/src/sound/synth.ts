import type { Look } from '../scene/cast';

/** Things the interface does. */
export type UiCue = 'on' | 'off' | 'enter' | 'tick' | 'hover' | 'type' | 'open' | 'close' | 'select' | 'sealed' | 'break' | 'breakAll' | 'mend' | 'unroll' | 'roll' | 'zoomIn' | 'zoomOut' | 'approach';
/** Things the cast does. `by` acts, `to` receives; `h` is the height of the one who sounds. */
export interface SceneCue { k: 'step' | 'dash' | 'swing' | 'hit' | 'block' | 'charge' | 'launch' | 'beam' | 'fall' | 'word' | 'cloth' | 'salute' | 'cry'; by: Look; to?: Look; h: number }

type Stuff = 'metal' | 'crystal' | 'rock' | 'flesh';
interface Tone { type?: OscillatorType; f: number; f1?: number; d: number; g: number; t?: number; a?: number }
interface Hiss { kind?: BiquadFilterType; f: number; f1?: number; q?: number; d: number; g: number; t?: number; a?: number }
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const stuffOf = (l: Look): Stuff => (l.mat === 'metal' ? 'metal' : l.mat === 'crystal' ? 'crystal' : l.mat === 'rock' ? 'rock' : 'flesh');
/** Orange and yellow energy burns, the rest crackles like electricity. */
const burns = (l: Look) => { const c = parseInt((l.fx ?? '#ffffff').slice(1), 16), R = c >> 16, G = (c >> 8) & 255, B = c & 255; return R > 200 && B < 110 && G > 60; };
const VOWELS = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020]];

/** Every sound of the map, made from oscillators and noise: no recordings, nothing to download. */
export class Synth {
  readonly out: GainNode; private room: GainNode; private noise: AudioBuffer; private to!: AudioNode; private t0 = 0;
  constructor(private ctx: BaseAudioContext) {
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.attack.value = 0.004; press.release.value = 0.18; press.connect(ctx.destination);
    this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(press);
    const n = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const len = Math.floor(ctx.sampleRate * 1.1), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.5; }
    const hall = ctx.createConvolver(); hall.buffer = ir; this.room = ctx.createGain(); this.room.gain.value = 0.16; this.room.connect(hall); hall.connect(this.out);
  }

  // ---- building blocks ----
  private aim(gain: number, pan: number) { const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.gain.value = gain; p.pan.value = pan; g.connect(p); p.connect(this.out); p.connect(this.room); this.to = g; this.t0 = this.ctx.currentTime + 0.005; }
  private env(g: number, t: number, a: number, d: number) { const e = this.ctx.createGain(), p = e.gain; p.value = 0; p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); p.exponentialRampToValueAtTime(g * 0.001, t + a + d); e.connect(this.to); return e; }
  private tone({ type = 'sine', f, f1 = f, d, g, t = 0, a = 0.004 }: Tone) { const s = this.t0 + t, o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, s); if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, s + a + d); o.connect(this.env(g, s, a, d)); o.start(s); o.stop(s + a + d + 0.02); return o; }
  private hiss({ kind = 'bandpass', f, f1 = f, q = 1, d, g, t = 0, a = 0.004 }: Hiss) { const s = this.t0 + t, n = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); n.buffer = this.noise; n.loop = true; b.type = kind; b.Q.value = q; b.frequency.setValueAtTime(f, s); if (f1 !== f) b.frequency.exponentialRampToValueAtTime(f1, s + a + d); n.connect(b); b.connect(this.env(g, s, a, d)); n.start(s, Math.random() * 1.5); n.stop(s + a + d + 0.02); }
  /** A struck body: partials that are not whole multiples, the higher ones dying first. */
  private ring(f: number, ratios: number[], d: number, g: number, t = 0) { ratios.forEach((r, i) => this.tone({ f: f * r * rand(0.995, 1.005), d: d / (1 + i * 0.55), g: g / (1 + i * 0.8), t, a: 0.002 })); }
  private china(f: number, g: number, t = 0) { this.ring(f, [1, 2.32, 4.25, 6.63], 0.16, g, t); this.hiss({ kind: 'highpass', f: 4200, d: 0.03, g: g * 0.8, t }); }
  private gold(f: number, g: number, t = 0) { this.ring(f, [1, 2.76, 5.4], 1.1, g, t); }
  private crack(g: number, t = 0) { this.hiss({ kind: 'highpass', f: 2200, d: 0.05, g, t }); this.tone({ type: 'triangle', f: 340, f1: 90, d: 0.09, g: g * 0.9, t }); for (let i = 0; i < 6; i++) this.china(rand(1300, 3400), g * rand(0.12, 0.3), t + 0.03 + i * rand(0.02, 0.06)); }
  private body(stuff: Stuff, h: number, g: number, t = 0) {
    this.tone({ f: 150 / h, f1: 46 / h, d: 0.14 * h, g: g * 0.95, t, a: 0.002 }); this.hiss({ kind: 'lowpass', f: 900 / h, f1: 200, d: 0.09, g: g * 0.8, t, a: 0.002 });
    if (stuff === 'metal') { this.ring(rand(280, 340) / h, [1, 1.52, 2.44, 3.31, 4.9], 0.45, g * 0.34, t); this.hiss({ f: 3600, q: 0.8, d: 0.04, g: g * 0.35, t }); }
    if (stuff === 'crystal') this.ring(rand(1100, 1400) / h, [1, 1.63, 2.71, 4.1], 0.5, g * 0.26, t);
    if (stuff === 'rock') for (let i = 0; i < 4; i++) this.hiss({ f: rand(500, 1500), q: 2, d: 0.06, g: g * 0.7, t: t + i * 0.035 });
  }

  // ---- interface ----
  ui(c: UiCue) {
    this.aim(1, 0);
    switch (c) {
      case 'on': this.gold(523, 0.13); this.gold(784, 0.13, 0.09); break;
      case 'off': this.tone({ f: 523, f1: 262, d: 0.16, g: 0.16 }); break;
      case 'tick': this.china(1250, 0.12); break;
      case 'hover': this.china(rand(1900, 2100), 0.022); break;
      case 'type': this.china(rand(1500, 1900), 0.05); break;
      case 'open': this.hiss({ f: 500, f1: 2100, q: 0.7, d: 0.2, g: 0.2, a: 0.05 }); this.china(980, 0.07, 0.12); break;
      case 'close': this.hiss({ f: 1900, f1: 420, q: 0.7, d: 0.18, g: 0.19, a: 0.03 }); this.china(720, 0.07, 0.1); break;
      case 'select': this.tone({ f: 110, f1: 62, d: 0.22, g: 0.3 }); this.hiss({ kind: 'lowpass', f: 700, f1: 180, d: 0.2, g: 0.16 }); this.gold(392, 0.11, 0.03); this.gold(587, 0.08, 0.1); break;
      case 'sealed': this.china(640, 0.2); this.china(610, 0.13, 0.1); break;
      case 'break': this.crack(0.38); this.crack(0.16, 0.16); [523, 659, 784, 1047].forEach((f, i) => this.gold(f, 0.085, 0.35 + i * 0.11)); break;
      case 'breakAll': this.crack(0.38); for (let i = 1; i < 14; i++) this.crack(rand(0.08, 0.2), i * 0.3 + rand(0, 0.12)); [262, 392, 523, 659, 784, 1047].forEach((f, i) => this.gold(f, 0.075, 0.6 + i * 0.55)); break;
      case 'mend': for (let i = 0; i < 9; i++) this.china(rand(700, 2200), 0.1, i * 0.055); this.tone({ f: 70, f1: 130, d: 0.3, g: 0.22, t: 0.1, a: 0.3 }); this.gold(392, 0.1, 0.62); break;
      case 'unroll': case 'roll': { const u = c === 'unroll'; for (let i = 0; i < 9; i++) this.hiss({ f: (u ? 900 + i * 210 : 2800 - i * 210) * rand(0.9, 1.1), q: 1.4, d: 0.09, g: 0.15, t: i * 0.055, a: 0.02 }); this.tone({ f: u ? 90 : 140, f1: u ? 140 : 80, d: 0.4, g: 0.14, a: 0.1 }); break; }
      case 'zoomIn': this.tone({ type: 'triangle', f: 330, f1: 520, d: 0.14, g: 0.13 }); break;
      case 'zoomOut': this.tone({ type: 'triangle', f: 480, f1: 290, d: 0.14, g: 0.13 }); break;
      case 'approach': this.hiss({ f: 260, f1: 1300, q: 0.8, d: 0.55, g: 0.26, a: 0.35 }); this.tone({ f: 80, f1: 165, d: 0.4, g: 0.16, a: 0.3 }); break;
      case 'enter': // the shards fly together and the gold sets
        this.tone({ f: 38, f1: 74, d: 1.1, g: 0.34, a: 1.5 }); this.hiss({ kind: 'lowpass', f: 160, f1: 900, d: 0.7, g: 0.26, a: 1.7 });
        for (let i = 0; i < 26; i++) this.china(rand(500, 2300), rand(0.03, 0.09), 0.3 + (i / 26) ** 0.7 * 2.1); [196, 294, 392, 587].forEach((f, i) => this.gold(f, 0.1, 2.45 + i * 0.09)); break;
    }
  }

  // ---- scenes ----
  scene({ k, by, to, h }: SceneCue, gain: number, pan: number) {
    this.aim(gain, pan); const heavy = Math.min(2.2, h * (by.build === 'bulk' ? 1.15 : by.build === 'dino' ? 1.3 : 1)), hold = by.hold?.[0], blade = !!hold && ['sword', 'axe', 'claws', 'spear'].includes(hold), gun = hold === 'gun', bow = hold === 'bow', robot = by.mat === 'metal' && !!by.mask;
    if (k === 'step') {
      const g = 0.09 * heavy ** 1.4; this.tone({ f: rand(88, 104) / heavy, f1: 42 / heavy, d: 0.07 * heavy, g }); this.hiss({ kind: 'lowpass', f: rand(900, 1500) / heavy, d: 0.045, g: g * 0.7 });
      if (by.mat === 'metal') this.ring(rand(520, 640) / heavy, [1, 1.7, 2.9], 0.09, g * 0.3); if (by.build === 'dino') this.hiss({ kind: 'lowpass', f: 220, d: 0.25, g: 0.3 });
    }
    if (k === 'dash') { if (by.fly && by.mat === 'metal') { this.hiss({ f: 420, f1: 1500, q: 0.9, d: 0.4, g: 0.3, a: 0.08 }); this.tone({ type: 'sawtooth', f: 90, f1: 170, d: 0.35, g: 0.07, a: 0.06 }); } else this.hiss({ f: 380 / heavy, f1: (by.fly ? 1200 : 800) / heavy, q: 1.1, d: 0.26, g: 0.32, a: 0.08 }); }
    if (k === 'swing') { this.hiss({ f: (blade ? 2600 : 900) / heavy, f1: (blade ? 900 : 300) / heavy, q: blade ? 2.2 : 1.2, d: 0.16 * heavy, g: 0.34, a: 0.05 }); if (blade) this.ring(rand(2300, 2700), [1, 1.48], 0.22, 0.035, 0.02); }
    if (k === 'hit' || k === 'block') {
      const s = stuffOf(to ?? by), atk = by.atk ?? 'punch', ranged = atk === 'orb' || atk === 'beam';
      if (k === 'block') { if (to?.shield) { this.ring(rand(410, 450), [1, 1.51, 2.32, 3.4, 4.7], 0.95, 0.2); this.hiss({ f: 4200, q: 0.8, d: 0.04, g: 0.26 }); } else this.body(s, 0.8, 0.24); return; }
      if (ranged && !gun && !bow) { this.hiss({ kind: 'lowpass', f: 2600, f1: 160, d: 0.34, g: 0.42 }); this.tone({ f: 170, f1: 38, d: 0.3, g: 0.42 }); if (!burns(by)) for (let i = 0; i < 4; i++) this.hiss({ f: rand(2500, 5000), q: 5, d: 0.03, g: 0.3, t: 0.04 + i * rand(0.03, 0.05) }); return; }
      this.body(s, Math.max(0.8, heavy), atk === 'smash' ? 0.55 : 0.4);
      if (atk === 'smash') { this.tone({ f: 70, f1: 28, d: 0.42, g: 0.5 }); this.hiss({ kind: 'lowpass', f: 420, f1: 90, d: 0.4, g: 0.4 }); if (hold === 'hammer') this.ring(rand(210, 240), [1, 2.1, 3.4, 5.2], 0.8, 0.13); }
      if (blade || atk === 'slash') { this.hiss({ f: 5200, f1: 2200, q: 1.4, d: 0.09, g: 0.3 }); if (s === 'metal') this.ring(rand(1500, 1900), [1, 1.41, 2.2], 0.5, 0.1); }
    }
    if (k === 'charge') { if (gun) this.china(900, 0.09); else if (bow) this.hiss({ f: 500, f1: 900, q: 6, d: 0.2, g: 0.2, a: 0.1 }); else { this.tone({ type: 'triangle', f: 160, f1: 520, d: 0.1, g: 0.14, a: 0.28 }); this.hiss({ f: 700, f1: 2600, q: 3, d: 0.08, g: 0.14, a: 0.28 }); } }
    if (k === 'launch') {
      if (gun) { this.hiss({ kind: 'lowpass', f: 5200, f1: 300, d: 0.17, g: 0.62, a: 0.001 }); this.tone({ f: 190, f1: 45, d: 0.12, g: 0.5, a: 0.001 }); }
      else if (bow) { this.tone({ type: 'triangle', f: 210, f1: 150, d: 0.18, g: 0.26, a: 0.001 }); this.hiss({ f: 3000, f1: 1200, q: 1.5, d: 0.22, g: 0.17, a: 0.02 }); }
      else if (burns(by)) { this.hiss({ f: 500, f1: 1500, q: 0.7, d: 0.42, g: 0.42, a: 0.03 }); this.tone({ f: 130, f1: 70, d: 0.3, g: 0.22 }); }
      else { this.tone({ type: 'sawtooth', f: 720, f1: 190, d: 0.32, g: 0.09 }); this.tone({ f: 880, f1: 240, d: 0.36, g: 0.2 }); this.hiss({ f: 2600, f1: 900, q: 1.5, d: 0.3, g: 0.13 }); }
    }
    if (k === 'beam') {
      const L = 0.5, hot = burns(by), f = hot ? 95 : 140; this.tone({ type: 'sawtooth', f, d: 0.16, g: 0.13, a: 0.01 }); for (const m of [1, 1.503, 3.01]) { const s = this.t0, o = this.ctx.createOscillator(), e = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f * m; o.frequency.linearRampToValueAtTime(f * m * 1.06, s + L); e.gain.value = 0; e.gain.setValueAtTime(0, s); e.gain.linearRampToValueAtTime(0.075 / m, s + 0.02); e.gain.setValueAtTime(0.075 / m, s + L); e.gain.linearRampToValueAtTime(0, s + L + 0.12); o.connect(e); e.connect(this.to); o.start(s); o.stop(s + L + 0.14); }
      this.tone({ f: 1500, f1: 520, d: 0.12, g: 0.18 }); for (let i = 0; i < 8; i++) this.hiss({ f: hot ? rand(500, 1400) : rand(2200, 4800), q: hot ? 1 : 4, d: 0.07, g: 0.2, t: i * 0.065 });
    }
    if (k === 'fall') { this.body(stuffOf(by), Math.max(0.8, heavy), 0.38); this.hiss({ kind: 'lowpass', f: 1200, f1: 300, d: 0.3, g: 0.17, t: 0.05 }); this.body(stuffOf(by), Math.max(0.7, heavy), 0.15, 0.16); }
    if (k === 'cloth' || k === 'salute') { for (let i = 0; i < 3; i++) this.hiss({ f: rand(1400, 2600), q: 0.8, d: 0.08, g: 0.085, t: i * 0.07, a: 0.03 }); if (k === 'salute') this.body('flesh', 0.7, 0.13, 0.2); if (by.mat === 'metal') this.ring(560, [1, 1.7, 2.9], 0.14, 0.04, 0.1); }
    if (k === 'word') this.voice(by.build === 'kid' ? rand(290, 350) : by.build === 'woman' ? rand(195, 245) : by.build === 'bulk' ? rand(75, 92) : rand(105, 138), rand(0.08, 0.14), 0.5, robot);
    if (k === 'cry') {
      if (by.build === 'dino') { for (const [f, g] of [[88, 0.4], [131, 0.25], [61, 0.3]]) this.growl(f, f * 0.55, 1.1, g, 26); this.hiss({ f: 900, f1: 300, q: 0.7, d: 0.9, g: 0.34, a: 0.12 }); }
      else if (by.build === 'dog') for (const t of [0, 0.17]) { this.tone({ type: 'sawtooth', f: 520, f1: 240, d: 0.09, g: 0.16, t }); this.hiss({ f: 1100, q: 1.5, d: 0.07, g: 0.26, t }); }
      else this.growl(rand(78, 105) / Math.sqrt(h), 62, 0.75, 0.26, 17);
    }
  }
  /** A nonsense syllable: a buzz shaped by the two resonances of a vowel. */
  private voice(f: number, d: number, g: number, robot: boolean) {
    const v = VOWELS[Math.floor(Math.random() * VOWELS.length)], s = this.t0, o = this.ctx.createOscillator(); o.type = robot ? 'square' : 'sawtooth'; o.frequency.setValueAtTime(f * 1.06, s); o.frequency.linearRampToValueAtTime(f * rand(0.86, 1), s + d); const e = this.env(g, s, 0.018, d);
    v.forEach((r, i) => { const b = this.ctx.createBiquadFilter(), m = this.ctx.createGain(); b.type = 'bandpass'; b.frequency.value = r * (f > 180 ? 1.16 : 1); b.Q.value = 7; m.gain.value = i ? 0.5 : 1; o.connect(b); b.connect(m); m.connect(e); }); o.start(s); o.stop(s + d + 0.05); if (robot) this.ring(f * 4, [1, 1.5], d, 0.015);
  }
  private growl(f: number, f1: number, d: number, g: number, rate: number) { const o = this.tone({ type: 'sawtooth', f, f1, d, g, a: 0.12 }), l = this.ctx.createOscillator(), m = this.ctx.createGain(); l.frequency.value = rate; m.gain.value = f * 0.22; l.connect(m); m.connect(o.frequency); l.start(this.t0); l.stop(this.t0 + d + 0.2); }

  /** Air that rushes by while the camera moves; returns the control, 0 to 1. */
  wind() {
    const n = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); n.buffer = this.noise; n.loop = true; b.type = 'bandpass'; b.Q.value = 0.6; b.frequency.value = 240; g.gain.value = 0; n.connect(b); b.connect(g); g.connect(this.out); n.start();
    return (v: number) => { const t = this.ctx.currentTime; g.gain.setTargetAtTime(v * 0.17, t, 0.09); b.frequency.setTargetAtTime(220 + v * 620, t, 0.12); };
  }
}
