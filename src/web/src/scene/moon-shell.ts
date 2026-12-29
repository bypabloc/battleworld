import * as THREE from 'three';
import { LIGHT, NOISE } from './glsl';
import { MATERIAL } from './materials';
import type { Shared } from './planet';

/** Radius of the sealed moon, in units of the carved head. */
export const SHELL = 0.62;
const CELLS = 24, RINGS = [0, 0.35, 0.62, 0.8, 0.9, 0.96, 1], STEPS = 7;

/** Shifts a direction a little, the same for every shard, so that the seams run ragged and still meet. */
function ragged(p: THREE.Vector3) {
  const { x, y, z } = p, s = Math.sin;
  return p.set(x + 0.05 * s(y * 6 + z * 3) + 0.018 * s(z * 21 + x * 9), y + 0.05 * s(z * 6.5 + x * 4) + 0.018 * s(x * 23 + y * 7), z + 0.05 * s(x * 5.5 + y * 5) + 0.018 * s(y * 19 + z * 11)).normalize();
}
/** Porcelain sphere cut into shards. aCell is the middle of the shard, aEdge the distance to its seam and aTurn when it lets go. */
function shards() {
  const sites = Array.from({ length: CELLS }, (_, i) => { const z = 1 - (2 * (i + 0.5)) / CELLS, a = i * 2.39996 + 0.5 * Math.sin(i * 5.1), r = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(a) * r + 0.16 * Math.sin(i * 12.7), Math.sin(a) * r + 0.16 * Math.sin(i * 7.9), z + 0.16 * Math.sin(i * 3.3)).normalize(); });
  const pos: number[] = [], nor: number[] = [], cell: number[] = [], edge: number[] = [], turn: number[] = [], idx: number[] = [];
  sites.forEach((c, i) => {
    const e = new THREE.Vector3(0, 0, 1).cross(c).normalize(), n = c.clone().cross(e), cuts = sites.filter((s) => s !== c).map((s) => c.clone().sub(s).normalize());
    let ring = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([x, y]) => c.clone().addScaledVector(e, x).addScaledVector(n, y));
    for (const k of cuts) ring = ring.flatMap((a, j) => { const b = ring[(j + 1) % ring.length], p = a.dot(k), q = b.dot(k); return [...(p >= 0 ? [a] : []), ...(p >= 0 !== q >= 0 ? [a.clone().lerp(b, p / (p - q))] : [])]; });
    ring = ring.map((p) => p.normalize());
    const rim = ring.flatMap((a, j) => Array.from({ length: STEPS }, (_, s) => a.clone().lerp(ring[(j + 1) % ring.length], s / STEPS).normalize())), N = rim.length, first = pos.length / 3, mid = ragged(c.clone());
    const put = (p: THREE.Vector3, r: number, d: number, m = p) => { pos.push(p.x * r, p.y * r, p.z * r); nor.push(m.x, m.y, m.z); cell.push(mid.x, mid.y, mid.z); edge.push(d); turn.push((i * 0.618) % 1); };
    for (const t of RINGS) for (const q of rim) { const p = c.clone().lerp(q, t).normalize(), d = Math.max(0, Math.min(...cuts.map((k) => p.dot(k)))); put(ragged(p), 1, d); }
    for (const q of rim) { const p = ragged(q.clone()); put(p, 0.9, 0, p.clone().sub(mid).normalize()); }
    for (let r = 0; r < RINGS.length; r++) for (let j = 0; j < N; j++) { const a = first + r * N + j, b = first + r * N + ((j + 1) % N); idx.push(a, a + N, b, b, a + N, b + N); }
  });
  const g = new THREE.BufferGeometry(), set = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  set('position', pos, 3); set('normal', nor, 3); set('aCell', cell, 3); set('aEdge', edge, 1); set('aTurn', turn, 1); g.setIndex(idx); return g;
}

/** Knowhere while it is sealed: a small moon of porcelain mended with gold. uBreak runs from 0, whole, to 1, gone. */
export function createShell(shared: Shared): THREE.Mesh {
  const mesh = new THREE.Mesh(shards(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, uBreak: { value: 0 }, uHover: { value: 0 } }, vertexShader: /* glsl */ `
    attribute vec3 aCell; attribute float aEdge, aTurn; uniform float uBreak; varying vec3 vP, vN, vO; varying float vEdge; varying mat3 vM;
    void main() {
      float t = clamp((uBreak - .16 - aTurn * .2) / .64, 0., 1.), out_ = 1. - (1. - t) * (1. - t), a = t * (2.4 + aTurn * 2.);
      vec3 ax = normalize(cross(aCell, vec3(.3, .5, .8)) + .01), q = position * (1. + .014 * smoothstep(.05, .0, aEdge) * step(.95, length(position))) - aCell, n = normal;
      q = q * cos(a) + cross(ax, q) * sin(a) + ax * dot(ax, q) * (1. - cos(a)); n = n * cos(a) + cross(ax, n) * sin(a) + ax * dot(ax, n) * (1. - cos(a));
      q = aCell * (1. + out_ * 1.15) + q * (1. - t * t);
      vM = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz)); vP = (modelMatrix * vec4(q, 1.)).xyz; vN = vM * n; vO = position; vEdge = aEdge;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`, fragmentShader: /* glsl */ `
    precision highp float; uniform float uBreak, uHover; ${NOISE}${LIGHT}${MATERIAL} varying vec3 vP, vN, vO; varying float vEdge; varying mat3 vM;
    void main() {
      if (dot(vec4(vP, 1.), uClip) < 0.) discard;
      vec3 V = normalize(uEye - vP), dir = normalize(vO), w = pow(abs(dir), vec3(6.)); w /= w.x + w.y + w.z;
      Surf por = triplanar(dir, w, 1.1, 5.); float macro = fbm3(dir * 3. + 4., 4), fine = fbm3(dir * 14., 4);
      vec3 N0 = normalize(vN), N = normalize(N0 + vM * por.g * .35); float sh = sunlight(vP, N0);
      vec3 alb = vec3(.60, .565, .485) * por.val * (.86 + .24 * macro); alb = mix(alb, vec3(.50, .63, .56), smoothstep(.13, .05, vEdge) * .5);
      vec3 col = pbr(alb, 0., max(.34, por.rough), N, V, por.ao * mix(.6, 1., smoothstep(.03, .1, vEdge)), sh, .1, vP);
      float seam = gl_FrontFacing ? smoothstep(.046, .036, vEdge + (fine - .5) * .022) : 1.;
      col = mix(col, gold(normalize(N0 + vM * por.g * .25), V, vnoise(dir * 16.), sh), seam);
      col += vec3(1., .55, .15) * uHover * smoothstep(.1, .02, vEdge) * .5;
      col += vec3(5., 1.7, .3) * smoothstep(.09, .0, vEdge) * smoothstep(0., .14, uBreak) * smoothstep(.75, .25, uBreak);
      gl_FragColor = vec4(aerial(col, vP), 1.);
    }` }));
  mesh.name = 'moon-shell'; mesh.frustumCulled = false; return mesh;
}
