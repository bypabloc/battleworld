import * as THREE from 'three';
import geo from '../data/geo.json';
import { unfilter } from '../predict';
import { cut, Tiles } from './detail';
import { LIGHT, NOISE, PLACE } from './glsl';
import { MATERIAL } from './materials';

const { fw: FW, fh: FH, dmax: DMAX } = geo;
const STEP = 2; // mesh grid is half the field resolution
const GW = FW / STEP, GH = FH / STEP;
const GAP = 0.0085; // half-width of a seam, in radians
export const REL = 0.062; // relief height
export const BASE = 0.945; // underside of the shards

export interface Field {
  ids: Uint8Array;
  dist: Uint8Array;
  coast: Uint8Array;
  height: Uint8Array;
  /** Domain under a lon/lat in degrees; 0 is sea. */
  at(lon: number, lat: number): number;
  heightAt(lon: number, lat: number): number;
  /** Distance to the nearest border, in radians. */
  edge(lon: number, lat: number): number;
  /** Height interpolated like the land mesh, so feet stay on the ground. */
  ground(lon: number, lat: number): number;
}

export async function loadField(url: string): Promise<Field> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`No se pudo cargar el mapa (${res.status})`);
  const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const N = FW * FH;
  const ids = raw.subarray(0, N), dist = raw.subarray(N, 2 * N), coast = raw.subarray(2 * N, 3 * N), height = raw.subarray(3 * N); for (const c of [dist, coast, height]) unfilter(c, FW);
  return fieldOf(ids, dist, coast, height);
}

/** Lookups over the unpacked terrain; the worker builds the same field from copies of its arrays. */
export function fieldOf(ids: Uint8Array, dist: Uint8Array, coast: Uint8Array, height: Uint8Array): Field {
  const index = (lon: number, lat: number) => {
    const x = Math.floor((((lon + 180) / 360) % 1 + 1) % 1 * FW);
    const y = Math.min(FH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * FH)));
    return y * FW + x;
  };
  return { ids, dist, coast, height, at: (a, b) => ids[index(a, b)], heightAt: (a, b) => height[index(a, b)] / 255, edge: (a, b) => (dist[index(a, b)] / 255) * DMAX, ground: (a, b) => {
    const x = ((((a + 180) / 360) % 1 + 1) % 1 * FW - 0.5) / STEP, y = Math.min(GH - 1.01, Math.max(0, (((90 - b) / 180) * FH - 0.5) / STEP)), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const h = (p: number, q: number) => height[q * STEP * FW + (((p % GW) + GW) % GW) * STEP] / 255;
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  } };
}

/** Marching squares over the border-distance field: every domain becomes a solid tile. */
function buildShards(f: Field) {
  const g: number[] = [], h: number[] = [], side: number[] = [], n: number[] = [], id: number[] = [], idx: number[] = [];
  const lonAt = (x: number) => ((x * STEP + 0.5) / FW) * Math.PI * 2 - Math.PI;
  const latAt = (y: number) => Math.PI / 2 - ((y * STEP + 0.5) / FH) * Math.PI;
  const push = (lon: number, lat: number, hh: number, s: number, nx: number, ny: number, k: number) => {
    g.push(lon, lat); h.push(hh); side.push(s); n.push(nx, ny); id.push(k);
    return id.length - 1;
  };
  const cache = new Int32Array((GW + 1) * GH).fill(-1);
  const cx = [0, 1, 1, 0], cy = [0, 0, 1, 1];
  const cid = [0, 0, 0, 0], cd = [0, 0, 0, 0], ch = [0, 0, 0, 0];
  for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW; x++) {
    for (let c = 0; c < 4; c++) {
      const i = (y + cy[c]) * STEP * FW + ((x + cx[c]) % GW) * STEP;
      cid[c] = f.ids[i]; cd[c] = (f.dist[i] / 255) * DMAX; ch[c] = f.height[i] / 255;
    }
    for (let a = 0; a < 4; a++) {
      const k = cid[a];
      if (!k || cid.indexOf(k) !== a) continue;
      const val = (c: number) => (cid[c] === k ? cd[c] : -cd[c]) - GAP;
      const poly: number[] = [], cross: boolean[] = [], pt: number[][] = [];
      for (let c = 0; c < 4; c++) {
        const m = (c + 1) % 4, v0 = val(c), v1 = val(m);
        if (v0 > 0) {
          const key = (y + cy[c]) * (GW + 1) + x + cx[c];
          if (cache[key] < 0) cache[key] = push(lonAt(x + cx[c]), latAt(y + cy[c]), ch[c], 0, 0, 0, k);
          poly.push(cache[key]); cross.push(false); pt.push([]);
        }
        if (v0 > 0 !== v1 > 0) {
          const t = v0 / (v0 - v1);
          const lon = lonAt(x + cx[c] + (cx[m] - cx[c]) * t), lat = latAt(y + cy[c] + (cy[m] - cy[c]) * t);
          poly.push(push(lon, lat, 0.25, 0, 0, 0, k)); cross.push(true); pt.push([lon, lat]);
        }
      }
      for (let i = 2; i < poly.length; i++) idx.push(poly[0], poly[i], poly[i - 1]);
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length;
        if (!cross[i] || !cross[j]) continue;
        const [l0, b0] = pt[i], [l1, b1] = pt[j];
        const ex = (l1 - l0) * Math.cos(b0), ey = b1 - b0, L = Math.hypot(ex, ey) || 1;
        const nx = -ey / L, ny = ex / L; // outward for a clockwise contour
        const p = push(l0, b0, 0.25, 1, nx, ny, k), q = push(l1, b1, 0.25, 1, nx, ny, k);
        const r = push(l0, b0, 0.25, 2, nx, ny, k), s = push(l1, b1, 0.25, 2, nx, ny, k);
        idx.push(p, q, r, q, s, r);
      }
    }
  }
  const data = { aGeo: { a: new Float32Array(g), n: 2 }, aH: { a: new Uint8Array(h.map((v) => Math.round(v * 255))), n: 1 }, aSide: { a: new Uint8Array(side), n: 1 }, aN: { a: new Int8Array(n.map((v) => Math.round(v * 127))), n: 2 }, aId: { a: new Uint8Array(id), n: 1 } };
  return cut(data, idx, (v) => id[v] + (id[v] === 41 ? 100 + Math.floor(((g[v * 2] + Math.PI) / (2 * Math.PI)) * 7.999) : 0));
}

export type Shared = Record<string, THREE.IUniform>;

export function createPlanet(field: Field, relief: THREE.Texture, shared: Shared): { group: THREE.Group; sea: THREE.Mesh; land: Tiles } {
  const group = new THREE.Group();
  const ground = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...shared, uRelief: { value: relief } },
    vertexShader: /* glsl */ `
      ${PLACE}
      attribute vec2 aGeo, aN; attribute float aH, aSide, aId;
      varying vec2 vGeo; varying vec3 vP, vWall; varying float vSide, vDepth; varying mat3 vF;
      flat varying vec4 vS; flat varying vec3 vA, vB, vC; flat varying float vId;
      void main() {
        vS = stateOf(aId, 0.); vId = aId;
        vA = stateOf(aId, 1.).rgb; vB = stateOf(aId, 2.).rgb; vC = stateOf(aId, 3.).rgb;
        float h = mix(.25 + (aH - .25) * .22, aH, vS.y);
        float r = aSide > 1.5 ? ${BASE} : 1. + (h - .25) * ${REL};
        r += vS.x;
        mat3 F; vec3 p = place(aGeo, r, F);
        vF = F; vGeo = aGeo; vP = p; vSide = aSide; vDepth = aSide > 1.5 ? 1. : 0.;
        vWall = F * vec3(aN, 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uRelief, uField; uniform float uTime, uDetail;
      ${PLACE}${NOISE}${LIGHT}${MATERIAL}
      varying vec2 vGeo; varying vec3 vP, vWall; varying float vSide, vDepth; varying mat3 vF;
      flat varying vec4 vS; flat varying vec3 vA, vB, vC; flat varying float vId;
      float H(vec2 uv) { return texture2D(uRelief, uv).r; }
      void main() {
        if (dot(vec4(vP, 1.), uClip) < 0.) discard;
        vec3 V = normalize(uEye - vP);
        float cl = max(.08, cos(vGeo.y)), co = cos(vGeo.x), so = sin(vGeo.x), sl = sin(vGeo.y), cr = cos(vGeo.y);
        vec3 dir = vec3(cr * so, sl, cr * co), te = vec3(co, 0., -so), tn = vec3(-sl * so, cr, -sl * co);
        vec3 w = pow(abs(dir), vec3(6.)); w /= w.x + w.y + w.z;
        // Firing spreads through the clay as a ragged glowing front.
        float grain = vnoise(dir * 9. + vId) * .7 + vnoise(dir * 31.) * .3;
        float f = vS.y * 1.3 - .15, fired = smoothstep(grain - .06, grain + .06, f);
        float front = fired * (1. - fired) * 4. * step(.001, vS.y) * step(vS.y, .999);
        vec4 ground = stateOf(vId, 4.); // low layer, high layer, lava, wetness
        vec3 col;
        if (vSide > .5) {
          vec3 N = normalize(vWall);
          Surf r = triplanar(dir + N * vDepth * .05, w, 9., 0.);
          float strata = fbm3(vec3(vDepth * 14. + fbm3(dir * 30., 3) * 3., vId, 2.), 3);
          N = normalize(N + r.g * .5 + vF[2] * (strata - .5) * .5);
          vec3 clay = mix(vec3(.60, .53, .43), mix(vA, vec3(.33, .19, .11), .5), fired) * r.val * (.55 + .8 * strata);
          float sh = sunlight(vP, normalize(vWall));
          col = pbr(clay, 0., .85, N, V, r.ao * mix(1., .4, vDepth), sh, 0., vP);
          float seam = smoothstep(.2 + .1 * strata, .06, vDepth);
          col = mix(col, gold(normalize(N * .8 + vF[2]), V, r.hgt, sh), seam);
          col += vec3(1.6, .55, .1) * pow(vDepth, 4.) * .8;
        } else {
          vec2 uv = vec2(vGeo.x / (2. * PI) + .5, vGeo.y / PI + .5);
          vec2 e = vec2(1. / 4096., 1. / 2048.) * 1.5;
          float h = H(uv);
          vec2 d = vec2(H(uv + vec2(e.x, 0.)) - H(uv - vec2(e.x, 0.)), H(uv + vec2(0., e.y)) - H(uv - vec2(0., e.y)));
          d /= vec2(2. * e.x * 2. * PI * cl, 2. * e.y * PI);
          vec2 slope = d * mix(.55, 1.3, fired) * ${REL};
          float cavity = clamp(1. - (textureLod(uRelief, uv, 5.).r - h) * 3.2, .45, 1.12); // baked large-scale occlusion
          float b = texture2D(uField, vec2(uv.x, 1. - uv.y)).g * .12; // distance to the seam
          float steep = smoothstep(.22, .75, length(slope)), macro = fbm3(dir * 7. + vId, 4), fine = fbm3(dir * 26., 4);

          Surf lo = triplanar(dir, w, 7., ground.x), hi = triplanar(dir + 3.1, w, 6., ground.y);
          float up = clamp(steep * 1.1 + smoothstep(.52, .8, h + (macro - .5) * .35), 0., 1.);
          up = smoothstep(.35, .65, up + (hi.hgt - lo.hgt) * .45); // height-blended, so rock breaks through the soil
          Surf g = blendSurf(lo, hi, up), micro = triplanar(dir + 1.7, w, 34., mix(ground.x, ground.y, step(.5, up)));
          Surf por = triplanar(dir, w, 4.5, 5.);
          vec3 G = mix(por.g * .35, g.g * .95 + micro.g * .6 * uDetail, fired);
          vec3 N0 = normalize(vF * vec3(-slope, 1.)), N = normalize(vF * vec3(-slope + vec2(dot(G, te), dot(G, tn)), 1.));

          vec3 porcelain = vec3(.60, .565, .485) * por.val * (.86 + .24 * macro);
          porcelain = mix(porcelain, vec3(.50, .63, .56), smoothstep(.034, .009, b) * .5); // celadon pooling at the rim

          float t = clamp((h - .27) * 1.45 + (macro - .5) * .75 + (fine - .5) * .45, 0., 1.);
          vec3 glaze = t < .45 ? mix(vA, vB, t / .45) : mix(vB, vC, (t - .45) / .55);
          glaze = mix(glaze, mix(vA, vec3(dot(vA, vec3(.33))), .45) * .85, up * .62);
          glaze *= mix(1., micro.val, .5 * uDetail) * g.val * (.82 + .36 * fine);
          glaze *= mix(.55, 1., smoothstep(.008, .032, b));
          float ao = mix(por.ao, g.ao * mix(1., micro.ao, uDetail), fired) * cavity * mix(.6, 1., smoothstep(.01, .034, b));
          float wet = ground.w * smoothstep(.42, .25, h) * fired;
          float rough = mix(max(.34, por.rough), clamp(g.rough - wet * .6, .08, 1.), fired), metal = g.metal * fired * .8;
          float sh = sunlight(vP, N0);
          col = pbr(mix(porcelain, glaze, fired), metal, rough, N, V, ao, sh, mix(.10, .05, fired), vP);
          col += vec3(3.4, .85, .10) * g.emis * ground.z * fired * (1. - up * .7) * (.55 + .7 * vnoise(dir * 18. + uTime * .25)) * mix(.5, 1.2, uDetail);
          // Gold lip along every seam.
          col = mix(col, gold(normalize(N0 + G * .25), V, vnoise(dir * 60.), sh), smoothstep(.0131, .0106, b + (fine - .5) * .0016));
          col += vec3(1., .55, .15) * vS.z * smoothstep(.03, .008, b) * .5;
        }
        col += vec3(5., 1.7, .3) * front;
        col *= mix(1., .42, vS.w);
        gl_FragColor = vec4(aerial(col, vP), 1.);
      }`,
  });
  const land = new Tiles((d) => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['aGeo', 2], ['aH', 1], ['aSide', 1], ['aN', 2], ['aId', 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(d[k], n, k === 'aH' || k === 'aN')); return g; }, ground, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: ground.uniforms, vertexShader: ground.vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }), REL, REL, false);
  for (const { data, idx } of buildShards(field).values()) land.add(data.aId.a[0], data, idx);
  land.finish();

  // Inner sphere: molten gold under land, lacquered sea elsewhere.
  const grid = new THREE.BufferGeometry();
  const SX = 256, SY = 128, a: number[] = [], ix: number[] = [];
  for (let y = 0; y <= SY; y++) for (let x = 0; x <= SX; x++) a.push((x / SX) * 2 * Math.PI - Math.PI, Math.PI / 2 - (y / SY) * Math.PI);
  for (let y = 0; y < SY; y++) for (let x = 0; x < SX; x++) { const i = y * (SX + 1) + x; ix.push(i, i + SX + 1, i + 1, i + 1, i + SX + 1, i + SX + 2); }
  grid.setAttribute('position', new THREE.BufferAttribute(new Float32Array((a.length / 2) * 3), 3));
  grid.setAttribute('aGeo', new THREE.Float32BufferAttribute(a, 2));
  grid.setIndex(ix);
  const sea = new THREE.Mesh(grid, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      ${PLACE} attribute vec2 aGeo; varying vec2 vGeo; varying vec3 vP; varying mat3 vF;
      void main() { mat3 F; vP = place(aGeo, .972, F); vF = F; vGeo = aGeo; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uField, uMirror; uniform float uTime, uDetail, uMirrorOn; uniform mat4 uMirrorM; uniform vec4 uMirrorP;
      ${PLACE}${NOISE}${LIGHT}
      varying vec2 vGeo; varying vec3 vP; varying mat3 vF;
      vec3 K(int i) { float a = float(i) * 2.3999632, z = 1. - 2. * (float(i) + .5) / 7.; return vec3(cos(a) * sqrt(1. - z * z), z, sin(a) * sqrt(1. - z * z)); }
      /** Sum of travelling waves: slope in xy, second derivatives (xx, yy, xy) for the lens effect. */
      vec2 waves(vec3 p, vec3 e, vec3 n, float scale, float t, out vec3 hess) {
        vec2 g = vec2(0.); hess = vec3(0.);
        p += (vec3(vnoise(p * scale * .22), vnoise(p * scale * .22 + 7.), vnoise(p * scale * .22 + 13.)) - .5) * (2.6 / scale);
        for (int i = 0; i < 7; i++) { vec3 k = K(i) * scale * (.75 + .16 * float(i)); vec2 q = vec2(dot(k, e), dot(k, n)) / scale; float ph = dot(k, p) + t * (1. + .23 * float(i)) + float(i) * 1.7, a = .22; g += a * cos(ph) * q; hess -= a * sin(ph) * vec3(q.x * q.x, q.y * q.y, q.x * q.y); }
        return g;
      }
      float focusLight(vec3 h, float d) { float j = (1. + d * h.x) * (1. + d * h.y) - d * d * h.z * h.z; return 1. / (abs(j) + .16); } // inverse Jacobian of refraction
      void main() {
        vec3 V = normalize(uEye - vP);
        float cr = cos(vGeo.y), sl = sin(vGeo.y), co = cos(vGeo.x), so = sin(vGeo.x);
        vec3 dir = vec3(cr * so, sl, cr * co), te = vec3(co, 0., -so), tn = vec3(-sl * so, cr, -sl * co), hs, hc;
        float c = (texture2D(uField, vec2(vGeo.x / (2. * PI) + .5, .5 - vGeo.y / PI)).b * 255. - 127.5) / 127. * .12;
        float depth = -c, shallow = exp(-max(0., depth) * 34.);
        vec2 g = waves(dir, te, tn, 52., uTime * .7, hs) * .055 + waves(dir + 2., te, tn, 190., uTime * 1.3, hc) * .06 * uDetail;
        vec3 N = normalize(vF * vec3(-g, 1.)), up = vF[2];
        float nv = max(.02, dot(N, V)), fr = .02 + .98 * pow(1. - nv, 5.), sh = sunlight(vP, up);
        // Seabed seen through the water, lit by caustics with a little dispersion.
        vec2 unused = waves(dir + g.xyx * .01, te, tn, mix(95., 170., uDetail), uTime * .9, hc);
        vec3 caus = pow(vec3(focusLight(hc, .92), focusLight(hc, 1.), focusLight(hc, 1.09)) * .34, vec3(1.7));
        vec3 bed = mix(vec3(.10, .30, .24), vec3(.52, .50, .33), shallow) * (.75 + .5 * fbm3(dir * 40., 4));
        vec3 body = mix(vec3(.006, .050, .058), vec3(.020, .165, .150), exp(-max(0., depth) * 13.)) * (.8 + .45 * fbm3(dir * 6., 4));
        vec3 col = mix(body, bed * vec3(.36, .82, .70), shallow * .72) * (.45 + .75 * sh * max(0., dot(up, uKey)) + .2);
        col += caus * vec3(.55, .85, .66) * (shallow * .62 + .05) * sh * smoothstep(-.004, .012, depth);
        // Real reflection from a mirrored camera near the focus; painted sky elsewhere.
        vec3 R = reflect(-V, N); R += up * max(0., -dot(R, up)) * 1.2; vec3 sky = min(env(normalize(R), .3), vec3(.95));
        vec3 pp = vP + uMirrorP.xyz * (uMirrorP.w - dot(vP, uMirrorP.xyz)); vec4 m = uMirrorM * vec4(pp, 1.); vec2 muv = m.xy / m.w + g * .35 * vec2(1., .6);
        vec4 ref = texture2D(uMirror, muv);
        float trust = uMirrorOn * smoothstep(.93, .985, dot(up, uMirrorP.xyz)) * ref.a;
        sky = mix(sky, ref.rgb, trust);
        col = mix(col, sky, clamp(fr + trust * .16, 0., 1.));
        float nh = max(0., dot(N, normalize(uKey + V))); col += SUN * pow(nh, 900.) * .55 * sh;
        col += vec3(.02, .10, .085) * max(0., g.x + g.y) * 6. * sh; // light through the crests
        // Foam breaking on the coast, then engraved gold ripples further out.
        float lap = sin(depth * 420. + uTime * 1.1 + fbm3(dir * 34., 3) * 9.) * .5 + .5, foam = smoothstep(.026, .008, depth) * smoothstep(.45, .8, lap * .6 + fbm3(dir * 130. + uTime * .1, 3) * .75);
        col = mix(col, vec3(.86, .93, .88) * (.35 + .8 * sh), foam * .75);
        float ring = depth / .0135, line = smoothstep(.09, .02, abs(fract(ring + (vnoise(dir * 24.) - .5) * .7) - .5)) * step(1.6, ring) * smoothstep(5.5, 2., ring);
        col = mix(col, gold(N, V, .5, sh), line * .34);
        float q = fbm3(dir * 46. + uTime * .1, 4), crust = smoothstep(.42, .62, fbm3(dir * 70. - uTime * .03, 4));
        vec3 melt = mix(vec3(3.2, 1.05, .16) * (.35 + q), gold(normalize(up + (q - .5) * .9), V, q, sh), crust * .8);
        col = mix(col, melt, smoothstep(-.0095, -.0055, c));
        gl_FragColor = vec4(aerial(col, vP), 1.);
      }`,
  }));
  sea.frustumCulled = false;
  sea.name = 'sea'; land.group.name = 'shards';
  group.add(sea, land.group);
  return { group, sea, land };
}

export function fieldTexture(f: Field): THREE.DataTexture {
  const N = FW * FH, px = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { px[4 * i] = f.ids[i]; px[4 * i + 1] = f.dist[i]; px[4 * i + 2] = f.coast[i]; px[4 * i + 3] = 255; }
  const t = new THREE.DataTexture(px, FW, FH);
  t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
