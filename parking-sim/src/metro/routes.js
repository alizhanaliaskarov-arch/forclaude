// The way through the new city, along its lanes: so it knows ramps, roundabouts and streets that one cannot turn round in.
import { ROADS } from './map.js';

const TRACE = 8; // metres between the points of a stretch
const TURN = 70; // metres that turning round costs
const ease = (t) => t * t * (3 - 2 * t);

export class Routes {
  /** @param lanes from network.js */
  constructor(lanes) {
    // lanes side by side are one stretch: one can change over on the way
    const of = new Map();
    this.list = [];
    for (const l of lanes) {
      if (of.has(l)) continue;
      const g = { id: this.list.length, lanes: [l], road: l.road, back: l.back, next: [] };
      for (let b = l; (b = lanes.find((o) => !g.lanes.includes(o) && (o.beside === b || b.beside === o) && o.road === l.road && o.back === l.back && o.from === l.from && o.node === l.node)); ) g.lanes.push(b);
      g.lanes.sort((a, b) => lanes.indexOf(a) - lanes.indexOf(b));
      for (const m of g.lanes) of.set(m, g);
      this.list.push(g);
    }
    for (const g of this.list) {
      const l = g.lanes.at(-1);
      g.length = l.length;
      const n = Math.max(1, Math.ceil(l.length / TRACE));
      g.trace = Array.from({ length: n + 1 }, (_, i) => ({ s: (l.length * i) / n, ...l.at((l.length * i) / n) }));
      for (const a of g.lanes) for (const w of a.next) {
        const to = of.get(w.to);
        if (!g.next.some((o) => o.to === to && o.way.length <= w.length)) g.next.push({ to, way: w, from: g.lanes.indexOf(a), into: to.lanes.indexOf(w.to) });
      }
    }
    this.byRoad = new Map(ROADS.map((r) => [r, this.list.filter((g) => g.road === r)]));
  }

  /** The nearest road: {road, s, q, d}. @param up height, if it is known: tells a bridge from the road below */
  static nearest(x, z, up, allowed = () => true) {
    let best = null;
    for (const road of ROADS) {
      if (!allowed(road)) continue;
      const p = road.path.near(x, z);
      const score = Math.max(0, p.d - road.edge) + p.d * 0.01 + (up !== undefined && Math.abs(road.path.y(p.s) - up) > 2.5 && p.d < road.edge + 6 ? 30 : 0);
      if (!best || score < best.score) best = { road, score, ...p };
    }
    return best;
  }

  /** Where a point projects on the stretches of a road: the best one for each direction. */
  onto(road, x, z) {
    const best = {};
    for (const g of this.byRoad.get(road)) for (const p of g.trace) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (!best[g.back] || d < best[g.back].d) best[g.back] = { g, s: p.s, d, yaw: p.yaw };
    }
    return Object.values(best);
  }

  /** Points along a stretch, moving over from one of its lanes to another. */
  walk(g, s0, s1, from, to) {
    const [a, b] = [g.lanes[from], g.lanes[to]];
    const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 9));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const s = (s0 + (s1 - s0) * t) / g.length;
      const [p, q] = [a.at(s * a.length), b.at(s * b.length)];
      const k = ease(t);
      return [p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k];
    });
  }

  /**
   * @param from {x, z, yaw, up} @param to {x, z, gate?: {road, x, z}}: where one leaves the street for it
   * @param lead points between the car and the street, when it stands in a yard
   */
  find(from, to, lead = null) {
    const start = lead ? { ...lead.at(-1), road: lead.road } : from;
    const road = lead?.road || Routes.nearest(from.x, from.z, from.up ?? 0, (r) => this.byRoad.get(r).length).road;
    const goal = to.gate || { ...to, road: Routes.nearest(to.x, to.z, 0, (r) => !['ramp', 'motorway', 'circle'].includes(r.kind) && this.byRoad.get(r).length).road };
    const begins = this.onto(road, start.x, start.z);
    let ends = this.onto(goal.road, goal.x, goal.z);
    const cross = (r) => r.mid === 0; // no strip in the middle
    if (!cross(goal.road)) ends = ends.sort((a, b) => a.d - b.d).slice(0, 1);
    const endOf = new Map(ends.map((e) => [e.g, e]));

    const cost = new Map();
    const back = new Map();
    const open = [];
    const push = (g, c, how) => {
      if (c >= (cost.get(g) ?? Infinity)) return;
      cost.set(g, c);
      back.set(g, how);
      open.push([c, g]);
    };
    let best = null;
    const finish = (c, last) => {
      if (!best || c < best.c) best = { c, last };
    };
    for (const b of begins) {
      let extra = 0;
      if (!lead && from.yaw !== undefined && Math.cos(from.yaw - b.yaw) < -0.3) extra = cross(road) ? TURN : begins.length > 1 ? 4000 : 0;
      else if (lead && !cross(road)) extra = b.d > Math.min(...begins.map((o) => o.d)) + 4 ? 4000 : 0;
      const e = endOf.get(b.g);
      if (e && e.s >= b.s - 6) finish(extra + e.s - b.s, { g: b.g, s0: b.s, s1: e.s, first: true });
      push(b.g, extra + b.g.length - b.s, { begin: b });
    }
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
      const [c, g] = open.splice(k, 1)[0];
      if (c > cost.get(g) || (best && c > best.c)) continue;
      for (const n of g.next) {
        const at = c + n.way.length;
        const e = endOf.get(n.to);
        if (e) finish(at + e.s, { g: n.to, s0: 0, s1: e.s, from: g, link: n });
        push(n.to, at + n.to.length, { from: g, link: n });
      }
    }
    const points = [];
    if (best) {
      // from the end to the beginning: which stretches, and on which of their lanes one has to be
      const steps = [];
      let { last } = best;
      let exit = null;
      while (last) {
        const lane = last.link ? last.link.into : null;
        const right = last.g.lanes.length - 1;
        steps.unshift({ g: last.g, s0: last.s0, s1: last.s1, a: lane ?? exit ?? right, b: exit ?? right, way: last.link?.way });
        exit = last.link?.from ?? null;
        const prev = last.from;
        if (!prev) break;
        const how = back.get(prev);
        last = how.begin ? { g: prev, s0: how.begin.s, s1: prev.length } : { g: prev, s0: 0, s1: prev.length, from: how.from, link: how.link };
      }
      for (const s of steps) {
        if (s.way) for (let d = 4; d < s.way.length; d += 5) {
          const p = s.way.at(d);
          points.push([p.x, p.z]);
        }
        points.push(...this.walk(s.g, s.s0, s.s1, s.a, s.b));
      }
    }
    const head = lead ? lead.map((p) => [p.x, p.z]) : [];
    const tail = to.gate ? [[to.gate.x, to.gate.z], ...(to.gate.inside ? [to.gate.inside] : []), ...(to.gate.via ? [to.gate.via] : [])] : [];
    return measure([...(lead ? [[from.x, from.z]] : []), ...head, ...points, ...tail, [to.x, to.z]]);
  }
}

function measure(list) {
  const points = list.filter((p, i) => !i || Math.hypot(p[0] - list[i - 1][0], p[1] - list[i - 1][1]) > 0.5);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return { points, length };
}
