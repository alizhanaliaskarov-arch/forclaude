// Boards with arrows on the outside of the bends. Positions only, for the scenery and the physics.
import { BOX, HALF, LAMPS, TREES } from '../city/plan.js';

export const BOARD = { width: 1.9, height: 0.75, up: 0.55, depth: 0.08 };

/** @returns [{x, z, yaw: where the front looks, right}] */
export function boardsOf(layout) {
  const out = [];
  for (const { x, z, from, to, right } of layout.turns) {
    // in a row behind the bend, facing those who come
    const ahead = [x + from[0] * (BOX + 1.7), z + from[1] * (BOX + 1.7)];
    const blind = !layout.barriers.some(([bx, bz]) => Math.hypot(bx - ahead[0], bz - ahead[1]) < 3);
    const depth = blind ? HALF + 1.4 : BOX + 1.7; // on the pavement of the ring road, or behind the barriers
    for (const k of blind ? [-7, -3.5, 0, 3.5] : [-3, 0, 3]) {
      const p = { x: x + from[0] * depth + to[0] * k, z: z + from[1] * depth + to[1] * k, yaw: Math.atan2(-from[0], -from[1]), right };
      // the kerb is round there: further to the outside the boards follow it
      if (blind && k < -3) [p.x, p.z] = [p.x - from[0] * 1.2, p.z - from[1] * 1.2];
      const taken = [...LAMPS, ...TREES].some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.5);
      if (!taken) out.push(p);
    }
  }
  return out;
}

export const boardSolids = (boards) => boards.map((b) => ({ type: 'box', x: b.x, z: b.z, w: BOARD.width, d: 0.3, h: BOARD.up + BOARD.height, rot: b.yaw, kind: 'barrier' }));
