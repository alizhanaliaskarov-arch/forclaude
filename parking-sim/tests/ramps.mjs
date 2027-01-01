// The way up through a multi-storey car park, and somebody who drives along points.
import { D, RAMP } from '../src/city/decks.js';
import { STEP } from '../src/physics/PhysicsWorld.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const project = (q, a, b) => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1);
const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Points [a, d] of the car park's frame; the ramps follow from where they lie. */
export function waysOf(spec) {
  const [lane, down] = [RAMP.d1 - 1.8, RAMP.d0 + 1.8];
  const wide = Math.max(0, spec.wheelbase - 2.8);
  const front = 8.4 - wide * 0.7;
  const back = D - front;
  const round = (s, from, to) => { // half a turn at one end, from one lane into the other
    const mid = (from + to) / 2;
    const r = Math.abs(to - from) / 2;
    return Array.from({ length: 13 }, (_, i) => [s * (14.4 - wide * 0.4 + Math.sin((i / 12) * Math.PI) * Math.min(r, 5.4)), mid - Math.sign(to - from) * Math.cos((i / 12) * Math.PI) * r]);
  };
  /** From the street to a floor. */
  const up = (levels, entrance = false) => { // there it goes along the first row
    const way = entrance ? [[-17.2, -6], [-17.2, 2], [-16.4, 5.4], [-14, 7.6], [-11, front], [8, front], ...round(1, front, lane)] : [[17.2, -6], [17.4, 9], [17, 13], [15, 16.6], [12, lane]];
    for (let k = 0; k < levels; k++) {
      if (k) way.push(...round(1, front, lane));
      way.push([9, lane], [-10, lane]);
      if (k < levels - 1) way.push(...round(-1, lane, front), [-8, front], [8, front]);
    }
    return way;
  };
  return { lane, down, front, back, round, up };
}

/**
 * @param points of the car park's frame @param step(input): one step of the physics, returns what the car touches
 * @returns true at the end, or what went wrong
 */
export function follow(car, spec, deck, points, step, { speed = 2.6, near = 0.7, look = 2.6 } = {}) {
  const pts = points.map((p) => deck.at(...p));
  let i = 0;
  for (let t = 0; t < 240; t += STEP) {
    const p = car.pose();
    const q = [p.x, p.z];
    while (i < pts.length - 2 && project(q, pts[i], pts[i + 1]) >= 1) i++;
    const s = project(q, pts[i], pts[i + 1]);
    let left = look;
    let j = i;
    let at = lerp(pts[i], pts[i + 1], Math.max(0, s));
    while (left > 0 && j < pts.length - 1) {
      const l = Math.hypot(pts[j + 1][0] - at[0], pts[j + 1][1] - at[1]);
      if (l >= left) [at, left] = [lerp(at, pts[j + 1], left / l), 0];
      else [at, left] = [pts[++j], left - l];
    }
    if (left > 0) {
      const [u, v] = [pts.at(-2), pts.at(-1)];
      at = lerp(u, v, 1 + left / Math.hypot(v[0] - u[0], v[1] - u[1]));
    }
    const [dx, dz] = [at[0] - p.x, at[1] - p.z];
    const e = wrap(Math.atan2(dx, dz) - p.yaw);
    const steer = Math.max(-1, Math.min(1, Math.atan(((2 * Math.sin(e)) / Math.max(1.5, Math.hypot(dx, dz))) * spec.wheelbase * 1.15) / spec.steer.max));
    const end = Math.hypot(pts.at(-1)[0] - p.x, pts.at(-1)[1] - p.z);
    const goal = Math.min(speed, 0.5 + end * 0.6);
    if (i >= pts.length - 2 && (end < near || s >= 0.98)) return true;
    const hit = step({ throttle: Math.max(0, Math.min(1, (goal - p.speed) * 0.9 + 0.12)), brake: p.speed > goal + 0.5 ? Math.min(0.5, (p.speed - goal) * 0.4) : 0, steer, handbrake: false });
    if (hit) return hit;
  }
  return 'too slow';
}
