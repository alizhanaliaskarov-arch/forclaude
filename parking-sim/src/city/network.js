// Lanes of the streets and the ways through the junctions, as paths a car can follow.
import { BOX, DIR, EDGES, LANE, NODES, STOP_LINE } from './plan.js';
import { HIGHWAY, SLIPS } from './highway.js';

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
const MOVE = 48; // metres it takes to move over to a slip road

export function buildNetwork() {
  const lanes = [];
  const byLeg = {}; // `${node}${leg}` -> {in: [], out: []}: lanes towards and away from the junction, the left one first
  const join = (from, legFrom, to, legTo, lane) => {
    lanes.push(lane);
    (byLeg[to.id + legTo] ||= { in: [], out: [] }).in.push(lane);
    (byLeg[from.id + legFrom] ||= { in: [], out: [] }).out.push(lane);
  };
  const add = (from, to, legFrom, legTo, road = null) => {
    const d = DIR[legFrom]; // travelling away from `from`
    const n = right(d);
    const p = (node, k) => [node.x + d[0] * k + n[0] * LANE, node.z + d[1] * k + n[1] * LANE];
    const lane = { ...line(p(from, BOX), p(to, -BOX)), kind: 'lane', id: lanes.length, speed: LIMIT, off: LANE, from: from.id, node: to.id, leg: legTo, next: [] };
    if (road?.bridge) { // over the flyover
      const { at } = lane;
      lane.at = (s) => ({ ...at(s), y: road.y(legFrom === 'n' ? s + BOX : road.length - BOX - s) });
    }
    lane.stop = lane.length - (to.lights ? STOP_LINE - BOX : 1.4); // where the front bumper waits
    join(from, legFrom, to, legTo, lane);
  };
  const ways = []; // through the junctions, and where slip roads leave or join
  const nodes = [...NODES];
  /** Both lanes one way, from u0 to u1 metres after the beginning. */
  const pieces = (road, back, u0, u1, more) => {
    const span = u1 - u0;
    const n = Math.max(2, Math.round(span / 4));
    return road.lanes.map((off, k) => {
        const points = Array.from({ length: n + 1 }, (_, i) => {
          const s = u0 + (span * i) / n;
          const p = road.at(back ? road.length - s : s, back ? -off : off);
          return back ? { ...p, yaw: p.yaw - Math.PI } : p;
        });
        return { ...trail(points), speed: road.fast[k], off, highway: true, road, next: [], ...more };
    });
  };
  const highway = (a, b, road) => {
    for (const back of [false, true]) {
      const [first, last] = road.turned ? ['s', 'n'] : ['e', 'w'];
      const [from, to, leg, legTo] = back ? [b, a, last, first] : [a, b, first, last];
      const stretch = (u0, u1, first, last) => {
        const pair = pieces(road, back, u0, u1, { kind: 'lane', from: first.id, node: last.id, leg: legTo });
        for (const lane of pair) {
          lane.id = lanes.length;
          lanes.push(lane);
          lane.stop = lane.length - (last === to ? STOP_LINE - BOX : 0.5);
          if (first === from) (byLeg[from.id + leg] ||= { in: [], out: [] }).out.push(lane);
          if (last === to) (byLeg[to.id + legTo] ||= { in: [], out: [] }).in.push(lane);
        }
        if (pair[1]) [pair[0].beside, pair[1].beside] = [pair[1], pair[0]]; // one can change over
        return pair;
      };
      if (road !== HIGHWAY) {
        stretch(BOX, road.length - BOX, from, to);
        continue;
      }
      // the interchange: first somebody can leave, further on somebody joins
      const [off, on] = [true, false].map((leaves) => SLIPS.find((r) => r.back === back && r.off === leaves));
      const u = (s) => (back ? road.length - s : s);
      const [u1, u2] = [u(off.meets), u(on.meets)];
      const [o1, o2] = [[u1, u1 + MOVE], [u2 - MOVE, u2]];
      const place = (at, slip) => {
        const p = road.at(u(at), back ? -7 : 7);
        return nodes[nodes.push({ id: nodes.length, x: p.x, z: p.z, legs: {}, lights: false, reach: 40, slip }) - 1];
      };
      const [away, entry] = [place((o1[0] + o1[1]) / 2, off), place((o2[0] + o2[1]) / 2, on)];
      const parts = [stretch(BOX, o1[0], from, away), stretch(o1[1], o2[0], away, entry), stretch(o2[1], road.length - BOX, entry, to)];
      const way = (node, turn, path, a1, b1, speed, rank, free) => {
        const w = { ...path, kind: 'way', id: ways.length, node: node.id, leg: legTo, turn, rank, speed, from: a1, to: b1, conflicts: [], free, next: [b1] };
        ways.push(w);
        a1.next.push(w);
        return w;
      };
      const through = [[away, o1], [entry, o2]].map(([node, [p, q]], i) => pieces(road, back, p, q).map((path, k) => way(node, 'straight', path, parts[i][k], parts[i + 1][k], path.speed, 2, true)));
      /** The lane of a slip road between two places, `out` metres from its highway end. */
      const slip = (r, p, q) => trail(Array.from({ length: Math.round(Math.abs(q - p) / 3) + 1 }, (_, i) => {
        const at = r.at(r.place(p + ((q - p) * i) / Math.round(Math.abs(q - p) / 3)));
        return back ? { ...at, yaw: at.yaw - Math.PI } : at;
      }));
      for (const r of [off, on]) {
        const n = NODES.find((q) => q.z === r.at(r.place(r.length)).z - r.k * 2.5 && q.town === -1);
        const l = r.side < 0 ? 'w' : 'e';
        const lane = { ...slip(r, ...(r.off ? [MOVE, r.length] : [r.length, MOVE])), kind: 'lane', id: lanes.length, speed: r.fast[0], off: LANE, highway: true, slip: true, road: r, next: [] };
        lanes.push(lane);
        const legs = (byLeg[n.id + l] ||= { in: [], out: [] });
        if (r.off) {
          Object.assign(lane, { from: away.id, node: n.id, leg: l, stop: lane.length - (STOP_LINE - BOX) });
          legs.in.push(lane);
          way(away, 'exit', slip(r, 0, MOVE), parts[0][1], lane, 17, 2, true);
        } else {
          Object.assign(lane, { from: n.id, node: entry.id, leg: l, stop: lane.length - 1.4 });
          legs.out.push(lane);
          const w = way(entry, 'merge', slip(r, MOVE, 0), lane, parts[2][1], 17, 0, false);
          const t = through[1][1];
          w.alongside = [t];
          t.alongside = [w];
          cross(w, t);
          parts[1][1].lets = lane;
        }
      }
    }
  };
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    const [la, lb] = e.alongX ? ['e', 'w'] : ['s', 'n'];
    if (e.slip) continue; // together with their highway
    if (e.highway) {
      highway(a, b, e.road);
      continue;
    }
    add(a, b, la, lb, e.road);
    add(b, a, lb, la, e.road);
  }

  for (const node of NODES) {
    const own = [];
    for (const [i, leg] of LEGS.entries()) {
      const lanesIn = byLeg[node.id + leg]?.in;
      if (!lanesIn?.length) continue;
      const d = DIR[LEGS[(i + 2) % 4]]; // the way it travels
      for (const [turn, k] of [['right', 3], ['straight', 2], ['left', 1]]) {
        const out = LEGS[(i + k) % 4];
        const lanesOut = byLeg[node.id + out]?.out;
        if (!lanesOut?.length) continue;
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
    for (const a of own) for (const b of own) if (a.from !== b.from) cross(a, b);
  }
  return { lanes, ways, byLeg, nodes };
}

// ---------------------------------------------------------------- traffic lights
export const GREEN = 13;
export const YELLOW = 3;
const ALL_RED = 2;
export const HALF_CYCLE = GREEN + YELLOW + ALL_RED;

/** Colour for one leg of a junction at time t: 'green', 'yellow', 'red' or 'ready' (red and yellow). */
export function lightAt(node, leg, t) {
  const phase = (t + node.id * 7.3 + (leg === 'n' || leg === 's' ? 0 : HALF_CYCLE)) % (2 * HALF_CYCLE);
  if (phase < GREEN) return 'green';
  if (phase < GREEN + YELLOW) return 'yellow';
  return phase > 2 * HALF_CYCLE - 1.4 ? 'ready' : 'red';
}
