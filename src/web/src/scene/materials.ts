import * as THREE from 'three';

/**
 * Procedural PBR library: sixteen tileable materials painted by the GPU at start-up into two texture arrays.
 * A = normal.xy (OpenGL, +Y up), roughness, ambient occlusion. B = albedo value, height, metalness, emission mask.
 * Both hold data, not colour, so they stay in NoColorSpace.
 */
export const MAT = { rock: 0, sand: 1, grass: 2, crust: 3, paving: 4, porcelain: 5, planks: 6, masonry: 7, tiles: 8, metal: 9, facade: 10, hide: 11, foliage: 12, cloth: 13, crystal: 14, plaster: 15 } as const;
const LAYERS = 16;

const PAINT = /* glsl */ `
precision highp float;
varying vec2 vUv;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { return vec2(h1(p + 3.7), h1(p + 71.3)); }
// Periodic gradient noise and fBm: the period doubles with each octave, so every layer tiles.
float pn(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[4];
  for (int k = 0; k < 4; k++) { vec2 o = vec2(float(k & 1), float(k >> 1)); float a = h1(mod(i + o, per) + per * .37) * 6.2831853; v[k] = dot(vec2(cos(a), sin(a)), f - o); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y) * 1.5;
}
float fbm(vec2 uv, float per, int oct) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * pn(uv * per + float(i) * 7., per); per *= 2.; a *= .5; } return s; }
float ridge(vec2 uv, float per) { float s = 0., a = .55; for (int i = 0; i < 5; i++) { float n = 1. - abs(pn(uv * per + float(i) * 5., per)) * 1.7; s += a * n * n; per *= 2.; a *= .5; } return s; }
vec4 worley(vec2 uv, float per) { // F1, F2, cell id
  vec2 p = uv * per, i = floor(p), f = fract(p); float a = 9., b = 9.; vec2 id = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), c = mod(i + o, per); float d = length(o + .15 + h2(c) * .7 - f); if (d < a) { b = a; a = d; id = c; } else if (d < b) b = d; }
  return vec4(a, b, id);
}
float box(vec2 f, float e, float s) { vec2 q = min(f, 1. - f); return smoothstep(e, e + s, min(q.x, q.y)); }
struct S { float h, v, r, m, e; };
S surf(vec2 uv) {
  S s = S(0., 1., .8, 0., 0.); float fine = fbm(uv + 1.3, 32., 4);
#if LAYER == 0
  vec2 w = uv + .05 * vec2(fbm(uv, 4., 4), fbm(uv + 5., 4., 4)); float r = ridge(w, 4.); vec4 c = worley(w, 6.); float k = smoothstep(.0, .09, c.y - c.x); s.h = r * .62 + fine * .22 + h1(c.zw) * .16 - (1. - k) * .28; s.v = .62 + .42 * r + fine * .4 - (1. - k) * .3; s.r = .86 - r * .12;
#endif
#if LAYER == 1
  float w = fbm(uv, 3., 4); float q = sin((uv.y * 18. + w * 5.) * 6.2831853); s.h = .30 + .22 * q * (.55 + .5 * pn(uv * 5., 5.)) + fine * .12 + w * .35; s.v = .94 + .1 * q * .5 + fine * .3 + w * .16; s.r = .92;
#endif
#if LAYER == 2
  float a = fbm(uv, 5., 5), b = fbm(uv + .31, 24., 4), t1 = pn(vec2(uv.x * 96. + b * 6., uv.y * 24.), 96.), t2 = pn(vec2(uv.x * 24. + 3., uv.y * 96. + b * 6.), 96.); vec4 c = worley(uv + b * .03, 17.); float blades = mix(t1, t2, smoothstep(-.2, .2, pn(uv * 9., 9.))); s.h = .45 + a * .42 + b * .32 + blades * .14 + (1. - c.x) * .16; s.v = .84 + a * .5 + b * .42 + blades * .22; s.r = .95;
#endif
#if LAYER == 3
  vec2 w = uv + .035 * vec2(fbm(uv, 6., 4), fbm(uv + 3., 6., 4)); vec4 c = worley(w, 7.), d = worley(w + .2, 19.); float k = smoothstep(.02, .17, c.y - c.x), j = smoothstep(.0, .12, d.y - d.x); s.h = k * (.62 + .22 * h1(c.zw)) + j * .12 * k + fine * .2; s.v = .5 + .4 * k + .12 * j + fine * .4 + .12 * h1(c.zw); s.r = .88; s.e = pow(1. - smoothstep(.0, .12, c.y - c.x), 2.);
#endif
#if LAYER == 4
  vec2 b = uv * 4., bi = floor(b), bf = fract(b); float road = box(bf, .055, .02); vec2 g = uv * vec2(16., 16.); g.x += .5 * mod(floor(g.y), 2.); vec2 gi = mod(floor(g), 16.); float t = box(fract(g), .03, .06); s.h = road * (.45 + .25 * t + .1 * h1(gi)) + fine * .12; s.v = mix(.55, .82 + .2 * h1(gi) + .14 * h1(bi), road) * (.75 + .25 * t) + fine * .3; s.r = mix(.62, .8, road); s.e = (1. - road) * step(.82, h1(floor(uv * 32.) + 4.)) * .5;
#endif
#if LAYER == 5
  vec2 w = uv + .02 * vec2(fbm(uv, 5., 3), fbm(uv + 9., 5., 3)); vec4 c = worley(w, 5.), d = worley(w + .4, 13.); float k = max(1. - smoothstep(.0, .022, c.y - c.x), .55 * (1. - smoothstep(.0, .03, d.y - d.x)) * step(.45, h1(c.zw))); s.h = .6 + fbm(uv, 3., 3) * .16 - k * .12; s.v = 1. - k * .34 + fbm(uv, 4., 3) * .1; s.r = .24 + k * .5 + fbm(uv + 2., 6., 4) * .12;
#endif
#if LAYER == 6
  float n = uv.x * 8., i = floor(n), f = fract(n), y = uv.y + h1(vec2(i, 2.)); float gap = smoothstep(.0, .06, min(f, 1. - f)) * smoothstep(.0, .012, abs(fract(y * 2.) - .5)); vec2 g = vec2(uv.x * 40. + i * 3., uv.y * 4.); float vein = pn(vec2(g.x + 2. * pn(vec2(uv.x * 8., uv.y * 4.), 8.), g.y), 40.); s.h = gap * (.6 + .12 * h1(vec2(i, 9.))) + vein * .16; s.v = (.62 + .3 * h1(vec2(i, floor(y * 2.)))) * (.45 + .55 * gap) + vein * .3; s.r = .74 + vein * .2;
#endif
#if LAYER == 7
  vec2 g = uv * vec2(6., 12.); g.x += .5 * mod(floor(g.y), 2.); g += .05 * vec2(fbm(uv, 8., 3), fbm(uv + 4., 8., 3)); vec2 i = mod(floor(g), vec2(6., 12.)); float t = box(fract(g), .03, .09); s.h = t * (.55 + .22 * h1(i)) + fine * .28 * t; s.v = mix(.70, .80 + .28 * h1(i + 2.), t) + fine * .42; s.r = .86;
#endif
#if LAYER == 8
  vec2 g = uv * vec2(10., 10.); g.x += .5 * mod(floor(g.y), 2.); vec2 i = mod(floor(g), 10.), f = fract(g); float d = length((f - vec2(.5, .62)) * vec2(1., .82)); float t = smoothstep(.56, .47, d) ; s.h = t * (.35 + .5 * (1. - f.y)) + fine * .08; s.v = (.6 + .4 * t) * (.74 + .4 * h1(i)) * (.7 + .4 * (1. - f.y)) + fine * .25; s.r = .6 + .2 * h1(i);
#endif
#if LAYER == 9
  vec2 g = uv * 4., i = floor(g), f = fract(g); if (h1(i) > .55) { f.y = fract(f.y * 2.); } float t = box(f, .02, .025); vec2 rv = abs(f - .5) - .41; float rivet = smoothstep(.028, .012, length(rv)); float scr = pn(uv * vec2(64., 4.), 64.) ; s.h = t * .6 + rivet * .28; s.v = (.7 + .28 * h1(i + 8.)) * (.55 + .45 * t) + scr * .08 + fine * .16; s.r = clamp(.36 + scr * .16 + fbm(uv, 6., 4) * .5 + (1. - t) * .3, .14, .9); s.m = .9 * t;
#endif
#if LAYER == 10
  vec2 g = uv * vec2(8., 8.), i = floor(g), f = fract(g); float win = smoothstep(.17, .21, min(f.x, 1. - f.x)) * smoothstep(.2, .24, min(f.y, 1. - f.y)), bar = win * smoothstep(.02, .04, abs(f.x - .5)); s.h = mix(.72 + fine * .1, .28, win) - smoothstep(.05, .0, f.y) * .15; s.v = mix(.88 + fine * .45 + fbm(uv, 3., 3) * .3, .20 + .12 * h1(i), bar); s.r = mix(.84, .12, bar); s.m = .0; s.e = bar * step(.72, h1(i + 5.)) * (.5 + .5 * h1(i + 1.));
#endif
#if LAYER == 11
  vec4 c = worley(uv, 16.); float k = smoothstep(.0, .3, c.y - c.x); s.h = k * .55 * (1. - c.x * .6) + fbm(uv, 4., 4) * .4; s.v = .7 + .28 * k + fbm(uv + 2., 4., 4) * .55; s.r = .58 + .2 * (1. - k);
#endif
#if LAYER == 12
  vec4 c = worley(uv, 11.), d = worley(uv + .3, 23.); s.h = .6 * (1. - c.x) + .4 * (1. - d.x); s.v = .42 + .55 * (1. - c.x) * (.7 + .4 * h1(c.zw)) + .28 * (1. - d.x); s.r = .82;
#endif
#if LAYER == 13
  vec2 g = uv * 40. * 3.14159265; float a = abs(sin(g.x)), b = abs(sin(g.y)); float folds = fbm(uv * vec2(1., 1.), 3., 3); s.h = .35 * mix(a, b, step(.5, fract(uv.x * 20. + .5 * floor(uv.y * 40.)))) + folds * .7; s.v = .84 + .12 * a * b + folds * .3; s.r = .88;
#endif
#if LAYER == 14
  vec4 c = worley(uv, 6.); vec2 n = h2(c.zw + 2.) - .5; vec2 q = fract(uv * 6.) - .5; s.h = .5 + dot(n, q) * .9 + h1(c.zw) * .3 - (1. - smoothstep(.0, .05, c.y - c.x)) * .1; s.v = .72 + .5 * h1(c.zw + 6.); s.r = .12 + .14 * h1(c.zw); s.e = (1. - smoothstep(.0, .06, c.y - c.x)) * .5;
#endif
#if LAYER == 15
  float a = fbm(uv, 5., 5); s.h = .5 + a * .7 + fine * .1; s.v = .92 + a * .25 + fine * .12; s.r = .66 + a * .25;
#endif
  return s;
}
layout(location = 1) out vec4 oRough;
void main() { S s = surf(vUv); gl_FragColor = vec4(s.v * .5, s.h, s.m, s.e); oRough = vec4(s.r); }`;
// Second pass: heights to normals and small-scale occlusion, then packing.
const PACK = /* glsl */ `
precision highp float; uniform sampler2D tSurf, tRough; uniform float uOut, uTexel; varying vec2 vUv;
float H(vec2 o) { return texture2D(tSurf, vUv + o).g; }
void main() {
  if (uOut > .5) { gl_FragColor = clamp(texture2D(tSurf, vUv), 0., 1.); return; }
  float t = uTexel, h = H(vec2(0.)), occ = 0.; vec2 d = vec2(H(vec2(t, 0.)) - H(vec2(-t, 0.)), H(vec2(0., t)) - H(vec2(0., -t))) / (2. * t);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4; occ += max(0., H(vec2(cos(a), sin(a)) * (.004 + .0014 * float(i))) - h); }
  gl_FragColor = vec4(normalize(vec3(-d * .055, 1.)).xy * .5 + .5, clamp(texture2D(tRough, vUv).r, .04, 1.), clamp(1. - occ * .4, .25, 1.));
}`;

/** Paints the library. Programs are compiled in parallel first, which is most of the cost. */
export async function paintMaterials(renderer: THREE.WebGLRenderer, size: number): Promise<{ a: THREE.Texture; b: THREE.Texture }> {
  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', flat = { depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene().add(quad), cam = new THREE.Camera(); quad.frustumCulled = false;
  const wrap = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace };
  const tmp = new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, ...wrap });
  const pack = new THREE.ShaderMaterial({ vertexShader, fragmentShader: PACK, uniforms: { tSurf: { value: tmp.textures[0] }, tRough: { value: tmp.textures[1] }, uOut: { value: 0 }, uTexel: { value: 1 / size } }, ...flat });
  const out = [0, 1].map(() => new THREE.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), ...wrap }));
  const plane = quad.geometry, paints = Array.from({ length: LAYERS }, (_, i) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: PAINT, defines: { LAYER: i }, ...flat }));
  renderer.setRenderTarget(tmp); await renderer.compileAsync(new THREE.Scene().add(...[...paints, pack].map((m) => new THREE.Mesh(plane, m))), cam);
  for (let i = 0; i < LAYERS; i++) {
    // One small program per material: a single branching shader takes Direct3D half a minute to compile.
    quad.material = paints[i]; renderer.setRenderTarget(tmp); renderer.render(scene, cam); quad.material = pack;
    out.forEach((rt, o) => { pack.uniforms.uOut.value = o; rt.texture.generateMipmaps = i === LAYERS - 1; renderer.setRenderTarget(rt, i); renderer.render(scene, cam); });
  }
  renderer.setRenderTarget(null); pack.dispose(); paints.forEach((m) => m.dispose()); tmp.dispose(); quad.geometry.dispose();
  return { a: out[0].texture, b: out[1].texture };
}

/** Sampling helpers shared by terrain and monuments. */
export const MATERIAL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uMatA, uMatB;
struct Surf { vec3 g; float rough, ao, val, hgt, metal, emis; };
/** Triplanar sampling on the unit sphere; g is the normal offset in world axes. */
Surf triplanar(vec3 p, vec3 w, float freq, float layer) {
  vec3 q = p * freq;
  vec4 ax = texture(uMatA, vec3(q.zy, layer)), ay = texture(uMatA, vec3(q.xz, layer)), az = texture(uMatA, vec3(q.xy, layer));
  vec4 b = texture(uMatB, vec3(q.zy, layer)) * w.x + texture(uMatB, vec3(q.xz, layer)) * w.y + texture(uMatB, vec3(q.xy, layer)) * w.z;
  vec2 nx = ax.xy * 2. - 1., ny = ay.xy * 2. - 1., nz = az.xy * 2. - 1.;
  vec2 ra = ax.zw * w.x + ay.zw * w.y + az.zw * w.z;
  return Surf(vec3(0., nx.y, nx.x) * w.x + vec3(ny.x, 0., ny.y) * w.y + vec3(nz.xy, 0.) * w.z, ra.x, ra.y, b.r * 2., b.g, b.b, b.a);
}
Surf blendSurf(Surf a, Surf b, float t) { return Surf(mix(a.g, b.g, t), mix(a.rough, b.rough, t), mix(a.ao, b.ao, t), mix(a.val, b.val, t), mix(a.hgt, b.hgt, t), mix(a.metal, b.metal, t), mix(a.emis, b.emis, t)); }
`;
