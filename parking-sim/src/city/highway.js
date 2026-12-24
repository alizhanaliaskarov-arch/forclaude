// The highway between the two cities: its middle line and what is where across it. Plain numbers.
// q = metres to the right of the middle for somebody driving from the first city to the second.
export const HIGHWAY = {
  name: 'Приморское шоссе',
  from: [300, 161], // the junctions at both ends
  to: [1400, 10],
  half: 8.2, // kerb at the junctions, from the middle
  edge: 9.4, // of the asphalt
  rail: 9, // guard rail
  lanes: [2.6, 6], // middle of the fast and of the slow lane
};
const LEAD = 60; // straight at both ends
const STEP = 2;

const POINTS = (() => {
  const [[x0, z0], [x1, z1]] = [HIGHWAY.from, HIGHWAY.to];
  const line = (x) => {
    const t = Math.min(1, Math.max(0, (x - x0 - LEAD) / (x1 - x0 - 2 * LEAD)));
    return z0 + (z1 - z0) * t ** 3 * (10 - 15 * t + 6 * t * t) - 90 * Math.sin(Math.PI * t) ** 4;
  };
  const fine = [];
  for (let x = x0; x <= x1 + 1e-6; x += 0.25) fine.push([x, line(x)]);
  const at = [0];
  for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = at.at(-1);
  const n = Math.round(total / STEP);
  const out = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const s = (k * total) / n;
    while (i < fine.length - 2 && at[i + 1] < s) i++;
    const t = (s - at[i]) / (at[i + 1] - at[i]);
    out.push({ s, x: fine[i][0] + (fine[i + 1][0] - fine[i][0]) * t, z: fine[i][1] + (fine[i + 1][1] - fine[i][1]) * t });
  }
  out.forEach((p, i) => {
    const [a, b] = [out[Math.max(0, i - 1)], out[Math.min(n, i + 1)]];
    p.yaw = i && i < n ? Math.atan2(b.x - a.x, b.z - a.z) : Math.PI / 2;
  });
  return out;
})();
HIGHWAY.length = POINTS.at(-1).s;
const GAP = POINTS[1].s;

/** Point `s` metres from the first city, `q` metres to the right: {x, z, yaw}. */
export function onHighway(s, q = 0) {
  const k = Math.min(POINTS.length - 1.000001, Math.max(0, s / GAP));
  const [a, b] = [POINTS[Math.floor(k)], POINTS[Math.floor(k) + 1]];
  const t = k - Math.floor(k);
  const yaw = a.yaw + (b.yaw - a.yaw) * t;
  return { x: a.x + (b.x - a.x) * t - Math.cos(yaw) * q, z: a.z + (b.z - a.z) * t + Math.sin(yaw) * q, yaw };
}

/** Nearest point of the middle line: {s, q, d, x, z}. */
export function toHighway(x, z) {
  // it always runs from west to east, so the place is close to where x says
  const guess = Math.round(((x - HIGHWAY.from[0]) / (HIGHWAY.to[0] - HIGHWAY.from[0])) * (POINTS.length - 1));
  let best = Infinity;
  let i = 0;
  const reach = 40 + Math.ceil(Math.min(400, Math.abs(z - 80)) / GAP);
  for (let k = Math.max(0, guess - reach); k < Math.min(POINTS.length, guess + reach); k++) {
    const d = (POINTS[k].x - x) ** 2 + (POINTS[k].z - z) ** 2;
    if (d < best) [best, i] = [d, k];
  }
  if (best === Infinity) i = guess < 0 ? 0 : POINTS.length - 1;
  const p = POINTS[i];
  const along = Math.max(-GAP / 2, Math.min(GAP / 2, (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw)));
  const s = Math.min(HIGHWAY.length, Math.max(0, p.s + along));
  const m = onHighway(s);
  return { s, q: -(x - m.x) * Math.cos(m.yaw) + (z - m.z) * Math.sin(m.yaw), d: Math.hypot(x - m.x, z - m.z), x: m.x, z: m.z };
}

/** Is it on the highway or at most `margin` metres beside it? */
export const nearHighway = (x, z, margin = 0) => x > HIGHWAY.from[0] - margin && x < HIGHWAY.to[0] + margin && z < 260 + margin && z > -160 - margin && toHighway(x, z).d < HIGHWAY.edge + margin;
/** Between the cities, away from their streets? */
export const outOfTown = (x, z) => x > 340 && x < 1360 && nearHighway(x, z, 60);
