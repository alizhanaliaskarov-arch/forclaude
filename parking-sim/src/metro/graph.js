// What follows from the map: where roads meet, the pieces between, and where one passes above another.
import { ROADS } from './map.js';

const LEVEL = 1.2; // metres between two roads that still meet
const CELL = 40;

/** All places where two roads come together. @returns {nodes, edges, over} */
export function buildGraph(roads = ROADS) {
  const nodes = [];
  const over = [];
  const node = (x, y, z) => {
    let n = nodes.find((m) => Math.hypot(m.x - x, m.z - z) < 13 && Math.abs(m.y - y) < LEVEL);
    if (!n) nodes.push((n = { id: nodes.length, x, y, z, on: new Map() }));
    return n;
  };
  const meet = (n, r, s) => {
    const list = n.on.get(r) || [];
    if (!list.some((t) => Math.abs(t - s) < 26 || (r.path.closed && r.path.length - Math.abs(t - s) < 26))) list.push(s);
    n.on.set(r, list);
  };
  // the ends of roads on the side of another one
  for (const r of roads) {
    if (r.path.closed) continue;
    for (const s of [0, r.path.length]) {
      if ((r.exit && s === 0) || (r.entry && s > 0)) continue; // these run alongside, see ramps
      const p = r.path.at(s);
      let n = null;
      for (const o of roads) {
        if (o === r) continue;
        const at = o.path.near(p.x, p.z);
        if (at.d > o.edge + 3 || Math.abs(o.path.y(at.s) - p.y) > LEVEL) continue;
        const q = o.path.at(at.s);
        n ||= node(q.x, q.y, q.z);
        meet(n, o, at.s);
      }
      if (n) meet(n, r, s);
      else r.open = [...(r.open || []), s];
    }
  }
  // crossings
  const grid = new Map();
  for (const r of roads) {
    const { path } = r;
    for (let i = 0; i < path.n; i++) {
      const key = `${Math.floor(path.x[i] / CELL)},${Math.floor(path.z[i] / CELL)}`;
      (grid.get(key) || grid.set(key, []).get(key)).push([r, i]);
    }
  }
  const done = new Set();
  for (const r of roads) {
    const { path } = r;
    for (let i = 0; i < path.n; i++) {
      const [ax, az, bx, bz] = [path.x[i], path.z[i], path.x[i + 1], path.z[i + 1]];
      const [cx, cz] = [Math.floor(ax / CELL), Math.floor(az / CELL)];
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) for (const [o, j] of grid.get(`${gx},${gz}`) || []) {
        if (o === r || roads.indexOf(o) < roads.indexOf(r)) continue;
        const [px, pz, qx, qz] = [o.path.x[j], o.path.z[j], o.path.x[j + 1], o.path.z[j + 1]];
        const [ux, uz, vx, vz] = [bx - ax, bz - az, qx - px, qz - pz];
        const det = ux * vz - uz * vx;
        if (Math.abs(det) < 1e-9) continue;
        const t = ((px - ax) * vz - (pz - az) * vx) / det;
        const u = ((px - ax) * uz - (pz - az) * ux) / det;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const [s, w] = [(i + t) * path.step, (j + u) * o.path.step];
        const [y, yo] = [path.y(s), o.path.y(w)];
        const [x, z] = [ax + ux * t, az + uz * t];
        const key = `${roads.indexOf(r)},${roads.indexOf(o)},${Math.round(x / 12)},${Math.round(z / 12)}`;
        if (done.has(key)) continue;
        done.add(key);
        if (Math.abs(y - yo) > LEVEL) {
          over.push({ x, z, high: y > yo ? r : o, low: y > yo ? o : r, gap: Math.abs(y - yo) });
          continue;
        }
        const n = node(x, y, z);
        meet(n, r, s);
        meet(n, o, w);
      }
    }
  }
  // the pieces between them
  const edges = [];
  for (const r of roads) {
    const stops = nodes.flatMap((n) => (n.on.get(r) || []).map((s) => ({ n, s }))).sort((a, b) => a.s - b.s);
    const L = r.path.length;
    if (r.path.closed) stops.forEach((a, i) => {
      const b = stops[(i + 1) % stops.length];
      edges.push({ id: edges.length, road: r, a: a.n, b: b.n, s0: a.s, s1: b.s > a.s ? b.s : b.s + L });
    });
    else for (let i = 1; i < stops.length; i++) edges.push({ id: edges.length, road: r, a: stops[i - 1].n, b: stops[i].n, s0: stops[i - 1].s, s1: stops[i].s });
    if (r.path.closed) {
      if (!stops.length) edges.push({ id: edges.length, road: r, a: null, b: null, s0: 0, s1: L }); // the motorway meets nobody on the ground
      continue;
    }
    // what is left before the first and behind the last junction
    if (stops[0].s > 15) edges.push({ id: edges.length, road: r, a: null, b: stops[0].n, s0: 0, s1: stops[0].s });
    if (stops.at(-1).s < L - 15) edges.push({ id: edges.length, road: r, a: stops.at(-1).n, b: null, s0: stops.at(-1).s, s1: L });
  }
  for (const n of nodes) {
    n.legs = [];
    for (const e of edges) {
      if (e.a === n) n.legs.push({ edge: e, out: true, yaw: e.road.path.at(e.s0 + 12).yaw });
      if (e.b === n) n.legs.push({ edge: e, out: false, yaw: e.road.path.at(e.s1 - 12).yaw + Math.PI });
    }
    n.legs.sort((p, q) => norm(p.yaw) - norm(q.yaw));
    const big = [...n.on.keys()];
    n.round = big.some((r) => r.kind === 'circle');
    // lamps where two busy roads cross; elsewhere the smaller one waits
    n.lights = !n.round && n.legs.length > 2 && big.filter((r) => r.rank >= 3 && r.kind !== 'country').length + (big.some((r) => r.kind === 'ramp') ? 1 : 0) >= 2;
  }
  for (const n of nodes) {
    // who waits: the smaller road; among equals the one that ends here, or the one that is drawn later
    const twice = big(n).filter((r) => n.legs.filter((l) => l.edge.road === r).length > 1);
    const most = Math.max(...big(n).map((r) => r.rank));
    const main = twice.find((r) => r.rank === most) || big(n).find((r) => r.rank === most);
    for (const l of n.legs) l.minor = n.legs.length > 2 && l.edge.road !== main;
    // lamps: the legs of one road, or two that face each other, are green together
    n.legs.forEach((l) => (l.phase = l.edge.road === main ? 0 : 1));
  }
  return { nodes, edges, over };
}
const big = (n) => [...n.on.keys()];
const norm = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
