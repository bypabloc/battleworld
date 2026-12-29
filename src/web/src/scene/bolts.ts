import * as THREE from 'three';
import { LIGHT, PLACE } from './glsl';
import { REL, type Shared } from './planet';
import type { V3 } from './sculpt';

/**
 * Lightning: every bolt on the map is one instance of the same ribbon, so all of them cost a single draw call.
 * The vertex shader breaks the ribbon into a jagged path and turns it to the camera; the core is just above the
 * bloom threshold and covers what is behind it, so crossing bolts never add up to a white blot; only the halo is additive.
 * @author Pablo Contreras
 * @date 2026/12/29
 */
const STEPS = 24, FIELDS = ['aAt', 'aFrom', 'aTo', 'aRun', 'aTint'] as const;
/** width and jag are in stage units and in lengths; lum 1 is a full bolt; forks are side branches that die out. */
export interface Bolt { width?: number; jag?: number; lum?: number; seed: number; forks?: number; color?: string }

const VERT = /* glsl */ `
  ${PLACE} attribute vec2 aRibbon; attribute vec4 aAt, aFrom, aTo, aRun, aTint; uniform mat4 uMoonM; uniform vec3 uEye; varying vec3 vP; varying vec4 vC; varying float vS;
  float h1(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
  vec2 kink(float t, float f, float s) { float i = floor(t * f), k = t * f - i; return mix(vec2(h1(i + s), h1(i + s + 57.)), vec2(h1(i + 1. + s), h1(i + 1. + s + 57.)), k) - .5; }
  vec3 along(vec3 a, vec3 b, float t, float s) {
    vec3 d = b - a; float L = length(d); d /= max(L, 1e-5); vec3 u = normalize(cross(d, abs(d.z) < .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.))), v = cross(d, u);
    vec2 k = (kink(t, 6., s) + kink(t, 12., s + 19.) * .55 + kink(t, 24., s + 43.) * .3) * aRun.z * L * pow(max(0., sin(clamp(t, 0., 1.) * PI)), .6);
    return mix(a, b, t) + u * k.x + v * k.y;
  }
  vec3 path(float t) {
    if (aRun.w < 0.) return along(aFrom.xyz, aTo.xyz, t, aRun.x);
    float s = aRun.x + aRun.w * 91.; vec3 a = along(aFrom.xyz, aTo.xyz, aRun.w, aRun.x), d = aTo.xyz - aFrom.xyz; float L = length(d);
    return along(a, a + (d * .6 + (vec3(h1(s), h1(s + 3.), h1(s + 7.)) - .5) * L * 1.5) * aTint.w, t, s);
  }
  void main() {
    float t = aRibbon.x, id = aFrom.w; vec4 s = stateOf(id, 0.); mat3 F; vec3 o = vec3(0.), a = path(t - .02), b = path(t), c = path(t + .02);
    if (id > 41.5) { F = mat3(uMoonM); o = (uMoonM * vec4(aAt.xyz, 1.)).xyz; }
    else { o = place(aAt.xy, 1. + (mix(.25 + (aAt.z - .25) * .22, aAt.z, s.y) - .25) * ${REL} + s.x, F); b.z -= dot(b.xy, b.xy) * aAt.w * .5 * (1. - uFlat); }
    vP = o + F * (b * aAt.w); vec3 side = normalize(cross(F * (c - a), uEye - vP) + 1e-9);
    float thin = aRun.w < 0. ? mix(1., .72, t) : .6 * (1. - t * .85); vS = aRibbon.y; vP += side * aRibbon.y * aTo.w * thin * aAt.w * length(F[0]);
    vC = vec4(aTint.rgb, aRun.y * (aRun.w < 0. ? 1. : .7 * (1. - t * .7)) * mix(1., .42, s.w)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }`;
const FRAG = /* glsl */ `
  precision highp float; ${LIGHT} varying vec3 vP; varying vec4 vC; varying float vS;
  void main() {
    if (dot(vec4(vP, 1.), uClip) < 0.) discard;
    float d = min(1., abs(vS)), w = fwidth(vS), core = (1. - smoothstep(.07, .17 + w, d)), halo = pow(1. - d, 2.6), fog = max(0., distance(vP, uEye) - uFog.y) * uFog.x;
    float a = min(1., vC.a) * exp(-fog * fog);
    gl_FragColor = vec4((mix(vC.rgb, vec3(1.), .5) * core * 2.7 * max(1., vC.a) + vC.rgb * halo * .8) * a, core * a);
  }`;

export class Bolts {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private data: Float32Array[]; private at: V3 = [0, 0, 0]; private n = 0; private scale = 1; private id = 0; private tint = new THREE.Color();

  constructor(shared: Shared, moon: { value: THREE.Matrix4 }, private max: number, private rich: boolean) {
    const p = new Float32Array((STEPS + 1) * 4), idx: number[] = []; for (let i = 0; i <= STEPS; i++) { p.set([i / STEPS, -1, i / STEPS, 1], i * 4); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    this.geo.setAttribute('aRibbon', new THREE.BufferAttribute(p, 2)); this.geo.setIndex(idx); this.geo.instanceCount = 0;
    this.data = FIELDS.map((k) => { const a = new Float32Array(max * 4); this.geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); return a; });
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: { ...shared, uMoonM: moon }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  begin() { this.n = 0; }
  /** Following bolts are measured from this spot, in units of scale. */
  stage(id: number, at: V3, scale: number) { this.id = id; this.at = at; this.scale = scale; }
  add(from: V3, to: V3, { width = 0.05, jag = 0.22, lum = 1, seed, forks = 0, color = '#4f9dff' }: Bolt) {
    if (lum < 0.02) return; this.tint.set(color); const total = 1 + (this.rich ? forks : Math.ceil(forks / 2));
    for (let i = 0; i < total && this.n < this.max; i++) {
      const o = this.n++ * 4, [at, a, b, run, tint] = this.data, q = Math.abs(Math.sin(seed * 3.7 + i * 5.3));
      at.set(this.at, o); at[o + 3] = this.scale; a.set(from, o); a[o + 3] = this.id; b.set(to, o); b[o + 3] = width;
      run[o] = seed % 997; run[o + 1] = lum; run[o + 2] = jag; run[o + 3] = i ? 0.12 + 0.7 * ((i - q * 0.6) / total) : -1; tint[o] = this.tint.r; tint[o + 1] = this.tint.g; tint[o + 2] = this.tint.b; tint[o + 3] = 0.24 + q * 0.26;
    }
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const k of FIELDS) { const a = this.geo.getAttribute(k) as THREE.InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
}
