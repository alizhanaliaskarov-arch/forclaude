// The outline of the streets: how far each junction reaches into its roads and how its corners are rounded.
// Plain numbers: the picture, the collision world and the lanes all use the same ones.
const ROUND = { avenue: 13, street: 9, local: 6.5, alley: 4.5, country: 14, circle: 14, ramp: 18, motorway: 20 };

/** A road as seen from one of its junctions: `d` metres away from it, `q` to the right of the way out. */
export function legPoint(leg, d, q) {
  const { edge, out } = leg;
  const p = out ? edge.road.path.at(edge.s0 + d, q) : edge.road.path.at(edge.s1 - d, -q);
  return { x: p.x, y: p.y, z: p.z, yaw: out ? p.yaw : p.yaw + Math.PI };
}

/** Metres from the junction to where the border of `a` (side k) is free of road `b`. */
function free(a, k, b) {
  const { path, edge } = b.edge.road;
  const most = Math.min(70, (a.edge.s1 - a.edge.s0) * 0.48);
  let d = most;
  for (; d > 0; d -= 0.5) {
    const p = legPoint(a, d, k * a.edge.road.edge);
    if (a.edge.road === b.edge.road) { // a bend in a road: how far is it from the other leg?
      let near = Infinity;
      for (let t = 0; t < 90 && t < b.edge.s1 - b.edge.s0; t += 1) {
        const m = legPoint(b, t, 0);
        near = Math.min(near, Math.hypot(m.x - p.x, m.z - p.z));
      }
      if (near < edge) break;
    } else if (Math.abs(path.near(p.x, p.z).q) < edge && path.near(p.x, p.z).d < edge + 0.01) break;
  }
  return Math.min(most, d + 0.5);
}

const wrap = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/** Adds to every node its `corners` and to every leg its `cut`, and to every edge where its own part begins and ends. */
export function shapeJunctions({ nodes, edges }) {
  for (const n of nodes) {
    const { legs } = n; // by growing yaw: to the left, against the clock seen from above
    for (const l of legs) l.cut = 1;
    n.corners = legs.map((a, i) => {
      const b = legs[(i + 1) % legs.length];
      const gap = legs.length > 1 ? wrap(b.yaw - a.yaw) || 2 * Math.PI : 2 * Math.PI;
      if (a === b || gap > Math.PI * 1.06) return { a, b, da: 0, db: 0, wide: true };
      // the left border of a, the right border of b
      const r = Math.min(ROUND[a.edge.road.kind], ROUND[b.edge.road.kind]);
      const t = Math.abs(gap - Math.PI) < 0.06 ? 0 : Math.min(26, r / Math.tan(gap / 2));
      const straight = a.edge.road === b.edge.road && t === 0;
      return { a, b, da: straight ? 0 : free(a, -1, b) + t, db: straight ? 0 : free(b, 1, a) + t };
    });
    for (const c of n.corners) {
      c.a.cut = Math.max(c.a.cut, c.da);
      c.b.cut = Math.max(c.b.cut, c.db);
    }
    for (const l of legs) l.cut = Math.min(l.cut + 0.5, (l.edge.s1 - l.edge.s0) * 0.49);
    for (const c of n.corners) c.line = cornerLine(c);
    for (const l of legs) {
      const { road } = l.edge;
      l.zebra = legs.length > 2 && road.walk > 0 && road.rank <= 4 && (n.lights || road.kind === 'local');
      l.stop = l.cut + (l.zebra ? 5.8 : 1.1); // where the front bumper waits
    }
  }
  for (const e of edges) {
    e.from = e.s0 + (e.a ? e.a.legs.find((l) => l.edge === e && l.out).cut : 0);
    e.to = e.s1 - (e.b ? e.b.legs.find((l) => l.edge === e && !l.out).cut : 0);
  }
}

/** The kerb round a corner, from the cut of leg a to the cut of leg b. */
function cornerLine({ a, b, da, db }) {
  const [ea, eb] = [a.edge.road.edge, b.edge.road.edge];
  const [wa, wb] = [a.edge.road.walk, b.edge.road.walk];
  const out = [];
  const add = (p, w) => {
    const l = out.at(-1);
    if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.05) out.push({ x: p.x, y: p.y, z: p.z, w });
  };
  for (let d = a.cut; d > da + 0.1; d -= 2) add(legPoint(a, d, -ea), wa); // begins exactly at the cut
  const [p, q] = [legPoint(a, da, -ea), legPoint(b, db, eb)];
  add(p, wa);
  if (Math.hypot(p.x - q.x, p.z - q.z) > 0.3) {
    // where the two borders would meet
    const [ux, uz, vx, vz] = [-Math.sin(p.yaw), -Math.cos(p.yaw), -Math.sin(q.yaw), -Math.cos(q.yaw)];
    const det = ux * vz - uz * vx;
    const t = Math.abs(det) < 0.05 ? null : ((q.x - p.x) * vz - (q.z - p.z) * vx) / det;
    const m = t === null || t < 0 || t > 90 ? { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 } : { x: p.x + ux * t, z: p.z + uz * t };
    for (let i = 1; i <= 9; i++) {
      const [k, j] = [i / 9, 1 - i / 9];
      // between a parabola and a circle: weights of a conic
      const w = 0.78;
      const sum = j * j + 2 * w * j * k + k * k;
      add({ x: (j * j * p.x + 2 * w * j * k * m.x + k * k * q.x) / sum, y: p.y + (q.y - p.y) * k, z: (j * j * p.z + 2 * w * j * k * m.z + k * k * q.z) / sum }, wa + (wb - wa) * k);
    }
  }
  for (let d = db + 2; d < b.cut; d += 2) add(legPoint(b, d, eb), wb);
  add(legPoint(b, b.cut, eb), wb);
  return out;
}

/** The asphalt of a junction: its outline, [[x, y, z], ...]. */
export function outlineOf(n) {
  return n.corners.flatMap((c) => c.line.map((p) => [p.x, p.y, p.z])); // the straight cuts join them
}

/** Finds roads near a point quickly. */
export class Where {
  constructor(roads, cell = 50) {
    this.cell = cell;
    this.grid = new Map();
    for (const r of roads) {
      const { path } = r;
      const seen = new Set();
      for (let i = 0; i <= path.n; i += 4) {
        const [a, b] = [Math.floor(path.x[i] / cell), Math.floor(path.z[i] / cell)];
        for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) {
          const key = `${u},${v}`;
          if (seen.has(key)) continue;
          seen.add(key);
          (this.grid.get(key) || this.grid.set(key, []).get(key)).push(r);
        }
      }
    }
  }

  /** @returns [{road, s, q, d}] of the roads within `more` metres of their edge */
  at(x, z, more = 0) {
    const out = [];
    for (const road of this.grid.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`) || []) {
      const n = road.path.near(x, z);
      if (n.d < road.edge + more) out.push({ road, ...n });
    }
    return out;
  }
}
