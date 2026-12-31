// The streets as one sees them and as the wheels feel them: asphalt, kerbs, pavements, lines, banks and bridges.
import * as THREE from 'three';
import { streetUV } from '../world/groundMaps.js';
import { PAINT_Y } from '../world/Paving.js';
import { POCKET } from './lots.js';
import { AIRFIELD, ROADS } from './map.js';
import { legPoint, outlineOf } from './shape.js';

const KERB = 0.15;
const DROP = 0.07; // the grass lies this much lower
const ZONE = 420; // metres of one piece of the world
const EASE = 2.2; // metres in which a pocket opens
const BRIDGE = 3.4; // height from which on a road stands on pillars
const zoneOf = (x, z) => `m${Math.floor(x / ZONE)}_${Math.floor(z / ZONE)}`;

/** Metres a street is wider at `s` on the side k, for the places by the kerb. */
const wideAt = (road, k, s) => Math.max(0, ...(road.pockets?.[k] || []).map(([a, b]) => POCKET * Math.min(1, (s - a) / EASE + 1, (b - s) / EASE + 1)));
/** 1 = the kerb is let down to the asphalt here: a way into a yard. */
const lowAt = (road, k, s) => Math.max(0, ...(road.gaps?.[k] || []).map(([a, b]) => Math.min(1, s - a + 1, b - s + 1)));

/** Rows of points, each from left to right, joined to a surface that looks up. @param rows [[[x, y, z], ...], ...] */
export function ribbon(rows, uvOf = (x, y, z) => [x / 6, -z / 6]) {
  const pos = [];
  const uv = [];
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    for (let j = 1; j < a.length; j++) for (const [p, k, l] of [[a, j - 1, i - 1], [a, j, i - 1], [b, j, i], [a, j - 1, i - 1], [b, j, i], [b, j - 1, i]]) {
      pos.push(...p[k]);
      uv.push(...uvOf(...p[k], l, k));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const withWear = (g, wear) => {
  const p = g.attributes.position;
  const w = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) w.set(wear(p.getX(i), p.getZ(i)), i * 2);
  g.setAttribute('aWear', new THREE.BufferAttribute(w, 2));
  return g;
};

export class Streets {
  /** @param graph from graph.js, shaped @param where from shape.js @param paving takes the geometry by material, or null for the collision world alone */
  constructor(graph, where, paving = null) {
    Object.assign(this, { graph, where, paving });
    this.solids = [];
    this.land = new Map(); // zone -> triangles for the wheels
    this.banks = []; // soil for the lawn
    this.concrete = [];
    for (const e of graph.edges) this.stretch(e);
    for (const n of graph.nodes) this.junction(n);
    this.field();
    for (const points of this.land.values()) this.solids.push({ type: 'land', points: new Float32Array(points), index: Uint32Array.from({ length: points.length / 3 }, (_, i) => i) });
  }

  add(kind, g, x, z) {
    if (!this.paving) return g.dispose();
    this.paving.zone = zoneOf(x, z);
    this.paving.add(kind, g);
  }

  /** Something the wheels roll on. */
  roll(rows, x, z) {
    const key = zoneOf(x, z);
    const list = this.land.get(key) || this.land.set(key, []).get(key);
    for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) {
      const [a, b] = [rows[i - 1], rows[i]];
      list.push(...a[j - 1], ...a[j], ...b[j], ...a[j - 1], ...b[j], ...b[j - 1]);
    }
  }

  /** Is this place on the asphalt of another road at the same height? */
  covered(road, x, y, z) {
    return this.where.at(x, z, -0.35).some((o) => o.road !== road && Math.abs(o.road.path.y(o.s) - y) < 1);
  }

  /** The road between two junctions, in pieces of one zone each. */
  stretch(e) {
    const { road, from, to } = e;
    const n = Math.max(1, Math.round((to - from) / 80));
    for (let i = 0; i < n; i++) this.piece(e, from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n);
    this.lines(e);
    if (road.kind === 'motorway') this.barrier(e);
    if (road.kind === 'avenue') this.median(e);
  }

  piece(e, s0, s1) {
    const { road } = e;
    const { edge, walk, path } = road;
    const mid = path.at((s0 + s1) / 2);
    const n = Math.max(1, Math.ceil((s1 - s0) / 4));
    const bends = [1, -1].flatMap((k) => [...(road.pockets?.[k] || []).flatMap(([a, b]) => [a - EASE, a, b, b + EASE]), ...(road.gaps?.[k] || []).flatMap(([a, b]) => [a - 1, a, b, b + 1])]).filter((s) => s > s0 + 0.05 && s < s1 - 0.05);
    const even = Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n);
    const stations = [...even.filter((s, i) => !i || i === n || bends.every((b) => Math.abs(b - s) > 0.3)), ...bends].sort((a, b) => a - b).filter((s, i, l) => !i || s - l[i - 1] > 0.02);
    const wide = (k) => stations.map((s) => wideAt(road, k, s));
    const more = { 1: wide(1), [-1]: wide(-1) };
    const sink = road.kind === 'ramp' ? 0.012 : 0; // where it lies on the motorway
    const at = (s, q, up = 0) => {
      const p = path.at(s, q);
      return [p.x, p.y + up - sink, p.z];
    };
    const across = [-edge, -edge / 2, 0, edge / 2, edge];
    const extra = [...more[1], ...more[-1]].some((v) => v > 0);
    const rows = stations.map((s, i) => (extra ? [-edge - more[-1][i], ...across, edge + more[1][i]] : across).map((q) => at(s, q)));
    this.roll(rows, mid.x, mid.z);
    const lanes = road.lanes.length > 1 && !road.oneway;
    this.add('asphalt', withWear(ribbon(rows), (x, z) => {
      const { s, q } = path.near(x, z);
      return streetUV(s, Math.max(-5.8, Math.min(5.8, lanes ? (Math.abs(q) - (road.lanes[0] + road.lanes.at(-1)) / 2) * 1.3 : q)));
    }), mid.x, mid.z);
    for (const k of [-1, 1]) {
      const side = stations.map((s, i) => {
        const p = path.at(s, k * (edge + more[k][i]));
        return { x: p.x, y: p.y, z: p.z, w: walk, low: lowAt(road, k, s) };
      });
      if (k < 0) side.reverse();
      this.border(side, road, mid);
      this.bank(e, stations, k, mid);
    }
  }

  /**
   * Kerb and pavement along a line; the road is on its left.
   * @param line [{x, y, z, w: width of the pavement}]
   */
  border(line, road, mid) {
    if (line.length < 2 || line.every((p) => p.w < 0.2)) return;
    const rows = line.map((p, i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const l = Math.hypot(dx, dz) || 1;
      const [nx, nz] = [-dz / l, dx / l]; // to the right
      const K = KERB - 0.125 * (p.low || 0);
      return [[0, 0], [0.02, K * 0.8], [0.05, K], [0.18, K], [Math.max(0.2, p.w), K], [Math.max(0.2, p.w), -DROP - 0.05]].map(([q, y]) => [p.x + nx * q, p.y + y, p.z + nz * q]);
    });
    let along = 0;
    const s = line.map((p, i) => (i ? (along += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z)) : 0));
    this.add('kerbs', ribbon(rows.map((r) => r.slice(0, 4)), (x, y, z, i, k) => [s[i], [0, 0.24, 0.32, 0.58][k]]), mid.x, mid.z);
    if (line.some((p) => p.w > 0.4)) this.add('slabs', ribbon(rows.map((r) => r.slice(3)), (x, y, z) => [x / 2.4, -z / 2.4]), mid.x, mid.z);
    // a slope instead of a step: wheels climb it
    this.roll(rows.map((r, i) => [[line[i].x, line[i].y, line[i].z], [r[3][0], r[3][1], r[3][2]], r[4], [r[4][0] + (r[4][0] - r[3][0]) * 0.02, r[4][1] - KERB - DROP, r[4][2] + (r[4][2] - r[3][2]) * 0.02]]), mid.x, mid.z);
  }

  /** The side of a raised road: earth where it is low, a wall of concrete and a rail where it is high. */
  bank(e, stations, k, mid) {
    const { road } = e;
    const { path, edge, walk } = road;
    if (!stations.some((s) => path.y(s) > 0.02)) return;
    const w = edge + (walk || 0.5);
    let run = [];
    const flush = (kind) => {
      if (run.length > 1) {
        const rows = run.map((s) => {
          const y = path.y(s);
          const top = path.at(s, k * w);
          const foot = path.at(s, k * (w + (kind === 'soil' ? y * 1.7 : 0)));
          const row = [[top.x, y + (walk ? KERB - 0.01 : 0), top.z], [foot.x, kind === 'soil' ? -DROP - 0.03 : y - 1.1, foot.z]];
          return k > 0 ? row : row.reverse();
        });
        const g = ribbon(rows, (x, y, z) => [x / 6, -z / 6 + y / 6]);
        if (kind === 'soil') {
          this.banks.push(g);
          this.roll(rows, mid.x, mid.z);
        } else this.concrete.push(g);
      }
      run = [];
    };
    let kind = null;
    for (const s of stations) {
      const now = path.y(s) > BRIDGE ? 'deck' : 'soil';
      if (kind && now !== kind) {
        run.push(s);
        flush(kind);
      }
      kind = now;
      run.push(s);
    }
    flush(kind);
    if (k > 0) this.under(road, stations, w);
    this.rail(road, stations, k * (w - 0.14));
  }

  /** The bottom of a bridge and the walls where the earth ends. */
  under(road, stations, w) {
    const { path } = road;
    const high = stations.filter((s) => path.y(s) > BRIDGE);
    if (high.length < 2) return;
    this.concrete.push(ribbon(high.map((s) => [w, -w].map((q) => {
      const p = path.at(s, q);
      return [p.x, p.y - 1.1, p.z];
    }))));
  }

  rail(road, stations, q) {
    const { path } = road;
    const list = stations.filter((s) => path.y(s) > 0.8);
    if (list.length < 2) return;
    const top = road.walk ? KERB : 0;
    for (let i = 1; i < list.length; i++) {
      const points = [list[i - 1], list[i]].flatMap((s) => [q - 0.12, q + 0.12].flatMap((o) => {
        const p = path.at(s, o);
        return [p.x, p.y + top - 0.3, p.z, p.x, p.y + top + 1, p.z];
      }));
      this.solids.push({ type: 'hull', points: new Float32Array(points), x: 0, z: 0, kind: 'rail' });
    }
    const line = (o, y) => list.map((s) => {
      const p = path.at(s, q + o);
      return [p.x, p.y + top + y, p.z];
    });
    const loops = [[-0.12, 0], [-0.12, 0.62], [-0.05, 1], [0.05, 1], [0.12, 0.62], [0.12, 0]].map(([o, y]) => line(o, y));
    this.concrete.push(ribbon(list.map((_, i) => loops.map((l) => l[i])).map((r) => r)));
  }

  /** Between the two directions of the motorway. */
  barrier(e) {
    const { path } = e.road;
    const n = Math.max(2, Math.round((e.to - e.from) / 6));
    const S = Array.from({ length: n + 1 }, (_, i) => e.from + ((e.to - e.from) * i) / n);
    const profile = [[-0.3, 0], [-0.24, 0.09], [-0.11, 0.34], [-0.085, 0.82], [0.085, 0.82], [0.11, 0.34], [0.24, 0.09], [0.3, 0]];
    for (let i = 0; i < n; i += 24) {
      const part = S.slice(i, i + 25);
      if (part.length > 1) this.concrete.push(ribbon(part.map((s) => profile.map(([q, y]) => {
        const p = path.at(s, q);
        return [p.x, p.y + y, p.z];
      }))));
    }
    for (let i = 0; i < n; i++) this.solids.push({ type: 'hull', kind: 'rail', x: 0, z: 0, points: new Float32Array([S[i], S[i + 1]].flatMap((s) => [-0.3, 0.3].flatMap((q) => {
      const p = path.at(s, q);
      return [p.x, p.y, p.z, p.x, p.y + 0.82, p.z];
    }))) });
  }

  /** The planted strip of an avenue. */
  median(e) {
    const { path, mid } = e.road;
    const [a, b] = [e.from + 5, e.to - 5];
    if (b - a < 20) return;
    const n = Math.ceil((b - a) / 5);
    for (let from = 0; from < n; from += 16) {
      const list = Array.from({ length: Math.min(16, n - from) + 1 }, (_, i) => a + ((b - a) * (from + i)) / n);
      const c = path.at(list[list.length >> 1]);
      const row = (s, prof) => prof.map(([q, y]) => {
        const p = path.at(s, q);
        return [p.x, p.y + y, p.z];
      });
      const m = mid - 0.35;
      const prof = [[-m, 0], [-m + 0.03, KERB], [-m + 0.2, KERB]];
      for (const k of [1, -1]) this.add('kerbs', ribbon(list.map((s) => (k > 0 ? row(s, prof) : row(s, prof.map(([q, y]) => [-q, y]).reverse()))), (x, y, z, i, j) => [list[i], [0, 0.32, 0.6][k > 0 ? j : 2 - j]]), c.x, c.z);
      this.banks.push(ribbon(list.map((s) => row(s, [[-m + 0.2, KERB - 0.02], [m - 0.2, KERB - 0.02]]))));
      this.roll(list.map((s) => row(s, [[-m - 0.1, 0], [-m + 0.12, KERB], [m - 0.12, KERB], [m + 0.1, 0]])), c.x, c.z);
    }
  }

  /** The asphalt where roads meet, and the kerbs round its corners. */
  junction(n) {
    const pts = outlineOf(n);
    if (pts.length < 3) return;
    const ring = pts.filter((p, i) => Math.hypot(p[0] - pts[(i + 1) % pts.length][0], p[2] - pts[(i + 1) % pts.length][2]) > 0.02);
    const tri = THREE.ShapeUtils.triangulateShape(ring.map(([x, , z]) => new THREE.Vector2(x, -z)), []);
    const pos = [];
    for (const [a, b, c] of tri) {
      const [p, q, r] = [ring[a], ring[b], ring[c]];
      const up = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) > 0;
      pos.push(...p, ...(up ? q : r), ...(up ? r : q));
    }
    const key = zoneOf(n.x, n.z);
    (this.land.get(key) || this.land.set(key, []).get(key)).push(...pos);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1).map((v, i) => (i % 2 ? -v / 6 : v / 6)), 2));
    g.computeVertexNormals();
    this.add('asphalt', withWear(g, (x, z) => streetUV(x + z * 0.3, 5.4)), n.x, n.z);
    for (const c of n.corners) this.border(c.line, null, n);
    if (this.paving) this.crossings(n);
  }

  /** Stop lines and zebras. */
  crossings(n) {
    if (n.legs.length < 3) return;
    for (const l of n.legs) {
      const { road } = l.edge;
      const incoming = !road.oneway || !l.out;
      const inner = road.oneway ? -road.edge + 0.4 : road.mid + 0.15; // of the lanes that come in, on the left of the way out
      const bar = (d0, d1, q0, q1) => {
        const p = [legPoint(l, d0, q0), legPoint(l, d0, q1), legPoint(l, d1, q1), legPoint(l, d1, q0)].map((v) => [v.x, v.y + PAINT_Y, v.z]);
        this.add('white', ribbon([[p[0], p[1]], [p[3], p[2]]], (x, y, z) => [x / 2.3, -z / 2.3]), n.x, n.z);
      };
      const { zebra } = l;
      if (zebra) for (let q = -road.edge + 0.7; q < road.edge - 0.5; q += 1.05) if (Math.abs(q + 0.25) > road.mid + 0.2) bar(l.cut + 0.6, l.cut + 4, q, q + 0.5);
      if (incoming && road.kind !== 'circle' && (n.lights || l.minor)) bar(l.cut + (zebra ? 5.2 : 0.5), l.cut + (zebra ? 5.6 : 0.9), road.oneway ? -inner : -inner, road.oneway ? inner : -road.edge + 0.3);
    }
  }

  /** Arrows on the lanes in front of traffic lights. @param lanes from network.js: they know where one may go */
  arrows(lanes) {
    const shape = (points) => THREE.ShapeUtils.triangulateShape(points.map(([a, b]) => new THREE.Vector2(a, b)), []).map((t) => t.map((i) => points[i]));
    const stem = shape([[-0.09, -2.5], [0.09, -2.5], [0.09, 1.1], [-0.09, 1.1]]);
    const side = (k) => [[[0, -0.6], [0, -0.95], [0.62, 0.05], [0.62, 0.4]], [[0.5, 0.75], [0.62, -0.35], [1.12, 0.75]]].flatMap((p) => shape(p.map(([a, b]) => [a * k, b])));
    const PARTS = { straight: shape([[-0.36, 1], [0.36, 1], [0, 2.5]]), right: side(1), left: side(-1) };
    for (const l of lanes) {
      const n = l.leg && this.graph.nodes[l.node];
      if (!n?.lights || l.slip || l.road.lanes.length < 2 || !l.next.length) continue;
      const turns = new Set(l.next.map((w) => w.turn));
      const parts = [...(turns.has('straight') ? stem : shape([[-0.09, -2.5], [0.09, -2.5], [0.09, -0.6], [-0.09, -0.6]])), ...[...turns].flatMap((t) => PARTS[t] || [])];
      for (const back of [9, 31]) {
        const s = l.stop - back;
        if (s < (back > 9 ? 30 : 6)) continue;
        const o = l.at(s);
        if (o.y > 0.4) continue;
        const [fx, fz] = [Math.sin(o.yaw), Math.cos(o.yaw)];
        const pos = parts.flatMap((t) => {
          const p = t.map(([a, b]) => [o.x - fz * a + fx * b, (o.y || 0) + PAINT_Y, o.z + fx * a + fz * b]);
          const up = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) > 0;
          return (up ? p : [p[0], p[2], p[1]]).flat();
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1).map((v) => v / 2.3), 2));
        g.computeVertexNormals();
        this.add('white', g, o.x, o.z);
      }
    }
  }

  lines(e) {
    if (!this.paving) return;
    const { road, from, to } = e;
    const { path, edge, lanes, mid, kind } = road;
    const paint = (q, w, a, b, look = false) => {
      if (b - a < 0.6) return;
      const n = Math.max(1, Math.ceil((b - a) / 4));
      let run = [];
      const flush = () => {
        if (run.length > 1) {
          const m = path.at(run[run.length >> 1]);
          this.add('white', ribbon(run.map((s) => [q - w / 2, q + w / 2].map((o) => {
            const p = path.at(s, o);
            return [p.x, p.y + PAINT_Y, p.z];
          })), (x, y, z) => [x / 2.3, -z / 2.3]), m.x, m.z);
        }
        run = [];
      };
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a) * i) / n;
        const p = path.at(s, q);
        if (look && this.covered(road, p.x, p.y, p.z)) flush();
        else run.push(s);
        if (run.length > 20) {
          flush();
          run = [s];
        }
      }
      flush();
    };
    const dashes = (q, w, a, b, on, off) => {
      for (let s = a; s + on < b; s += on + off) paint(q, w, s, s + on);
    };
    if (kind === 'alley') return;
    const room = (n) => (n && n.legs.length > 2 ? (n.lights || kind === 'local' ? 6 : 1) : 0);
    const [a, b] = [from + room(e.a), to - room(e.b)];
    if (!road.walk) for (const k of [-1, 1]) paint(k * (edge - (kind === 'motorway' ? 1.9 : 0.35)), 0.15, from, to, true);
    // the places by the kerb
    for (const k of [1, -1]) for (const [s0, s1] of road.pockets?.[k] || []) if (s0 >= from && s1 <= to) for (let s = s0; s < s1 + 0.1; s += 6.3) {
      const c = [[s - 0.05, edge], [s + 0.05, edge], [s + 0.05, edge + POCKET - 0.1], [s - 0.05, edge + POCKET - 0.1]].map(([a, q]) => path.at(a, k * q)).map((p) => [p.x, p.y + PAINT_Y, p.z]);
      this.add('white', ribbon(k > 0 ? [[c[0], c[3]], [c[1], c[2]]] : [[c[3], c[0]], [c[2], c[1]]], (x, y, z) => [x / 2.3, -z / 2.3]), c[0][0], c[0][2]);
    }
    if (kind === 'ramp') return;
    if (kind === 'circle') return dashes(0, 0.12, from, to, 2, 3);
    if (mid) for (const k of [-1, 1]) paint(k * (mid + 0.05), 0.12, a, b);
    else if (lanes.length > 1) for (const k of [-0.13, 0.13]) paint(k, 0.11, a, b);
    else {
      const solid = Math.min(18, (b - a) / 4);
      paint(0, 0.12, a, a + solid);
      paint(0, 0.12, b - solid, b);
      dashes(0, 0.12, a + solid + 2, b - solid, kind === 'country' ? 4 : 2, kind === 'country' ? 8 : 4);
    }
    for (let i = 1; i < lanes.length; i++) {
      const q = (lanes[i] + lanes[i - 1]) / 2;
      for (const k of [-1, 1]) {
        const end = Math.min(26, (b - a) / 4);
        const [ca, cb] = kind === 'motorway' ? [a, b] : k > 0 ? [a, b - end] : [a + end, b];
        dashes(k * q, 0.13, ca, cb, kind === 'motorway' ? 5 : 3, kind === 'motorway' ? 8 : 5);
        if (kind !== 'motorway') paint(k * q, 0.13, k > 0 ? b - end + 2 : a, k > 0 ? b : a + end - 2); // nobody changes over any more
      }
    }
  }

  /** The runway. */
  field() {
    const { x0, z0, x1, z1 } = AIRFIELD;
    for (let x = x0; x < x1; x += 80) {
      const rows = Array.from({ length: 11 }, (_, i) => Array.from({ length: 9 }, (_, j) => [x + j * 10, 0, z0 + ((z1 - z0) * (10 - i)) / 10])).map((r) => r);
      this.roll([[[x, 0, z1], [x + 80, 0, z1]], [[x, 0, z0], [x + 80, 0, z0]]], x + 40, (z0 + z1) / 2);
      this.add('asphalt', withWear(ribbon(rows), (px, pz) => streetUV(px, ((pz * 0.7) % 11) - 5.5)), x + 40, (z0 + z1) / 2);
    }
    const bar = (x, z, w, d) => this.add('white', ribbon([[[x, PAINT_Y, z + d], [x + w, PAINT_Y, z + d]], [[x, PAINT_Y, z], [x + w, PAINT_Y, z]]], (a, b, c) => [a / 2.3, -c / 2.3]), x, z);
    const mid = (z0 + z1) / 2;
    for (let x = x0 + 60; x < x1 - 60; x += 40) bar(x, mid - 0.4, 24, 0.8);
    for (const k of [0, 1]) for (let i = 0; i < 12; i++) bar(k ? x1 - 34 : x0 + 8, mid - 34 + i * 6, 26, 2.4);
    // rings to drift round, one of them an eight
    const ring = (x, z, r) => this.add('white', ribbon([r + 0.22, r - 0.22].map((q) => Array.from({ length: 65 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      return [x + Math.sin(a) * q, PAINT_Y, z + Math.cos(a) * q];
    })).reverse(), (a, b, c) => [a / 2.3, -c / 2.3]), x, z);
    for (const r of [9, 24]) ring(x1 - 150, mid, r);
    for (const k of [-1, 1]) for (const r of [8, 20]) ring(x0 + 330 + k * 30, mid - 38, r);
    for (const z of [z0 + 1, z1 - 1.6]) for (let x = x0; x < x1; x += 80) bar(x, z, 80, 0.6);
  }
}

export const roads = ROADS;
