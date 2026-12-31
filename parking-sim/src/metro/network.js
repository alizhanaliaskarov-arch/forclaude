// The lanes of the new city and the ways through its junctions, for the traffic and for finding the way.
// Lanes and ways look exactly like those of city/network.js, so the same cars can use them.
import { GREEN, HALF_CYCLE, YELLOW, bend, cross, trail } from '../city/network.js';
import { RAMPS, RING } from './map.js';

const MOVE = 48; // metres it takes to move over to a ramp
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** A lane of a road between two places; `back`: against the way it is drawn. */
function sample(road, s0, s1, off, back, pull = null) {
  const n = Math.max(2, Math.round((s1 - s0) / 4));
  return trail(Array.from({ length: n + 1 }, (_, i) => {
    const s = back ? s1 - ((s1 - s0) * i) / n : s0 + ((s1 - s0) * i) / n;
    const p = road.path.at(s, back ? -off : off);
    if (pull) { // begins or ends exactly on the lane beside it
      const k = pull.end ? i / n : 1 - i / n;
      const own = road.path.at(pull.end ? s1 : s0);
      p.x += (pull.at.x - own.x) * k;
      p.z += (pull.at.z - own.z) * k;
    }
    return back ? { ...p, yaw: p.yaw - Math.PI } : p;
  }));
}

const dirOf = (yaw) => [Math.sin(yaw), Math.cos(yaw)];

/** Colour for one leg of a junction; `leg.phase` says which half of the time belongs to it. */
export function metroLight(node, leg, t) {
  const phase = (t + node.id * 7.3 + leg.phase * HALF_CYCLE) % (2 * HALF_CYCLE);
  if (phase < GREEN) return 'green';
  if (phase < GREEN + YELLOW) return 'yellow';
  return phase > 2 * HALF_CYCLE - 1.4 ? 'ready' : 'red';
}

const ROOM = 1.45; // metres between the middle of a car that turns right and the kerb
/** A turn to the right that goes as far out as it must to keep off the kerb of a sharp corner. */
function clearOf(n, from, to, round) {
  const line = n.corners.filter((c) => c.line && (c.a === from || c.b === from || c.a === to || c.b === to)).flatMap((c) => c.line);
  let best = null;
  for (let tight = 0.46; tight < 0.86; tight += 0.05) {
    const path = round(tight);
    let room = Infinity;
    for (let s = 0; s <= path.length; s += 0.7) {
      const p = path.at(s);
      for (const c of line) room = Math.min(room, Math.hypot(c.x - p.x, c.z - p.z));
    }
    if (!best || room > best.room + 0.03) best = { path, room };
    if (room >= ROOM) break;
  }
  return best.path;
}

/** @param graph from graph.js, shaped by shape.js */
export function buildLanes({ nodes: junctions, edges }) {
  const lanes = [];
  const ways = [];
  const nodes = junctions.map((n) => {
    n.reach = Math.max(8, ...n.legs.map((l) => l.cut));
    return n;
  });
  const lane = (path, more) => {
    const l = { ...path, kind: 'lane', id: lanes.length, next: [], ...more };
    lanes.push(l);
    return l;
  };
  const way = (path, more) => {
    const w = { ...path, kind: 'way', id: ways.length, conflicts: [], next: [more.to], ...more };
    ways.push(w);
    w.from.next.push(w);
    return w;
  };
  const neighbours = (list) => list.forEach((l, i) => (l.beside = list[i ? i - 1 : 1])); // one can change over

  // ---------------------------------------------------------------- the lanes between junctions
  for (const e of edges) {
    const { road } = e;
    if (road === RING || !e.a || !e.b) continue; // the ring and the ramps come below, dead ends stay empty
    const circle = road.kind === 'circle';
    // round a circle the junctions touch each other: there the lanes reach further in
    const inner = circle ? Math.min(24, (e.s1 - e.s0) * 0.3) : 0;
    const [from, to] = circle ? [e.s0 + inner, e.s1 - inner] : [e.from, e.to];
    for (const back of road.oneway ? [false] : [false, true]) {
      const [a, b] = back ? [e.b, e.a] : [e.a, e.b];
      const leave = a.legs.find((l) => l.edge === e && l.out !== back);
      const arrive = b.legs.find((l) => l.edge === e && l.out === back);
      const offs = circle ? [road.lanes[1]] : road.lanes; // on a circle everybody keeps outside: one can always leave
      const list = offs.map((off) => {
        const path = sample(road, from, to, off, back);
        return lane(path, { speed: road.speed, off, road, back, edge: e, from: a.id, node: b.id, leg: arrive, stop: circle ? path.length - 0.6 : path.length - (arrive.stop - arrive.cut) });
      });
      if (list.length > 1) neighbours(list);
      leave.outLanes = list;
      arrive.inLanes = list;
    }
  }

  // ---------------------------------------------------------------- the ring with its ramps
  const L = RING.path.length;
  for (const back of [false, true]) {
    const u = (s) => (back ? L - s : s); // metres in the direction of travel
    const events = RAMPS.filter((r) => (r.from || r.to).back === back).map((r) => {
      const p = r.path.at(r.exit ? 0 : r.path.length);
      const at = u(RING.path.near(p.x, p.z).s);
      return { ramp: r, u0: r.exit ? at : at - MOVE, u1: r.exit ? at + MOVE : at };
    }).sort((a, b) => a.u0 - b.u0);
    const piece = (u0, u1, off) => (back ? sample(RING, L - u1, L - u0, off, true) : sample(RING, u0, u1, off, false));
    for (const ev of events) {
      const p = RING.path.at(u((ev.u0 + ev.u1) / 2), back ? -7 : 7);
      ev.node = { id: nodes.length, x: p.x, z: p.z, legs: [], lights: false, reach: 40, slip: ev.ramp };
      nodes.push(ev.node);
    }
    const parts = events.map((ev, i) => {
      const to = events[(i + 1) % events.length];
      const end = to.u0 + (i + 1 === events.length ? L : 0);
      const list = RING.lanes.map((off, k) => {
        const path = piece(ev.u1, end, off);
        return lane(path, { speed: [RING.speed, RING.speed * 0.8][k], off, road: RING, back, highway: true, from: ev.node.id, node: to.node.id, leg: null, stop: path.length - 0.5, u0: ev.u1 });
      });
      neighbours(list);
      return list;
    });
    events.forEach((ev, i) => {
      const [before, behind] = [parts[(i - 1 + parts.length) % parts.length], parts[i]];
      const { ramp, node } = ev;
      const through = RING.lanes.map((off, k) => way(piece(ev.u0, ev.u1, off), { node: node.id, leg: null, turn: 'straight', rank: 2, speed: before[k].speed, from: before[k], to: behind[k], free: true }));
      const e = edges.find((x) => x.road === ramp);
      const more = { speed: ramp.speed, off: 0, road: ramp, back: false, highway: true, slip: true, edge: e };
      if (ramp.exit) {
        const leg = e.b.legs.find((l) => l.edge === e);
        const path = sample(ramp, MOVE, e.to, 0, false);
        const l = lane(path, { ...more, from: node.id, node: e.b.id, leg, stop: path.length - (leg.stop - leg.cut) });
        leg.inLanes = [l];
        way(sample(ramp, 0, MOVE, 0, false, { at: before[1].at(before[1].length) }), { node: node.id, leg: null, turn: 'exit', rank: 2, speed: 17, from: before[1], to: l, free: true });
      } else {
        const leg = e.a.legs.find((l) => l.edge === e);
        const end = ramp.path.length - MOVE;
        const path = sample(ramp, e.from, end, 0, false);
        const l = lane(path, { ...more, from: e.a.id, node: node.id, leg: null, stop: path.length - 1.4 });
        leg.outLanes = [l];
        const w = way(sample(ramp, end, ramp.path.length, 0, false, { at: behind[1].at(0), end: true }), { node: node.id, leg: null, turn: 'merge', rank: 0, speed: 17, from: l, to: behind[1], free: false });
        w.alongside = [through[1]];
        through[1].alongside = [w];
        cross(w, through[1]);
        before[1].lets = l;
      }
    });
  }

  // ---------------------------------------------------------------- through the junctions
  for (const n of junctions) {
    const own = [];
    for (const leg of n.legs) {
      const from = leg.inLanes;
      if (!from) continue;
      const heading = from[0].at(from[0].length).yaw;
      const outs = n.legs.filter((o) => o !== leg && o.outLanes).map((o) => ({ leg: o, lanes: o.outLanes, by: wrap(o.outLanes[0].at(0).yaw - heading) })).sort((a, b) => a.by - b.by); // from the right to the left
      if (!outs.length) continue;
      const ahead = outs.reduce((a, b) => (Math.abs(b.by) < Math.abs(a.by) ? b : a));
      const turnOf = (o) => (o === ahead && Math.abs(o.by) < 0.9 ? 'straight' : o.by > 0 ? 'left' : 'right');
      const some = (t) => outs.some((o) => turnOf(o) === t);
      const k = from.length;
      const taken = new Set();
      for (const o of [...outs.filter((x) => x !== ahead), ahead]) {
        const turn = turnOf(o);
        const m = o.lanes.length;
        const pairs = []; // [lane in, lane out], 0 = the left one
        if (turn === 'straight') for (let i = 0; i < k; i++) {
          if (k > 2 && i === 0 && some('left')) continue; // the left one of three only turns
          pairs.push([i, k === 1 ? m - 1 : Math.round((i * (m - 1)) / (k - 1))]);
        } else if (turn === 'left') {
          pairs.push([0, 0]);
          if (!some('straight') && k > 1 && m > 1 && (k > 2 || !some('right'))) pairs.push([1, 1]);
        } else {
          pairs.push([k - 1, m - 1]);
          if (!some('straight') && k > 1 && m > 1 && (k > 2 || !some('left'))) pairs.push([k - 2, m - 2]);
        }
        if (n.round && k > 1) for (let i = 0; i < k - 1; i++) pairs.push([i, m - 1]);
        if (n.round && m > 1 && k === 1) for (let j = 0; j < m - 1; j++) pairs.push([0, j]);
        for (const [i] of pairs) taken.add(i);
        if (o === ahead) for (let i = 0; i < k; i++) if (!taken.has(i)) pairs.push([i, Math.min(i, m - 1)]); // no lane ends in nothing
        for (const [i, j] of pairs) {
          const [a, b] = [from[i], o.lanes[j]];
          const [p, q] = [a.at(a.length), b.at(0)];
          const round = (tight) => bend([p.x, p.z], dirOf(p.yaw), [q.x, q.z], dirOf(q.yaw), tight);
          const path = turn === 'right' && i === k - 1 ? clearOf(n, leg, o.leg, round) : round(turn === 'right' ? 0.46 : 0.39);
          const radius = Math.max(4, path.length / Math.max(0.05, Math.abs(o.by)));
          const top = Math.min(a.speed, b.speed, 14);
          const speed = turn === 'straight' && Math.abs(o.by) < 0.2 ? Math.min(a.speed, b.speed) : Math.min(top, Math.sqrt(2.9 * radius));
          let rank = turn === 'left' && !n.round ? 1 : 2; // turning left waits for those who come the other way
          if (n.round) rank = leg.edge.road.kind === 'circle' ? 2 : 0;
          else if (!n.lights && leg.minor) rank = turn === 'left' ? -1 : 0;
          own.push(way(path, { node: n.id, leg, turn, rank, speed, curve: turn === 'straight' ? 0 : Math.sign(o.by) / radius, from: a, to: b, out: o.leg }));
        }
      }
    }
    for (const a of own) for (const b of own) if (a.from !== b.from) cross(a, b);
  }
  return { lanes, ways, nodes };
}
