import { POSTS, SCENES } from './cast';
import { build } from './figures';
import { lightenBaked, type Level } from './lighten';
import { Sculpt, type Baked } from './sculpt';

/** Sculpts one figure off the main thread. */
export interface Order { n: number; i: number; row: number; fine: boolean }
export interface Delivery extends Order { baked: Baked & { levels: Level[] }; ms: number }
const scope = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(m: Delivery, t: Transferable[]): void };
scope.onmessage = async ({ data }) => {
  const t0 = performance.now(), kit = new Sculpt(); kit.row = data.row; build(kit, (SCENES[data.n] ?? POSTS[data.n]).cast[data.i], data.fine);
  const baked = await lightenBaked(kit.bake(), data.fine ? [0.0008, 0.002, 0.005, 0.012] : [0.0015, 0.004, 0.01, 0.022]), { levels: _, ...arrays } = baked;
  scope.postMessage({ ...data, baked, ms: performance.now() - t0 }, Object.values(arrays).map((a) => a.buffer as ArrayBuffer));
};
