// What the wheels feel between the big shapes of the collision world: speed bumps, the small waves of
// the asphalt, the tufts of a lawn. Plain numbers without rendering, shared by the scenery and the traffic.

export const HUMP = { height: 0.055, length: 1.1, half: 4.6 }; // along the way; half = to each side of the middle line

/** They are only there while driving freely: contests and tasks have the road to themselves. */
export const road = { humps: false };

/**
 * Waves that nobody sees but the springs feel, about -1..1. They are long: short ones pass under the
 * wheels five to ten times a second, and then the car does not float, it trembles.
 */
const swell = (x, z) => (Math.sin(x * 0.31 + z * 0.13) + Math.sin(z * 0.34 - x * 0.11 + 1.3) + Math.sin(x * 0.17 - z * 0.21 + 4)) / 3; // 17 to 23 m
const tufts = (x, z) => (Math.sin(x * 1.1 + z * 0.4) + Math.sin(z * 1.2 - x * 0.35 + 1.3) + Math.sin(x * 0.6 - z * 0.75 + 4)) / 3; // 5 to 6.5 m

/** @param soft beside the road */
export const waves = (x, z, soft) => swell(x, z) * 0.006 + (soft ? tufts(x, z) * 0.026 : 0);
