import * as THREE from 'three';
import { place } from './camera';
import type { Carved } from './carving';
import { allowed, Bounded, draw, indexOf } from './detail';
import { PLACE } from './glsl';
import { NAMES } from './landmarks';
import type { Commission, Landmark } from './landmarks.worker';
import type { Level } from './lighten';
import { FREQ, LINEAR, solidFrag, VARY, type Placement } from './monuments';
import { MOTION } from './motion';
import { PARTS } from './parts';
import { REL, type Shared } from './planet';
import { STRAY } from './roaming';

/**
 * Puts the carved landmarks on the map: rough copies of all of them first, then fine ones where the camera goes.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
interface Prop { at: Placement; mesh: Bounded; parts: THREE.Matrix4[]; up: THREE.Vector3; born: { value: number } }
interface Model { levels: (THREE.BufferGeometry | null)[]; asked: number; far: number }
const VERT = /* glsl */ `
  ${PLACE} attribute vec4 aColor, aPar, aRig; uniform vec4 uAt; uniform float uId, uBorn, uTime, uFaulty, uGrain[16]; uniform mat4 uBase, uPart[${PARTS}]; ${VARY} varying vec3 vB; varying mat3 vM; varying float vAo; ${LINEAR}
  void main() {
    vec4 s = stateOf(uId, 0.); float t = clamp((s.y - .5) / .5, 0., 1.), grow = t * (1. + sin(t * PI) * .22) * uBorn;
    mat3 F; vec3 p = place(uAt.xy, 1. + (mix(.25 + (uAt.z - .25) * .22, uAt.z, s.y) - .25) * ${REL} + s.x, F);
    mat4 A = uPart[int(aRig.x + .5)]; float w = aRig.z / 255.; if (w > .001) { mat4 B = uPart[int(aRig.y + .5)]; A = A * (1. - w) + B * w; }
    mat4 M = uBase * A; vec3 q = (M * vec4(position, 1.)).xyz; vP = p + F * (q * grow); mat3 R = mat3(normalize(M[0].xyz + 1e-9), normalize(M[1].xyz + 1e-9), normalize(M[2].xyz + 1e-9)); vM = F * R; vN = vM * normal;
    vMat = floor(aPar.y + .5); vC = lin(aColor); vC.a *= 1. - aPar.z / 255. * .22 * (.5 + .5 * sin(uTime * 2.4 + uId));
    if (uFaulty > .5 && vC.a > .3) { // failing lamps: five samples a second at most, so it never flashes more than three times
      float slot = floor(uTime / 1.7), burst = step(.4, fract(sin(slot * 12.99) * 43758.5)), dead = step(.86, fract(sin(slot * 78.23) * 9631.7)), k = fract(sin(floor(uTime * 5.) * 39.35) * 24634.6);
      vC *= mix(1., .06, max(dead, burst * step(.5, k))) * (.86 + .14 * sin(uTime * 9.));
    }
    vAo = aPar.x / 255.; vDim = s.w; vL = q; vB = position * uAt.w * uGrain[int(vMat)]; vUv2 = vB.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }`;

export class LandmarkStage {
  readonly group = new THREE.Group();
  private props: Prop[] = []; private models = new Map<string, Model>(); private free: Worker[] = []; private busy = 0; private broken = false;

  private blank = new THREE.BufferGeometry(); private frag = solidFrag(true); private grain = { value: FREQ };
  constructor(private shared: Shared, public fine: boolean, private moon: THREE.Mesh) {
    this.models.set('knowhere', { levels: [null, null], asked: -1, far: 9 }); this.pool();
  }
  /** Adds the landmarks of one zone, as its scenery arrives; they stand as soon as their models are carved. */
  add(placements: Placement[]) {
    const { blank, frag, grain, shared } = this;
    for (const at of placements) {
      const parts = Array.from({ length: PARTS }, () => new THREE.Matrix4()), born = { value: 0 }, base = new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y, at.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(at.rx, at.ry, at.rz, 'ZYX')), new THREE.Vector3().setScalar(at.s));
      const uniforms = { ...shared, uAt: { value: new THREE.Vector4(at.lon, at.lat, at.h, at.k) }, uId: { value: at.n }, uBase: { value: base }, uPart: { value: parts }, uBorn: born, uFaulty: { value: at.faulty && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0 }, uGrain: grain };
      const mesh = new Bounded(blank, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader: VERT, fragmentShader: frag })); mesh.userData.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, vertexShader: VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
      mesh.onBeforeRender = () => draw(mesh.geometry, allowed(mesh.boundingSphere) / at.s); mesh.visible = false; this.group.add(mesh); const c = Math.cos(at.lat);
      this.props.push({ at, mesh, parts, born, up: new THREE.Vector3(c * Math.sin(at.lon), Math.sin(at.lat), c * Math.cos(at.lon)) }); if (!this.models.has(at.name)) this.models.set(at.name, { levels: [null, null], asked: -1, far: 9 });
    }
  }
  /** Stand-in with the landmark material and no triangles, so that its program is compiled before the first landmark arrives. */
  probe() { const m = new Bounded(this.blank, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.shared, vertexShader: VERT, fragmentShader: this.frag })); m.userData.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.shared, vertexShader: VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }); return m; }
  private pool() {
    for (let i = Math.max(1, Math.min(this.fine ? 4 : 2, (navigator.hardwareConcurrency || 4) - 2)); i > 0; i--) {
      const w = new Worker(new URL('./landmarks.worker.ts', import.meta.url), { type: 'module' }); this.free.push(w);
      w.onmessage = (e: MessageEvent<Landmark>) => { const { name, level, carved } = e.data, m = this.models.get(name)!; this.busy--; this.free.push(w); m.asked = -1; m.levels[level] = geometry(carved); };
      w.onerror = (e) => { this.broken = true; this.busy = 0; console.error('landmark worker', e.message); };
    }
  }
  /** True while something the camera should see is still being carved. */
  get carving() { return this.busy > 0; }
  private ask(name: string, level: number) { const m = this.models.get(name), w = this.free[this.free.length - 1]; if (!m || !w || m.levels[level] || m.asked >= 0) return; this.free.pop(); m.asked = level; this.busy++; w.postMessage({ name, level, coarse: level ? (this.fine ? 1 : 1.5) : this.fine ? 2.2 : 2.8 } satisfies Commission); }

  update(dt: number, still: boolean, view: { lon: number; lat: number; zoom: number }, selected: number, opened: Set<number>, eye: THREE.Vector3, flat: number, state: Float32Array) {
    const D = Math.PI / 180, time = still ? 0 : (this.shared.uTime.value as number), close = view.zoom > 0.34; for (const m of this.models.values()) m.far = 9;
    for (const p of this.props) {
      const m = this.models.get(p.at.name)!, dl = Math.atan2(Math.sin(p.at.lon - view.lon * D), Math.cos(p.at.lon - view.lon * D)) * Math.cos(p.at.lat), far = Math.hypot(dl, p.at.lat - view.lat * D), rank = p.at.n === selected ? far * 0.2 : far; if (opened.has(p.at.n)) m.far = Math.min(m.far, rank);
      const level = close && far < 0.5 && m.levels[1] ? 1 : m.levels[0] ? 0 : m.levels[1] ? 1 : -1; if (level < 0) continue;
      p.mesh.geometry = m.levels[level]!; if (opened.has(p.at.n)) { const q = place(p.at.lon / D, p.at.lat / D, 1 + (p.at.h - 0.25) * REL + state[p.at.n * 4], flat), s = p.mesh.boundingSphere; s.center.copy(q.p).addScaledVector(q.e, p.at.x).addScaledVector(q.n, p.at.y).addScaledVector(q.u, p.at.z); s.radius = p.at.s * Math.max(p.mesh.geometry.userData.size as number, STRAY[p.at.name] ?? 0); } p.born.value = still ? 1 : Math.min(1, p.born.value + dt * 1.6);
      p.mesh.visible = opened.has(p.at.n) && (close ? far < 0.9 : flat > 0.5 || p.up.dot(eye) > 0.6); if (p.mesh.visible && (close || !p.at.seen)) { MOTION[p.at.name]?.(time ? time + p.at.phase : 0, p.parts); p.at.seen = true; }
    }
    { const m = this.models.get('knowhere')!, g = (selected === 42 && m.levels[1]) || m.levels[0] || m.levels[1]; if (selected === 42) m.far = 0; if (g) { this.moon.geometry = g; const size = this.moon.scale.x; WORLD.center.copy(this.moon.position); WORLD.radius = size * (g.userData.size as number); this.moon.onBeforeRender = () => draw(this.moon.geometry, allowed(WORLD) / size); this.moon.visible = true; MOTION.knowhere(time, (this.moon.material as THREE.ShaderMaterial).uniforms.uPart.value as THREE.Matrix4[]); } }
    if (this.broken) return; for (const n of NAMES) this.ask(n, 0); if (this.busy && !close) return;
    const near = [...this.models].filter(([, m]) => m.far < 0.4).sort((a, b) => a[1].far - b[1].far); if (close) for (const [n] of near.slice(0, this.fine ? 5 : 2)) this.ask(n, 1);
    const kept = [...this.models.values()].filter((m) => m.levels[1]), cap = this.fine ? 12 : 4; if (kept.length > cap) { const m = kept.sort((a, b) => b.far - a.far)[0]; if (m.far > 0.5) { m.levels[1]!.dispose(); m.levels[1] = null; } }
  }
}

const WORLD = new THREE.Sphere();
function geometry(c: Carved & { levels: Level[] }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.nor, 4, true)); g.setAttribute('aColor', new THREE.BufferAttribute(c.col, 4, true));
  g.setAttribute('aPar', new THREE.BufferAttribute(c.par, 4)); g.setAttribute('aRig', new THREE.BufferAttribute(c.rig, 4)); g.setIndex(indexOf(c.idx, c.pos.length / 3)); g.userData.levels = c.levels;
  let far = 0; for (let i = 0; i < c.pos.length; i += 3) far = Math.max(far, Math.hypot(c.pos[i], c.pos[i + 1], c.pos[i + 2])); g.userData.size = far * 1.3; return g; // moving parts swing past their modelled reach
}
