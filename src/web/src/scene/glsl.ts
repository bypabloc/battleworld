import { FLAT_H, FLAT_W } from '../projection';

/** Rows of the state texture. */
export const STATE_W = 64;

/** Places a lon/lat/radius point on the globe, the flat map or anywhere between. */
export const PLACE = /* glsl */ `
uniform float uFlat;
uniform sampler2D uState; // row 0: lift, fired, hover, dim; rows 1-3: colour ramp; row 4: ground layers, lava, wetness
const float PI = 3.14159265;
vec4 stateOf(float id, float row) { return texelFetch(uState, ivec2(int(id + .5), int(row)), 0); }
vec3 place(vec2 g, float r, out mat3 F) {
  float cl = cos(g.y), sl = sin(g.y), co = cos(g.x), so = sin(g.x);
  vec3 up = vec3(cl * so, sl, cl * co);
  vec3 e = vec3(co, 0., -so), n = vec3(-sl * so, cl, -sl * co);
  float hw = 1. - .56 * pow(min(1., abs(g.y) / (PI * .5)), 2.2);
  vec3 flatP = vec3(g.x / PI * hw * ${FLAT_W.toFixed(4)}, g.y / (PI * .5) * ${FLAT_H.toFixed(4)}, r - 1.);
  F = mat3(normalize(mix(e, vec3(1,0,0), uFlat)), normalize(mix(n, vec3(0,1,0), uFlat)), normalize(mix(up, vec3(0,0,1), uFlat)));
  return mix(up * r, flatP, uFlat);
}
`;

export const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
/** Fractal noise; each octave is rotated so no axis shows through. */
const mat3 ROT = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float fbm3(vec3 p, int oct) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * vnoise(p); p = ROT * p * 2.03 + 11.7; a *= .5; } return s; }
`;

/** One soft-shadowed sun, a painted environment, microfacet speculars, translucency, rim light and aerial fog. */
export const LIGHT = /* glsl */ `
precision highp sampler2DShadow;
uniform vec3 uKey, uFill, uEye, uSky, uFogC; uniform vec4 uClip; uniform vec2 uFog; // fog: density, start
uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec3 uShadowP; // P: texel, soft radius (uv), normal offset
const vec3 SUN = vec3(2.75, 2.42, 1.92);
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float sunlight(vec3 p, vec3 N) {
  vec3 q = (uShadowM * vec4(p + N * uShadowP.z, 1.)).xyz;
  if (uShadowP.x <= 0. || any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 1.;
  float a = ign(gl_FragCoord.xy) * 6.2831853, s = 0.;
  for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.), t = a + float(i) * 2.3999632; s += textureLod(uShadow, vec3(q.xy + vec2(cos(t), sin(t)) * r * uShadowP.y, q.z - uShadowP.x * .8), 0.); }
  vec2 e = min(q.xy, 1. - q.xy); return mix(1., s / 12., smoothstep(0., .04, min(e.x, e.y)));
}
vec3 env(vec3 r, float rough) {
  float t = dot(r, uSky) * .5 + .5, w = mix(.16, .5, rough);
  vec3 c = mix(vec3(.045, .075, .06), vec3(.98, .92, .78), smoothstep(.72 - w, .72 + w, t));
  c += vec3(.5, .33, .16) * exp(-pow((t - .5) * 7., 2.)) * .5; // warm band at the horizon
  return c + vec3(1.15, 1.02, .84) * smoothstep(mix(.92, .3, rough), mix(.985, 1.3, rough), dot(r, uKey));
}
vec3 pbr(vec3 alb, float metal, float rough, vec3 N, vec3 V, float ao, float sh, float sss, vec3 P) {
  alb = max(alb, vec3(1e-4)); // edge samples extrapolate below zero, and pow() turns that into NaN
  float nl = max(0., dot(N, uKey)), nv = max(.02, dot(N, V)), f = max(0., dot(N, uFill)), s = dot(N, uSky) * .5 + .5;
  vec3 F0 = mix(vec3(.04), alb, metal), H = normalize(uKey + V);
  float a = max(.03, rough * rough), a2 = a * a, nh = max(0., dot(N, H)), d = nh * nh * (a2 - 1.) + 1.;
  float k = (rough + 1.) * (rough + 1.) / 8., vis = .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
  vec3 Fh = F0 + (1. - F0) * pow(1. - max(0., dot(V, H)), 5.);
  vec3 Fe = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.); // Schlick
  vec3 amb = mix(vec3(.10, .13, .115), vec3(.52, .56, .52), s) * ao + f * vec3(.16, .25, .25) * ao;
  vec3 c = alb * (1. - metal) * (SUN * nl * sh + amb);
  c += SUN * min(vec3(1.1), a2 / (3.14159 * d * d) * vis * Fh) * nl * sh;
  c += env(reflect(-V, N), rough) * Fe * ao * mix(.55, 1., sh);
  // Translucency: light entering the far side of thin leaves, cloth, glass and porcelain.
  float back = pow(max(0., dot(V, -normalize(uKey + N * .35))), 3.) * 1.3 + max(0., .45 - dot(N, uKey)) * .3;
  c += pow(alb, vec3(.8)) * SUN * back * sss * mix(.35, 1., sh);
  // Directional rim, stronger towards the sun side.
  c += vec3(1., .86, .62) * pow(1. - nv, 3.5) * (.06 + .4 * max(0., dot(N, normalize(uSky + uKey)))) * ao;
  return c;
}
vec3 gold(vec3 N, vec3 V, float n, float sh) {
  vec3 g = mix(vec3(.78, .40, .07), vec3(1., .68, .24), n);
  float r = .22 + .2 * n, nl = max(0., dot(N, uKey)), nh = max(0., dot(N, normalize(uKey + V)));
  return g * (env(reflect(-V, N), r) * .95 + .10 + .4 * nl * sh + pow(nh, 60.) * 1.1 * sh);
}
/** Light of the nearest lightning, wrapped so that clouds glow through. uFlash: where, and how strong; uFlashR: its reach. */
uniform vec4 uFlash; uniform float uFlashR;
vec3 flash(vec3 alb, vec3 N, vec3 P) { if (uFlash.w <= 0.) return vec3(0.); vec3 d = uFlash.xyz - P; float q = dot(d, d) / (uFlashR * uFlashR); return (alb + .015) * vec3(.42, .68, 1.) * uFlash.w * 3.2 * max(0., dot(N, normalize(d)) * .65 + .35) / (1. + q * 2.) * smoothstep(9., 4., q); }
vec3 aerial(vec3 c, vec3 P) {
  float d = max(0., distance(P, uEye) - uFog.y) * uFog.x, k = 1. - exp(-d * d);
  vec3 v = normalize(P - uEye);
  return mix(c, uFogC * (1. + .9 * pow(max(0., dot(v, uKey)), 4.)), k);
}
`;
