import type { Carved } from './carving';
import { lightenCarved, type Level } from './lighten';
import { carveModel } from './landmarks';

/** Carves one landmark off the main thread. */
export interface Commission { name: string; level: number; coarse: number }
export interface Landmark extends Commission { carved: Carved & { levels: Level[] } }
const scope = self as unknown as { onmessage: (e: MessageEvent<Commission>) => void; postMessage(m: Landmark, t: Transferable[]): void };
scope.onmessage = async ({ data }) => {
  const carved = await lightenCarved(carveModel(data.name, data.coarse), data.level ? [0.0005, 0.0012, 0.003, 0.007] : [0.0015, 0.004, 0.009, 0.02]), { levels: _, ...arrays } = carved;
  scope.postMessage({ ...data, carved }, Object.values(arrays).map((a) => a.buffer as ArrayBuffer));
};
