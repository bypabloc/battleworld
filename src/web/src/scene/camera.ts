import * as THREE from 'three';
import { FLAT_H, FLAT_W, halfWidth } from '../projection';

const D = Math.PI / 180;
/** alt lifts the focus above the ground, for things in orbit; roll is the bearing that points up on the screen. */
export interface View { lon: number; lat: number; zoom: number; alt?: number; roll?: number }

/** CPU twin of the GLSL place(): position and frame for a lon/lat (degrees) and radius. */
export function place(lon: number, lat: number, r: number, flat: number) {
  const a = lon * D, b = lat * D, cl = Math.cos(b), sl = Math.sin(b), co = Math.cos(a), so = Math.sin(a);
  const u = new THREE.Vector3(cl * so, sl, cl * co), e = new THREE.Vector3(co, 0, -so), n = new THREE.Vector3(-sl * so, cl, -sl * co);
  const p = u.clone().multiplyScalar(r).lerp(new THREE.Vector3((lon / 180) * halfWidth(lat) * FLAT_W, (lat / 90) * FLAT_H, r - 1), flat);
  return { p, e: e.lerp(new THREE.Vector3(1, 0, 0), flat).normalize(), n: n.lerp(new THREE.Vector3(0, 1, 0), flat).normalize(), u: u.lerp(new THREE.Vector3(0, 0, 1), flat).normalize() };
}

const wrap = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Frame of a view on the globe: right, up and out of the screen. */
function frameOf(v: View) {
  const { e, n, u } = place(v.lon, v.lat, 1, 0), c = Math.cos((v.roll ?? 0) * D), s = Math.sin((v.roll ?? 0) * D);
  return { right: e.clone().multiplyScalar(c).addScaledVector(n, -s), up: n.clone().multiplyScalar(c).addScaledVector(e, s), out: u };
}
/** Back from a frame to longitude, latitude and roll; poles included. */
function viewOf(up: THREE.Vector3, out: THREE.Vector3) {
  const lat = Math.asin(THREE.MathUtils.clamp(out.y, -1, 1)) / D, lon = Math.atan2(out.x, out.z) / D, { e, n } = place(lon, lat, 1, 0);
  return { lon, lat, roll: Math.atan2(up.dot(e), up.dot(n)) / D };
}
const quat = (v: View) => { const f = frameOf(v); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right, f.up, f.out)); };

/** Map camera: a point on the surface, a zoom (0 = whole world, 1 = closest) and a tilt that follows it. */
export class MapCamera {
  readonly cam = new THREE.PerspectiveCamera(32, 1, 0.02, 40);
  view: View = { lon: 0, lat: 12, zoom: 0 };
  flat = 0; flatTarget = 0;
  /** Pixels hidden by panels on each side; the subject stays centred in what is left. */
  inset = { left: 0, right: 0, top: 0, bottom: 0 };
  spin = false;
  moved = 0;
  /** Focus point, its up vector and the distance to it, refreshed every frame. */
  focus = new THREE.Vector3(0, 0, 1); up = new THREE.Vector3(0, 0, 1); north = new THREE.Vector3(0, 1, 0); east = new THREE.Vector3(1, 0, 0); dist = 3;
  private cur = { left: 0, right: 0, top: 0, bottom: 0 };
  private vel = { x: 0, y: 0 };
  private fly: { from: View; to: View; t: number; dur: number; hop: number } | null = null;
  private ptr = new Map<number, { x: number; y: number }>();
  private pinch = 0; private twist = 0; /** Degrees the fingers have turned; a plain pinch stays under the limit and never tilts the map. */ private twisted = 0;
  /** The flat map stays centred while all of it is in sight, until someone drags it. */
  private loose = false; private fit = { x: 0, y: 0 };
  private w = 1; private h = 1;

  constructor(el: HTMLElement, private reduced: () => boolean, private onUser: () => void) {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.pinch = this.twisted = 0; if (this.ptr.size === 1) this.moved = 0; this.vel = { x: 0, y: 0 }; this.fly = null; this.user(); });
    el.addEventListener('pointermove', (e) => this.move(e));
    const end = (e: PointerEvent) => { this.ptr.delete(e.pointerId); this.pinch = 0; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.fly = null; this.user(); this.zoomBy(-e.deltaY * (e.deltaMode ? 0.03 : 0.0011)); }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const s = this.h * 0.12, k = e.key, go = (x: number, y: number) => () => this.drag(x * s, y * s);
      const d: Record<string, () => void> = { ...(e.shiftKey && { ArrowLeft: go(1, 0), ArrowRight: go(-1, 0), ArrowUp: go(0, 1), ArrowDown: go(0, -1) }), '+': () => this.zoomBy(0.12), '=': () => this.zoomBy(0.12), '-': () => this.zoomBy(-0.12) };
      if (d[k]) { e.preventDefault(); this.fly = null; this.user(); d[k](); }
    });
  }
  /** True while it travels, glides or is held; the idle spin does not count. */
  get moving() { return !!this.fly || this.ptr.size > 0 || this.flat !== this.flatTarget || (!this.reduced() && Math.abs(this.vel.x) + Math.abs(this.vel.y) > 0.15); }
  private user() { this.spin = false; this.onUser(); }
  /** The same as turn, eased; presses in a row add up. */
  orbit(deg: number) { this.bearing((this.fly?.to.roll ?? this.view.roll ?? 0) - deg); }
  /** Eases to a bearing without giving up the trip under way, if any. */
  bearing(roll: number) { const { loose } = this; this.flyTo({ ...this.view, ...this.fly?.to, roll: wrap(roll) }, 0.8); this.loose = loose; }
  resize(w: number, h: number) { this.w = w; this.h = h; this.cam.aspect = w / h; }
  zoomBy(d: number) { this.view.zoom = Math.min(1.5, Math.max(0, this.view.zoom + d)); }
  /** Turns the map about the middle of the screen, clockwise, in degrees. */
  turn(deg: number) { this.view.roll = wrap((this.view.roll ?? 0) - deg); }

  private move(e: PointerEvent) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, x = p.x, y = p.y; p.x = e.clientX; p.y = e.clientY;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.ptr.size === 1 && (e.shiftKey || e.buttons & 2)) { // grab the rim and turn it
      const cx = (this.w + this.cur.left - this.cur.right) / 2, cy = (this.h + this.cur.top - this.cur.bottom) / 2; if (Math.hypot(x - cx, y - cy) > 12) this.turn(wrap((Math.atan2(p.y - cy, p.x - cx) - Math.atan2(y - cy, x - cx)) / D)); this.vel = { x: 0, y: 0 }; return;
    }
    if (this.ptr.size === 2) {
      const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), w = Math.atan2(b.y - a.y, b.x - a.x) / D;
      if (this.pinch) { this.zoomBy(Math.log(d / this.pinch) * 0.55); const q = wrap(w - this.twist); this.twisted += q; if (Math.abs(this.twisted) > 12) { this.twisted = Math.sign(this.twisted) * 99; this.turn(q); } }
      this.pinch = d; this.twist = w; this.moved = 99;
    }
    this.drag(dx / this.ptr.size, dy / this.ptr.size);
    this.vel = { x: dx, y: dy };
  }
  /** Slides the map by that many pixels, whichever way it is turned. The globe rolls freely, over the poles too. */
  private drag(dx: number, dy: number) {
    const perPx = (2 * this.distance() * Math.tan((this.cam.fov * D) / 2)) / this.h, v = this.view;
    if (this.flatTarget) {
      if (!this.loose) { v.lon *= 1 - this.fit.x; v.lat *= 1 - this.fit.y; this.loose = true; }
      const c = Math.cos((v.roll ?? 0) * D), s = Math.sin((v.roll ?? 0) * D), x = (v.lon / 180) * halfWidth(v.lat) * FLAT_W + (-dx * c + dy * s) * perPx, y = (v.lat / 90) * FLAT_H + (dx * s + dy * c) * perPx;
      v.lat = THREE.MathUtils.clamp((y / FLAT_H) * 90, -84, 84); v.lon = THREE.MathUtils.clamp((x / FLAT_W / halfWidth(v.lat)) * 180, -178, 178); return;
    }
    const L = Math.hypot(dx, dy); if (!L) return;
    const f = frameOf(v), to = f.right.clone().multiplyScalar(-dx / L).addScaledVector(f.up, dy / L), q = new THREE.Quaternion().setFromAxisAngle(f.out.clone().cross(to).normalize(), L * Math.min(0.35 * D, perPx * 0.92));
    Object.assign(v, viewOf(f.up.applyQuaternion(q), f.out.applyQuaternion(q)));
  }
  /** Distance from the camera to the focused surface point. */
  private distance() {
    const v = Math.tan((this.cam.fov * D) / 2);
    const aw = Math.max(0.3, (this.w - this.cur.left - this.cur.right) / this.w), ah = Math.max(0.3, (this.h - this.cur.top - this.cur.bottom) / this.h);
    const a = Math.min(v * ah, v * this.cam.aspect * aw);
    const globe = 1.1 / Math.sin(Math.atan(a)) - 1;
    const map = Math.min(Math.max((FLAT_H * 1.08) / (v * ah), (FLAT_W * 1.04) / (v * this.cam.aspect * aw)), (FLAT_H * 2.4) / (v * ah));
    const far = globe + (map - globe) * this.flat;
    return far * Math.pow(0.42 / far, this.view.zoom);
  }
  flyTo(to: Partial<View>, dur = 1.7) {
    const from = { ...this.view }, goal = { ...from, alt: 0, ...(to.lon !== undefined && { roll: 0 }), ...to }; if (to.lon !== undefined || goal.zoom < 0.05) this.loose = false;
    let dl = goal.lon - from.lon; if (!this.flatTarget) dl = wrap(dl);
    goal.lon = from.lon + dl;
    this.spin = false; this.vel = { x: 0, y: 0 };
    if (this.reduced()) { this.view = { ...goal, lon: wrap(goal.lon) }; this.fly = null; return; }
    from.roll ??= 0; goal.roll = from.roll + wrap((goal.roll ?? 0) - from.roll);
    const far = Math.hypot(dl * Math.cos(goal.lat * D), goal.lat - from.lat);
    this.fly = { from, to: goal, t: 0, dur: dur * (0.6 + Math.min(1, far / 120) * 0.6), hop: Math.min(0.5, far / 160) * Math.min(from.zoom, goal.zoom) };
  }
  update(dt: number) {
    const k = this.reduced() ? 1 : 1 - Math.exp(-dt * 6);
    for (const s of ['left', 'right', 'top', 'bottom'] as const) this.cur[s] += (this.inset[s] - this.cur[s]) * k;
    this.flat += (this.flatTarget - this.flat) * (this.reduced() ? 1 : 1 - Math.exp(-dt * 3.4));
    if (Math.abs(this.flatTarget - this.flat) < 0.0005) this.flat = this.flatTarget;
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt / f.dur); const q = ease(f.t);
      this.view = { lon: wrap(f.from.lon + (f.to.lon - f.from.lon) * q), lat: f.from.lat + (f.to.lat - f.from.lat) * q, zoom: f.from.zoom + (f.to.zoom - f.from.zoom) * q - Math.sin(Math.PI * q) * f.hop, alt: (f.from.alt ?? 0) + ((f.to.alt ?? 0) - (f.from.alt ?? 0)) * q, roll: wrap(f.from.roll! + (f.to.roll! - f.from.roll!) * q) };
      if (!this.flatTarget && (Math.abs(f.from.roll!) > 1 || Math.abs(f.to.roll!) > 1)) { const r = quat(f.from).slerp(quat(f.to), q); Object.assign(this.view, viewOf(new THREE.Vector3(0, 1, 0).applyQuaternion(r), new THREE.Vector3(0, 0, 1).applyQuaternion(r))); }
      if (f.t === 1) this.fly = null;
    } else if (!this.ptr.size) {
      if (Math.abs(this.vel.x) + Math.abs(this.vel.y) > 0.15 && !this.reduced()) { this.drag(this.vel.x, this.vel.y); const m = Math.exp(-dt * 4.5); this.vel.x *= m; this.vel.y *= m; }
      if (this.spin && !this.flatTarget && !this.reduced()) this.view.lon = wrap(this.view.lon + dt * 3.2);
    }
    const z = this.view.zoom, tilt = (58 * D) * THREE.MathUtils.smoothstep(z, 0.25, 0.95);
    // In the flat view, drift to the middle of the map as the whole of it comes into sight.
    const m = this.loose ? 0 : this.flat * (1 - THREE.MathUtils.smoothstep(z, 0, 0.45)), x = this.cam.aspect > 1.2 ? m : 0, y = Math.max(x, m * 0.9); this.fit = { x, y };
    const f = place(this.view.lon * (1 - x), this.view.lat * (1 - y), 1 + 0.02 * z + (this.view.alt ?? 0), this.flat), d = this.distance();
    const c = Math.cos((this.view.roll ?? 0) * D), s = Math.sin((this.view.roll ?? 0) * D), up = f.n.clone().multiplyScalar(c).addScaledVector(f.e, s); f.e.multiplyScalar(c).addScaledVector(f.n, -s); f.n.copy(up);
    this.cam.position.copy(f.p).addScaledVector(f.u, d * Math.cos(tilt)).addScaledVector(f.n, -d * Math.sin(tilt));
    this.focus.copy(f.p); this.up.copy(f.u); this.north.copy(f.n); this.east.copy(f.e); this.dist = d;
    this.cam.up.copy(f.n).addScaledVector(f.u, 0.001);
    this.cam.lookAt(f.p);
    this.cam.setViewOffset(this.w, this.h, (this.cur.right - this.cur.left) / 2, (this.cur.bottom - this.cur.top) / 2, this.w, this.h);
    this.cam.updateMatrixWorld();
  }
  /** Lon/lat under a screen point, or null when it misses the world. */
  pick(x: number, y: number): [number, number] | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam);
    if (this.flat > 0.5) {
      const t = (0.02 - ray.ray.origin.z) / ray.ray.direction.z; if (t < 0) return null;
      const p = ray.ray.at(t, new THREE.Vector3()), lat = (p.y / FLAT_H) * 90; if (Math.abs(lat) > 90) return null;
      const lon = (p.x / FLAT_W / halfWidth(lat)) * 180; return Math.abs(lon) > 180 ? null : [lon, lat];
    }
    const hit = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1.015), new THREE.Vector3());
    return hit && [Math.atan2(hit.x, hit.z) / D, Math.asin(THREE.MathUtils.clamp(hit.y / 1.015, -1, 1)) / D];
  }
}
