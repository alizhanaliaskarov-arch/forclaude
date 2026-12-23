// The way through the city: the shortest path along the streets, and points on it to steer by.
import { EDGES, NODES } from './plan.js';
import { LOT, ROAD, STREET } from '../world/layout.js';

const EXIT = [0, LOT.depth / 2 - 5]; // where the access road leaves the car park of the supermarket
const GATE = [0, STREET.z]; // and where it meets the street

/** The nearest point of the street net: {edge, t: metres from its start, x, z, d}. */
export function onStreet(x, z) {
  let best = null;
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    const t = Math.min(e.length, Math.max(0, e.alongX ? x - a.x : z - a.z));
    const p = { edge: e, t, x: a.x + (e.alongX ? t : 0), z: a.z + (e.alongX ? 0 : t) };
    p.d = Math.hypot(p.x - x, p.z - z);
    if (!best || p.d < best.d) best = p;
  }
  return best;
}

const atSupermarket = (x, z) => Math.abs(x) < LOT.width / 2 + 3 && z > -LOT.depth / 2 - 12 && z < LOT.depth / 2 + 3;
const onAccessRoad = (x, z) => Math.abs(x) < ROAD.half + 3 && z >= LOT.depth / 2 && z < STREET.z - 5;

/**
 * @param from {x, z, yaw?} the car @param to {x, z}
 * @returns {points: [[x, z], ...], length}
 */
export function findRoute(from, to) {
  // out of (or into) the supermarket's car park first
  const lead = (p) => {
    if (atSupermarket(p.x, p.z)) return [[p.x, p.z], EXIT, GATE];
    if (onAccessRoad(p.x, p.z)) return [[0, p.z], GATE];
    return null;
  };
  const [head, tail] = [lead(from), lead(to)];
  if (head && tail) return finish([[from.x, from.z], [to.x, to.z]]);
  const ends = [head ? onStreet(...GATE) : onStreet(from.x, from.z), tail ? onStreet(...GATE) : onStreet(to.x, to.z)];
  const [a, b] = ends;

  // turning round on the spot is no fun: starting against the heading costs extra
  const turn = (sign) => {
    if (head || from.yaw === undefined) return 0;
    const along = a.edge.alongX ? Math.sin(from.yaw) : Math.cos(from.yaw);
    return along * sign < -0.3 ? 70 : 0;
  };
  const dist = NODES.map(() => Infinity);
  const back = [];
  const open = new Set();
  const reach = (n, d, p) => {
    if (d >= dist[n]) return;
    dist[n] = d;
    back[n] = p;
    open.add(n);
  };
  reach(a.edge.a, a.t + turn(-1), null);
  reach(a.edge.b, a.edge.length - a.t + turn(1), null);
  while (open.size) {
    const n = [...open].reduce((p, q) => (dist[q] < dist[p] ? q : p));
    open.delete(n);
    for (const id of Object.values(NODES[n].legs)) {
      const e = EDGES[id];
      reach(e.a === n ? e.b : e.a, dist[n] + e.length, n);
    }
  }
  let best = [dist[b.edge.a] + b.t, b.edge.a];
  const other = dist[b.edge.b] + b.edge.length - b.t;
  if (other < best[0]) best = [other, b.edge.b];
  const mid = [];
  const direct = a.edge === b.edge ? Math.abs(a.t - b.t) + turn(Math.sign(b.t - a.t)) : Infinity;
  if (direct > best[0]) for (let n = best[1]; n != null; n = back[n]) mid.unshift([NODES[n].x, NODES[n].z]);
  return finish([...(head || [[a.x, a.z]]), ...mid, [b.x, b.z], ...(tail ? tail.reverse() : [[to.x, to.z]])]);
}

function finish(list) {
  const points = list.filter((p, i) => !i || Math.hypot(p[0] - list[i - 1][0], p[1] - list[i - 1][1]) > 0.5);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return { points, length };
}

/** The point `d` metres along the route. */
export function along({ points }, d) {
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= l) return { x: p[0] + ((q[0] - p[0]) * d) / l, z: p[1] + ((q[1] - p[1]) * d) / l };
    d -= l;
  }
  const last = points[points.length - 1];
  return { x: last[0], z: last[1] };
}
