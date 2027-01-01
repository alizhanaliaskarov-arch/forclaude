// Boards with arrows on the outside of the bends. Positions only, for the scenery and the physics.
import { STREET } from './track.js';

export const BOARD = { width: 1.9, height: 0.75, up: 0.55, depth: 0.08 };

/** @param clear (x, z) is there room? @returns [{x, z, yaw: where the front looks, right}] */
export function boardsOf(layout, clear = () => true) {
  const out = [];
  for (const { x, z, from, to, right } of layout.turns) {
    // in a row behind the bend, facing those who come: behind the barriers of the street that goes on, or on the pavement
    const ahead = layout.barriers.filter(([bx, bz]) => Math.abs((bx - x) * to[0] + (bz - z) * to[1]) < 2).map(([bx, bz]) => (bx - x) * from[0] + (bz - z) * from[1]).filter((d) => d > 4 && d < 45);
    const depth = ahead.length ? Math.max(...ahead) + 1.2 : STREET + 1.4;
    for (const k of [-5, -2, 1, 4]) {
      const p = { x: x + from[0] * depth + to[0] * k, z: z + from[1] * depth + to[1] * k, yaw: Math.atan2(-from[0], -from[1]), right };
      if (clear(p.x, p.z)) out.push(p);
    }
  }
  return out;
}

export const boardSolids = (boards) => boards.map((b) => ({ type: 'box', x: b.x, z: b.z, w: BOARD.width, d: 0.3, h: BOARD.up + BOARD.height, rot: b.yaw, kind: 'barrier' }));
