// A course through the streets: the fastest line between the kerbs, how quickly each bend can be
// taken, and what to close off. Plain numbers, shared by the rivals, the scenery and the tests.
import { Path } from '../metro/path.js';
import { legPoint } from '../metro/shape.js';

const EDGE = 1.55; // from the line to the kerb: half a car and a little
const COARSE = 8; // metres between the points while the line is being bent
export const FINE = 1.5; // and in the finished line
const LEAD = 30; // or what the route says
const RUNOFF = 25;
/** Half of the asphalt of a street, and the radius in which its middle turns at a junction: round the kerb of the corner. */
export const STREET = 7.4;
const CORNER = 16.4;

/**
 * The middle of the streets that are driven through.
 * @param route {id, points: [[x, z, radius?], ...] from the start to the finish, round: back to the start,
 *   edge: half of the width, runoff: metres behind the finish,
 *   every: metres between the gates, closed: more barriers [[x, z, yaw], ...]}
 */
export function pathOf(route) {
  if (!route.path) {
    const pts = route.points.map((p) => [...p]);
    if (!route.round) {
      // room for the grid in front of the line, and to slow down behind the other one
      const [a, b] = [unit(pts[0], pts[1]), unit(pts.at(-2), pts.at(-1))];
      const after = route.runoff || RUNOFF;
      const lead = route.lead || LEAD;
      pts[0] = [pts[0][0] - a[0] * lead, pts[0][1] - a[1] * lead];
      pts[pts.length - 1] = [pts.at(-1)[0] + b[0] * after, pts.at(-1)[1] + b[1] * after];
    }
    route.path = new Path(pts, { closed: !!route.round, radius: route.radius ?? CORNER, share: true });
    route.from = route.round ? 0 : route.lead || LEAD; // where the start and the finish are on it
    route.to = route.path.length - (route.round ? 0 : route.runoff || RUNOFF);
  }
  return route.path;
}
export const edgeOf = (route) => route.edge || STREET;
const unit = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};

/** Metres from a point on the road to the nearest kerb, negative beyond it. */
export const toKerb = (x, z, route) => edgeOf(route) - pathOf(route).near(x, z).d;

/** Points along the middle from the start to the finish, for a picture. */
export function chainOf(route, step = 12) {
  const path = pathOf(route);
  const n = Math.max(1, Math.round((route.to - route.from) / step));
  return Array.from({ length: n + 1 }, (_, i) => path.at(Math.min(route.from + ((route.to - route.from) * i) / n, path.closed ? Infinity : path.length))).map(({ x, z }) => [x, z]);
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
function relax(path, wide) {
  const { closed } = path;
  let q = null;
  // first roughly, then finer
  for (const [step, rounds] of [[COARSE * 2, 400], [COARSE, 700], [COARSE / 2, 260]]) {
    const n = Math.round(path.length / step);
    const m = closed ? n : n + 1;
    const mid = Array.from({ length: m }, (_, i) => path.at((i * path.length) / n));
    const [nx, nz] = [mid.map((p) => -Math.cos(p.yaw)), mid.map((p) => Math.sin(p.yaw))]; // to the right
    const was = q;
    q = new Float64Array(m);
    if (was) for (let i = 0; i < m; i++) {
      const t = (i / n) * (closed ? was.length : was.length - 1);
      const k = Math.floor(t);
      q[i] = was[k % was.length] + (was[Math.min(k + 1, closed ? k + 1 : was.length - 1) % was.length] - was[k % was.length]) * (t - k);
    }
    const [x, z] = [mid.map((p, i) => p.x + nx[i] * q[i]), mid.map((p, i) => p.z + nz[i] * q[i])];
    const at = (i) => (closed ? (i + m) % m : Math.max(0, Math.min(m - 1, i)));
    for (let round = 0; round < rounds; round++) {
      for (let k = 0; k < m; k++) {
        const i = round % 2 ? m - 1 - k : k;
        if (!closed && (i < 3 || i > m - 4)) continue;
        const [a, b, c, d] = [at(i - 2), at(i - 1), at(i + 1), at(i + 2)];
        const dx = (4 * (x[b] + x[c]) - x[a] - x[d]) / 6 - x[i] + 0.001 * ((x[b] + x[c]) / 2 - x[i]);
        const dz = (4 * (z[b] + z[c]) - z[a] - z[d]) / 6 - z[i] + 0.001 * ((z[b] + z[c]) / 2 - z[i]);
        q[i] = Math.max(-wide, Math.min(wide, q[i] + 1.3 * (dx * nx[i] + dz * nz[i])));
        x[i] = mid[i].x + nx[i] * q[i];
        z[i] = mid[i].z + nz[i] * q[i];
      }
    }
    if (step === COARSE / 2) return x.map((v, i) => [v, z[i]]);
  }
  return null;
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

/** The line for a route, once it is needed. */
export function lineOf(route) {
  if (!route.line) {
    const path = pathOf(route);
    const wide = edgeOf(route) - EDGE;
    const line = new Line(smooth(relax(path, wide), path.closed), path.closed);
    // it is a little shorter than the middle of the street: the start and the finish are where one passes them
    const near = (s) => {
      const p = path.at(s);
      let best = [Infinity, 0];
      line.points.forEach(([x, z], i) => {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < best[0]) best = [d, i * FINE];
      });
      return best[1];
    };
    line.from = path.closed ? 0 : near(route.from);
    line.to = path.closed ? line.length : near(route.to);
    // how far one can move to either side of the line, for passing
    const q = line.points.map(([x, z]) => path.near(x, z).q);
    line.left = q.map((v) => Math.max(0, Math.min(6.5, wide + v)));
    line.right = q.map((v) => Math.max(0, Math.min(6.5, wide - v)));
    route.line = line;
  }
  return route.line;
}

/** The junctions a route passes. @param graph of the city @returns [{node, s, reach}] */
export function junctionsOf(route, graph) {
  const path = pathOf(route);
  return graph.nodes.flatMap((node) => {
    if (Math.abs(node.y) > 1 || !path.close(node.x, node.z, 9)) return [];
    return [{ node, s: path.near(node.x, node.z).s, reach: Math.max(...node.legs.map((l) => l.cut)) }];
  }).sort((a, b) => a.s - b.s);
}

/** Barriers across every street that is not part of the course, where the rounded kerbs end: [[x, z, rot], ...] */
export function fencesOf(route, graph) {
  const path = pathOf(route);
  return [...(route.closed || []), ...junctionsOf(route, graph).flatMap(({ node }) => node.legs.flatMap((leg) => {
    const d = Math.min(leg.cut + 0.7, (leg.edge.s1 - leg.edge.s0) * 0.49);
    const far = legPoint(leg, Math.min(d + 12, leg.edge.s1 - leg.edge.s0), 0);
    if (path.near(far.x, far.z).d < 3.5) return [];
    const n = Math.ceil((2 * leg.edge.road.edge) / 1.47);
    return Array.from({ length: n }, (_, i) => {
      const p = legPoint(leg, d, (i - (n - 1) / 2) * 1.47);
      return [p.x, p.z, p.yaw];
    });
  }))];
}

/** The sharp corners of the course: {x, z, from, to, right}: unit vectors of the ways in and out. */
export function turnsOf(route) {
  const pts = route.points;
  const out = [];
  for (let i = route.round ? 0 : 1; i < pts.length - (route.round ? 0 : 1); i++) {
    const [a, c, b] = [pts.at(i - 1), pts[i], pts[(i + 1) % pts.length]];
    const [from, to] = [unit(a, c), unit(c, b)];
    if ((c[2] ?? CORNER) > 20 || from[0] * to[0] + from[1] * to[1] > 0.7) continue;
    out.push({ x: c[0], z: c[1], from, to, right: from[0] * to[1] - from[1] * to[0] > 0 });
  }
  return out;
}
