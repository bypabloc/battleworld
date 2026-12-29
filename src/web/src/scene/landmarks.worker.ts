import type { Carved } from './carving';
import { carveModel } from './landmarks';

/** Carves one landmark off the main thread. */
export interface Commission { name: string; level: number; coarse: number }
export interface Landmark extends Commission { carved: Carved }
const scope = self as unknown as { onmessage: (e: MessageEvent<Commission>) => void; postMessage(m: Landmark, t: Transferable[]): void };
scope.onmessage = ({ data }) => { const carved = carveModel(data.name, data.coarse); scope.postMessage({ ...data, carved }, Object.values(carved).map((a) => a.buffer as ArrayBuffer)); };
