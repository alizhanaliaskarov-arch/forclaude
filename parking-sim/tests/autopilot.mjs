// Finds a way into the parking place and drives it with the real car.
// The search runs backwards, from the place to the start (hybrid A*), so the tight end is exact.

let spec, L, REAR, CURVES;
/** Call this first: the car that all routes are for. */
export function useCar(s) {
  spec = s;
  L = s.wheelbase;
  REAR = L / 2 - s.axles; // the rear axle is this far behind the middle
  // a very short car could turn on the spot, faster than its wheel can be straightened: go easy on it
  const tight = Math.min(Math.tan(s.steer.max * 0.88) / L, 0.27);
  CURVES = [-1, -0.5, 0, 0.5, 1].map((k) => k * tight);
}
const STEP = 0.5;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

class Heap {
  a = [];
  push(k, v) {
    const { a } = this;
    let i = a.push([k, v]) - 1;
    while (i && a[(i - 1) >> 1][0] > a[i][0]) {
      const p = (i - 1) >> 1;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const { a } = this;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ; ) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++;
        if (a[c][0] >= a[i][0]) break;
        [a[c], a[i]] = [a[i], a[c]];
        i = c;
      }
    }
    return top?.[1];
  }
}

/** Is a car-shaped box free at this pose (rear axle)? @param y height of the floor */
export function makeProbe(physics, body, margin, y = 0) {
  const R = physics.R;
  const shape = (m) => new R.ConvexPolyhedron(new Float32Array(spec.outline.flatMap(([z, w]) => [-1, 1].flatMap((s) => [spec.levels[0] + 0.03, spec.levels[3] - 0.03].flatMap((y) => [s * (w + m), y, z + Math.sign(z) * m])))));
  const hull = shape(margin);
  const round = new R.Cylinder(0.6, 0.85);
  const wheels = new R.Cuboid(spec.trackHalf + 0.1, 0.05, L / 2 + Math.abs(spec.axles) + spec.wheelRadius); // they stay off kerbs and wheel stops
  const solid = (c) => !physics.low.has(c.handle);
  const hit = (p, q, s) => physics.world.intersectionWithShape(p, q, s, undefined, undefined, undefined, body, solid);
  return {
    car: (x, z, a) => {
      const [cx, cz, q] = [x + Math.sin(a) * REAR, z + Math.cos(a) * REAR, { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }];
      return !hit({ x: cx, y, z: cz }, q, hull) && !physics.world.intersectionWithShape({ x: cx, y: y + 0.08, z: cz }, q, wheels, undefined, undefined, undefined, body);
    },
    point: (x, z) => !physics.world.intersectionWithShape({ x, y: y + 0.65, z }, { x: 0, y: 0, z: 0, w: 1 }, round, undefined, undefined, undefined, body),
  };
}

/** Distance from every cell to `to` for a small disc, stopping once `from` is reached with room to spare. */
function flood(probe, to, from) {
  const G = 0.8;
  const key = (i, j) => i * 100003 + j;
  const dist = new Map();
  const heap = new Heap();
  const cell = (p) => [Math.round(p.x / G), Math.round(p.z / G)];
  const s = cell(to);
  dist.set(key(...s), 0);
  heap.push(0, [...s, 0]);
  let limit = Infinity;
  const goal = key(...cell(from));
  const free = new Map();
  for (let n; (n = heap.pop()); ) {
    const [i, j, d] = n;
    if (d > dist.get(key(i, j))) continue;
    if (key(i, j) === goal) limit = d + 14;
    if (d > limit || d > 320) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const k = key(i + di, j + dj);
      const e = d + Math.hypot(di, dj) * G;
      if (e >= (dist.get(k) ?? Infinity)) continue;
      if (!free.has(k)) {
        const [x, z] = [(i + di) * G, (j + dj) * G];
        free.set(k, [from, to].some((p) => Math.hypot(p.x - x, p.z - z) < 3) || probe.point(x, z));
      }
      if (!free.get(k)) continue;
      dist.set(k, e);
      heap.push(e, [i + di, j + dj, e]);
    }
  }
  return (x, z) => dist.get(key(Math.round(x / G), Math.round(z / G))) ?? Infinity;
}

/** From pose `a` back to somewhere near pose `b` (rear axle poses). Returns the way from b to a. */
function search(probe, a, b, near, allowed = () => true, cap = 260000) {
  const h2 = flood(probe, b, a);
  const id = (x, z, t, dir) => `${Math.round(x / 0.4)},${Math.round(z / 0.4)},${Math.round((wrap(t) + Math.PI) / 0.1)},${dir}`;
  const heap = new Heap();
  const best = new Map();
  heap.push(0, { ...a, g: 0, dir: 0, k: 0, from: null });
  for (let n, count = 0; (n = heap.pop()) && count < cap; count++) {
    if (near(n)) {
      const way = [];
      for (let p = n; p.from; p = p.from) way.push({ x: p.x, z: p.z, yaw: p.yaw, dir: -p.dir, k: p.k });
      return { way, end: { x: a.x, z: a.z, yaw: a.yaw }, start: n };
    }
    for (const dir of [1, -1]) {
      for (const k of CURVES) {
        const s = dir * STEP;
        const m = n.yaw + (k * s) / 2;
        const x = n.x + Math.sin(m) * s;
        const z = n.z + Math.cos(m) * s;
        const yaw = n.yaw + k * s;
        // forward is what the finished route drives; prefer few changes and gentle steering
        const g = n.g + STEP * (dir > 0 ? 1.5 : 1) + (n.dir && dir !== n.dir ? 5 : 0) + Math.abs(k) * 0.4 + Math.abs(k - n.k) * 0.9;
        const key = id(x, z, yaw, dir);
        if (g >= (best.get(key) ?? Infinity)) continue;
        const h = h2(x, z);
        if (h === Infinity || !allowed(x, z) || !probe.car(x, z, yaw)) continue;
        best.set(key, g);
        heap.push(g + h * 1.15, { x, z, yaw, g, dir, k, from: n });
      }
    }
  }
  return null;
}

const rearOf = (p) => ({ x: p.x - Math.sin(p.yaw) * REAR, z: p.z - Math.cos(p.yaw) * REAR, yaw: p.yaw });

/**
 * `slack`: how far beside the start the route may begin; the driver steers onto it.
 * The whole route as a list of {x, z, yaw, dir, k}: drive in direction dir with curvature k from there. */
export function plan(probe, start, gates, target, mode, slack = 1) {
  let goal = rearOf({ ...target, yaw: target.yaw + (mode === 'tail' ? Math.PI : 0) });
  const [ts, tc] = [Math.sin(target.yaw), Math.cos(target.yaw)];
  const end = goal;
  // nobody drives over the wheel stop to come back again
  const allowed = (x, z) => {
    const [dx, dz] = [x - end.x, z - end.z];
    const deep = dx * ts + dz * tc;
    return Math.abs(dx * tc - dz * ts) > target.w / 2 || deep < 0.02 || deep > 5 || target.l > 6;
  };
  const legs = [];
  for (const g of [...gates].reverse()) {
    const c = rearOf(g);
    const leg = search(probe, goal, c, (n) => {
      if (!n.from) return false;
      const place = (q) => {
        const px = q.x + Math.sin(q.yaw) * REAR - g.x;
        const pz = q.z + Math.cos(q.yaw) * REAR - g.z;
        return [px * Math.sin(g.yaw) + pz * Math.cos(g.yaw), px * Math.cos(g.yaw) - pz * Math.sin(g.yaw)];
      };
      const [along, side] = place(n); // just before the gate, and the next step goes through it
      return along < 0 && place(n.from)[0] >= 0 && Math.abs(side) < g.w / 2 - 0.3 && Math.abs(wrap(n.yaw - g.yaw)) < 0.6 && n.dir <= 0;
    }, allowed);
    if (!leg) return null;
    legs.unshift(leg);
    goal = { x: leg.start.x, z: leg.start.z, yaw: leg.start.yaw };
  }
  const s = rearOf(start);
  const leg = search(probe, goal, s, (n) => {
    const [dx, dz, sn, cs] = [n.x - s.x, n.z - s.z, Math.sin(s.yaw), Math.cos(s.yaw)];
    return Math.abs(dx * sn + dz * cs) < 0.4 && Math.abs(dx * cs - dz * sn) < (gates.length ? 0.4 : 0.2) * slack && Math.abs(wrap(n.yaw - s.yaw)) < 0.06 * slack;
  }, allowed);
  if (!leg) return null;
  legs.unshift(leg);
  const way = legs.flatMap((l) => l.way);
  way.push({ ...legs[legs.length - 1].end, dir: 0, k: 0 });
  return way;
}

/** Splits the route where the driving direction changes. */
export function legsOf(way) {
  const legs = [];
  for (let i = 0; i < way.length - 1; i++) {
    const p = way[i];
    const last = legs[legs.length - 1];
    if (!last || last.dir !== p.dir) {
      if (last) last.pts.push(p);
      legs.push({ dir: p.dir, pts: [p] });
    } else last.pts.push(p);
  }
  legs[legs.length - 1]?.pts.push(way[way.length - 1]);
  return legs;
}

/** Follows the route. Call step() for the input of the next physics step. */
export class Driver {
  /** @param haste below 1 it goes slower than usual, and steers more exactly */
  constructor(way, haste = 1) {
    this.haste = haste;
    this.legs = legsOf(way);
    this.leg = 0;
    this.i = 0;
  }

  step(pose) {
    const leg = this.legs[this.leg];
    const stop = { throttle: 0, brake: 1, steer: this.steer || 0, handbrake: false, autoReverse: false, reverse: leg ? leg.dir < 0 : this.wasReverse };
    if (!leg) return stop;
    this.wasReverse = leg.dir < 0;
    const p = rearOf(pose);
    const { pts, dir } = leg;
    const along = (q, r) => (r.x - q.x) * Math.sin(q.yaw) * dir + (r.z - q.z) * Math.cos(q.yaw) * dir;
    while (this.i < pts.length - 2 && along(pts[this.i + 1], p) > 0) this.i++;
    const a = pts[this.i];
    const b = pts[this.i + 1];
    const t = Math.max(0, Math.min(1, along(a, p) / STEP));
    const left = along(p, pts[pts.length - 1]) * 1; // straight-line rest of the last bit
    const rest = (pts.length - 2 - this.i) * STEP + (this.i === pts.length - 2 ? left : (1 - t) * STEP);
    if (rest < 0.04) {
      if (Math.abs(pose.speed) < 0.1) {
        this.leg++;
        this.i = 0;
        this.wait = 25;
      }
      return stop;
    }
    const yaw = a.yaw + wrap(b.yaw - a.yaw) * t;
    const rx = a.x + (b.x - a.x) * t;
    const rz = a.z + (b.z - a.z) * t;
    const e = (p.x - rx) * Math.cos(yaw) - (p.z - rz) * Math.sin(yaw); // + = left of the route
    const turn = wrap(p.yaw - yaw);
    const before = this.i === 0 && along(a, p) < -0.05; // not on the route yet
    const at = (d) => pts[Math.min(pts.length - 2, this.i + Math.floor(t + d / STEP))].k;
    const ahead = before ? 0 : at(0.22 * Math.abs(pose.speed)); // the rack needs time to turn
    const bend = Math.max(...[0, 0.5, 1, 1.5, 2].map((d) => Math.abs(at(d))));
    const k = ahead - 0.8 * e - dir * 1.6 * turn;
    this.steer = Math.max(-1, Math.min(1, Math.atan(k * L) / spec.steer.max));
    if (this.wait > 0) {
      this.wait--; // turn the wheel before setting off
      return { ...stop, steer: this.steer };
    }
    const goal = Math.min((bend > 0.05 || dir < 0 ? 1.1 : 2.6) * this.haste, Math.sqrt(2 * 0.7 * rest) + 0.08);
    const v = pose.speed * dir;
    const u = goal - v;
    return { throttle: Math.max(0, Math.min(0.5, u * 0.5 + 0.06)), brake: u < -0.25 ? Math.min(0.5, -u * 0.35) : 0, steer: this.steer, handbrake: false, autoReverse: false, reverse: dir < 0 };
  }
}
