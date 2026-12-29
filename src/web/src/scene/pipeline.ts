import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { aim, aimSun } from './detail';
import type { Shared } from './planet';

/** 0 = phones that struggle, 1 = phones, 2 = everything on. */
export type Quality = 0 | 1 | 2;
export interface Frame { eye: THREE.Vector3; key: THREE.Vector3; focus: THREE.Vector3; up: THREE.Vector3; dist: number; zoom: number; flat: number; seaInView: boolean }

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const screen = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, toneMapped = false) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, toneMapped, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInvP; varying vec2 vUv;
vec3 at(vec2 uv) { vec4 p = uInvP * vec4(vec3(uv, textureLod(tDepth, uv, 0.).r) * 2. - 1., 1.); return p.xyz / p.w; }
`;
const SEA_LEVEL = 0.972;
/** Shadow map and reflection take turns, and neither is redone sooner than this many milliseconds. Each keeps its own matrix, so nothing slides. */
const KEEP = 28;

/** Frame graph: sun shadow map, mirrored sea pass, HDR scene, ambient occlusion, bloom, ACES. */
export class Pipeline {
  private hdr!: THREE.WebGLRenderTarget; private ao!: THREE.WebGLRenderTarget; private aoB!: THREE.WebGLRenderTarget; private sum!: THREE.WebGLRenderTarget;
  private shadow!: THREE.WebGLRenderTarget; private mirror = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  private bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.5, 1.7);
  private sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6); private glass = new THREE.PerspectiveCamera();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private flatScene = new THREE.Scene().add(this.quad); private flatCam = new THREE.Camera();
  private occlusion = screen(/* glsl */ `precision highp float; ${DEPTH} uniform vec2 uTexel; uniform float uRadius, uScale;
    void main() {
      if (texture2D(tDepth, vUv).r > .99999) { gl_FragColor = vec4(1.); return; }
      vec3 p = at(vUv), l = p - at(vUv - vec2(uTexel.x, 0.)), r = at(vUv + vec2(uTexel.x, 0.)) - p, d = p - at(vUv - vec2(0., uTexel.y)), u = at(vUv + vec2(0., uTexel.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
      float a = 6.2831853 * fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), rad = clamp(uRadius * uScale / -p.z, .004, .16), s = 0.;
      for (int i = 0; i < 14; i++) { float k = (float(i) + .5) / 14., t = a + float(i) * 2.3999632; vec3 v = at(vUv + vec2(cos(t) * uTexel.x / uTexel.y, sin(t)) * k * rad) - p; float q = dot(v, v); s += max(0., dot(v, n) / sqrt(q + 1e-9) - .12) * max(0., 1. - q / (uRadius * uRadius)); }
      gl_FragColor = vec4(clamp(1. - s / 14. * 2.6, .15, 1.));
    }`, { tDepth: { value: null }, uInvP: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.05 }, uScale: { value: 1 } });
  private denoise = screen(/* glsl */ `precision highp float; ${DEPTH} uniform sampler2D tAo; uniform vec2 uTexel;
    void main() { float z = at(vUv).z, s = 0., w = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = vUv + vec2(float(x), float(y)) * uTexel; float k = exp(-abs(at(q).z - z) * 90.); s += textureLod(tAo, q, 0.).r * k; w += k; } gl_FragColor = vec4(s / max(w, 1e-4)); }`, { tDepth: { value: null }, tAo: { value: null }, uInvP: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() } });
  private merge = screen('varying vec2 vUv; uniform sampler2D tColor, tAo; uniform float uAo; void main() { vec4 c = texture2D(tColor, vUv); float l = max(c.r, max(c.g, c.b)), a = mix(1., texture2D(tAo, vUv).r, uAo * (1. - smoothstep(1.2, 2.4, l))); gl_FragColor = vec4(min(c.rgb * a, vec3(24.)), 1.); }', { tColor: { value: null }, tAo: { value: null }, uAo: { value: 1 } });
  private output = screen(/* glsl */ `varying vec2 vUv; uniform sampler2D tColor; void main() {
      vec2 q = vUv - .5; gl_FragColor = vec4(texture2D(tColor, vUv).rgb * (1. - dot(q, q) * .42), 1.); float l = dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722)); gl_FragColor.rgb = max(vec3(0.), mix(vec3(l), gl_FragColor.rgb, 1.22));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }`, { tColor: { value: null } }, true);
  readonly sky: THREE.Mesh;
  private quality: Quality = 2; private sunAt = -1e9; private glassAt = -1e9; private turn = 0;

  constructor(private r: THREE.WebGLRenderer, private shared: Shared) {
    r.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).has('shaders');
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.86;
    this.quad.frustumCulled = false; this.glass.matrixAutoUpdate = this.glass.matrixWorldAutoUpdate = false; this.setQuality(2);
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, uRay: { value: new THREE.Matrix4() } }, vertexShader: VERT, fragmentShader: /* glsl */ `
      precision highp float; varying vec2 vUv; uniform mat4 uRay; uniform vec3 uEye, uKey, uFogC; uniform float uFlat;
      void main() {
        vec4 a = uRay * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(a.xyz / a.w - uEye); vec2 q = (vUv - vec2(.5, .54)) * vec2(1.25, 1.);
        vec3 c = mix(vec3(.050, .098, .078), vec3(.0060, .0150, .0112), smoothstep(.0, .72, length(q)));
        float b = length(cross(uEye, d)), limb = exp(-max(0., b - 1.) * 15.) * (1. - uFlat), sun = .35 + .65 * smoothstep(-.6, .9, dot(normalize(uEye + d * -dot(uEye, d)), uKey));
        gl_FragColor = vec4(mix(c, uFogC * (1. + .9 * pow(max(0., dot(d, uKey)), 4.)), limb * sun * .8), 1.);
      }` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
  }

  setQuality(q: Quality) {
    this.quality = q; this.sunAt = -1e9; this.shadow?.dispose(); const n = q ? 2048 : 1024, depth = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.shadow = new THREE.WebGLRenderTarget(n, n, { depthTexture: depth, generateMipmaps: false });
    this.shared.uShadow.value = depth; this.shared.uMirror.value = this.mirror.texture;
  }
  setSize(w: number, h: number) {
    for (const t of [this.hdr, this.ao, this.aoB, this.sum]) t?.dispose();
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.quality ? 4 : 0, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); this.ao = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false }); this.aoB = this.ao.clone(); this.sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bloom.setSize(w / 2, h / 2); this.occlusion.uniforms.uTexel.value.set(1 / hw, 1 / hh); this.denoise.uniforms.uTexel.value.set(1 / hw, 1 / hh);
  }
  /** Compiles every program in parallel before the first frame. */
  async warm(scene: THREE.Scene, cam: THREE.Camera) {
    const casters: THREE.Mesh[] = []; scene.traverse((m) => { if (m instanceof THREE.Mesh && m.userData.depth) casters.push(m); });
    const jobs = [[this.hdr, scene], [this.shadow, new THREE.Scene().add(...casters.map((m) => new THREE.Mesh(m.geometry, m.userData.depth)))], [this.ao, new THREE.Scene().add(...[this.occlusion, this.denoise, this.merge].map((m) => new THREE.Mesh(this.quad.geometry, m)))], [null, new THREE.Scene().add(new THREE.Mesh(this.quad.geometry, this.output))]] as const;
    await Promise.all(jobs.map(([t, s]) => { this.r.setRenderTarget(t); return this.r.compileAsync(s, cam); })); this.r.setRenderTarget(null);
  }
  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.flatScene, this.flatCam); }

  /** Sun view: an orthographic box around whatever the camera looks at, snapped to whole texels. */
  private castShadows(scene: THREE.Scene, f: Frame, sea: THREE.Object3D, extras: THREE.Object3D[]) {
    const near = THREE.MathUtils.smoothstep(f.zoom, 0, 0.55), wide = f.flat > 0.5 ? 2.5 : 1.42, R = Math.min(wide, 0.3 + f.dist * 0.95), c = f.focus.clone().multiplyScalar(f.flat > 0.5 ? 1 : near);
    const s = this.sun, size = this.shadow.width, step = (2 * R) / size; s.left = s.bottom = -R; s.right = s.top = R; s.near = 0.05; s.far = 7;
    s.position.copy(c).addScaledVector(f.key, 3.4); s.up.set(0, 1, 0); if (Math.abs(f.key.y) > 0.98) s.up.set(1, 0, 0); s.lookAt(c); s.updateMatrixWorld();
    const l = c.clone().applyMatrix4(s.matrixWorldInverse.copy(s.matrixWorld).invert()), gx = new THREE.Vector3().setFromMatrixColumn(s.matrixWorld, 0), gy = new THREE.Vector3().setFromMatrixColumn(s.matrixWorld, 1);
    void l; const o = new THREE.Vector3(c.dot(gx), c.dot(gy), 0); s.position.addScaledVector(gx, Math.round(o.x / step) * step - o.x).addScaledVector(gy, Math.round(o.y / step) * step - o.y); s.updateMatrixWorld(); s.updateProjectionMatrix();
    (this.shared.uShadowM.value as THREE.Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(s.projectionMatrix).multiply(s.matrixWorldInverse);
    (this.shared.uShadowP.value as THREE.Vector3).set(1 / size, Math.max(1.6 / size, (0.0045 + 0.006 * (1 - near)) / (2 * R)), step * 1.6 + 0.0006);
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [], hidden = [sea, this.sky, ...extras].filter((x) => x.visible);
    scene.traverse((m) => { if (m instanceof THREE.Mesh && m.userData.depth) { swapped.push([m, m.material]); m.material = m.userData.depth; } });
    hidden.forEach((x) => (x.visible = false)); this.r.setRenderTarget(this.shadow); this.r.clear(); aimSun(step, 1.5); this.r.render(scene, s);
    hidden.forEach((x) => (x.visible = true)); swapped.forEach(([m, k]) => (m.material = k));
  }
  /** Planar reflection about the water plane tangent to the focus (exact on the flat map). */
  private reflect(scene: THREE.Scene, cam: THREE.PerspectiveCamera, f: Frame, sea: THREE.Object3D, due: boolean) {
    const on = this.quality === 2 && f.seaInView ? Math.max(f.flat > 0.98 ? 1 : 0, THREE.MathUtils.smoothstep(f.zoom, 0.2, 0.5)) * (f.flat > 0.02 && f.flat < 0.98 ? 0 : 1) : 0, u = this.shared;
    u.uMirrorOn.value = on; if (!on || !due) return; this.glassAt = performance.now();
    const n = f.up, w = n.dot(f.focus) > 0 && f.flat < 0.5 ? SEA_LEVEL : SEA_LEVEL - 1, g = this.glass;
    const R = new THREE.Matrix4().set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * w * n.x, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * w * n.y, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 2 * w * n.z, 0, 0, 0, 1);
    g.matrixWorld.multiplyMatrices(R, cam.matrixWorld); g.matrixWorldInverse.copy(g.matrixWorld).invert(); g.projectionMatrix.copy(cam.projectionMatrix); g.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    (u.uMirrorP.value as THREE.Vector4).set(n.x, n.y, n.z, w); (u.uMirrorM.value as THREE.Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const eye = f.eye.clone(); (u.uEye.value as THREE.Vector3).copy(eye).applyMatrix4(R); (u.uClip.value as THREE.Vector4).set(n.x, n.y, n.z, -w - 0.0004);
    sea.visible = this.sky.visible = false; aim(g, this.mirror.height, 1.2); this.r.setRenderTarget(this.mirror); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(scene, g); sea.visible = this.sky.visible = true;
    (u.uEye.value as THREE.Vector3).copy(eye); (u.uClip.value as THREE.Vector4).set(0, 0, 0, 1);
  }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, f: Frame, sea: THREE.Object3D, extras: THREE.Object3D[], calm = false) {
    const r = this.r; r.autoClear = true;
    ((this.sky.material as THREE.ShaderMaterial).uniforms.uRay.value as THREE.Matrix4).multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    const now = performance.now(), due = calm || now - this.sunAt >= KEEP, sun = due && (calm || this.turn !== 1 || this.sunAt < 0); this.turn = sun ? 1 : 0;
    if (sun) { this.sunAt = now; this.castShadows(scene, f, sea, extras); }
    this.reflect(scene, cam, f, sea, calm || (!sun && now - this.glassAt >= KEEP)); // when calm there is time to spare for both
    aim(cam, this.hdr.height, 0.35); r.setRenderTarget(this.hdr); r.render(scene, cam);
    const ao = this.quality > 0; if (ao) {
      for (const m of [this.occlusion, this.denoise]) { m.uniforms.tDepth.value = this.hdr.depthTexture; m.uniforms.uInvP.value.copy(cam.projectionMatrixInverse); }
      this.occlusion.uniforms.uRadius.value = THREE.MathUtils.lerp(0.09, 0.04, f.zoom); this.occlusion.uniforms.uScale.value = cam.projectionMatrix.elements[5] / 2;
      this.blit(this.occlusion, this.ao); this.denoise.uniforms.tAo.value = this.ao.texture; this.blit(this.denoise, this.aoB);
    }
    this.merge.uniforms.tColor.value = this.hdr.texture; this.merge.uniforms.tAo.value = this.aoB.texture; this.merge.uniforms.uAo.value = ao ? 1 : 0; this.blit(this.merge, this.sum);
    this.bloom.render(r, this.hdr, this.sum, 0, false);
    this.output.uniforms.tColor.value = this.sum.texture; this.blit(this.output, null);
  }
}
