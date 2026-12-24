// Lanes of the streets and the ways through the junctions, as paths a car can follow.
import { BOX, DIR, EDGES, LANE, NODES, STOP_LINE } from './plan.js';
import { HIGHWAY, onHighway } from './highway.js';

const LEGS = ['n', 'e', 's', 'w']; // clockwise on the map
const LIMIT = 11.8; // m/s on a street
const FAST = [26.5, 22]; // on the highway: left and right lane
const TURN_SPEED = { straight: LIMIT, right: 5, left: 6.6 };

/** right-hand side of a direction on the map (x east, z south) */
const right = ([x, z]) => [-z, x];

function line(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [dx, dz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const yaw = Math.atan2(dx, dz);
  return { length, at: (s) => ({ x: a[0] + dx * s, z: a[1] + dz * s, yaw }) };
}

/** Quarter of a circle from `a` in direction `d`; side +1 turns right, -1 left. */
function quarter(a, d, r, side) {
  const n = right(d);
  const c = [a[0] + n[0] * r * side, a[1] + n[1] * r * side];
  const yaw = Math.atan2(d[0], d[1]);
  return {
    curve: -side / r, // + = to the left
    length: (Math.PI / 2) * r,
    at: (s) => {
      const t = s / r;
      return {
        x: c[0] - n[0] * r * side * Math.cos(t) + d[0] * r * Math.sin(t),
        z: c[1] - n[1] * r * side * Math.cos(t) + d[1] * r * Math.sin(t),
        yaw: yaw - side * t,
      };
    },
  };
}

/** A path through many points: at(s) goes smoothly from one to the next. @param points [{x, z, yaw}] about evenly spaced */
function trail(points) {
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
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + turn * t };
    },
  };
}

/** A gentle curve from `a` in direction `d` to `b` in direction `e`. */
function bend(a, d, b, e) {
  const reach = Math.hypot(b[0] - a[0], b[1] - a[1]) * (d[0] * e[0] + d[1] * e[1] > 0.9 ? 0.4 : 0.39);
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

export function buildNetwork() {
  const lanes = [];
  const byLeg = {}; // `${node}${leg}` -> {in: [], out: []}: lanes towards and away from the junction, the left one first
  const join = (from, legFrom, to, legTo, lane) => {
    lanes.push(lane);
    (byLeg[to.id + legTo] ||= { in: [], out: [] }).in.push(lane);
    (byLeg[from.id + legFrom] ||= { in: [], out: [] }).out.push(lane);
  };
  const add = (from, to, legFrom, legTo) => {
    const d = DIR[legFrom]; // travelling away from `from`
    const n = right(d);
    const p = (node, k) => [node.x + d[0] * k + n[0] * LANE, node.z + d[1] * k + n[1] * LANE];
    const lane = { ...line(p(from, BOX), p(to, -BOX)), kind: 'lane', id: lanes.length, speed: LIMIT, off: LANE, from: from.id, node: to.id, leg: legTo, next: [] };
    lane.stop = lane.length - (to.lights ? STOP_LINE - BOX : 1.4); // where the front bumper waits
    join(from, legFrom, to, legTo, lane);
  };
  const highway = (a, b) => {
    const n = 280;
    const span = HIGHWAY.length - 2 * BOX;
    for (const back of [false, true]) {
      const pair = HIGHWAY.lanes.map((off, k) => {
        const points = Array.from({ length: n + 1 }, (_, i) => {
          const s = BOX + (span * i) / n;
          const p = onHighway(back ? HIGHWAY.length - s : s, back ? -off : off);
          return back ? { ...p, yaw: p.yaw - Math.PI } : p;
        });
        const [from, to, leg, legTo] = back ? [b, a, 'w', 'e'] : [a, b, 'e', 'w'];
        const lane = { ...trail(points), kind: 'lane', id: lanes.length, speed: FAST[k], off, highway: true, from: from.id, node: to.id, leg: legTo, next: [] };
        lane.stop = lane.length - (STOP_LINE - BOX);
        join(from, leg, to, legTo, lane);
        return lane;
      });
      [pair[0].beside, pair[1].beside] = [pair[1], pair[0]]; // one can change over
    }
  };
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    const [la, lb] = e.alongX ? ['e', 'w'] : ['s', 'n'];
    if (e.highway) {
      highway(a, b);
      continue;
    }
    add(a, b, la, lb);
    add(b, a, lb, la);
  }

  const ways = []; // through the junctions
  for (const node of NODES) {
    const own = [];
    for (const [i, leg] of LEGS.entries()) {
      const lanesIn = byLeg[node.id + leg]?.in;
      if (!lanesIn) continue;
      const d = DIR[LEGS[(i + 2) % 4]]; // the way it travels
      for (const [turn, k] of [['right', 3], ['straight', 2], ['left', 1]]) {
        const out = LEGS[(i + k) % 4];
        const lanesOut = byLeg[node.id + out]?.out;
        if (!lanesOut) continue;
        // the left one of two lanes is for turning left, everything else happens on the right
        const [from, to] = turn === 'left' ? [lanesIn[0], lanesOut[0]] : [lanesIn.at(-1), lanesOut.at(-1)];
        const start = [node.x - d[0] * BOX + right(d)[0] * from.off, node.z - d[1] * BOX + right(d)[1] * from.off];
        const e = DIR[out];
        const end = [node.x + e[0] * BOX + right(e)[0] * to.off, node.z + e[1] * BOX + right(e)[1] * to.off];
        const usual = from.off === LANE && to.off === LANE;
        const path = turn === 'straight' && from.off === to.off ? line(start, end) : usual ? quarter(start, d, turn === 'right' ? BOX - LANE : BOX + LANE, turn === 'right' ? 1 : -1) : { ...bend(start, d, end, e), curve: { straight: 0, right: -1 / (BOX - LANE - 2), left: 1 / (BOX + LANE) }[turn] };
        let rank = turn === 'left' ? 1 : 2; // turning left waits for those who come the other way
        if (node.minor === leg) rank = turn === 'left' ? -1 : 0;
        const way = { ...path, kind: 'way', id: ways.length, node: node.id, leg, turn, rank, speed: TURN_SPEED[turn], from, to, conflicts: [] };
        ways.push(way);
        own.push(way);
        from.next.push(way);
        way.next = [to];
      }
    }
    // where two ways come closer than two cars can pass each other
    const trace = (w) => Array.from({ length: Math.ceil(w.length) + 1 }, (_, i) => ({ s: Math.min(i, w.length), ...w.at(Math.min(i, w.length)) }));
    for (const a of own) {
      for (const b of own) {
        if (a.from === b.from) continue;
        const [pa, pb] = [trace(a), trace(b)];
        const hit = pa.filter((p) => pb.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.5)).map((p) => p.s);
        const hitB = pb.filter((p) => pa.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.5)).map((p) => p.s);
        if (hit.length) a.conflicts.push({ way: b, enter: hit[0], leave: hitB[hitB.length - 1], merge: a.to === b.to });
      }
    }
  }
  return { lanes, ways, byLeg };
}

// ---------------------------------------------------------------- traffic lights
export const GREEN = 13;
const YELLOW = 3;
const ALL_RED = 2;
const HALF_CYCLE = GREEN + YELLOW + ALL_RED;

/** Colour for one leg of a junction at time t: 'green', 'yellow', 'red' or 'ready' (red and yellow). */
export function lightAt(node, leg, t) {
  const phase = (t + node.id * 7.3 + (leg === 'n' || leg === 's' ? 0 : HALF_CYCLE)) % (2 * HALF_CYCLE);
  if (phase < GREEN) return 'green';
  if (phase < GREEN + YELLOW) return 'yellow';
  return phase > 2 * HALF_CYCLE - 1.4 ? 'ready' : 'red';
}
