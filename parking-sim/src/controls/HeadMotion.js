// The driver's head in the view from the cabin. It hangs on springs and is moved by what the car
// really does: braking throws it forward, a bend leans it outwards, bumps make it nod, a crash
// jerks it. Plain numbers without rendering. Car axes: x = left, y = up, z = forward.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LIMIT = { x: 0.05, y: 0.025, z: 0.09 }; // metres; keeps the eyes inside the cabin
const SPRING = { x: [12, 0.85], y: [18, 0.6], z: [12, 0.8] }; // stiffness as rad/s, damping
const TURN = [16, 0.28]; // of the jolt after a crash
const HARD = 90; // m/s²: more than that in one step is a crash, see hit()

const rest = () => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, look: 0 });
/** Slides smoothly up to the limit instead of stopping there. */
const soft = (v, limit) => limit * Math.tanh(v / limit);
/** Smooth noise, about -1..1. */
const wobble = (t, k) => (Math.sin(t * 2.1 + k) + Math.sin(t * 3.37 + k * 2.3) + Math.sin(t * 5.03 + k * 4.1)) / 3;

export class HeadMotion {
  constructor() {
    this.reset();
  }

  reset() {
    this.p = { x: 0, y: 0, z: 0 };
    this.v = { x: 0, y: 0, z: 0 };
    this.jolt = { pitch: 0, yaw: 0, roll: 0 };
    this.joltV = { pitch: 0, yaw: 0, roll: 0 };
    this.look = 0;
    this.stun = 0; // 0..1 after a hard crash: the picture blurs for a moment
    this.time = 0;
    this.speed = 0;
    this.old = null;
    this.acc = { x: 0, y: 0, z: 0 };
    this.prev = this.curr = rest();
  }

  /**
   * After every physics step.
   * @param car {v: [left, up, forward] speed in the car's own directions, turn: rad/s to the left,
   *   steer: -1..1, rpm: 0..1 of the red line, shake: how rough the engine runs, rough: 0..1 of the ground}
   */
  step(dt, { v, turn, steer, rpm, shake = 1, rough = 0 }) {
    this.time += dt;
    if (!this.old) this.old = v;
    const [vx, vy, vz] = v;
    const a = {
      x: (vx - this.old[0]) / dt + turn * vz, // the bend itself is an acceleration, too
      y: (vy - this.old[1]) / dt,
      z: (vz - this.old[2]) / dt - turn * vx,
    };
    this.old = v;
    this.speed = Math.abs(vz);
    for (const k of ['x', 'y', 'z']) {
      // the solver's own flicker from step to step is not something a neck would feel
      this.acc[k] += (clamp(a[k], -HARD, HARD) - this.acc[k]) * Math.min(1, dt * 22);
      const [w, d] = SPRING[k];
      this.v[k] += (-this.acc[k] - w * w * this.p[k] - 2 * d * w * this.v[k]) * dt;
      this.p[k] = clamp(this.p[k] + this.v[k] * dt, -0.4, 0.4);
    }
    for (const k of ['pitch', 'yaw', 'roll']) {
      const [w, d] = TURN;
      this.joltV[k] += (-w * w * this.jolt[k] - 2 * d * w * this.joltV[k]) * dt;
      this.jolt[k] += this.joltV[k] * dt;
    }
    this.stun *= Math.exp(-dt * 1.3);
    if (this.stun < 0.01) this.stun = 0;

    // eyes go where the road goes; creeping into a parking place they stay on the bonnet
    const eager = clamp((this.speed - 2) / 6, 0, 1) * (vz > 0 ? 1 : 0);
    this.look += (clamp(turn * 0.2 + steer * 0.05, -0.18, 0.18) * eager - this.look) * (1 - Math.exp(-dt * 2.4));

    const t = this.time;
    const road = clamp(this.speed / 38, 0, 1) * 0.0004 + clamp(this.speed / 9, 0, 1) * rough * 0.004;
    const engine = shake * 0.0001 * (1 + rpm);
    const x = soft(this.p.x, LIMIT.x);
    const y = soft(this.p.y, LIMIT.y);
    const z = soft(this.p.z, LIMIT.z);
    this.prev = this.curr;
    this.curr = {
      x: x + engine * 0.6 * Math.sin(t * 71),
      y: y + 0.0016 * Math.sin(t * 1.5) + engine * Math.sin(t * 83) + road * 1.4 * wobble(t * 4, 1),
      z,
      pitch: z * 0.32 - y * 0.35 + this.jolt.pitch + road * wobble(t * 3.6, 5), // + = down
      yaw: this.jolt.yaw + road * 0.4 * wobble(t * 2.6, 9), // + = to the left
      roll: -x * 0.42 + this.jolt.roll + road * 0.8 * wobble(t * 3, 3), // + = head tilts to the right
      look: this.look,
    };
  }

  /** @param n [left, forward] direction of the push @param v change of speed in m/s */
  hit([left, forward], v) {
    const k = Math.min(1, v / 9);
    if (k < 0.04) return;
    this.v.x -= left * k * 1.1;
    this.v.z -= forward * k * 1.4;
    this.v.y += k * 0.35;
    this.joltV.pitch -= forward * k * 2.6;
    this.joltV.yaw -= left * k * 2.2;
    this.joltV.roll += (left || 0.3) * k * 2;
    if (v > 4) this.stun = Math.max(this.stun, clamp((v - 4) / 8, 0.15, 1));
  }

  /** Where the head is between the last two steps. */
  at(alpha) {
    const { prev, curr } = this;
    const out = {};
    for (const k in curr) out[k] = prev[k] + (curr[k] - prev[k]) * alpha;
    return out;
  }

  /** Extra field of view in degrees: speed opens the picture. */
  get wide() {
    return 7 * clamp((this.speed - 11) / 30, 0, 1);
  }
}

/** Something on a string under the inside mirror: a pendulum that feels the same forces. */
export class Pendulum {
  constructor(length = 0.11, phase = 0) {
    this.rate = 9.81 / length;
    this.phase = phase;
    this.reset();
  }

  reset() {
    this.x = this.z = this.vx = this.vz = 0; // angles: + = to the left, forward
    this.prev = [0, 0];
  }

  /** @param acc acceleration of the car, m/s² {x, z} */
  step(dt, acc) {
    this.prev = [this.x, this.z];
    const drag = 1.5 + this.phase;
    const push = (a) => clamp(a, -25, 25) / 9.81;
    this.vx += (this.rate * (-push(acc.x) * Math.cos(this.x) - Math.sin(this.x)) - drag * this.vx) * dt;
    this.vz += (this.rate * (-push(acc.z) * Math.cos(this.z) - Math.sin(this.z)) - drag * this.vz) * dt;
    this.x = clamp(this.x + this.vx * dt, -1.2, 1.2);
    this.z = clamp(this.z + this.vz * dt, -1.2, 0.75); // the windscreen is in the way
    if (Math.abs(this.x) === 1.2) this.vx *= -0.3;
    if (this.z === 0.75 || this.z === -1.2) this.vz *= -0.3;
  }

  at(alpha) {
    return [this.prev[0] + (this.x - this.prev[0]) * alpha, this.prev[1] + (this.z - this.prev[1]) * alpha];
  }
}
