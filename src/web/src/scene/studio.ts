import * as THREE from 'three';
import type { Delivery, Order } from './figures.worker';
import { indexOf } from './detail';
import type { Level } from './lighten';
import type { Baked } from './sculpt';

/** A few workers that sculpt figures on request. Callers offer work only while `idle` is positive. */
export class Studio {
  private free: Worker[] = []; private broken = false;
  constructor(size: number, private deliver: (d: Delivery) => void) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./figures.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<Delivery>) => { this.free.push(w); this.deliver(e.data); };
      w.onerror = (e) => { this.broken = true; console.error('figure worker', e.message); };
      this.free.push(w);
    }
  }
  get idle() { return this.broken ? 0 : this.free.length; }
  order(o: Order) { this.free.pop()?.postMessage(o); }
}

export function figureGeometry(b: Baked & { levels?: Level[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nor, 4, true)); g.setAttribute('aColor', new THREE.BufferAttribute(b.col, 4, true));
  g.setAttribute('aPar', new THREE.BufferAttribute(b.par, 4, true)); g.setAttribute('aBones', new THREE.BufferAttribute(b.bone, 4)); g.setAttribute('aWeights', new THREE.BufferAttribute(b.wei, 4, true));
  g.setIndex(indexOf(b.idx, b.pos.length / 3)); g.userData.levels = b.levels; return g;
}
