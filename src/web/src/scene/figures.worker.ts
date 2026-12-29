import { POSTS, SCENES } from './cast';
import { build } from './figures';
import { Sculpt, type Baked } from './sculpt';

/** Sculpts one figure off the main thread. */
export interface Order { n: number; i: number; row: number; fine: boolean }
export interface Delivery extends Order { baked: Baked; ms: number }
const scope = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(m: Delivery, t: Transferable[]): void };
scope.onmessage = ({ data }) => {
  const t0 = performance.now(), kit = new Sculpt(); kit.row = data.row; build(kit, (SCENES[data.n] ?? POSTS[data.n]).cast[data.i], data.fine);
  const baked = kit.bake(); scope.postMessage({ ...data, baked, ms: performance.now() - t0 }, Object.values(baked).map((a) => a.buffer));
};
