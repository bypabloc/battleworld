import type { Measure } from './detail';
import { measure } from './detail';
import type { Clearing, SceneryPart } from './monuments';
import { buildScenery } from './monuments';
import { fieldOf, REL } from './planet';

/**
 * Builds the scenery off the main thread: a copy of the terrain comes in, and one zone goes out at a time, measured, then an end mark.
 * @author Pablo Contreras
 * @date 2026/12/30
 */
export interface SceneryRequest { ids: Uint8Array; dist: Uint8Array; coast: Uint8Array; height: Uint8Array; density: number; clear: Clearing[] }
export interface ScenerySent { part: SceneryPart; measured: Measure | null }
export type SceneryMessage = ScenerySent | { end: true };
const scope = self as unknown as { onmessage: (e: MessageEvent<SceneryRequest>) => void; postMessage(m: SceneryMessage, t: Transferable[]): void };
scope.onmessage = ({ data: r }) => {
  const field = fieldOf(r.ids, r.dist, r.coast, r.height);
  for (const part of buildScenery(field, r.density, r.clear)) {
    const measured = part.mesh ? measure(part.mesh.data, true, REL) : null;
    scope.postMessage({ part, measured }, part.mesh ? [part.mesh.idx.buffer, ...Object.values(part.mesh.data).map((a) => a.a.buffer)] as ArrayBuffer[] : []);
  }
  scope.postMessage({ end: true }, []);
};
