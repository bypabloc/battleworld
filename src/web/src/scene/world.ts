import * as THREE from 'three';
import geo from '../data/geo.json';
import { DOMAINS } from '../data/domains';
import { Actors, clearings, planStages } from './actors';
import { MapCamera, place } from './camera';
import { lens, type Measure, type Tiles } from './detail';
import { STATE_W } from './glsl';
import { GROUND } from './ground';
import { paintMaterials } from './materials';
import { LandmarkStage } from './landmark-stage';
import { buildScenery, createMoon, createScenery, MOON_SCALE, type Clearing, type SceneryPart } from './monuments';
import type { SceneryMessage, SceneryRequest } from './scenery.worker';
import { createShell, SHELL } from './moon-shell';
import { Pipeline, type Quality } from './pipeline';
import type { SceneCue } from '../sound/synth';
import { createPlanet, REL, fieldTexture, loadField, type Field, type Shared } from './planet';

export const MOON = 42;
/** Stages of World.load(), reported in order to the load log. */
export type LoadStage = 'map' | 'scene' | 'programs' | 'ready';
/** Seconds the firing glow of a zone lasts, counted in real time so slow devices do not stretch it. */
const REVEAL = 1.3;
/** Seconds the gold chips stay in the air after a zone is revealed. */
const GLINT = 2;
/** Milliseconds without a touch or a camera move after which the map draws 30 frames a second instead of all it can. */
const REST = 2500;
/** Lets the page answer touches between two long pieces of work. */
const breathe = () => new Promise<void>((go) => setTimeout(go));
const MOON_AT = { lon: 47, lat: 50, r: 1.4 };
const G = geo.domains as Record<string, { lon: number; lat: number; inner: number; radius: number; neighbors: number[] }>;

export const anchorOf = (n: number) => (n === MOON ? { ...MOON_AT, radius: 0.13 } : { lon: G[n].lon, lat: G[n].lat, r: 1.03, radius: G[n].radius });
export const neighborsOf = (n: number) => G[n]?.neighbors ?? [];

/** Owns the renderer and the per-domain state that the shaders read. */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: MapCamera;
  private scene = new THREE.Scene();
  private state = new Float32Array(STATE_W * 5 * 4);
  private stateTex: THREE.DataTexture;
  private shared: Shared;
  private field!: Field;
  private moonYaw = -0.45; private moonTurn = 0; /** 0 while Knowhere is sealed in its shell, 1 once it is out. */ private hatch = 0; private shell!: THREE.Mesh; private moon!: THREE.Mesh; private moonDeck = new THREE.Matrix4(); private actors!: Actors; private landmarks!: LandmarkStage; private scenery!: Tiles; private tiles: Tiles[] = [];
  private delay = new Float32Array(STATE_W); /** How far the scenery of each zone has grown since it arrived, 0 to 1; -1 while it is on its way. */ private born = new Float32Array(STATE_W).fill(-1); private grown = new Float32Array(STATE_W);
  opened = new Set<number>();
  selected = 0; hovered = 0;
  /** 1 = shards scattered before the world is forged, 0 = assembled. */
  scatter = 1; assembled = false;
  onFrame: () => void = () => {};
  onQuality: (q: Quality) => void = () => {};
  private pipe: Pipeline; quality: Quality; private sea!: THREE.Object3D; private chips!: THREE.Points; private seaInView = true; private frames = 0; private slow = 0; private glint = 0;
  private last = 0; private time = 0; private raf = 0; private awake = 0; private resting = false;
  /** Size of the stage, kept here because asking the page for it in the middle of a frame forces a new layout. */
  private w = 1; private h = 1;

  constructor(private host: HTMLElement, private reduced: () => boolean, onUser: () => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    host.append(this.renderer.domElement);
    this.camera = new MapCamera(host, reduced, onUser);
    this.stateTex = new THREE.DataTexture(this.state, STATE_W, 5, THREE.RGBAFormat, THREE.FloatType);
    for (const d of DOMAINS) d.ramp.forEach((c, i) => { const k = new THREE.Color(c); this.state.set([k.r, k.g, k.b, 1], ((i + 1) * STATE_W + d.n) * 4); });
    for (const [n, g] of Object.entries(GROUND)) this.state.set(g, (4 * STATE_W + +n) * 4);
    const v = () => ({ value: new THREE.Vector3() });
    this.shared = { uState: { value: this.stateTex }, uField: { value: null }, uFlat: { value: 0 }, uTime: { value: 0 }, uDetail: { value: 0 }, uKey: v(), uFill: v(), uSky: v(), uEye: v(), uFogC: { value: new THREE.Color('#8fa48a') }, uClip: { value: new THREE.Vector4(0, 0, 0, 1) }, uFog: { value: new THREE.Vector2() }, uMatA: { value: null }, uMatB: { value: null },
      uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowP: v(), uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorP: { value: new THREE.Vector4(0, 0, 1, 0) }, uMirrorOn: { value: 0 }, uFlash: { value: new THREE.Vector4() }, uFlashR: { value: 0.1 } };
    this.quality = matchMedia('(pointer: coarse)').matches ? 1 : 2;
    this.pipe = new Pipeline(this.renderer, this.shared); if (this.quality !== 2) this.pipe.setQuality(this.quality);
  }

  async load(stage?: (name: LoadStage) => void, arrived?: (what: 'first' | 'last') => void) {
    const t0 = performance.now(), log = (s: string) => console.debug(s, Math.round(performance.now() - t0));
    stage?.('map');
    const [paint, field, relief] = await Promise.all([
      paintMaterials(this.renderer, this.quality === 2 ? 1024 : 512),
      loadField('./geo/terrain.bin'),
      new THREE.TextureLoader().loadAsync('./geo/relief.webp'),
    ]);
    this.field = field;
    relief.wrapS = THREE.RepeatWrapping; relief.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.shared.uField.value = fieldTexture(field);
    log('materials and map'); stage?.('scene'); this.shared.uMatA.value = paint.a; this.shared.uMatB.value = paint.b;
    const stages = planStages(field); this.scenery = createScenery(this.shared, this.grown); this.moon = createMoon(this.shared); this.shell = createShell(this.shared); this.landmarks = new LandmarkStage(this.shared, this.quality === 2, this.moon);
    this.feed(field, this.quality === 2 ? 1 : 0.55, clearings(stages), arrived); await breathe();
    const planet = createPlanet(field, relief, this.shared); this.sea = planet.sea; await breathe();
    this.chips = this.stars(); this.actors = new Actors(field, this.shared, stages, this.quality === 2);
    this.tiles = [planet.land, this.scenery];
    this.scene.add(this.pipe.sky, planet.group, this.scenery.group, this.landmarks.group, this.actors.group, this.moon, this.shell, this.chips);
    log('scene'); stage?.('programs'); await breathe();
    const ro = new ResizeObserver(() => this.resize()); ro.observe(this.host); this.resize();
    // Scenery and landmark programs are compiled now, while no zone is in yet, so the first one does not stall the frame.
    const probes = [this.scenery.probe(), this.landmarks.probe()]; this.scene.add(...probes); await this.pipe.warm(this.scene, this.camera.cam); this.scene.remove(...probes); await breathe();
    log('programs'); stage?.('ready');
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchmove']) addEventListener(e, () => this.wake(), { passive: true, capture: true });
    this.start(); for (const t of this.tiles) t.lighten();
  }

  /**
   * Builds the scenery in a worker, one zone at a time. If the worker cannot run, the zones not yet received are built here.
   * The planet does not wait for any of it: each zone stands as soon as it arrives.
   */
  private feed(field: Field, density: number, clear: Clearing[], arrived?: (what: 'first' | 'last') => void) {
    let got = 0;
    const give = (p: SceneryPart, measured: Measure | null) => { if (!got++) arrived?.('first'); if (p.mesh) this.scenery.add(p.n, p.mesh.data, p.mesh.idx, measured ?? undefined); this.landmarks.add(p.models); if (this.born[p.n] < 0) this.born[p.n] = 0; };
    const end = () => { this.scenery.finish(); arrived?.('last'); };
    const local = () => { try { let i = 0; const had = got; for (const p of buildScenery(field, density, clear)) if (i++ >= had) give(p, null); } catch (e) { console.error('scenery', e); } end(); };
    let w: Worker;
    try { w = new Worker(new URL('./scenery.worker.ts', import.meta.url), { type: 'module' }); } catch { return local(); }
    w.onmessage = ({ data: m }: MessageEvent<SceneryMessage>) => { if ('end' in m) { w.terminate(); end(); } else give(m.part, m.measured); };
    w.onerror = (e) => { console.error('scenery worker', e.message); w.terminate(); local(); };
    const copy = { ids: field.ids.slice(), dist: field.dist.slice(), coast: field.coast.slice(), height: field.height.slice() };
    w.postMessage({ ...copy, density, clear } satisfies SceneryRequest, Object.values(copy).map((a) => a.buffer));
  }

  /** True while workers still owe a landmark or a piece of scenery; the captures wait for them. */
  get sculpting() { return this.landmarks.carving || this.tiles.some((t) => t.busy); }

  private stars() {
    // Battleworld has no stars; these are gold chips that fly off when a seal breaks and then burn out.
    const n = 240, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const t = i * 2.39996, y = 1 - (2 * (i + 0.5)) / n, r = 2.6 + ((i * 7919) % 100) / 45, c = Math.sqrt(1 - y * y); a.set([Math.cos(t) * c * r, y * r, Math.sin(t) * c * r], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: '#d9a441', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.4 }));
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.w = w; this.h = h;
    const cap = [1, 1.5, 1.75][this.quality]; this.renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); this.renderer.setSize(w, h); this.camera.resize(w, h);
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.pipe.setSize(s.x, s.y);
  }
  /** Back to the full frame rate for a while. */
  wake() { this.awake = Math.max(this.awake, performance.now() + REST); }
  start() { this.wake(); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  /** Opens domains, staggered so a batch fires one shard after another. */
  setOpened(next: Set<number>, instant = false) {
    this.wake(); let i = 0; for (const n of next) if (!this.opened.has(n)) this.delay[n] = instant ? 0 : i++ * Math.min(0.15, 0.6 / next.size);
    if (i && !instant) this.glint = GLINT;
    this.opened = new Set(next);
    if (instant) for (const n of next) this.state[n * 4 + 1] = 1;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick); if (this.camera.moving || this.scatter > 0 || this.glint > 0) this.wake();
    this.resting = now > this.awake; if (this.resting && now - this.last < 30) return;
    const real = Math.min(1, (now - this.last) / 1000), dt = Math.min(0.05, real); this.last = now; this.time += dt;
    const still = this.reduced(), k = still ? 1 : 1 - Math.exp(-dt * 7);
    if (this.assembled) this.scatter = still ? 0 : Math.max(0, this.scatter - dt / 2.6);
    for (const d of DOMAINS) {
      const i = d.n * 4, on = this.opened.has(d.n);
      const wait = ((d.n * 37) % 41) / 41 * 0.55, s = Math.min(1, Math.max(0, (this.scatter - wait) / 0.45));
      const float = s * s * (0.16 + ((d.n * 53) % 17) / 60);
      const lift = (this.selected === d.n ? 0.022 : 0) + (this.hovered === d.n ? 0.01 : 0) + float;
      this.state[i] += (lift - this.state[i]) * (s > 0 ? 1 : k);
      if (this.delay[d.n] > 0) this.delay[d.n] -= real;
      else this.state[i + 1] = on ? (still ? 1 : Math.min(1, this.state[i + 1] + real / REVEAL)) : still ? 0 : Math.max(0, this.state[i + 1] - dt / 0.7);
      this.state[i + 2] += ((this.hovered === d.n || this.selected === d.n ? 1 : 0) - this.state[i + 2]) * k;
      if (this.born[d.n] >= 0) this.born[d.n] = still ? 1 : Math.min(1, this.born[d.n] + dt * 1.6); this.grown[d.n] = Math.max(0, this.born[d.n]);
      this.state[i + 3] += ((this.selected && this.selected !== d.n ? 0.55 : 0) - this.state[i + 3]) * k;
    }
    this.stateTex.needsUpdate = true;
    this.glint = Math.max(0, this.glint - real); this.chips.visible = this.glint > 0 && !still; (this.chips.material as THREE.PointsMaterial).opacity = 0.4 * Math.min(1, this.glint / GLINT * 1.5);
    this.camera.update(dt);
    const cam = this.camera.cam, x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(); cam.matrixWorld.extractBasis(x, y, z);
    this.shared.uFlat.value = this.camera.flat; this.shared.uTime.value = still ? 0 : this.time;
    const c = this.camera, near = THREE.MathUtils.smoothstep(c.view.zoom, 0.12, 0.6), S = this.shared;
    S.uDetail.value = THREE.MathUtils.smoothstep(c.view.zoom, 0.1, 0.7);
    // Studio light over the whole globe; a low sun behind the scenery once the camera comes down.
    const key = (S.uKey.value as THREE.Vector3).set(0, 0, 0).addScaledVector(x, -0.62).addScaledVector(y, 0.6).addScaledVector(z, 0.5).normalize().multiplyScalar(1 - near).addScaledVector(new THREE.Vector3().addScaledVector(c.east, -0.68).addScaledVector(c.north, 0.24).addScaledVector(c.up, 0.62).normalize(), near).normalize();
    (S.uFill.value as THREE.Vector3).set(0, 0, 0).addScaledVector(x, 0.8).addScaledVector(y, -0.3).addScaledVector(z, 0.4).normalize();
    (S.uSky.value as THREE.Vector3).set(0, 0, 0).addScaledVector(y, 0.8).addScaledVector(z, 0.6).normalize().lerp(c.up, near).normalize();
    (S.uEye.value as THREE.Vector3).copy(cam.position); (S.uFog.value as THREE.Vector2).set(near * 1.15, c.dist * 1.05);
    const m = this.moonPoint(), size = 0.085 + (this.selected === MOON ? 0.006 : 0), fired = this.state[MOON * 4 + 1], out = this.moon.geometry.index ? (still ? fired : Math.min(fired, this.hatch + real / REVEAL)) : 0; this.hatch = out;
    // The head hatches small and grows as the shards fly off, so the sealed moon needs no more room than the head.
    this.moon.position.copy(m.p); this.moon.scale.setScalar(size * (0.6 + 0.4 * THREE.MathUtils.smoothstep(out, 0.2, 0.85)));
    // It faces the camera at first; turning the map walks around it.
    const turn = ((c.view.roll ?? 0) * Math.PI) / 180 - this.moonTurn; this.moonTurn += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    this.moon.quaternion.copy(cam.quaternion); this.moonYaw += ((this.selected === MOON ? 0.12 + (still ? 0 : Math.sin(this.time * 0.25) * 0.06) : still ? -0.45 : -0.45 + Math.sin(this.time * 0.25) * 0.35) - this.moonYaw) * k; this.moon.rotateY(this.moonYaw + this.moonTurn); this.moon.rotateX(0.12 - Math.PI / 2);
    this.shell.visible = out < 1; this.shell.position.copy(m.p); this.shell.quaternion.copy(this.moon.quaternion); this.shell.scale.setScalar(size * MOON_SCALE * SHELL);
    const crust = (this.shell.material as THREE.ShaderMaterial).uniforms; crust.uBreak.value = out; crust.uHover.value = this.state[MOON * 4 + 2];
    this.moon.updateMatrixWorld(); this.moonDeck.copy(this.moon.matrixWorld); this.moon.scale.multiplyScalar(MOON_SCALE); this.moon.updateMatrixWorld(); this.actors.update(dt, still, c.view, this.opened, this.selected, this.moonDeck, c.flat, this.state); this.flash(); lens.focus = this.selected; this.landmarks.update(dt, still, c.view, this.selected, this.opened, cam.position, c.flat, this.state); if (!out) this.moon.visible = false; for (const t of this.tiles) t.update(cam.position, c.flat, this.state);
    if (this.frames++ % 12 === 0) { this.seaInView = false; for (let i = 0; i < 35 && !this.seaInView; i++) { const g = c.pick((((i % 7) + 0.5) / 7) * this.w, ((Math.floor(i / 7) + 0.5) / 5) * this.h); if (g && this.field.at(...g) === 0) this.seaInView = true; } }
    this.pipe.render(this.scene, cam, { eye: cam.position, key, focus: c.focus, up: c.up, dist: c.dist, zoom: c.view.zoom, flat: c.flat, seaInView: this.seaInView }, this.sea, [this.moon, this.shell, this.chips], this.resting);
    this.adapt(now);
    this.onFrame();
  };
  /** Lends the light of the strongest bolt to everything around it. */
  private flash() {
    const f = this.actors.flash, u = this.shared.uFlash.value as THREE.Vector4; if (!f) { u.w = 0; return; }
    const q = place(f.lon, f.lat, 1 + (f.ground - 0.25) * REL + this.state[f.n * 4], this.camera.flat), p = q.p.addScaledVector(q.u, f.up); u.set(p.x, p.y, p.z, f.power); this.shared.uFlashR.value = f.reach;
  }
  /** Steps the quality down when frames stay slow, never back up. */
  private lastNow = 0;
  private adapt(now: number) {
    const ms = now - this.lastNow; this.lastNow = now; if (this.frames < 90 || ms > 400) return;
    this.slow = this.slow * 0.97 + (this.resting ? ms / 2 : ms) * 0.03; if (this.slow > 30 && this.quality > 0) { this.quality = (this.quality - 1) as Quality; this.slow = 0; this.frames = 0; this.actors.fine = this.landmarks.fine = false; this.pipe.setQuality(this.quality); this.onQuality(this.quality); this.resize(); }
  }
  private moonPoint() {
    const f = this.camera.flat, m = place(MOON_AT.lon, MOON_AT.lat, MOON_AT.r + (this.reduced() ? 0 : Math.sin(this.time * 0.5) * 0.012), f);
    return m;
  }

  /** Screen position of a domain anchor; visible is false behind the horizon. */
  project(n: number) {
    const a = anchorOf(n), f = this.camera.flat, q = n === MOON ? this.moonPoint() : place(a.lon, a.lat, a.r, f), cam = this.camera.cam;
    const facing = f > 0.6 || (n === MOON ? !this.occluded(q.p) : q.u.dot(cam.position.clone().sub(q.p).normalize()) > 0.32);
    const v = q.p.clone().project(cam);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h, visible: facing && v.z < 1 };
  }
  /** Where to look to see the scene of a domain up close. */
  sceneView(n: number) { if (n === MOON) return { lon: MOON_AT.lon, lat: MOON_AT.lat - 2.3, alt: MOON_AT.r - 1.13, zoom: 1.05 }; const s = this.actors.stage(n); return { lon: s.lon, lat: s.lat + s.c * 28, alt: s.up + s.c * 0.5, zoom: Math.min(1.5, Math.log(0.36 / s.c) / 1.966) }; }
  /** Reports what the cast does, louder the bigger it looks and from the side where it stands. Null keeps the scenes mute. */
  listen(hear: ((cue: SceneCue, gain: number, pan: number) => void) | null) {
    if (this.actors) this.actors.onCue = hear && ((n, name, cue) => { const at = this.castTags(n).find((t) => t.name === name); if (!at) return; const x = (at.x / this.w) * 2 - 1, away = Math.max(0, Math.abs(x) - 1); hear(cue, Math.min(1, Math.max(0, (at.size / cue.h - 12) / 130)) * Math.max(0, 1 - away * 2), Math.max(-0.8, Math.min(0.8, x * 0.8))); });
  }
  /** Screen positions above the heads of a domain's cast; size is a figure's height in pixels. */
  castTags(n: number) {
    if (!this.actors) return []; const cam = this.camera.cam, W = this.w, H = this.h, px = (p: THREE.Vector3) => { const v = p.clone().project(cam); return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H }; };
    return this.actors.tags(n).map((t) => { let p: THREE.Vector3; if (n === MOON) p = t.deck.applyMatrix4(this.moonDeck); else { const q = place(t.lon, t.lat, 1 + (t.h - 0.25) * REL + this.state[n * 4], this.camera.flat); p = q.p.addScaledVector(q.u, t.up); } const c = n === MOON ? this.actors.stage(n).c * this.moon.scale.x / MOON_SCALE : this.actors.stage(n).c; return { name: t.name, ...px(p), size: (c / (p.distanceTo(cam.position) * 2 * Math.tan((cam.fov * Math.PI) / 360))) * H }; });
  }
  private occluded(p: THREE.Vector3) {
    const o = this.camera.cam.position, d = p.clone().sub(o), L = d.length(); d.normalize();
    const hit = new THREE.Ray(o.clone(), d).intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3());
    return !!hit && hit.distanceTo(o) < L;
  }
  /** Domain under a screen point; 0 for sea or empty space. */
  domainAt(x: number, y: number) {
    const m = this.project(MOON); if (m.visible && Math.hypot(m.x - x, m.y - y) < 26 + this.camera.view.zoom * 60) return MOON;
    const g = this.camera.pick(x, y); return g ? this.field.at(...g) : 0;
  }
}
