// The four tyres: the only things that move the car. Each one is a ring of rubber hairs that bend where the
// wheel and the road do not go the same way. A little bending gives grip, up to a peak; beyond it the hairs
// let go one after the other and the tyre slides, with less grip and in the direction of the slide. Pulling
// and cornering share the same rubber, so gas in a bend takes the tail away, and lifting brings it back.
// The wheels turn for themselves between the engine, the brakes and the road.
import { compoundById } from './compounds.js';
import { modeById, tailGrip, tailSplit } from './modes.js';

const PARTS = 16; // rubber is stiff: it is worked out in finer steps than the body
const G = 9.81;
const PEAK = [0.11, 0.145]; // slip along and across at which a road tyre holds best
const LENGTH = [0.22, 0.36]; // metres it rolls until the hairs are bent
const ALONG = 1.1; // tyres pull a little better than they corner
const DAMPING = 20; // 1/s
const LOAD = 0.09; // twice the load gives this much less than twice the grip
const INERTIA = 1.3; // kg m² of a wheel
const GEARS = 1.1; // what hangs on a driven one
const FREE = 0.45; // m/s of sliding that is not heard
const FULL = 6; // m/s of sliding at which rubber burns as much as it can
const LIMP = 0.2; // rolling resistance without air, of the load
const BURNT = 0.3; // grip of rubber that spins in its own smoke
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Shape of the grip: rises, 1 at slip 1, then falls towards `after`. */
export function gripCurve(after) {
  const c = 2 - (2 / Math.PI) * Math.asin(after); // sin(c * 90°) = after
  const b = Math.tan(Math.PI / 2 / c);
  return (s) => Math.sin(c * Math.atan(b * s));
}

export class Tyres {
  constructor(spec) {
    this.spec = spec;
    this.driven = { rear: [2, 3], front: [0, 1], all: [0, 1, 2, 3] }[spec.drive];
    this.kind = compoundById(spec.tyres);
    const front = 0.5 + spec.comForward / spec.wheelbase;
    this.rest = [front, front, 1 - front, 1 - front].map((k) => (spec.mass * G * k) / 2);
    // engine torque: how much of it goes to each axle
    const split = spec.drive === 'rear' ? 0 : spec.drive === 'front' ? 1 : (spec.split ?? 0.4);
    this.engine = split;
    this.loose = 0; // how easily the tail lets go, see TAIL
    this.setMode(modeById());
    // engines and brakes are given as what they do to the car; they have to turn the wheels as well
    this.heavy = 1 + (4 * INERTIA + this.driven.length * GEARS) / (spec.mass * spec.wheelRadius ** 2);
    this.worn = [0, 0, 0, 0]; // 0..1, see Rubber
    this.limp = [0, 0, 0, 0]; // 0..1, how much air is missing
    this.wheels = [0, 1, 2, 3].map(() => ({}));
    this.reset();
  }

  /** What the mode and the driver's setting make of the rear tyres and of the all-wheel drive. */
  setMode(mode) {
    const { kind, spec, loose } = this;
    this.mode = mode;
    const rear = gripCurve(mode.after ? Math.max(mode.after, kind.after) : kind.after);
    const front = gripCurve(kind.after);
    this.curve = [front, front, rear, rear];
    this.peak = [mode.peak[0], mode.peak[0], mode.peak[1], mode.peak[1]].map((k) => PEAK.map((p) => p * kind.peak * k));
    this.own = [1, 1, mode.rear, mode.rear];
    const side = tailGrip(loose) * mode.side[1];
    this.aside = [mode.side[0], mode.side[0], side, side];
    const part = spec.drive === 'all' ? this.engine * tailSplit(loose) * mode.share : this.engine;
    this.split = [part, 1 - part];
  }

  /** @param n steps from -TAIL to TAIL */
  tail(n) {
    this.loose = n;
    this.setMode(this.mode);
  }

  reset() {
    this.rub = [0, 0, 0, 0]; // 0..1, how hard each tyre rubs over the road
    this.over = [0, 0, 0, 0]; // m/s by which its surface runs ahead of the road
    this.at = [null, null, null, null]; // where it touches the road
    this.burnout = false;
    for (const w of this.wheels) Object.assign(w, { turn: 0, x: 0, y: 0, jx: 0, jy: 0, slip: 0, side: 0, along: 0 });
  }

  /** Gas and brake together on a standing car: the brakes hold it and the driven wheels spin. */
  wantsBurnout(gas, brake, speed, gear) {
    this.burnout = gas > 0.5 && brake > 0.5 && gear !== 0 && Math.abs(speed) < 1;
    return this.burnout;
  }

  /** How fast the driven wheels turn, as a speed over the road, m/s: this is what the engine feels. */
  get pace() {
    return (this.driven.reduce((a, i) => a + this.wheels[i].turn, 0) / this.driven.length) * this.spec.wheelRadius;
  }

  /** The most that a tyre can hold now, in newtons. @param grip of the road */
  hold(i, load, grip, soft) {
    const { spec, kind, rest } = this;
    const own = i < 2 ? spec.grip.front : spec.grip.rear;
    const more = clamp(load / rest[i] - 1, -1, 1.6);
    // little tread is left: a bit less on a dry road, much less on a wet one; without air it folds over
    const worn = this.worn[i] ** 1.5 * (grip < 1 ? 0.3 : 0.15);
    return own * (1 - worn) * (1 - 0.42 * this.limp[i]) * this.own[i] * kind.grip * grip * (grip < 1 ? kind.wet : 1) * (soft ? kind.soft : 1) * (1 - LOAD * more) * load;
  }

  /**
   * Works out what the road does to the car during one step.
   * @param car {along, side, yaw: speeds of the centre of mass, mass, inertia}
   * @param o {places: [{f, l}] of the wheels from the centre of mass, angle: [4] steering, load: [4], grip, soft: [4],
   *   torque: of the engine at the wheels, brake: [4] and hand: [4] N m, slack: slip that the traction control allows, gas}
   * @returns impulses [{f, l}] at the wheels, in the plane of the road
   */
  solve(dt, car, o) {
    const { spec, wheels, driven, burnout } = this;
    const R = spec.wheelRadius;
    const h = dt / PARTS;
    let { along: vf, side: vl, yaw } = car;
    const spinners = burnout && driven.length === 4 ? [2, 3] : driven;
    const cos = o.angle.map(Math.cos);
    const sin = o.angle.map(Math.sin);
    const most = wheels.map((_, i) => this.hold(i, o.load[i], o.grip, o.soft[i]) * (burnout && spinners.includes(i) ? BURNT : 1));
    const pull = [0, 0, 0, 0];
    const out = wheels.map(() => ({ f: 0, l: 0 }));
    const way = Math.sign(o.torque) || 1;
    const floor = 7 + 9 * smooth(o.gas, 0.7, 1); // the control is blind at walking pace: a hard start leaves marks
    for (let n = 0; n < PARTS; n++) {
      this.share(o.torque, pull, spinners);
      let [sf, sl, st] = [0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        const p = o.places[i];
        const [cf, cl] = [vf - yaw * p.l, vl + yaw * p.f]; // of this corner of the car
        const vx = cf * cos[i] + cl * sin[i];
        const vy = cl * cos[i] - cf * sin[i];
        const surface = w.turn * R;
        // bend the hairs, let those go that have rolled out from under the wheel
        const v = Math.max(Math.abs(surface), Math.hypot(vx, vy));
        const [x0, y0] = [w.x, w.y];
        w.x = (x0 + (vx - surface) * h) / (1 + (v * h) / LENGTH[0]);
        w.y = (y0 + vy * h) / (1 + (v * h) / LENGTH[1]);
        const [sx, sy] = [w.x / LENGTH[0] / this.peak[i][0], w.y / LENGTH[1] / (this.peak[i][1] * (1 + 1.2 * this.limp[i]))];
        const s = Math.hypot(sx, sy);
        let [fx, fy] = [0, 0];
        const max = most[i];
        if (max > 0) {
          const k = s > 1e-6 ? (max * this.curve[i](s)) / s : 0;
          // rubber also dampens while it bends, until it slides
          const calm = (Math.max(0, 1 - s) * DAMPING * o.load[i]) / G / h;
          fx = -k * sx * ALONG - calm * 0.3 * (w.x - x0);
          fy = -k * sy * this.aside[i] - calm * (w.y - y0);
          const f = Math.hypot(fx / ALONG, fy);
          if (f > max) {
            fx *= max / f;
            fy *= max / f;
          }
        } else w.x = w.y = 0;

        // the wheel between engine, brakes and road
        let drive = pull[i];
        if (drive) {
          const ahead = (surface - vx) * way;
          drive *= burnout ? clamp((4 + 8 * o.gas - ahead) / 2, 0, 1) : clamp(1 - (ahead / Math.max(floor, Math.abs(vx)) - o.slack) / 0.09, 0, 1);
        }
        const inertia = INERTIA + (driven.includes(i) ? GEARS : 0);
        let turn = w.turn + ((drive - fx * R) * h) / inertia;
        // the brakes let go a little when a wheel is about to lock
        const behind = (Math.abs(vx) - surface * Math.sign(vx)) / Math.max(1, Math.abs(vx));
        const abs = Math.abs(vx) > 1.6 ? clamp(1 - (behind - this.mode.lock * this.kind.peak) / 0.06, 0, 1) : 1;
        const slow = ((o.brake[i] * abs + o.hand[i] + this.limp[i] * LIMP * o.load[i] * R) * h) / inertia;
        turn = Math.abs(turn) <= slow ? 0 : turn - Math.sign(turn) * slow;
        w.turn = turn;

        const [ff, fl] = [fx * cos[i] - fy * sin[i], fx * sin[i] + fy * cos[i]];
        out[i].f += ff * h;
        out[i].l += fl * h;
        sf += ff;
        sl += fl;
        st += p.f * fl - p.l * ff;
        if (n === PARTS - 1) Object.assign(w, { along: vx, side: vy, slip: s });
      }
      vf += (sf / car.mass) * h;
      vl += (sl / car.mass) * h;
      yaw += (st / car.inertia) * h;
    }
    return out;
  }

  /** The differentials: half to each side, more to the wheel that turns more slowly. */
  share(torque, pull, spinners) {
    const { wheels, split, driven } = this;
    pull.fill(0);
    let [front, rear] = [torque * split[0], torque * split[1]];
    if (spinners.length < driven.length) [front, rear] = [0, torque];
    else if (driven.length === 4) {
      const lock = 60 + 0.18 * Math.abs(torque);
      const t = clamp((wheels[0].turn + wheels[1].turn - wheels[2].turn - wheels[3].turn) * 30, -lock, lock);
      front -= t;
      rear += t;
    }
    for (const [a, t] of [[0, front], [2, rear]]) {
      if (!spinners.includes(a)) continue;
      const lock = 50 + (a && this.spec.drive !== 'front' ? 0.4 : 0.15) * Math.abs(t);
      const d = clamp((wheels[a].turn - wheels[a + 1].turn) * 40, -lock, lock) / 2;
      pull[a] = t / 2 - d;
      pull[a + 1] = t / 2 + d;
    }
  }

  /** For the marks, the smoke and the squeal. @param spots [4] where the wheels touch the road, or null */
  listen(dt, spots, { brake, handbrake }) {
    const R = this.spec.wheelRadius;
    this.wheels.forEach((w, i) => {
      this.at[i] = spots[i];
      this.over[i] = w.turn * R - w.along;
      let rub = 0;
      if (spots[i]) {
        const v = Math.hypot(w.along, w.side);
        const free = FREE + v * 0.11 * this.kind.peak; // what the hairs do without sliding
        // the brakes hold a wheel just short of locking: a faint line
        const braked = brake > 0.82 && v > 4 && !handbrake ? 2.1 * Math.min(1, (brake - 0.82) / 0.12) - 0.4 : 0;
        rub = clamp(Math.max(Math.hypot(this.over[i], w.side) - free, braked) / FULL, 0, 1);
        if (braked && Math.abs(w.side) < 1) rub = Math.min(rub, 0.29);
      }
      this.rub[i] = rub > this.rub[i] ? rub : Math.max(rub, this.rub[i] - dt * 4);
    });
  }

  /** The loudest of the four. */
  get most() {
    return Math.max(...this.rub);
  }
}
