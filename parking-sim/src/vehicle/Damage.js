// What crashes do to a car: dents, scuffs, a weaker engine and wheels that pull to one side.
// Plain numbers in car space (x left, y up, z forward), no rendering, so the tests run it in Node.
//
// Every dent is a smooth field over the whole car. All parts are moved by the same field, so lamps,
// bumpers and glass stay together with the panels around them.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (v) => {
  const k = clamp(v, 0, 1);
  return k * k * (3 - 2 * k);
};

const MAX_HITS = 18;
const CAP = 0.3; // no point moves further than this, metres
const TALL = 0.6; // how far a dent reaches up and down

export const SCUFF = 0.35; // change of speed in m/s that starts to leave marks
export const dentDepth = (v) => clamp(0.028 * (v - 0.8), 0, 0.27);
/** Percent of the car's condition that a hit costs. */
export const lossOf = (v) => (v < 0.7 ? 0.3 : 0.5 + 2.2 * (v - 0.7) ** 1.3);

export class Damage {
  constructor(spec) {
    this.spec = spec;
    this.repair();
  }

  repair() {
    this.hits = [];
    this.loss = 0;
    this.engine = 0; // 0..1
    this.pull = 0; // radians of steering, + = left
    this.zones = { front: 0, rear: 0, left: 0, right: 0 }; // 0..1, for the picture of the car
  }

  /** Condition in percent. */
  get health() {
    return Math.round(100 - clamp(this.loss, 0, 100));
  }

  /** Share of the engine's force that is left; the car can always limp to the garage. */
  get power() {
    return 1 - 0.6 * this.engine;
  }

  get smoke() {
    return smooth((this.engine - 0.35) / 0.65);
  }

  /**
   * @param impact {n: [x, z] direction of the push, s0: where the surface is along n,
   *   u0, u1: the touched stretch across n, y: height, v: change of speed in m/s, time}
   * @returns the dent that is new or has grown, or null when nothing can be seen
   */
  add({ n, s0, u0, u1, y, v, time }) {
    if (v < SCUFF) return null;
    // a crash takes several steps of the physics: they make one dent
    let hit = this.hits.find((h) => time - h.time < 0.25 && h.n[0] * n[0] + h.n[1] * n[1] > 0.8 && u0 < h.u1 + 0.4 && u1 > h.u0 - 0.4);
    const before = hit ? hit.v : 0;
    if (hit) {
      hit.v += v;
      hit.u0 = Math.min(hit.u0, u0);
      hit.u1 = Math.max(hit.u1, u1);
    } else {
      hit = { n, s0, u0, u1, y: clamp(y, 0.4, 0.95), v, seed: this.hits.length * 1.7 };
      if (this.hits.length >= MAX_HITS) {
        // the slightest one makes room
        const weak = this.hits.reduce((a, b) => (b.v < a.v ? b : a));
        if (weak.v > v) return null;
        this.hits.splice(this.hits.indexOf(weak), 1);
        this.stale = true; // the shape has to be made anew
      }
      this.hits.push(hit);
    }
    hit.time = time;
    hit.depth = dentDepth(hit.v);
    hit.r = 0.4 + 0.02 * Math.min(12, hit.v);
    hit.reach = 0.55 + 0.6 * Math.abs(hit.n[1]); // doors stop earlier than bonnets
    hit.mark = clamp(0.3 + hit.v / 8, 0, 1);

    const loss = lossOf(hit.v) - (before ? lossOf(before) : 0);
    this.loss += loss;
    const [nx, nz] = hit.n;
    const zone = (name, k) => (this.zones[name] = clamp(this.zones[name] + (Math.max(0, k) * loss) / 28, 0, 1));
    zone('front', -nz);
    zone('rear', nz);
    zone('left', -nx);
    zone('right', nx);
    this.engine = clamp(this.engine + (Math.max(0, -nz) * loss) / 60, 0, 1);

    // a hard knock at a front wheel bends the steering
    const u = (hit.u0 + hit.u1) / 2;
    const x = nx * hit.s0 + nz * u;
    const z = nz * hit.s0 - nx * u;
    if (hit.v > 3 && z - this.spec.axles > this.spec.wheelbase / 2 - 0.7 && Math.abs(x) > 0.3) {
      this.pull = clamp(this.pull + Math.sign(x) * 0.004 * (hit.v - Math.max(3, before)), -0.045, 0.045);
    }
    return hit;
  }

  /** How much of a dent is felt at a point, 0..1. */
  static weight(h, x, y, z) {
    const [nx, nz] = h.n;
    const s = x * nx + z * nz - h.s0;
    if (s > h.reach) return 0;
    const u = x * nz - z * nx;
    const d = Math.max(0, h.u0 - u, u - h.u1) / h.r;
    const e = Math.abs(y - h.y) / TALL;
    if (d >= 1 || e >= 1) return 0;
    return smooth(1 - Math.max(0, s) / h.reach) * smooth(1 - d) * smooth(1.25 - 1.25 * e);
  }

  /** Bodywork gives way less around the wheels, which are hard. */
  guard(x, y, z) {
    const { wheelRadius: R, wheelbase, trackHalf, axles } = this.spec;
    const d = Math.hypot(Math.abs(z - axles) - wheelbase / 2, y - R);
    const near = 1 - smooth((d - R) / 0.5);
    return 1 - 0.6 * near * smooth((Math.abs(x) - trackHalf + 0.45) / 0.25);
  }

  /** Writes where the point (x, y, z) of the undamaged car is moved to (dx, dy, dz) and how scuffed it is. */
  at(x, y, z, out) {
    let [dx, dy, dz, mark, most] = [0, 0, 0, 0, 0];
    for (const h of this.hits) {
      const w = Damage.weight(h, x, y, z);
      if (!w) continue;
      mark = Math.max(mark, h.mark * w);
      if (!h.depth) continue;
      // crumpled sheet metal: uneven across the dent, with a few folds on top
      const k = h.seed;
      const u = x * h.n[1] - z * h.n[0];
      const fold = 0.3 * Math.sin(u * 4.3 + k) + 0.16 * Math.sin(u * 13 + y * 9 - k) + 0.12 * Math.sin(y * 17 + u * 5 + k);
      const push = h.depth * w * (1 + fold);
      dx += h.n[0] * push;
      dz += h.n[1] * push;
      most += push ** 4;
      // bonnet and boot lid buckle upwards
      const s = clamp((x * h.n[0] + z * h.n[1] - h.s0) / h.reach, 0, 1);
      dy += h.depth * w * 1.3 * s * Math.abs(h.n[1]) * smooth((y - 0.55) / 0.3);
    }
    // a second crash in the same place makes the dent a little deeper, not twice as deep
    const l = Math.hypot(dx, dy, dz);
    const deep = Math.min(l, 1.05 * most ** 0.25);
    const g = l ? this.guard(x, y, z) * (Math.min(CAP, deep) / l) : 0;
    out.dx = dx * g;
    out.dy = dy * g;
    out.dz = dz * g;
    out.mark = mark;
    return out;
  }
}
