// A course through the streets: the fastest line between the kerbs, how quickly each bend can be
// taken, and what to close off. Plain numbers, shared by the rivals, the scenery and the tests.
import { BOX, DIR, HALF, NODES, SITE, TOWN, blocksOf, halfOf } from '../city/plan.js';

const R = 8; // of the kerb at a junction, see CORNER in plan.js
const EDGE = 1.55; // from the line to the kerb: half a car and a little
const WIDE = HALF - EDGE; // how far the line may leave the middle of the street
const COARSE = 8; // metres between the points while the line is being bent
export const FINE = 1.5; // and in the finished line
const LEAD = 30;
const RUNOFF = 25;
const BLOCKS = [...blocksOf(0), SITE];
const VILLAGE = blocksOf(4);
const blocksAt = (route) => (route?.chain ? VILLAGE : BLOCKS);

/** Signed distance to a rectangle with rounded corners: [metres, outward normal x, z]. */
function rounded(x, z, { x0, z0, x1, z1 }, r) {
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [sx, sz] = [Math.sign(x - cx) || 1, Math.sign(z - cz) || 1];
  const dx = Math.abs(x - cx) - (x1 - x0) / 2 + r;
  const dz = Math.abs(z - cz) - (z1 - z0) / 2 + r;
  if (dx > 0 && dz > 0) {
    const l = Math.hypot(dx, dz) || 1;
    return [l - r, (sx * dx) / l, (sz * dz) / l];
  }
  return dx > dz ? [dx - r, sx, 0] : [dz - r, 0, sz];
}

/** Metres from a point on the road to the nearest kerb, or to the grass in the country; negative beyond it. */
export function toKerb(x, z, route) {
  if (route?.chain) {
    // at a corner the asphalt is wider than the road: there only the kerbs count
    const wide = route.corners.some(([a, b]) => Math.abs(a - x) < BOX && Math.abs(b - z) < BOX);
    return Math.min(wide ? Infinity : HALF - nearest(route.road, x, z).d, ...VILLAGE.map((b) => rounded(x, z, b, R)[0]));
  }
  let d = -rounded(x, z, OUTSIDE, R + HALF * 2)[0];
  for (const b of BLOCKS) d = Math.min(d, rounded(x, z, b, R)[0]);
  return d;
}
const OUTSIDE = { x0: TOWN.x0 - HALF, x1: TOWN.x1 + HALF, z0: TOWN.z0 - HALF, z1: TOWN.z1 + HALF };

/** Nearest point of a chain of straight pieces. */
function nearest(points, x, z) {
  let [least, px, pz] = [Infinity, 0, 0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const qx = a[0] + dx * t;
    const qz = a[1] + dz * t;
    const d = (x - qx) * (x - qx) + (z - qz) * (z - qz);
    if (d < least) [least, px, pz] = [d, qx, qz];
  }
  return { d: Math.sqrt(least), x: px, z: pz };
}

/** Points every `step` metres along a chain; the last one is left out when it is closed. */
function sample(points, step, closed) {
  const ls = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = ls.reduce((a, b) => a + b, 0);
  const n = Math.round(total / step);
  const out = [];
  let [i, before] = [0, 0];
  for (let k = 0; k < (closed ? n : n + 1); k++) {
    const d = (k * total) / n;
    while (i < ls.length - 1 && d > before + ls[i]) before += ls[i++];
    const t = Math.min(1, (d - before) / ls[i]);
    out.push([points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]);
  }
  return out;
}

/** Bends the middle line into the one with the gentlest curves that stays between the kerbs. */
function relax(chain, closed, blocks, coarse = COARSE, edge = EDGE) {
  const pts = sample(chain, coarse, closed);
  const n = pts.length;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  // only points near a corner need the exact shape of the kerb
  const corners = chain.slice(closed ? 0 : 1, closed ? undefined : -1);
  for (let round = 0; round < 1200; round++) {
    for (let k = 0; k < n; k++) {
      const i = round % 2 ? n - 1 - k : k;
      if (!closed && (i < 3 || i > n - 4)) continue;
      const p = pts[i];
      const [a, b, c, d] = [at(i - 2), at(i - 1), at(i + 1), at(i + 2)];
      for (const j of [0, 1]) p[j] += 0.9 * ((4 * (b[j] + c[j]) - a[j] - d[j]) / 6 - p[j]) + 0.001 * ((b[j] + c[j]) / 2 - p[j]);
      const q = nearest(chain, p[0], p[1]);
      if (q.d > WIDE) {
        p[0] = q.x + ((p[0] - q.x) * WIDE) / q.d;
        p[1] = q.z + ((p[1] - q.z) * WIDE) / q.d;
      }
      if (corners.some(([x, z]) => Math.abs(x - p[0]) < 24 && Math.abs(z - p[1]) < 24)) {
        for (const b2 of blocks) {
          const [s, nx, nz] = rounded(p[0], p[1], b2, R);
          if (s >= edge || s < -9) continue;
          p[0] += nx * (edge - s);
          p[1] += nz * (edge - s);
        }
      }
    }
  }
  return pts;
}

/** A smooth curve through the points, every FINE metres. */
function smooth(pts, closed) {
  const n = pts.length;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const dense = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      dense.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  dense.push([...(closed ? pts[0] : pts[n - 1])]);
  return sample(dense, FINE, closed);
}

/** The line that is driven: points with heading and curvature, and helpers to find one's way on it. */
export class Line {
  constructor(points, closed) {
    this.closed = closed;
    this.points = points;
    const n = (this.n = points.length);
    this.step = FINE;
    const at = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
    this.length = (closed ? n : n - 1) * FINE;
    this.yaw = points.map((_, i) => Math.atan2(at(i + 1)[0] - at(i - 1)[0], at(i + 1)[1] - at(i - 1)[1]));
    // over a few metres, so that a single point does not count for much
    this.bend = points.map((_, i) => {
      const [a, b, c] = [at(i - 3), at(i), at(i + 3)];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      return (-2 * cross) / ((Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) * Math.hypot(c[0] - a[0], c[1] - a[1])) || 1);
    });
  }

  index(s) {
    const i = Math.floor(s / FINE);
    return this.closed ? ((i % this.n) + this.n) % this.n : Math.max(0, Math.min(this.n - 1, i));
  }

  at(s) {
    const i = this.index(s);
    const j = this.closed ? (i + 1) % this.n : Math.min(this.n - 1, i + 1);
    const t = this.closed || (s >= 0 && s < this.length) ? s / FINE - Math.floor(s / FINE) : 0;
    const [a, b] = [this.points[i], this.points[j]];
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: this.yaw[i], bend: this.bend[i] };
  }

  /** Where somebody is who was at `s` a moment ago. @param reach metres to look back and ahead */
  locate(x, z, s, reach = 9) {
    let best = [Infinity, s];
    for (let k = s - reach; k <= s + reach; k += FINE) {
      if (!this.closed && (k < 0 || k > this.length)) continue;
      const p = this.points[this.index(k)];
      const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
      if (d < best[0]) best = [d, k];
    }
    const base = Math.floor(best[1] / FINE) * FINE;
    const p = this.at(base);
    const along = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw);
    return { s: base + Math.max(-FINE, Math.min(FINE, along)), side: (x - p.x) * Math.cos(p.yaw) - (z - p.z) * Math.sin(p.yaw) };
  }

  /** The speed for each point: `grip` m/s² sideways, `brake` m/s² before the bends. */
  speeds(grip, brake, top = 70) {
    const v = this.bend.map((k) => Math.min(top, Math.sqrt(grip / Math.max(1e-4, Math.abs(k)))));
    for (let i = this.n * (this.closed ? 2 : 1) - 2; i >= 0; i--) {
      const [a, b] = [i % this.n, (i + 1) % this.n];
      v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * brake * FINE));
    }
    return v;
  }
}

/** A line through given points without looking at the kerbs, for exercises between cones. */
export function lineThrough(pts) {
  // long straights get points in between, otherwise the curve swings back and forth there
  const even = pts.flatMap((p, i) => {
    if (!i) return [p];
    const q = pts[i - 1];
    const n = Math.max(1, Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1]) / 14));
    return Array.from({ length: n }, (_, k) => [q[0] + ((p[0] - q[0]) * (k + 1)) / n, q[1] + ((p[1] - q[1]) * (k + 1)) / n]);
  });
  return new Line(smooth(sample(smooth(even, false), 3, false), false), false);
}

const lines = new Map();
/**
 * @param route {id, start: [x, z], corners: [[x, z], ...], finish: [x, z] or nothing for a round course}
 */
export function lineOf(route) {
  if (!lines.has(route.id)) {
    const closed = !route.finish;
    const chain = chainOf(route);
    if (!closed) {
      // room for the grid in front of the line, and to slow down behind the other one
      const [a, b] = [unit(chain[0], chain[1]), unit(chain.at(-2), chain.at(-1))];
      chain[0] = [chain[0][0] - a[0] * LEAD, chain[0][1] - a[1] * LEAD];
      chain[chain.length - 1] = [chain.at(-1)[0] + b[0] * RUNOFF, chain.at(-1)[1] + b[1] * RUNOFF];
    }
    // the corners of the village follow each other closely: they need more points and more room
    const line = new Line(smooth(relax(chain, closed, blocksAt(route), ...(route.chain ? [COARSE * 0.6, EDGE + 0.8] : [])), closed), closed);
    line.from = closed ? 0 : LEAD; // where the start and the finish are on it
    line.to = line.length - (closed ? 0 : RUNOFF);
    // how far one can move to either side of the line, for passing
    const free = (i, sign) => {
      const [[x, z], yaw] = [line.points[i], line.yaw[i]];
      for (let d = 0.5; d < 7; d += 0.5) {
        const [px, pz] = [x + Math.cos(yaw) * sign * d, z - Math.sin(yaw) * sign * d];
        if (toKerb(px, pz, route) < EDGE - 0.15 || nearest(chain, px, pz).d > WIDE + 0.2) return d - 0.5;
      }
      return 6.5;
    };
    line.left = line.points.map((_, i) => free(i, 1));
    line.right = line.points.map((_, i) => free(i, -1));
    lines.set(route.id, line);
  }
  return lines.get(route.id);
}

/** The middle of the streets that are driven through, as a chain of points. */
export const chainOf = (route) => route.chain?.map((p) => [...p]) || [route.start, ...route.corners, route.finish || route.start];

const unit = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};

/** Which arms of which junctions are not part of the course: [{node, leg}]. */
export function closings(route) {
  const chain = chainOf(route);
  const used = new Set(); // `${node}${leg}`
  const passed = new Set();
  const legOf = (d) => Object.keys(DIR).find((k) => DIR[k][0] === Math.round(d[0]) && DIR[k][1] === Math.round(d[1]));
  for (let i = 1; i < chain.length; i++) {
    const [a, b] = [chain[i - 1], chain[i]];
    const d = unit(a, b);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const n of NODES) {
      const t = (n.x - a[0]) * d[0] + (n.z - a[1]) * d[1];
      const off = Math.abs((n.x - a[0]) * d[1] - (n.z - a[1]) * d[0]);
      if (off > 0.5 || t < -0.5 || t > l + 0.5) continue;
      passed.add(n.id);
      if (t < l - 0.5) used.add(n.id + legOf(d));
      if (t > 0.5) used.add(n.id + legOf([-d[0], -d[1]]));
    }
  }
  const out = [];
  for (const id of passed) for (const leg of Object.keys(NODES[id].legs)) if (!used.has(id + leg)) out.push({ node: NODES[id], leg });
  return out;
}

/** Barriers across an arm of a junction: [[x, z, rot], ...], at the end of the rounded kerbs. */
export function fenceAcross({ node, leg }) {
  const [dx, dz] = DIR[leg];
  const n = halfOf(node, leg) > HALF ? 13 : 7;
  return Array.from({ length: n }, (_, i) => {
    const s = (i - (n - 1) / 2) * 1.47;
    return [node.x + dx * (BOX + 0.6) + dz * s, node.z + dz * (BOX + 0.6) + dx * s, dx ? Math.PI / 2 : 0];
  });
}

/** Corners of the course: {x, z, from, to, right}: unit vectors of the ways in and out. */
export function turnsOf(route) {
  const chain = chainOf(route);
  return route.corners.map((c) => {
    const i = chain.findIndex((p, k) => k && p[0] === c[0] && p[1] === c[1]);
    const [from, to] = [unit(chain[i - 1], c), unit(c, chain[i + 1])];
    return { x: c[0], z: c[1], from, to, right: from[0] * to[1] - from[1] * to[0] > 0 };
  });
}
