import { LIGHT, NOISE, PLACE } from './glsl';
import { MAT, MATERIAL } from './materials';
import { REL } from './planet';
import { BONE, CLOTH, CRAG, EYE, FUR, FX, GEM, GLASS, GLOW, HAIR, LEATHER, SKIN, STEEL, STONE, SUIT } from './sculpt';

/**
 * Shading for the cast: three-bone skinning, cloth sway, and one response to light per kind of surface.
 * vL and vB are the position and normal the figure was sculpted with, so detail sticks to the moving body.
 */
const VARY = 'varying vec3 vP, vL; centroid varying vec3 vN, vB, vK; centroid varying vec4 vC; flat varying float vDim, vMat;';

export const figureVertex = (bones: number) => /* glsl */ `
  ${PLACE} attribute vec4 aColor, aPar, aBones, aWeights; uniform sampler2D uBones; uniform mat4 uMoonM; uniform float uTime; ${VARY}
  void main() {
    int y = int(aBones.w + .5); vec4 q = texelFetch(uBones, ivec2(${bones * 3}, y), 0), e = texelFetch(uBones, ivec2(${bones * 3 + 1}, y), 0), s = stateOf(e.x, 0.);
    vec4 A = vec4(0.), B = vec4(0.), C = vec4(0.); vec3 w = aWeights.xyz / max(1e-3, aWeights.x + aWeights.y + aWeights.z);
    for (int i = 0; i < 3; i++) { int b = int(aBones[i] + .5) * 3; A += texelFetch(uBones, ivec2(b, y), 0) * w[i]; B += texelFetch(uBones, ivec2(b + 1, y), 0) * w[i]; C += texelFetch(uBones, ivec2(b + 2, y), 0) * w[i]; }
    float t = uTime * 2.6 + e.z, sway = aPar.z; vec3 r = position;
    r += sway * vec3(sin(t + r.z * 11.), sin(t * 1.3 + r.x * 13. + r.z * 7.) * 1.2, 0.) * (.012 + .012 * e.w);
    vec4 v = vec4(r, 1.); vec3 p = vec3(dot(A, v), dot(B, v), dot(C, v)), n = vec3(dot(A.xyz, normal), dot(B.xyz, normal), dot(C.xyz, normal));
    float open = clamp((s.y - .6) / .4, 0., 1.) * e.y, grow = open * (1. + sin(open * PI) * .3);
    if (e.x > 41.5) { vP = (uMoonM * vec4(q.xyz + p * q.w * grow, 1.)).xyz; vN = normalize(mat3(uMoonM) * n + 1e-6); }
    else { mat3 F; vP = place(q.xy, 1. + (mix(.25 + (q.z - .25) * .22, q.z, s.y) - .25) * ${REL} + s.x, F) + F * (p * q.w * grow); vN = F * normalize(n + 1e-6); }
    vC = vec4(pow(aColor.rgb, vec3(2.2)), aColor.a * (e.z < -.5 ? e.w : 1.)); vDim = s.w; vL = position + vec3(0., 0., aBones.w * .37); vB = normal; vK = vec3(aPar.xy, position.z); vMat = floor(aPar.w * 255. + .5);
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }`;

/** Shadow pass: everything but glass blocks the sun. */
export const FIGURE_DEPTH = /* glsl */ `precision highp float; ${VARY} void main() { if (abs(vMat - ${GLASS}.) < .5) discard; gl_FragColor = vec4(1.); }`;

export const FIGURE_FRAG = /* glsl */ `
  precision highp float; ${NOISE}${LIGHT}${MATERIAL}${VARY}
  void main() {
    if (dot(vec4(vP, 1.), uClip) < 0.) discard;
    int K = int(vMat + .5); vec3 V = normalize(uEye - vP), N = normalize(vN), O = normalize(vB + 1e-5); if (dot(N, V) < 0.) N = -N;
    if (K == ${GLOW} || K == ${FX}) { float f = pow(max(0., dot(N, V)), K == ${FX} ? 1.4 : .5); gl_FragColor = vec4(aerial((vC.rgb + .02) * (.35 + vC.a * vC.a * 3.4) * (.45 + .75 * f) * mix(1., .42, vDim), vP), 1.); return; }
    if (K == ${GLASS}) { // only its rim and the sun's reflection are drawn; the rest lets the face through
      vec3 R = reflect(-V, N); float rim = pow(1. - max(0., dot(N, V)), 2.), shine = smoothstep(.93, .97, dot(R, uKey));
      if (rim < .42 && shine < .3) discard; gl_FragColor = vec4(aerial(mix(vC.rgb * .35, vec3(1.), min(1., shine)) + vC.rgb * rim * .5, vP), 1.); return;
    }
    // The screen-space frame turns slopes measured on the sculpted body into slopes on the posed one.
    vec3 dx = dFdx(vP), dy = dFdy(vP), lx = dFdx(vL), ly = dFdy(vL), ex = cross(dy, N), ey = cross(N, dx);
    float det = dot(dx, ex), size = sqrt((dot(dx, dx) + dot(dy, dy)) / max(1e-14, dot(lx, lx) + dot(ly, ly))); det = abs(det) < 1e-16 ? 1e-16 : det;
    float layer = ${MAT.cloth}., freq = 9., bump = .5, rough = .6, metal = 0., sss = 0., sheen = 0., grain = .35; vec3 alb = vC.rgb;
    if (K == ${SKIN}) { layer = ${MAT.hide}.; freq = 13.; bump = .16; rough = .5; grain = .1; }
    else if (K == ${CRAG}) { layer = ${MAT.rock}.; freq = 5.; bump = .75; rough = .72; grain = .4; }
    else if (K == ${SUIT}) { freq = 20.; bump = .22; rough = .5; sheen = .35; grain = .14; }
    else if (K == ${CLOTH}) { freq = 15.; bump = .4; rough = .86; sss = .3; sheen = .8; grain = .22; }
    else if (K == ${LEATHER}) { layer = ${MAT.hide}.; freq = 10.; bump = .8; rough = .42; grain = .5; }
    else if (K == ${STEEL}) { layer = ${MAT.metal}.; freq = 3.; bump = .07; rough = .3; metal = .62; grain = .08; }
    else if (K == ${HAIR}) { layer = ${MAT.hide}.; freq = 5.; bump = .15; rough = .5; grain = .2; }
    else if (K == ${FUR}) { layer = ${MAT.hide}.; freq = 7.; bump = .9; rough = .75; sheen = .6; grain = .5; }
    else if (K == ${STONE}) { layer = ${MAT.rock}.; freq = 4.; bump = 1.2; rough = .85; grain = .8; }
    else if (K == ${GEM}) { layer = ${MAT.crystal}.; freq = 3.; bump = .7; rough = .14; sss = .8; grain = .3; }
    else if (K == ${EYE}) { bump = 0.; rough = .08; grain = 0.; }
    else if (K == ${BONE}) { layer = ${MAT.porcelain}.; freq = 3.; bump = .2; rough = .4; sss = .25; grain = .2; }
    alb = mix(vec3(dot(alb, vec3(.2126, .7152, .0722))), alb, .74); // pigments, not plastic
    vec3 w = pow(abs(O), vec3(4.)); w /= w.x + w.y + w.z; Surf m = triplanar(vL, w, freq, layer);
    vec3 g = m.g * bump, tilt = (dot(g, lx) * ex + dot(g, ly) * ey) / det * size; tilt *= min(1., .9 / max(1e-4, length(tilt))); vec3 M = normalize(N + tilt * smoothstep(.12, .5, dot(N, V))); M = normalize(M + V * max(0., .2 - dot(M, V))); // bounded: at the outline the frame falls apart
    alb *= mix(1., m.val, grain); rough = clamp(rough + (m.rough - .6) * .35, .06, 1.);
    float cre = vK.x, ao = cre * mix(1., m.ao, .6), sh = sunlight(vP, N), nl = dot(M, uKey);
    if (K == ${CRAG}) { // weathered hide: long folds crossed by fine cracks
      float fold = abs(fbm3(vL * vec3(34., 34., 20.), 3) - .5), pit = fbm3(vL * 95., 2); alb *= mix(.42, 1., smoothstep(.0, .05, fold)) * mix(.72, 1.12, pit); alb = mix(alb * vec3(.55, .4, .5), alb, smoothstep(.15, .85, cre)); rough = mix(.85, .55, pit);
    }
    if (K == ${SKIN}) { float mottle = fbm3(vL * 42., 3); alb *= mix(vec3(.93, .86, .84), vec3(1.05, 1.03, 1.02), mottle); alb = mix(alb * vec3(.72, .42, .36), alb, smoothstep(.1, .8, cre)); rough = mix(.62, .42, smoothstep(.35, .75, mottle)); }
    if (K == ${EYE}) { float c = -O.y, a = atan(O.z, O.x); vec3 iris = vC.rgb * (.7 + .7 * vnoise(vec3(a * 9., c * 30., 1.))); alb = mix(vec3(.72, .68, .64), iris, smoothstep(.845, .87, c)); alb = mix(alb, iris * .2, smoothstep(.03, .0, abs(c - .86))); alb = mix(alb, vec3(.004), smoothstep(.955, .967, c)); alb *= mix(.45, 1., smoothstep(.75, .1, O.z)); ao = 1.; }
    if (K == ${STEEL}) { float wear = fbm3(vL * 26. + 4., 4); rough = clamp(rough + (wear - .45) * .5, .14, .7); alb = mix(alb * .5, alb, smoothstep(.25, .7, cre)); alb = max(alb, vec3(.035)); }
    if (K == ${FUR}) alb *= .7 + .6 * vnoise(vL * vec3(150., 150., 38.));
    if (K == ${HAIR}) alb *= .6 + .7 * vnoise(vL * vec3(120., 120., 9.));
    vec3 col = pbr(alb, metal, rough, M, V, ao, sh, sss, vP);
    col += flash(alb, M, vP) * mix(.5, 1., ao);
    if (K == ${SKIN}) { // light that enters the skin and leaves redder: past the terminator and through thin parts
      vec3 wrap = max(vec3(0.), (vec3(nl) + vec3(.42, .16, .1)) / vec3(1.42, 1.16, 1.1)) - max(0., nl); col += alb * SUN * wrap * mix(.4, 1., sh) * ao * .8;
      col += alb * vec3(1., .28, .16) * SUN * vK.y * pow(max(0., dot(V, -normalize(uKey + N * .3))), 2.) * .9;
    }
    if (K == ${HAIR}) { // two highlights along the strands
      vec3 T = normalize((lx.z * ex + ly.z * ey) / det * size + N * (fbm3(vL * vec3(90., 90., 8.), 2) - .4) * .5 + 1e-5), H = normalize(uKey + V); float a = dot(T, H), b = dot(normalize(T + N * .22), H);
      col += SUN * (pow(sqrt(max(0., 1. - a * a)), 90.) * .16 + pow(sqrt(max(0., 1. - b * b)), 24.) * alb * .9) * smoothstep(-.1, .5, dot(N, uKey)) * sh * ao;
    }
    col = min(col, vec3(mix(3., .9, smoothstep(.35, .12, dot(N, V))))); float edge = 1. - max(0., dot(M, V)); col += (alb * .8 + .02) * sheen * pow(edge, 3.) * (.5 + SUN * max(0., nl * .5 + .5) * sh * .5) * ao;
    col += (vC.rgb + .02) * vC.a * vC.a * 2.3;
    col = min(col, vec3(5.)); gl_FragColor = vec4(aerial(col * mix(1., .42, vDim), vP), 1.);
  }`;
