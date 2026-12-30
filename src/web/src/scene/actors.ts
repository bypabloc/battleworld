import * as THREE from 'three';
import geo from '../data/geo.json';
import { Bolts } from './bolts';
import { POSTS, powOf, SCENES, WALL, type Look, type Scene } from './cast';
import { place } from './camera';
import { allowed, Bounded, draw } from './detail';
import { FIGURE_DEPTH, FIGURE_FRAG, figureVertex } from './figure-shader';
import { ARM_ANGLE, AURA, BONES, ARM_L, ARM_R, bandRest, CAPE, FORE_L, FORE_R, FXB, hammerHead, HEAD, LEG_L, LEG_R, SHIN_L, SHIN_R, skeleton, TORSO, type Skeleton } from './figures';
import type { Clearing } from './monuments';
import { REL, type Field, type Shared } from './planet';
import type { V3 } from './sculpt';
import { figureGeometry, Studio } from './studio';
import { crawl, game, GAMES, hurl, play, smite, type Flash, type Spark } from './thunder';
import { wallLatitude } from './wall';
import type { SceneCue } from '../sound/synth';

/**
 * The inhabitants: original sculpted figures that fight, chase, talk and patrol. Every figure is one height tall, looks
 * towards -y and hangs from thirteen bones whose matrices live in a float texture. Workers sculpt them when the camera
 * comes near: a light version first, then a fine one for the domain in focus.
 */
const TEXELS = BONES * 3 + 2, D = 180 / Math.PI, MOON = 42, /** Scale of the deck of Knowhere on the map. */ MOON_SIZE = 0.09, HALF = Math.PI / 2;

// ---- pose channels ----
const LEAN = 0, TWIST = 1, NOD = 2, LOOK = 3, AL = 4, SL = 5, EL = 6, AR = 7, SR = 8, ER = 9, LL = 10, LR = 11, KL = 12, KR = 13, UP = 14, FALL = 15, FLAP = 16, CH = 17;
type Act = 'idle' | 'go' | 'strike' | 'back' | 'cast' | 'hurt' | 'block' | 'down';
interface Actor { look: Look; name: string; row: number; i: number; bones: Skeleton; mesh: THREE.Mesh | null; level: number; asked: number; born: number; h: number; x: number; y: number; hx: number; hy: number; yaw: number; act: Act; t: number; cd: number; done: boolean; foe: number; pose: Float32Array; goal: Float32Array; phase: number; pace: number; beat: number; px: number; py: number; close?: boolean; bands?: Bands; fx: { len: number; size: number; at: number; pitch: number; yaw?: number; /** Height over the muzzle and tumble. */ up?: number; roll?: number; /** Turn about the vertical. */ spin?: number } | null; /** The effect is bare magnetism, not metal on the move. */ pure?: boolean; /** Lifts the load overhead and drops it, instead of hurling it. */ slam?: boolean; sx: number; sy: number; /** Hammer and body as last posed, in stage units. */ spark: Spark; head: V3 | null; /** Seconds of current left in the body. */ zap: number }
/** Ten rings worn on the forearms: how far each is from the arm (0 to 1), and its loose place, turn and size. */
interface Bands { rest: THREE.Matrix4[]; size: number[]; away: Float32Array; p: THREE.Vector3[]; q: THREE.Quaternion[]; r: Float32Array; glow: number; spin: number }
const THROW = 2.3, flight = (k: number, i: number) => (k - 0.2 - i * 0.035) / 0.54;
/** Centre, figure height and, on the wall or over the clouds of Doomgard, how far above the ground they are. */
export interface Stage { n: number; lon: number; lat: number; c: number; up: number }
/** `home` is the domain it opens with; guard posts belong to the Shield. */
interface Troupe extends Stage { home: number; scene: Scene; actors: Actor[]; on: boolean; far: number; clock: number; seed: number; ready: boolean; /** Room its figures and their powers take, for culling. */ ball: THREE.Sphere }

/** Open ground for each scene: in front of the monument when it fits, else wherever the border is farthest. */
export function planStages(field: Field): Map<number, Stage> {
  const out = new Map<number, Stage>();
  for (const [key, g] of Object.entries(geo.domains)) {
    const n = +key, s = Math.min(0.12, Math.max(0.038, g.inner * 0.47)), full = Math.min(0.044, s * 0.5); let best = -9, at: Stage = { n, lon: g.lon, lat: g.lat, c: full, up: 0 };
    if (n === 41) { const lon = -178 + 8 * Math.round((g.lon + 178) / 8); out.set(n, { n, lon, lat: wallLatitude(lon), c: 0.02, up: 0.028 }); continue; } // on the walkway, where a tower is left out
    for (const f of [1, 0.8, 0.62]) for (let a = 0; a <= 180; a += 12) for (const q of a % 180 ? [-1, 1] : [1]) for (let d = 1.05; d < 2.3; d += 0.15) {
      const t = ((q * a - 90) / D), lat = g.lat + Math.sin(t) * d * s * D, lon = g.lon + (Math.cos(t) * d * s * D) / Math.max(0.2, Math.cos(lat / D)); let edge = 9, h0 = 9, h1 = 0; const c = full * f;
      for (let i = 0; i < 12; i++) { const w = (i / 12) * Math.PI * 2, la = lat + Math.sin(w) * 1.5 * c * D, lo = lon + (Math.cos(w) * 2.5 * c * D) / Math.max(0.2, Math.cos(lat / D)), h = field.ground(lo, la); edge = Math.min(edge, field.at(lo, la) === n ? field.edge(lo, la) : -0.05); h0 = Math.min(h0, h); h1 = Math.max(h1, h); }
      const score = Math.min(edge, 0.02) * 60 - (a / 180) * 1.3 - Math.abs(d - 1.45) * 0.25 - (h1 - h0) * 0.6 - (1 - f) * 1.2; if (score > best) { best = score; at = { n, lon, lat, c, up: 0 }; }
    }
    if (n === 33) at.lat -= at.c * 0.75 * D; // leaves the mansion's fountain in view, not under the villain
    if (n === 14) at.up = at.c * 1.5;
    out.set(n, at);
  }
  out.set(MOON, { n: MOON, lon: 0, lat: 0, c: 0.36, up: 0 }); return out;
}
export const clearings = (s: Map<number, Stage>): Clearing[] => [...s.values()].filter((x) => x.n !== MOON).map((x) => ({ n: x.n, lon: x.lon, lat: x.lat, r: x.c * 2.9 }));

/** Everyone on the map. Only open domains near the camera are simulated and drawn. */
export class Actors {
  readonly group = new THREE.Group();
  private troupes = new Map<number, Troupe>(); private data: Float32Array; private tex: THREE.DataTexture; private moonM = { value: new THREE.Matrix4() };
  private m = Array.from({ length: BONES }, () => new THREE.Matrix4()); private a = new THREE.Matrix4(); private b = new THREE.Matrix4(); private root = new THREE.Matrix4();

  private bolts: Bolts; /** Strongest lightning of this frame, for the light it casts. */ flash: { n: number; lon: number; lat: number; ground: number; up: number; power: number; reach: number } | null = null;
  private skin: THREE.ShaderMaterial; private depth: THREE.ShaderMaterial; private studio: Studio;

  constructor(private field: Field, shared: Shared, private stages: Map<number, Stage>, public fine: boolean) {
    const scenes = { ...SCENES, ...POSTS }, rows = Object.values(scenes).reduce((s, x) => s + x.cast.length + x.cast.filter((l) => l.bands).length, 0); this.data = new Float32Array(rows * TEXELS * 4); this.tex = new THREE.DataTexture(this.data, TEXELS, rows, THREE.RGBAFormat, THREE.FloatType);
    const uniforms = { ...shared, uBones: { value: this.tex }, uMoonM: this.moonM }, vertexShader = figureVertex(BONES);
    this.skin = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader: FIGURE_FRAG }); this.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader: FIGURE_DEPTH });
    this.bolts = new Bolts(shared, this.moonM, fine ? 260 : 130, fine); this.group.add(this.bolts.mesh);
    this.cap = fine ? 14 : 6; this.studio = new Studio(Math.max(1, Math.min(fine ? 6 : 2, (navigator.hardwareConcurrency || 4) - 2)), (d) => { const t = this.troupes.get(d.n)!, a = t.actors[d.i]; a.asked = -1; this.dress(t, a, figureGeometry(d.baked), +d.fine); });
    const none = this.mesh(figureGeometry({ pos: new Float32Array(9), nor: new Int8Array(12), col: new Uint8Array(12), par: new Uint8Array(12), bone: new Uint8Array(12), wei: new Uint8Array(12), idx: new Uint32Array(3) })); none.visible = false; // lets the programs compile before anyone arrives
    let row = 0;
    for (const [key, scene] of Object.entries(scenes)) {
      const n = +key, actors = scene.cast.map((look, i): Actor => ({ look, name: look.name, row: row + scene.cast.slice(0, i).filter((l) => l.bands).length + i, i, bones: skeleton(look), mesh: null, level: -1, asked: -1, born: 0, h: look.h ?? (look.build === 'kid' ? 0.72 : look.build === 'bulk' ? 1.25 : look.build === 'woman' ? 0.97 : 1), x: 0, y: 0, hx: 0, hy: 0, yaw: 0, act: 'idle', t: 0, cd: 0.4 + i * 0.9, done: false, foe: 0, pose: new Float32Array(CH), goal: new Float32Array(CH), phase: i * 1.7, pace: 0, beat: 0, px: 0, py: 0, fx: null, sx: 0, sy: 0, spark: { tip: [0, 0, 1], mid: [0, 0, 0.6], h: 1 }, head: look.thor ? hammerHead(look) : null, zap: 0 })); for (const a of actors) if (a.look.bands) { a.bands = strap(a.look); row++; }
      row += actors.length;
      const post = POSTS[n], base = stages.get(post ? WALL : n)!, east = base.lon + (post?.east ?? 0), at = post ? { ...base, n, lon: east - 360 * Math.round(east / 360), lat: wallLatitude(east - 360 * Math.round(east / 360)) } : base;
      const t: Troupe = { ...at, home: post ? WALL : n, scene, actors, on: false, far: 9, clock: 0, seed: n * 7919 + 13, ready: false, ball: new THREE.Sphere() }; this.block(t); this.troupes.set(n, t);
    }
  }
  private cap: number;
  /** Hears what the cast of one domain does: the selected one, or else the nearest. Left empty while the sound is off. */
  onCue: ((n: number, name: string, cue: SceneCue) => void) | null = null; private heard = 0;
  private cue(t: Troupe, a: Actor, k: SceneCue['k'], to?: Actor) { if (this.onCue && t.n === this.heard && a.born > 0.5) this.onCue(t.n, a.name, { k, by: a.pure ? { ...a.look, pow: 'psychic' } : a.look, to: to?.look, h: a.h }); }
  /** True once each time `beat` changes, for things that happen every so often. */
  private beat(a: Actor, beat: number) { const b = Math.floor(beat), fresh = b !== a.beat; a.beat = b; return fresh; }
  private mesh(g: THREE.BufferGeometry, t?: Troupe, a?: Actor) { const m = new Bounded(g, this.skin); m.userData.depth = this.depth; if (t && a) { m.boundingSphere = t.ball; m.onBeforeRender = () => draw(m.geometry, allowed(t.ball) / (t.c * a.h * (t.n === MOON ? MOON_SIZE : 1))); } else m.frustumCulled = false; this.group.add(m); return m; }
  private dress(t: Troupe, a: Actor, g: THREE.BufferGeometry, level: number) { if (a.mesh) { a.mesh.geometry.dispose(); a.mesh.geometry = g; } else a.mesh = this.mesh(g, t, a); a.level = level; }
  private undress(t: Troupe) { for (const a of t.actors) { if (a.mesh) { this.group.remove(a.mesh); a.mesh.geometry.dispose(); a.mesh = null; } a.level = -1; a.born = 0; } }
  /** Hands out sculpting work, nearest domain first, and lets go of the domains left far behind. */
  private commission(zoom: number, selected: number) {
    const rank = (t: Troupe) => (t.n === selected ? -1 : t.far + (t.home !== t.n && selected !== t.home ? 0.12 : 0)); // guards wait for the casts of whole domains
    const near = [...this.troupes.values()].filter((t) => t.on).sort((a, b) => rank(a) - rank(b)).slice(0, this.cap);
    const ask = (t: Troupe, level: number) => { for (const a of t.actors) { if (this.studio.idle < 1) return; if (a.level < level && a.asked < 0) { a.asked = level; this.studio.order({ n: t.n, i: a.i, row: a.row, fine: level > 0 }); } } };
    if (near[0]) ask(near[0], 0); if (this.fine && near[0] && (zoom > 0.6 || near[0].n === selected)) ask(near[0], 1); for (const t of near.slice(1)) ask(t, 0);
    const kept = [...this.troupes.values()].filter((t) => t.actors.some((a) => a.mesh)); if (kept.length > this.cap) { const gone = kept.filter((t) => !near.includes(t)).sort((a, b) => b.far - a.far)[0]; if (gone) this.undress(gone); }
  }
  private rnd(t: Troupe) { t.seed = (t.seed * 48271) % 2147483647; return t.seed / 2147483647; }

  /** Opening positions. */
  private block(t: Troupe) {
    const N = t.actors.length, { kind, heroes = 1 } = t.scene;
    for (const a of t.actors) {
      const i = a.i; let x = 0, y = 0;
      if (kind === 'duel') { const pair = i >> 1, far = N > 2 ? (pair ? 1.35 : -1.35) : 0, solo = N % 2 && i === N - 1; x = solo ? 1.5 : N === 3 ? (i ? 0.65 : -0.95) : far + (i % 2 ? 0.62 : -0.62); y = solo ? 0.7 : pair ? 0.35 : -0.3; }
      if (kind === 'boss') { if (!i) y = 0.55; else { const s = [[-1.45, -0.05], [1.45, -0.05], [-0.8, -0.95], [0.95, -0.9]][i - 1]; [x, y] = s; } }
      if (kind === 'horde') { if (i < heroes) { x = (i - (heroes - 1) / 2) * 0.85; y = 0.2 - i * 0.12; } else { const q = i - heroes, k = N - heroes, w = Math.PI * (1.12 + (0.76 * q) / Math.max(1, k - 1)) + (q % 2 ? 0 : 0); x = Math.cos(w) * 2.05; y = Math.sin(w) * 1.1 + 0.3; } }
      if (kind === 'court') { if (!i) y = 0.8; else { const w = Math.PI * (1.02 + (0.96 * (i - 1)) / Math.max(1, N - 2)); x = Math.cos(w) * 1.55; y = 0.45 + Math.sin(w) * 0.95; } }
      if (kind === 'talk') { const w = Math.PI * (0.5 + (i * 2) / N) + 0.35; x = Math.cos(w) * 0.95; y = Math.sin(w) * 0.7; }
      if (kind === 'watch') { x = [-0.35, 0.4][i] ?? 0; y = i ? 0.24 : -0.26; }
      if (kind === 'patrol' && t.n !== 41) { if (i) { x = (i - N / 2) * 0.72; y = 0.45; } else y = -0.45; }
      a.x = a.hx = a.px = x; a.y = a.hy = a.py = y; a.yaw = Math.atan2(-x, y + 0.01);
    }
  }

  // ---- behaviour ----
  private reset(a: Actor) { const g = a.goal; g.fill(0); g[SL] = g[SR] = 0.14; g[EL] = g[ER] = 0.22; }
  private face(a: Actor, x: number, y: number, dt: number, rate = 9) { const d = Math.atan2(x - a.x, -(y - a.y)) - a.yaw; a.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * rate); }
  /** Moves towards a point; true on arrival. */
  private walk(a: Actor, x: number, y: number, v: number, dt: number) { const dx = x - a.x, dy = y - a.y, L = Math.hypot(dx, dy), s = Math.min(L, v * dt); if (L > 1e-4) { a.x += (dx / L) * s; a.y += (dy / L) * s; } return L - s < 0.03; }
  private guard(a: Actor, time: number) { const g = a.goal, w = Math.sin(time * 2.4 + a.phase); g[LEAN] = 0.1; g[AL] = 0.75 + w * 0.06; g[EL] = 1.25; g[AR] = a.look.hold ? 0.45 : 0.6; g[ER] = a.look.hold ? 0.7 : 1.35; g[LL] = 0.28; g[LR] = -0.24; g[KL] = 0.24; g[KR] = 0.24; g[UP] = -0.012 + w * 0.006; if (a.look.hold?.[0] === 'bow') { g[AR] = 0.55; g[ER] = 0.95; } if (a.look.shamble) { g[AL] = 1.25 + w * 0.12; g[AR] = 1.4 - w * 0.1; g[EL] = g[ER] = 0.2; g[NOD] = 0.2 + w * 0.15; } }
  private struck(t: Troupe, a: Actor, by: Actor, heavy: boolean) {
    if (a.act === 'down') return; const d = Math.hypot(a.x - by.x, a.y - by.y) || 1, block = a.act === 'idle' && (a.look.shield ? this.rnd(t) < 0.8 : this.rnd(t) < 0.35);
    a.sx = (a.x - by.x) / d; a.sy = (a.y - by.y) / d; a.act = block ? 'block' : heavy && a.h < 1.3 && this.rnd(t) < (t.scene.kind === 'horde' && a.i >= (t.scene.heroes ?? 1) ? 0.75 : 0.3) ? 'down' : 'hurt'; a.t = 0; a.fx = null; if (by.look.thor) a.zap = block ? 0.4 : 0.9; this.cue(t, by, a.act === 'block' ? 'block' : 'hit', a);
  }
  private rival(t: Troupe, a: Actor) {
    const N = t.actors.length, { kind, heroes = 1 } = t.scene, any = (lo: number, hi: number) => lo + Math.floor(this.rnd(t) * (hi - lo));
    if (kind === 'duel') return a.i ^ 1 && (a.i ^ 1) < N ? a.i ^ 1 : a.i === 1 ? 0 : 1; if (kind === 'boss') return a.i ? 0 : any(1, N);
    if (a.i < heroes) return any(heroes, N); const h = any(0, heroes); return t.actors[h].look.build === 'kid' ? 0 : h;
  }
  /** Height, in figure heights, where the power leaves the body. */
  private muzzle(a: Actor) { const { from, build } = a.look, z = a.bones.pivots[HEAD][2], hs = build === 'head' ? 0.62 : build === 'kid' ? 0.24 : 0.162; return from ? (build === 'head' ? 0.31 : z) + hs * (from === 'eyes' ? 0.5 : from === 'brow' ? 0.8 : 0.2) : 0.6; }
  private aim(t: Troupe, a: Actor, f: Actor) { const d = Math.max(0.3, Math.hypot(a.x - f.x, a.y - f.y) / a.h - 0.3); return { d, pitch: Math.atan2((this.lift(f, t) + 0.55 * f.h - this.lift(a, t) - this.muzzle(a) * a.h) / a.h, d) }; }
  /** Shots exchanged on the run. */
  private snipe(t: Troupe, a: Actor) {
    const { atk } = a.look; a.fx = null; if (atk !== 'beam' && atk !== 'orb') return; const T = 3.4, p = t.clock / T + a.i * 0.37, k = (p % 1) / 0.42, n = Math.floor(p), f = t.actors[a.i ? 0 : 1 + (n % (t.actors.length - 1))]; if (k > 1) { a.done = false; return; }
    const { d, pitch } = this.aim(t, a, f), yaw = Math.atan2(f.x - a.x, -(f.y - a.y)), turn = Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)), g = a.goal; g[AR] = 1.5 + pitch; g[ER] = 0; g[TWIST] = Math.max(-0.9, Math.min(0.9, turn)); g[LOOK] = 0;
    if (this.beat(a, p) || !a.done) { a.done = true; this.cue(t, a, atk === 'beam' ? 'beam' : 'launch'); } a.fx = atk === 'beam' ? { len: d * Math.min(1, k * 3), size: Math.min(1, (1 - k) * 4), at: 0.3, pitch, yaw } : { len: 1, size: 1.1, at: 0.3 + d * k, pitch: pitch + (powOf(a.look) === 'bomb' ? 0.5 * (0.5 - k) : 0), yaw };
  }
  private fight(t: Troupe, a: Actor, dt: number) {
    const g = a.goal, f = t.actors[a.foe], atk = a.look.atk ?? 'punch', slow = a.look.shamble; a.t += dt; this.guard(a, t.clock); this.face(a, f.x, f.y, dt);
    const stab = a.look.hold?.[0] === 'spear' || a.look.hold?.[0] === 'trident', bow = a.look.hold?.[0] === 'bow', reach = stab ? 0.72 * a.h + 0.08 * f.h : 0.36 + (a.h + f.h) * 0.13 + (a.look.hold ? 0.12 : 0) + (a.look.build === 'dino' ? 0.3 : 0);
    if (a.act === 'idle') { this.walk(a, a.hx + Math.sin(t.clock * 0.5 + a.phase) * 0.12, a.hy + Math.cos(t.clock * 0.6 + a.phase) * 0.08, 0.35, dt); a.cd -= dt; if (a.cd <= 0) { if (a.bands) a.close = !a.close && this.rnd(t) < 0.55; a.foe = this.rival(t, a); if (t.actors[a.foe].act !== 'down') { a.act = a.look.thor ? (this.rnd(t) < 0.45 ? 'cast' : 'go') : (atk === 'beam' || atk === 'orb') && !a.close ? 'cast' : 'go'; a.t = 0; a.done = false; a.pure = powOf(a.look) === 'magnet' && this.rnd(t) < 0.35; if (a.act === 'go') this.cue(t, a, slow ? 'cry' : 'dash'); } else a.cd = 0.5; } }
    else if (a.act === 'go') { const d = Math.hypot(a.x - f.x, a.y - f.y) || 1; if (this.walk(a, f.x + ((a.x - f.x) / d) * reach, f.y + ((a.y - f.y) / d) * reach, slow ? 0.42 : 2.1, dt) || a.t > 7) { a.act = 'strike'; a.t = 0; } }
    else if (a.act === 'strike') {
      const T = atk === 'smash' ? 0.95 : 0.7, k = a.t / T, hit = 0.46, was = (a.t - dt) / T; if (a.look.thor && was < 0.1 && k >= 0.1) this.cue(t, a, 'charge'); if (was < 0.4 && k >= 0.4) this.cue(t, a, a.look.build === 'dog' ? 'cry' : 'swing');
      if (k < hit) { if (atk === 'smash') { g[AL] = g[AR] = 2.75; g[EL] = g[ER] = 0.5; g[LEAN] = -0.2; } else if (stab) { g[AR] = -0.6; g[ER] = 0.9; g[TWIST] = -0.35; g[AL] = 0.9; } else if (atk === 'slash') { g[AR] = 1.9; g[SR] = 1.1; g[ER] = 1; g[TWIST] = -0.75; } else { g[AR] = -0.5; g[ER] = 1.9; g[TWIST] = -0.55; g[AL] = 1.1; } }
      else if (k < 0.8) { if (atk === 'smash') { g[AL] = g[AR] = 0.75; g[EL] = g[ER] = 0.1; g[LEAN] = 0.6; g[UP] = -0.05; } else if (stab) { const rise = Math.atan2(this.lift(f, t) + 0.55 * f.h - this.lift(a, t) - 0.45 * a.h, reach); g[AR] = 0.36 + rise; g[ER] = 0; g[SR] = 0.02; g[TWIST] = 0.05; g[LEAN] = 0.3; } else if (atk === 'slash') { g[AR] = 0.9; g[SR] = -0.7; g[ER] = 0.1; g[TWIST] = 0.8; g[LEAN] = 0.25; } else { g[AR] = 1.55; g[ER] = 0; g[TWIST] = 0.6; g[LEAN] = 0.25; } g[LL] = 0.6; g[LR] = -0.45; }
      if (k > 0.55 && !a.done) { a.done = true; this.struck(t, f, a, atk === 'smash' || this.rnd(t) < 0.4); }
      a.fx = k > 0.55 && k < 0.8 ? { len: 1, size: Math.sin(((k - 0.55) / 0.25) * Math.PI) * 1.15, at: reach / a.h, pitch: 0 } : null; if (k >= 1) { a.act = 'back'; a.t = 0; }
    }
    else if (a.act === 'back') { if (this.walk(a, a.hx, a.hy, slow ? 0.4 : 1.25, dt) || a.t > 6) { a.act = 'idle'; a.cd = 0.7 + this.rnd(t) * 2.4; } }
    else if (a.act === 'cast' && a.bands) { // the right hand throws five rings, waits, and catches them
      const k = a.t / THROW, was = (a.t - dt) / THROW, { d, pitch } = this.aim(t, a, f), hit = 0.2 + 0.54 * 0.5; if (was < 0.02 && k >= 0.02) this.cue(t, a, 'charge'); if (was < 0.2 && k >= 0.2) this.cue(t, a, 'launch');
      if (k < 0.18) { g[AR] = -0.35; g[ER] = 1.7; g[TWIST] = -0.7; g[AL] = 1.45; g[EL] = 0.35; g[LEAN] = -0.05; } else if (k < 0.5) { g[AR] = 1.52 + pitch; g[ER] = 0; g[TWIST] = 0.65; g[AL] = -0.3; g[EL] = 1.5; g[LEAN] = 0.24; } else { g[AR] = 1.35 + pitch; g[ER] = 0.45; g[TWIST] = 0.2; g[AL] = 0.8; g[EL] = 1.5; } g[LL] = 0.6; g[LR] = -0.45; g[KL] = 0.5; g[UP] = -0.03;
      if (k > hit && !a.done) { a.done = true; this.struck(t, f, a, this.rnd(t) < 0.5); } const b = (k - hit) / 0.13; a.fx = b > 0 && b < 1 ? { len: 1, size: 0.35 + b * 0.9 - Math.max(0, b - 0.7) * 3.6, at: 0.3 + d, pitch } : null;
      if (k >= 1) { a.act = 'idle'; a.fx = null; a.cd = 0.6 + this.rnd(t) * 1.8; }
    }
    else if (a.act === 'cast' && a.look.thor) { // calls a bolt down on the hammer and throws it
      const T = 1.9, k = a.t / T, was = (a.t - dt) / T; if (was < 0.06 && k >= 0.06) this.cue(t, a, 'charge'); if (was < 0.46 && k >= 0.46) this.cue(t, a, 'beam');
      if (k < 0.42) { g[AR] = 2.3; g[ER] = 0.1; g[SR] = 0.25; g[AL] = -0.2; g[SL] = 0.5; g[LEAN] = -0.14; g[NOD] = -0.25; } else if (k < 0.85) { g[AR] = 0.85; g[ER] = 0; g[SR] = 0.05; g[TWIST] = 0.5; g[LEAN] = 0.3; g[LL] = 0.6; g[LR] = -0.45; g[KL] = 0.5; g[AL] = -0.5; }
      if (k > 0.5 && !a.done) { a.done = true; this.struck(t, f, a, this.rnd(t) < 0.5); } if (k >= 1) { a.act = 'idle'; a.cd = 0.8 + this.rnd(t) * 2; }
    }
    else if (a.act === 'cast' && powOf(a.look) === 'magnet' && !a.pure) { // tears a girder off the ground, holds it overhead and strikes with it
      const T = 2.3, k = a.t / T, was = (a.t - dt) / T, { d, pitch } = this.aim(t, a, f), ease = THREE.MathUtils.smoothstep, drop = -Math.tan(pitch) * d, floor = 0.1 - this.muzzle(a) - this.lift(a, t) / a.h; if (was < 0.02 && k >= 0.02) { a.slam = this.rnd(t) < 0.5; this.cue(t, a, 'charge'); } if (was < 0.55 && k >= 0.55) this.cue(t, a, 'launch');
      const rise = ease(k, 0.05, 0.4), u = Math.max(0, Math.min(1, (k - 0.55) / 0.17)), fall = ease(k, 0.76, 0.92), top = a.slam ? 1.0 : 0.62, near = a.slam ? 0.3 + (d - 0.3) * ease(k, 0.3, 0.55) : 0.5, hit = 0.3 + d, held = floor + (top - floor) * rise + 0.025 * Math.sin(a.t * 9) * rise;
      a.fx = k > 0.03 && k < 0.98 ? { len: 1, size: 1.25 * Math.min(1, (k - 0.03) * 12, (0.98 - k) * 14), at: near + (hit - near) * u ** 1.5 - 0.12 * fall, pitch: 0, up: held + (-drop - held) * u ** 1.8 + (floor + drop) * fall, roll: 0.5 * rise * Math.sin(a.t * 2.4) + u * 4.4 } : null;
      if (k < 0.55) { g[AL] = 0.5 + 1.9 * rise; g[AR] = 0.4 + 2.1 * rise; g[SL] = g[SR] = 0.4; g[EL] = g[ER] = 0.35; g[LEAN] = 0.16 - 0.3 * rise; g[NOD] = -0.25 * rise; } else if (k < 0.85) { g[AR] = 1.3 + pitch; g[AL] = 1.1; g[EL] = 0.2; g[ER] = 0; g[SR] = 0.05; g[TWIST] = 0.35; g[LEAN] = 0.34; g[LL] = 0.6; g[LR] = -0.45; g[KL] = 0.5; }
      if (u >= 1 && !a.done) { a.done = true; this.struck(t, f, a, a.slam || this.rnd(t) < 0.4); } if (k >= 1) { a.act = 'idle'; a.fx = null; a.cd = 0.9 + this.rnd(t) * 2.2; }
    }
    else if (a.act === 'cast') {
      const T = 1.5, k = a.t / T, was = (a.t - dt) / T; if (was < 0.1 && k >= 0.1) this.cue(t, a, 'charge'); if (was < 0.3 && k >= 0.3) this.cue(t, a, atk === 'beam' ? 'beam' : 'launch');
      const { d, pitch } = this.aim(t, a, f), start = a.look.from ? 0.12 : 0.3; if (a.look.from) { g[NOD] = -pitch * 0.6; if (a.look.visor) { g[AR] = 1.25; g[ER] = 2.2; g[SR] = -0.1; } else { g[AL] = g[AR] = -0.35; g[SL] = g[SR] = 0.35; g[LEAN] = 0.18; } } else { g[AR] = 1.52 + pitch; g[ER] = k < 0.3 && !a.look.hold ? 0.9 : 0; g[TWIST] = 0.25; g[AL] = atk === 'orb' ? 1.1 : 0.3; if (bow) { g[SR] = 0; g[AL] = 1.35 + pitch; g[SL] = k < 0.3 ? -0.45 : 0.1; g[EL] = k < 0.3 ? 1.2 + k * 3 : 2.2; } } if (k > 0.3 && k < 0.4) g[LEAN] = -0.12;
      const u = (k - 0.3) / 0.35; if (atk === 'beam') { a.fx = k > 0.3 && k < 0.72 ? { len: (d + 0.3 - start) * Math.min(1, u * 7), size: Math.min(1, u * 9) * (powOf(a.look) === 'web' || powOf(a.look) === 'hair' ? 1 : 0.85 + 0.25 * Math.sin(a.t * 60)), at: start, pitch } : null; if (k > 0.42 && !a.done) { a.done = true; this.struck(t, f, a, false); } }
      else { a.fx = u > 0 && u < 1 ? { len: 1, size: 1.1, at: 0.3 + d * u, pitch } : k < 0.3 && k > 0.1 ? { len: 1, size: (k - 0.1) * 4, at: 0.3, pitch } : null; if (u >= 1 && !a.done) { a.done = true; this.struck(t, f, a, this.rnd(t) < 0.35); } }
      if (k >= 1) { a.act = 'idle'; a.fx = null; a.cd = 1 + this.rnd(t) * 2.6; }
    }
    else if (a.act === 'hurt') { const k = a.t / 0.6; g[LEAN] = -0.5; g[NOD] = -0.35; g[AL] = 0.3; g[AR] = 0.2; g[SL] = g[SR] = 0.7; g[LL] = 0.5; if (k < 0.5) { a.x += a.sx * dt * 0.9; a.y += a.sy * dt * 0.9; } if (k > 1) { a.act = 'back'; a.t = 0; } }
    else if (a.act === 'block') { g[AL] = 1.45; g[EL] = 1.3; g[SL] = -0.35; g[AR] = 1.2; g[ER] = 1.7; g[LEAN] = 0.2; g[UP] = -0.04; g[KL] = g[KR] = 0.5; if (a.t > 0.6) { a.act = 'idle'; a.cd = Math.min(a.cd, 0.25); } }
    else if (a.act === 'down') { if (a.t - dt < 0.3 && a.t >= 0.3) this.cue(t, a, 'fall'); g[FALL] = a.t < 1.7 ? 1.45 : 0.3; g[SL] = g[SR] = 1; g[AL] = g[AR] = 0.4; g[LL] = 0.35; g[LR] = 0.1; if (a.t < 0.35) { a.x += a.sx * dt * 1.7; a.y += a.sy * dt * 1.7; } if (a.t > 2.3) { a.act = 'back'; a.t = 0; } }
  }
  private lift(a: Actor, t: Troupe): number { if (a.look.on !== undefined) { const m = t.actors[a.look.on]; return m.h * 0.6 - a.h * 0.36 + Math.abs(Math.cos(m.phase)) * 0.018 * m.h; } return a.look.fly && a.act !== 'down' ? 0.42 + Math.sin(t.clock * 1.6 + a.phase) * 0.06 : 0; }
  private speak(t: Troupe, a: Actor, k: number, time: number) { const g = a.goal; if (this.beat(a, time * 6.2) && a.beat % 11 < 8 && Math.random() < 0.85) this.cue(t, a, 'word'); g[AR] = 0.7 + Math.sin(time * 3.1) * 0.35 * k; g[ER] = 1.1 + Math.sin(time * 4.3) * 0.4; g[SR] = 0.35; g[AL] = 0.35 + Math.sin(time * 2.3 + 1) * 0.3; g[EL] = 0.9; g[NOD] = Math.sin(time * 5) * 0.08; }
  /** Shows a power in the hand without letting it go. */
  private conjure(t: Troupe, a: Actor, k: number) { if (a.look.atk !== 'orb') return; const s = Math.min(1, (k - 0.5) * 6, (0.95 - k) * 6); if (s > 0) { a.goal[AR] = 1.35; a.goal[ER] = 0.35; if (this.beat(a, 1e6 + Math.floor(t.clock / 3))) this.cue(t, a, 'charge'); a.fx = { len: 1, size: s * 0.85, at: 0.42, pitch: 0.25 }; } }
  /** One after another they come up, kneel and are blessed with an open hand; nobody is struck. */
  private bless(t: Troupe, a: Actor, dt: number) {
    const N = t.actors.length, S = 7.5, T = t.clock, turn = 1 + (Math.floor(T / S) % (N - 1)), k = (T % S) / S, g = a.goal, king = t.actors[0], s = t.actors[turn], ease = THREE.MathUtils.smoothstep, over = ease(k, 0.3, 0.42) * (1 - ease(k, 0.76, 0.84));
    if (!a.i) {
      this.face(a, s.x, s.y, dt, 3); a.pure = true; g[AR] = 0.15 + 1.2 * over; g[SR] = 0.14 - 0.1 * over; g[ER] = 0.25 - 0.1 * over; g[AL] = 0.35 + 0.35 * over; g[EL] = 0.6 + 0.5 * over; g[SL] = 0.35; g[NOD] = 0.22 * over; g[LEAN] = 0.1 * over;
      const glow = ease(k, 0.4, 0.5) * (1 - ease(k, 0.7, 0.78)); if (this.beat(a, Math.floor(T / S) * 2 + +(k > 0.4)) && k > 0.4) this.cue(t, a, 'charge'); a.fx = glow > 0.01 ? { len: 1, size: glow * (0.62 + 0.04 * Math.sin(T * 4)), at: 0.4, pitch: 0, up: 0.2, spin: T * 1.4 } : null; return;
    }
    const L = Math.hypot(a.hx - king.x, a.hy - king.y), near = 0.52 / L; this.face(a, king.x, king.y, dt, 5);
    if (a.i !== turn || k > 0.86) { this.walk(a, a.hx, a.hy, 0.8, dt); if (a.i !== turn) g[NOD] = 0.12 * over; else { g[AR] = 0.9; g[ER] = 1.9; g[SR] = -0.2; } return; }
    this.walk(a, king.x + (a.hx - king.x) * near, king.y + (a.hy - king.y) * near, 0.8, dt); const down = ease(k, 0.27, 0.36) * (1 - ease(k, 0.78, 0.85));
    g[UP] -= 0.215 * down; g[LL] = 1.5 * down; g[KL] = 1.5 * down; g[LR] = -0.05 * down; g[KR] = 1.55 * down; g[NOD] = 0.45 * down; g[LEAN] = 0.1 * down; if (a.look.hold) { g[AR] = 0.6 * down; g[ER] = 0.7 * down; } else { g[AR] = 0.75 * down; g[ER] = 1.9 * down; g[SR] = -0.2 * down; } g[AL] = 0.3 * down; g[EL] = 0.5 * down;
    if (this.beat(a, Math.floor(T / S) * 2 + +(k > 0.28)) && k > 0.28) this.cue(t, a, 'cloth');
  }
  private act(t: Troupe, a: Actor, dt: number) {
    const { kind } = t.scene, N = t.actors.length, T = t.clock, g = a.goal; this.reset(a); g[UP] = Math.sin(T * 1.9 + a.phase) * 0.004; g[AL] = Math.sin(T * 1.1 + a.phase) * 0.05;
    if (kind === 'duel' || kind === 'boss' || kind === 'horde') return this.fight(t, a, dt);
    if (kind === 'chase') {
      const w = T * 0.95 - a.i * (a.i ? 0.62 : 0) - (a.i ? 0.55 : 0), wob = 1 + Math.sin(T * 0.7) * 0.08, big = a.look.build === 'dino' ? 1.06 : 1, x = Math.cos(w) * 1.6 * wob * big, y = Math.sin(w) * 0.85 * wob * big; a.x = x; a.y = y; a.yaw = Math.atan2(-Math.sin(w) * 1.6, -Math.cos(w) * 0.85);
      g[LEAN] = 0.26; if (a.i) { g[AR] = 1.3 + Math.sin(T * 3 + a.i) * 0.3; g[ER] = 0.3; } else { g[LOOK] = Math.sin(T * 1.3) > 0.3 ? 1 : 0; g[AL] = 0.9; }
      if (a.look.on !== undefined) { const m = t.actors[a.look.on]; a.x = m.x; a.y = m.y; a.yaw = m.yaw; g[LEAN] = 0.1; g[LL] = g[LR] = 1.15; g[KL] = g[KR] = 1.5; g[AL] = 0.7; g[AR] = 2.4 + Math.sin(T * 5) * 0.3; g[LOOK] = 0; return; }
      this.snipe(t, a);
      if ((a.look.fly || a.look.build === 'dino') && this.beat(a, T / (a.look.fly ? 2.3 : 5.2) + a.i * 0.37)) this.cue(t, a, a.look.fly ? 'dash' : 'cry');
      return;
    }
    if (kind === 'talk' || kind === 'court') a.fx = null;
    if (kind === 'talk' && a.look.thor && this.frolic(t, a, dt)) return;
    if (kind === 'talk') { const who = Math.floor(T / 3.4) % N, s = t.actors[who]; if (a.i === who) { this.face(a, 0, 0, dt, 4); this.speak(t, a, 1, T); this.conjure(t, a, (T % 3.4) / 3.4); } else { this.face(a, s.x * 0.7, s.y * 0.7, dt, 4); g[NOD] = Math.max(0, Math.sin(T * 3 + a.phase * 3)) * 0.16; if (a.i % 2) { g[AL] = 0.75; g[AR] = 0.75; g[EL] = g[ER] = 1.75; g[SL] = g[SR] = -0.25; } } return; }
    if (kind === 'court' && t.scene.bless) return this.bless(t, a, dt);
    if (kind === 'court') {
      const turn = 1 + (Math.floor(T / 4.5) % (N - 1)), k = (T % 4.5) / 4.5, s = t.actors[turn];
      if (!a.i) { this.face(a, s.x, s.y, dt, 3); if (k > 0.55) { g[AR] = 1.35; g[SR] = 0.4; g[ER] = 0.2; } this.conjure(t, a, k); return; }
      this.face(a, 0, 0.8, dt, 5); if (a.i === turn) { this.walk(a, a.hx * 0.55, 0.1 + a.hy * 0.4, 0.7, dt); if (k > 0.3 && k < 0.65) { g[LEAN] = 0.75; g[NOD] = 0.35; g[AR] = 0.9; g[ER] = 1.6; g[LR] = -0.5; g[KR] = 0.9; g[UP] = -0.05; } else if (k >= 0.65) this.speak(t, a, 1, T); if (k >= 0.3 && k - dt / 4.5 < 0.3) this.cue(t, a, 'cloth'); } else this.walk(a, a.hx, a.hy, 0.7, dt); return;
    }
    if (kind === 'watch') {
      const u = T / 7 + t.n * 0.31, k = u - Math.floor(u), spot = (n: number) => Math.sin(n * 2.4 + t.n) * 0.55, scan = Math.sin(T * 0.55 + t.n);
      if (!a.i) { this.walk(a, spot(Math.floor(u)), -0.26, 0.45, dt); const there = a.pace < 0.1; this.face(a, a.x + (there ? scan * 0.8 : Math.sign(spot(Math.floor(u)) - a.x)), a.y - (there ? 1 : 0.1), dt, 4); g[LOOK] = there ? scan * 0.4 : 0; if (there) { if (a.look.hold && k > 0.45) { g[AR] = 1.4; g[ER] = 0.1; g[AL] = 1.25; g[EL] = 0.7; g[SL] = -0.3; } else { g[AL] = 2.0; g[EL] = 1.9; g[SL] = 0.35; } g[LEAN] = 0.1; } } // a hand over the eyes, then the weapon up
      else { const p = (T * 0.3 + t.n) % 2.8, x = p < 1.4 ? p - 0.7 : 2.1 - p; a.x = x; a.y = 0.24; this.face(a, x + (p < 1.4 ? 1 : -1), a.y, dt, 6); if (a.look.hold) { g[AR] = 0.8; g[ER] = 1.1; } g[LOOK] = Math.sin(T * 0.7 + t.n) * 0.6; }
      return;
    }
    if (t.n === 41) { const L = 1.75, p = (T * 0.42 - a.i * 0.62 + 40) % (L * 4), x = p < L * 2 ? p - L : L * 3 - p, dir = p < L * 2 ? 1 : -1; a.x = x; a.y = dir * 0.2; this.face(a, x + dir, a.y, dt, 7); if (a.look.hold) { g[AR] = 0.8; g[ER] = 1.1; } g[LOOK] = Math.sin(T * 0.8 + a.i) * 0.5; return; }
    if (!a.i) { const p = Math.sin(T * 0.42), dir = Math.cos(T * 0.42) > 0 ? 1 : -1; a.x = p * 1.35; this.face(a, a.x + dir, a.y + (Math.abs(p) < 0.9 ? 0.55 : 0), dt, 5); g[AL] = -0.35; g[EL] = 0.8; g[AR] = -0.35; g[ER] = 0.8; return; }
    const near = Math.abs(t.actors[0].x - a.x) < 0.42; this.face(a, near ? t.actors[0].x : a.x, -0.6, dt, 6); if (this.beat(a, +near) && near) this.cue(t, a, 'salute'); if (near) { g[AR] = 1.15; g[SR] = 0.75; g[ER] = 2.1; g[NOD] = -0.08; }
  }

  /** Poses for the games with lightning; false while they are just talking. */
  private frolic(t: Troupe, a: Actor, dt: number) {
    const { kind, t: s } = game(t.clock), g = a.goal, N = t.actors.length, last = a.i === N - 1; if (kind === 'talk') return false;
    if (kind === 'pass') {
      const n = Math.min(GAMES.hops - 1, Math.floor(s / GAMES.hop)), f = s / GAMES.hop - n, from = n % N, to = (n + 1) % N, see = t.actors[a.i === to || f < 0.4 ? from : to]; if (see !== a) this.face(a, see.x, see.y, dt, 8); g[AR] = 0.6; g[ER] = 0.7; g[AL] = 0.3; g[EL] = 0.6;
      if (a.i === from && f < 0.45) { g[AR] = 1.0; g[ER] = 0; g[TWIST] = 0.5; g[LEAN] = 0.25; } else if (a.i === to) { g[AR] = f > 0.35 ? 1.9 : 1.3; g[ER] = 0.2; g[TWIST] = -0.3; g[LEAN] = -0.08; if (this.beat(a, n)) this.cue(t, a, n === GAMES.hops - 1 ? 'launch' : 'charge'); } return true;
    }
    if (kind === 'ring') { this.face(a, 0, 0, dt, 6); const up = s > 0.3 && s < 4.4; g[AR] = up ? 1.75 : 0.5; g[ER] = up ? 0.05 : 0.6; g[AL] = -0.25; g[SL] = 0.45; g[LEAN] = s > 3.5 && up ? -0.22 : 0.06; g[NOD] = up ? -0.3 : 0; if (!a.i && this.beat(a, 100 + (s < 0.5 ? 0 : s < 2 ? 1 : s < 3.5 ? 2 : 3)) && s > 0.5) this.cue(t, a, s < 3.5 ? 'charge' : 'beam'); return true; }
    const p = t.actors[N - 1]; if (last) { this.face(a, 0, 0, dt, 6); const up = s > 0.4 && s < 3.2; g[AR] = up ? 2.3 : 0.6; g[ER] = up ? 0 : 0.8; g[SL] = 0.5; g[UP] = s > 3 ? Math.abs(Math.sin(s * 7)) * 0.12 : 0; if (this.beat(a, 200 + (s < 0.5 ? 0 : s < 1.5 ? 1 : 2)) && s > 0.5) this.cue(t, a, s < 1.5 ? 'charge' : 'beam'); return true; }
    this.face(a, p.x, p.y, dt, 7); if (s > 1.5 && s < 3) { g[LEAN] = -0.42; g[NOD] = -0.2; g[AL] = 1.6; g[EL] = 1.3; g[SL] = -0.2; g[AR] = 0.4; g[SR] = 0.7; g[LL] = 0.5; } else { g[AR] = 0.4; g[ER] = 0.8; g[AL] = s > 3 ? 0.9 : 0.5; g[EL] = 1.6; g[NOD] = s > 3 ? Math.sin(s * 9 + a.i) * 0.14 : 0; } return true;
  }

  // ---- animation ----
  private bone(i: number, parent: THREE.Matrix4, p: V3, rx: number, ry = 0, rz = 0) { this.a.makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(p[0], p[1], p[2]); this.b.makeTranslation(-p[0], -p[1], -p[2]); this.m[i].copy(parent).multiply(this.a).multiply(this.b); }
  private animate(t: Troupe, a: Actor, dt: number, still: boolean) {
    const g = a.goal, q = a.pose, v = dt > 0 ? Math.min(3, Math.hypot(a.x - a.px, a.y - a.py) / dt) / a.h : 0; a.px = a.x; a.py = a.y; a.pace += (v - a.pace) * Math.min(1, dt * 8);
    const fly = this.lift(a, t), w = Math.min(1, a.pace / 0.9), foot = Math.floor(a.phase / Math.PI + 0.5); a.phase += dt * (a.pace < 0.05 ? 0 : 3.2 + a.pace * 3.6); if (w > 0.2 && !fly && a.act !== 'down' && Math.floor(a.phase / Math.PI + 0.5) !== foot) this.cue(t, a, 'step');
    if (a.look.on !== undefined) g[UP] = 0;
    else if (a.look.ride) { g[LL] = 0.42; g[LR] = -0.12; g[KL] = 0.55; g[KR] = 0.4; g[LEAN] += 0.1; g[UP] -= 0.02; g[SL] = Math.max(g[SL], 0.45); }
    else if (fly) { g[LL] = 0.15; g[LR] = -0.2; g[KL] = 0.7; g[KR] = 0.35; g[LEAN] += 0.12 + a.pace * 0.16; }
    else if (w > 0.05 && a.act !== 'down') { const s = Math.sin(a.phase), c = Math.cos(a.phase), A = 0.35 + Math.min(0.5, a.pace * 0.28); g[LL] = s * A * w + g[LL] * (1 - w); g[LR] = -s * A * w + g[LR] * (1 - w); g[KL] = Math.max(0, c) * 1.25 * A * w + 0.1; g[KR] = Math.max(0, -c) * 1.25 * A * w + 0.1; g[UP] += Math.abs(c) * 0.018 * w; if (a.act === 'idle' && t.scene.kind !== 'chase') { g[AL] -= s * 0.4 * w; g[AR] += s * 0.4 * w; } else if (t.scene.kind === 'chase' || a.act === 'go') { g[AL] = -s * 0.8; g[EL] = 1.3; if (!a.i || a.act === 'go') { g[AR] = s * 0.8; g[ER] = 1.3; } } g[LEAN] += Math.min(0.2, a.pace * 0.07); }
    if (a.look.build === 'dino') { g[AL] = g[AR] = 0.3; g[LEAN] *= 0.3; g[NOD] = Math.sin(t.clock * 5) * 0.12; g[TWIST] = 0; }
    if (a.look.build === 'dog') { g[AL] = fly || w > 0.05 ? -g[LL] : 0; g[AR] = -g[AL]; g[SL] = g[SR] = 0; g[EL] = g[ER] = 0.1; g[TWIST] = 0; g[LEAN] = Math.min(0.25, g[LEAN]) * (a.act === 'strike' ? -1 : 0.2); }
    g[FLAP] = 0.1 + Math.min(1.1, a.pace * 0.42) + (fly ? 0.25 : 0) + Math.sin(t.clock * 3.3 + a.i) * (0.05 + a.pace * 0.05);
    const k = still || !t.ready ? 1 : 1 - Math.exp(-dt * (a.act === 'strike' ? 26 : 12)); for (let i = 0; i < CH; i++) q[i] += (g[i] - q[i]) * k;
    const p = a.bones.pivots, m = this.m, R = this.root.makeRotationZ(a.yaw).setPosition(0, 0, q[UP] + (fly + t.up / t.c) / a.h + Math.sin(Math.min(HALF, q[FALL])) * 0.1); R.multiply(this.a.makeRotationX(-q[FALL]));
    this.bone(TORSO, R, p[0], q[LEAN], 0, q[TWIST]); const body = m[TORSO]; this.bone(HEAD, body, p[1], q[NOD] - q[LEAN] * 0.55, 0, q[LOOK] - q[TWIST] * 0.7);
    this.bone(ARM_L, body, p[2], -q[AL], -q[SL]); this.bone(ARM_R, body, p[3], -q[AR], q[SR]); this.bone(FORE_L, m[ARM_L], p[8], -q[EL]); this.bone(FORE_R, m[ARM_R], p[9], -q[ER]);
    this.bone(LEG_L, R, p[4], -q[LL]); this.bone(LEG_R, R, p[5], -q[LR]); this.bone(SHIN_L, m[LEG_L], p[10], q[KL]); this.bone(SHIN_R, m[LEG_R], p[11], q[KR]);
    this.bone(CAPE, body, p[6], a.look.cape ? q[FLAP] - q[LEAN] * 0.6 : 0, 0, a.look.cape ? 0 : Math.sin(t.clock * 4 + a.i) * 0.25); if (a.look.ride) m[CAPE].copy(R).multiply(this.a.makeRotationFromEuler(E.set(-0.06 - a.pace * 0.03, Math.sin(t.clock * 1.7 + a.phase) * 0.12, 0)));
    this.hang(a.bones); this.locate(t, a); if (a.bands) this.wield(t, a, a.bands, dt, still || !t.ready, R); const f = still ? null : a.fx, F = m[a.pure ? AURA : FXB]; m[a.pure ? FXB : AURA].makeScale(0, 0, 0); if (f && f.size > 0.01) { const long = a.look.atk === 'beam', y = f.at; F.makeRotationZ(f.yaw ?? a.yaw).setPosition(0, 0, this.muzzle(a) + fly / a.h + (f.up ?? 0)).multiply(this.a.makeRotationX(-f.pitch)).multiply(this.b.makeTranslation(0, -y, 0)); if (f.roll !== undefined) F.multiply(this.a.makeRotationFromEuler(E.set(f.roll, 0, f.roll * 0.35))); if (f.spin !== undefined) F.multiply(this.a.makeRotationZ(f.spin)); F.multiply(S1.makeScale(f.size, long ? f.len : f.size, f.size)); } else F.makeScale(0, 0, 0);
    const o = a.row * TEXELS * 4, D4 = this.data; for (let i = 0; i < BONES; i++) { const e = m[i].elements; for (let r = 0; r < 3; r++) { const j = o + (i * 3 + r) * 4; D4[j] = e[r]; D4[j + 1] = e[4 + r]; D4[j + 2] = e[8 + r]; D4[j + 3] = e[12 + r]; } }
    const j = o + BONES * 12; if (t.n === MOON) { D4[j] = a.x * t.c; D4[j + 1] = -1.62 + a.y * t.c; D4[j + 2] = -1.33; } else { const [lon, lat] = this.geo(t, a); D4[j] = lon / D; D4[j + 1] = lat / D; D4[j + 2] = this.field.ground(lon, lat); } D4[j + 3] = t.c * a.h;
    if (a.mesh) a.born = still ? 1 : Math.min(1, a.born + dt * 2.2); D4[j + 4] = t.home; D4[j + 5] = a.born; D4[j + 6] = a.i * 2.1; D4[j + 7] = Math.min(2, a.pace);
    if (a.bands) { const n = j + TEXELS * 4; for (let i = 0; i < 6; i++) D4[n + i] = D4[j + i]; D4[n + 6] = -1; D4[n + 7] = a.bands.glow; }
  }
  /** Notes where the hammer and the chest ended up, measured from the middle of the stage. */
  private locate(t: Troupe, a: Actor) {
    if (!t.actors.some((b) => b.look.thor)) return; const { spark: s } = a, up = t.n === MOON ? 0 : ((this.field.ground(...this.geo(t, a)) - this.field.ground(t.lon, t.lat)) * REL) / t.c; s.h = a.h;
    P1.set(0, 0, a.look.build === 'head' ? 0.4 : 0.64).applyMatrix4(this.m[TORSO]).multiplyScalar(a.h); s.mid = [a.x + P1.x, a.y + P1.y, P1.z + up]; if (a.head) { P1.set(...a.head).applyMatrix4(this.m[FORE_R]).multiplyScalar(a.h); s.tip = [a.x + P1.x, a.y + P1.y, P1.z + up]; }
  }
  /** Draws the lightning of one domain and keeps its brightest spot. */
  private storm(t: Troupe, dt: number) {
    if (!t.actors.some((a) => a.look.thor) || t.actors.some((a) => a.look.thor && a.born < 0.6)) return; const g0 = this.field.ground(t.lon, t.lat), B = this.bolts, T = t.clock; B.stage(t.n, [t.lon / D, t.lat / D, g0], t.c); let best: Flash | null = null; const keep = (f: Flash | null) => { if (f && f.power > (best?.power ?? 0)) best = f; };
    if (t.scene.kind === 'talk') keep(play(B, t.actors.map((a) => a.spark), T));
    else for (const a of t.actors) {
      if (a.look.thor) { const f = t.actors[a.foe].spark, salt = a.i * 13 + t.n; if (a.act === 'strike') keep(smite(B, a.spark, f, T, a.t / 0.95, salt)); else if (a.act === 'cast') keep(hurl(B, a.spark, f, T, a.t / 1.9, salt)); else crawl(B, a.spark.tip, 0.12 * a.h, T, salt, 0.6 * THREE.MathUtils.smoothstep(Math.sin(T * 1.1 + a.i), 0.2, 0.8), 2); }
      if (a.zap > 0) { a.zap -= dt; crawl(B, a.spark.mid, 0.24 * a.h, T, a.i * 17, Math.min(1, a.zap * 2), 5, 1.5); }
    }
    const f = best as Flash | null; if (f && f.power > (this.flash?.power ?? 0.02)) { const [lon, lat] = this.geo(t, { x: f.at[0], y: f.at[1] }); this.flash = { n: t.n, lon, lat, ground: g0, up: f.at[2] * t.c, power: f.power, reach: t.c * 1.3 }; }
  }
  /** Moves the ten rings: worn at rest, circling on the run, a wall when blocking, a ram on the fist, or thrown and back. */
  private wield(t: Troupe, a: Actor, b: Bands, dt: number, still: boolean, R: THREE.Matrix4) {
    const f = t.actors[a.foe], T = t.clock, k = a.t / THROW, busy = a.act !== 'idle' && a.act !== 'hurt' && a.act !== 'down', o = (a.row + 1) * TEXELS * 4; b.glow += ((busy ? 1 : 0.45) - b.glow) * Math.min(1, dt * 7); b.spin += dt * (busy ? 7 : 1.1);
    for (let j = 0; j < 10; j++) {
      const i = j % 5, left = j < 5, u = flight(k, i), out = !left && a.act === 'cast' && u > 0 && u < 1; let w = 0, r = 0.062, fist = false;
      P1.set(0, 0, 0); N1.set(0, 0, 1);
      if (out) { const { d, pitch } = this.aim(t, a, f), s = Math.sin(u * Math.PI), y = 0.34 + (d - 0.1) * s, side = Math.sin(u * Math.PI * 2) * 0.13 * (i - 2) + (u > 0.5 ? 0.12 : -0.04) * s; P1.set(-0.1 * (1 - s) + side, -y, this.muzzle(a) + Math.tan(pitch) * y + Math.sin(u * 6.28 + i * 1.3) * 0.05); N1.set(Math.sin(T * 9 + i) * 0.55, -1, Math.cos(T * 9 + i) * 0.55); w = 1; r = 0.07; }
      else if (a.act === 'strike' && !left) { fist = true; w = 1; r = 0.05 + i * 0.006; }
      else if (a.act === 'block') { const q = (j / 10) * 6.283 + T * 5, m = j % 2 ? 0.2 : 0.1; P1.set(Math.cos(q) * m, -0.36, 0.6 + Math.sin(q) * m * 1.25); N1.set(0, -1, 0); w = 1; r = 0.078; }
      else if (a.act === 'go' || a.act === 'back' || (a.act === 'strike' && left) || (a.act === 'cast' && (left || k < 0.2))) { const q = (i / 5) * 6.283 + T * (left ? 4.6 : -4.6), tip = left ? 0.35 : -0.35, m = 0.33; P1.set(Math.cos(q) * m, Math.sin(q) * m, 0.56 + Math.cos(q) * tip * m * 1.6 + (left ? 0.05 : -0.05)); N1.set(-Math.sin(q), Math.cos(q), 0.25); w = a.act === 'back' ? 1 - Math.min(1, Math.max(0, a.t - 0.35 - i * 0.08) * 3) : 1; }
      const goal = P1, p = b.p[j], q = b.q[j], arm = M1.multiplyMatrices(this.m[left ? FORE_L : FORE_R], b.rest[j]); arm.decompose(P2, Q2, S2); // the forearm as posed
      if (fist) { N1.set(0, 0, 1).applyQuaternion(Q2); P1.copy(P2).addScaledVector(N1, 0.05 + (4 - i) * 0.012); Q1.copy(Q2); } else { goal.applyMatrix4(R); N1.normalize().transformDirection(R); Q1.setFromUnitVectors(Z1, N1); }
      const fast = still ? 1 : 1 - Math.exp(-dt * (out ? 40 : 16)); if (w > 0) { p.lerp(P1, b.away[j] < 0.02 ? 1 : fast); q.slerp(Q1, b.away[j] < 0.02 ? 1 : fast); b.r[j] += (r - b.r[j]) * fast; }
      b.away[j] += ((still ? 0 : w) - b.away[j]) * (still ? 1 : 1 - Math.exp(-dt * (out ? 30 : 11))); const e = b.away[j]; P2.lerp(p, e); Q2.slerp(q, e).multiply(Q1.setFromAxisAngle(Z1, b.spin * (left ? 1 : -1) + i)); const size = b.size[j] + (b.r[j] - b.size[j]) * e;
      M1.compose(P2, Q2, S2.setScalar(size)); const m = M1.elements; for (let c = 0; c < 3; c++) { const x = o + (j * 3 + c) * 4; this.data[x] = m[c]; this.data[x + 1] = m[4 + c]; this.data[x + 2] = m[8 + c]; this.data[x + 3] = m[12 + c]; }
    }
  }
  /** Arms are sculpted held away from the body; this brings them down before the pose is applied. */
  private hang({ swing, shoulder: [x, y, z] }: Skeleton) { if (swing) for (const [s, bones] of [[1, [ARM_L, FORE_L]], [-1, [ARM_R, FORE_R]]] as const) { this.a.makeRotationY(s * swing).setPosition(s * x, y, z).multiply(this.b.makeTranslation(-s * x, -y, -z)); for (const i of bones) this.m[i].multiply(this.a); } }
  private geo(t: Troupe, a: { x: number; y: number }): [number, number] { const lat = t.lat + a.y * t.c * D, lon = t.lon + (a.x * t.c * D) / Math.max(0.2, Math.cos(lat / D)); return [lon, t.home === WALL ? wallLatitude(lon) + a.y * t.c * D : lat]; }

  update(dt: number, still: boolean, view: { lon: number; lat: number; zoom: number }, opened: Set<number>, selected: number, moon: THREE.Matrix4, flat: number, state: Float32Array) {
    this.moonM.value.copy(moon); this.bolts.begin(); this.flash = null; const span = 0.95 - 0.45 * Math.min(1, view.zoom);
    for (const t of this.troupes.values()) {
      t.far = t.n === MOON ? (selected === MOON ? 0 : 9) : Math.hypot(Math.sin((view.lon - t.lon) / D / 2) * 2 * Math.cos(t.lat / D), (view.lat - t.lat) / D);
      t.on = opened.has(t.home) && view.zoom > 0.16 && t.far < span; for (const a of t.actors) if (a.mesh) a.mesh.visible = t.on; if (!t.on) continue;
      if (t.n === MOON) { t.ball.center.set(0, -1.62, -1.33 + t.c * 0.5).applyMatrix4(moon); t.ball.radius = t.c * 4 * MOON_SIZE; } else { const q = place(t.lon, t.lat, 1 + (this.field.ground(t.lon, t.lat) - 0.25) * REL + state[t.home * 4] + t.up + t.c * 0.5, flat); t.ball.center.copy(q.p); t.ball.radius = t.c * 4; }
      const step = still ? 0 : dt; if (still && t.ready && t.actors.every((a) => !a.mesh || a.born === 1)) continue; t.clock += step;
      for (const a of t.actors) this.act(t, a, step);
      for (const a of t.actors) for (const b of t.actors) { if (a.i >= b.i || a.look.fly || b.look.fly || t.scene.kind === 'chase' || t.scene.kind === 'patrol' || t.scene.kind === 'watch') continue; const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, gap = (a.h + b.h) * 0.2 - L; if (gap > 0) { a.x -= (dx / L) * gap * 0.5; a.y -= (dy / L) * gap * 0.5; b.x += (dx / L) * gap * 0.5; b.y += (dy / L) * gap * 0.5; } }
      for (const a of t.actors) this.animate(t, a, step, still);
      if (!still) this.storm(t, step);
      t.ready = true; this.tex.needsUpdate = true;
    }
    this.bolts.end(); const near = [...this.troupes.values()].filter((t) => t.on && t.home === t.n); this.heard = near.find((t) => t.n === selected)?.n ?? near.sort((a, b) => a.far - b.far)[0]?.n ?? 0;
    this.commission(view.zoom, selected);
  }
  stage(n: number) { return this.stages.get(n)!; }
  /** Names with the spot above each head: lon/lat and height over the ground, or a point on the moon's deck. */
  tags(n: number) { return [...this.troupes.values()].filter((t) => t.home === n && t.on).flatMap((t) => t.actors.filter((a) => a.mesh).map((a) => { const up = (this.lift(a, t) + a.h * 1.16) * t.c + t.up, [lon, lat] = this.geo(t, a); return { name: a.name, lon, lat, up, h: this.field.ground(lon, lat), deck: new THREE.Vector3(a.x * t.c, -1.62 + a.y * t.c, -1.33 + up) }; })); }
}
const E = new THREE.Euler(), S1 = new THREE.Matrix4(), M1 = new THREE.Matrix4(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), N1 = new THREE.Vector3(), S2 = new THREE.Vector3(), Z1 = new THREE.Vector3(0, 0, 1), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
/** Puts five rings on each forearm, axis along the arm. */
function strap(l: Look): Bands {
  const five = bandRest(l), all = [1, -1].flatMap((s) => five.map((b) => ({ s, ...b })));
  return { rest: all.map(({ s, at }) => new THREE.Matrix4().makeRotationY(s * (Math.PI - ARM_ANGLE)).setPosition(s * at[0], at[1], at[2])), size: all.map((b) => b.r), away: new Float32Array(10), p: all.map(() => new THREE.Vector3()), q: all.map(() => new THREE.Quaternion()), r: new Float32Array(10).fill(0.06), glow: 0.45, spin: 0 };
}
