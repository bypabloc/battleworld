import { MAT as M } from './materials';

/** Ground of each domain: low layer, high or steep layer, lava in the cracks (0-1), wetness (0-1). */
export const GROUND: Record<number, [number, number, number, number]> = {
  1: [M.grass, M.rock, 0, 0.3], 2: [M.crust, M.rock, 0, 0], 3: [M.crust, M.rock, 0.55, 0], 4: [M.sand, M.rock, 0, 0], 5: [M.paving, M.metal, 0, 0.2], 6: [M.sand, M.rock, 0, 0], 7: [M.paving, M.rock, 0, 0.3], 8: [M.paving, M.grass, 0, 0.1], 9: [M.grass, M.rock, 0, 0.2], 10: [M.grass, M.crystal, 0, 0.3],
  11: [M.grass, M.rock, 0, 0.1], 12: [M.paving, M.plaster, 0, 0.2], 13: [M.sand, M.rock, 0, 0], 14: [M.rock, M.plaster, 0, 0.1], 15: [M.grass, M.rock, 0, 0.2], 16: [M.paving, M.rock, 0, 0.5], 17: [M.grass, M.grass, 0, 0], 18: [M.grass, M.rock, 0, 0.2], 19: [M.grass, M.rock, 0, 0.2], 20: [M.paving, M.rock, 0, 0.2],
  21: [M.paving, M.sand, 0, 0], 22: [M.crust, M.rock, 0, 0], 23: [M.paving, M.rock, 0, 0.6], 24: [M.grass, M.rock, 0, 0.3], 25: [M.crust, M.rock, 0.85, 0], 26: [M.paving, M.rock, 0, 0.2], 27: [M.metal, M.paving, 0, 0.4], 28: [M.sand, M.grass, 0, 0], 29: [M.grass, M.rock, 0, 0.1], 30: [M.crust, M.rock, 0, 0],
  31: [M.sand, M.rock, 0, 0], 32: [M.grass, M.plaster, 0, 0.2], 33: [M.grass, M.grass, 0, 0], 34: [M.paving, M.rock, 0, 0.6], 35: [M.sand, M.grass, 0, 0.2], 36: [M.crystal, M.crystal, 0.12, 0.3], 37: [M.crust, M.rock, 0.8, 0], 38: [M.rock, M.crust, 0, 0.2], 39: [M.metal, M.metal, 0, 0], 40: [M.crust, M.crystal, 0.1, 0], 41: [M.masonry, M.rock, 0, 0],
};
