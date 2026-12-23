// Counts the cones that were knocked over or pushed away.
const UPRIGHT = 0.9; // cosine of the angle
const MOVED = 0.25; // metres

/** @param cones [{x, z, body}] where they were put, and their bodies */
export const fallen = (cones) =>
  cones.filter(({ x, z, body }) => {
    const p = body.translation();
    const q = body.rotation();
    return Math.hypot(p.x - x, p.z - z) > MOVED || 1 - 2 * (q.x * q.x + q.z * q.z) < UPRIGHT;
  }).length;
