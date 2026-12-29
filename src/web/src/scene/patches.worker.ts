import { compact, lightenPatch, type Level } from './lighten';

/** Lightens one patch of scenery or ground off the main thread. */
export interface Patch { id: number; data: Record<string, { a: Float32Array | Int8Array | Uint8Array; n: number }>; idx: Uint32Array; reach: number }
export interface Lightened { id: number; data: Record<string, Float32Array | Int8Array | Uint8Array>; idx: Uint32Array; levels: Level[]; ms: number }
const scope = self as unknown as { onmessage: (e: MessageEvent<Patch>) => void; postMessage(m: Lightened, t: Transferable[]): void };
scope.onmessage = async ({ data: p }) => {
  const t0 = performance.now(), { idx, levels } = await lightenPatch(p), data = compact(idx, p.data);
  scope.postMessage({ id: p.id, data, idx, levels, ms: performance.now() - t0 }, [idx.buffer, ...Object.values(data).map((a) => a.buffer)] as ArrayBuffer[]);
};
