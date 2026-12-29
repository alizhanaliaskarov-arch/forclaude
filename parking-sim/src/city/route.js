// The way through the city: the shortest path along the streets, and points on it to steer by.
import { EDGES, NODES, onEdge } from './plan.js';
import { FLYOVER, HIGHWAY, SLIPS } from './highway.js';
import { LOT, ROAD, STREET } from '../world/layout.js';

const EXIT = [0, LOT.depth / 2 - 5]; // where the access road leaves the car park of the supermarket
const GATE = [0, STREET.z]; // and where it meets the street

/**
 * The nearest point of the street net: {edge, t: metres from its start, x, z, d}.
 * @param up height of the car, if known: it tells the flyover from the highway below it
 * @param all false: only streets, no highways
 */
export function onStreet(x, z, up, all = true) {
  let best = null;
  for (const e of EDGES) {
    if (!all && e.highway) continue;
    const a = NODES[e.a];
    const t = e.highway ? e.road.near(x, z).s : Math.min(e.length, Math.max(0, e.alongX ? x - a.x : z - a.z));
    const { x: px, z: pz } = onEdge(e, t);
    const p = { edge: e, t, x: px, z: pz };
    p.d = Math.hypot(p.x - x, p.z - z);
    if (up !== undefined && p.d < 12 && (e.road === FLYOVER ? FLYOVER.y(e.length - t) - up > 3 : up > 3.5 && e.road === HIGHWAY)) p.d += 30;
    if (!best || p.d < best.d) best = p;
  }
  return best;
}

// ---------------------------------------------------------------- the net as arrows from place to place
/** Points on the middle line of a road between two places. */
function trace(road, s0, s1) {
  const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / (road.length > 600 ? 15 : 8)));
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = road.at(s0 + ((s1 - s0) * i) / n);
    return [p.x, p.z];
  });
}
const FIRST = NODES.length; // after the junctions: where slip roads leave or join the highway
const ARROWS = Array.from({ length: FIRST + SLIPS.length }, () => []); // [{to, length, points}]
/** The places along the highway in the direction of travel: [{v, s}]. */
const CHAINS = [false, true].map((back) => {
  const e = EDGES.find((q) => q.road === HIGHWAY);
  const list = [{ v: e.a, s: 0 }, ...SLIPS.map((r, i) => ({ v: FIRST + i, s: r.meets, back: r.back })).filter((q) => q.back === back), { v: e.b, s: HIGHWAY.length }];
  return list.sort((p, q) => (back ? q.s - p.s : p.s - q.s));
});
for (const e of EDGES) {
  if (e.slip) continue;
  if (e.road === HIGHWAY) {
    for (const chain of CHAINS) for (let i = 1; i < chain.length; i++) ARROWS[chain[i - 1].v].push({ to: chain[i].v, length: Math.abs(chain[i].s - chain[i - 1].s), points: trace(HIGHWAY, chain[i - 1].s, chain[i].s) });
    continue;
  }
  const points = e.highway ? trace(e.road, 0, e.length) : [e.a, e.b].map((n) => [NODES[n].x, NODES[n].z]);
  ARROWS[e.a].push({ to: e.b, length: e.length, points });
  ARROWS[e.b].push({ to: e.a, length: e.length, points: [...points].reverse() });
}
SLIPS.forEach((r, i) => {
  const { a, b } = EDGES.find((e) => e.road === r);
  const n = a ?? b;
  // from the middle of the highway to its lane one moves over little by little
  const points = [...trace(r, r.place(40), r.place(r.length)), [NODES[n].x, NODES[n].z]];
  if (r.off) ARROWS[FIRST + i].push({ to: n, length: r.length + 15, points });
  else ARROWS[n].push({ to: FIRST + i, length: r.length + 15, points: points.reverse() });
});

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
  const a = head ? onStreet(...GATE) : onStreet(from.x, from.z, from.up);
  const b = tail ? onStreet(...GATE) : onStreet(to.x, to.z, undefined, false);
  const { edge } = a;

  // turning round on the spot is no fun: starting against the heading costs extra
  const turn = (sign) => {
    if (head || from.yaw === undefined) return 0;
    const { highway, road, alongX } = edge;
    const along = highway ? Math.cos(from.yaw - road.at(a.t).yaw) : alongX ? Math.sin(from.yaw) : Math.cos(from.yaw);
    return along * sign < -0.3 ? (highway && !road.rural ? 5000 : 70) : 0; // there is a barrier in the middle of the highway
  };
  const dist = ARROWS.map(() => Infinity);
  const back = [];
  const open = new Set();
  const reach = (n, d, p, points) => {
    if (d >= dist[n]) return;
    dist[n] = d;
    back[n] = { from: p, points };
    open.add(n);
  };
  const { road } = edge;
  if (edge.slip) {
    const goal = road.place(road.off ? road.length : 40);
    const n = edge.a ?? edge.b;
    if (road.off) reach(n, Math.abs(goal - a.t), null, [...trace(road, a.t, goal), [NODES[n].x, NODES[n].z]]);
    else reach(FIRST + SLIPS.indexOf(road), Math.abs(goal - a.t), null, trace(road, a.t, goal));
  } else if (road === HIGHWAY) {
    CHAINS.forEach((chain, i) => {
      const next = chain.find((q) => (i ? q.s < a.t : q.s > a.t)) || chain.at(-1);
      reach(next.v, Math.abs(next.s - a.t) + turn(i ? -1 : 1), null, trace(HIGHWAY, a.t, next.s));
    });
  } else {
    const way = (n, t) => (edge.highway ? trace(road, a.t, t) : [[a.x, a.z], [NODES[n].x, NODES[n].z]]);
    reach(edge.a, a.t + turn(-1), null, way(edge.a, 0));
    reach(edge.b, edge.length - a.t + turn(1), null, way(edge.b, edge.length));
  }
  while (open.size) {
    const n = [...open].reduce((p, q) => (dist[q] < dist[p] ? q : p));
    open.delete(n);
    for (const w of ARROWS[n]) reach(w.to, dist[n] + w.length, n, w.points);
  }
  let best = [dist[b.edge.a] + b.t, b.edge.a];
  const other = dist[b.edge.b] + b.edge.length - b.t;
  if (other < best[0]) best = [other, b.edge.b];
  const mid = [];
  const direct = edge === b.edge ? Math.abs(a.t - b.t) + turn(Math.sign(b.t - a.t)) : Infinity;
  if (direct > best[0]) for (let n = best[1]; n != null; n = back[n].from) mid.unshift(...back[n].points);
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
