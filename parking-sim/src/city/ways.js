// Paths a car can follow, and the times of the traffic lights.

/** A path through many points: at(s) goes smoothly from one to the next. @param points [{x, z, yaw}] about evenly spaced */
export function trail(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const length = at.at(-1);
  const n = points.length - 1;
  return {
    length,
    at: (s) => {
      let i = Math.min(n - 1, Math.max(0, Math.floor((s / length) * n)));
      while (i > 0 && at[i] > s) i--;
      while (i < n - 1 && at[i + 1] < s) i++;
      const t = Math.min(1, Math.max(0, (s - at[i]) / (at[i + 1] - at[i])));
      const [a, b] = [points[i], points[i + 1]];
      const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + turn * t, y: a.y ? a.y + (b.y - a.y) * t : b.y ? b.y * t : 0 };
    },
  };
}

/** A gentle curve from `a` in direction `d` to `b` in direction `e`. */
export function bend(a, d, b, e, tight = 0.39) {
  const reach = Math.hypot(b[0] - a[0], b[1] - a[1]) * (d[0] * e[0] + d[1] * e[1] > 0.9 ? 0.4 : tight);
  const [p, q] = [[a[0] + d[0] * reach, a[1] + d[1] * reach], [b[0] - e[0] * reach, b[1] - e[1] * reach]];
  const points = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const u = 1 - t;
    const v = [0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * p[k] + 3 * u * t * t * q[k] + t ** 3 * b[k]);
    const w = [0, 1].map((k) => u * u * (p[k] - a[k]) + 2 * u * t * (q[k] - p[k]) + t * t * (b[k] - q[k]));
    return { x: v[0], z: v[1], yaw: Math.atan2(w[0], w[1]) };
  });
  return trail(points);
}

const trace = (w) => w.trace ??= Array.from({ length: Math.ceil(w.length) + 1 }, (_, i) => ({ s: Math.min(i, w.length), ...w.at(Math.min(i, w.length)) }));
/** Notes where two ways come closer than two cars can pass each other. */
export function cross(a, b) {
  const [pa, pb] = [trace(a), trace(b)];
  const hit = pa.filter((p) => pb.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.5)).map((p) => p.s);
  const hitB = pb.filter((p) => pa.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.5)).map((p) => p.s);
  if (hit.length) a.conflicts.push({ way: b, enter: hit[0], leave: hitB[hitB.length - 1], merge: a.to === b.to });
}

// ---------------------------------------------------------------- traffic lights
export const GREEN = 13;
export const YELLOW = 3;
const ALL_RED = 2;
export const HALF_CYCLE = GREEN + YELLOW + ALL_RED;
