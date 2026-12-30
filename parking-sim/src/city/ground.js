// What the wheels feel between the big shapes of the collision world: speed bumps, the small waves of
// the asphalt, the tufts of a lawn. Plain numbers without rendering, shared by the scenery and the traffic.
import { LANE, NODES, onGrass, streetAt } from './plan.js';

export const HUMP = { height: 0.055, length: 1.1, half: 4.6 }; // along the way; half = to each side of the middle line

/** alongX: the street runs from west to east. They keep clear of crossings, arrows and parking pockets. */
const put = (x, z, alongX = false) => ({ x, z, alongX });
export const HUMPS = [
  put(-150, -50), put(150, -50), // houses in the north
  put(-150, 402), put(150, 402), // near the park and the shopping centre
  put(0, 402),
  put(-265, 430, true), put(265, 430, true),
  put(1530, 54), put(1660, 54), // the city by the sea
  put(1530, 200), put(1660, 107),
  put(1630, 290, true), put(1500, -130, true),
];

/** They are only there while driving freely: contests and tasks have the road to themselves. */
export const road = { humps: false };

/** Height of the speed bump under a point, for a round wheel. */
export function humpAt(x, z) {
  if (!road.humps) return 0;
  for (const h of HUMPS) {
    const [along, across] = h.alongX ? [x - h.x, z - h.z] : [z - h.z, x - h.x];
    if (Math.abs(across) > HUMP.half || Math.abs(along) > HUMP.length / 2 + 0.12) continue;
    return HUMP.height * Math.cos((Math.PI * along) / (HUMP.length + 0.24)) ** 2;
  }
  return 0;
}

/**
 * Waves that nobody sees but the springs feel, about -1..1. They are long: short ones pass under the
 * wheels five to ten times a second, and then the car does not float, it trembles.
 */
const swell = (x, z) => (Math.sin(x * 0.31 + z * 0.13) + Math.sin(z * 0.34 - x * 0.11 + 1.3) + Math.sin(x * 0.17 - z * 0.21 + 4)) / 3; // 17 to 23 m
const tufts = (x, z) => (Math.sin(x * 1.1 + z * 0.4) + Math.sin(z * 1.2 - x * 0.35 + 1.3) + Math.sin(x * 0.6 - z * 0.75 + 4)) / 3; // 5 to 6.5 m

/** @param soft beside the road */
export const waves = (x, z, soft) => swell(x, z) * 0.006 + (soft ? tufts(x, z) * 0.026 : 0);

/** For VehiclePhysics: {lift: the wheel really stands higher, wave: only the springs notice, soft: no road} */
export function groundAt(x, z) {
  const soft = onGrass(x, z);
  return { lift: humpAt(x, z), wave: waves(x, z, soft), soft };
}

/** Where a lane meets speed bumps, in metres from its start. */
export function humpsOn(lane) {
  if (lane.highway) return [];
  const a = lane.at(0);
  const [dx, dz] = [Math.sin(a.yaw), Math.cos(a.yaw)];
  return HUMPS.flatMap((h) => {
    const s = (h.x - a.x) * dx + (h.z - a.z) * dz;
    const off = Math.abs((h.x - a.x) * dz - (h.z - a.z) * dx);
    return h.alongX === Math.abs(dx) > 0.5 && off < LANE + 0.5 && s > 0 && s < lane.length ? [s] : [];
  });
}

/** For the tests: every bump lies on a street, well away from its junctions. */
export const humpClear = (h) => !!streetAt(h.x, h.z) && NODES.every((n) => Math.hypot(n.x - h.x, n.z - h.z) > 24);
