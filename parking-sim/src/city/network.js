// Lanes of the streets and the ways through the junctions, as paths a car can follow.
import { BOX, DIR, EDGES, LANE, NODES, STOP_LINE } from './plan.js';

const LEGS = ['n', 'e', 's', 'w']; // clockwise on the map
const LIMIT = 11.8; // m/s on a street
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

export function buildNetwork() {
  const lanes = [];
  const byLeg = {}; // `${node}${leg}` -> {in, out}: lanes towards and away from the junction
  const add = (from, to, legFrom, legTo) => {
    const d = DIR[legFrom]; // travelling away from `from`
    const n = right(d);
    const p = (node, k) => [node.x + d[0] * k + n[0] * LANE, node.z + d[1] * k + n[1] * LANE];
    const lane = { ...line(p(from, BOX), p(to, -BOX)), kind: 'lane', id: lanes.length, speed: LIMIT, from: from.id, node: to.id, leg: legTo, next: [] };
    lane.stop = lane.length - (to.lights ? STOP_LINE - BOX : 1.4); // where the front bumper waits
    lanes.push(lane);
    (byLeg[to.id + legTo] ||= {}).in = lane;
    (byLeg[from.id + legFrom] ||= {}).out = lane;
  };
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    const [la, lb] = e.alongX ? ['e', 'w'] : ['s', 'n'];
    add(a, b, la, lb);
    add(b, a, lb, la);
  }

  const ways = []; // through the junctions
  for (const node of NODES) {
    const own = [];
    for (const [i, leg] of LEGS.entries()) {
      const from = byLeg[node.id + leg]?.in;
      if (!from) continue;
      const d = DIR[LEGS[(i + 2) % 4]]; // the way it travels
      const start = [node.x - d[0] * BOX + right(d)[0] * LANE, node.z - d[1] * BOX + right(d)[1] * LANE];
      for (const [turn, k] of [['right', 3], ['straight', 2], ['left', 1]]) {
        const to = byLeg[node.id + LEGS[(i + k) % 4]]?.out;
        if (!to) continue;
        const path = turn === 'straight' ? line(start, [start[0] + d[0] * 2 * BOX, start[1] + d[1] * 2 * BOX]) : quarter(start, d, turn === 'right' ? BOX - LANE : BOX + LANE, turn === 'right' ? 1 : -1);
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
