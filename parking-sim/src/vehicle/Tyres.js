// Which wheels are sliding, and how much: for the marks they leave, their smoke and their squeal.
// This only watches the physics (which has no wheelspin of its own) and never pushes the car.
const G = 9.81;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const FREE = 0.7; // m/s that a tyre creeps in any corner without being heard
const FULL = 6; // m/s of sliding at which rubber burns as much as it can

export class Tyres {
  constructor(spec) {
    this.spec = spec;
    this.driven = { rear: [2, 3], front: [0, 1], all: [0, 1, 2, 3] }[spec.drive];
    this.reset();
  }

  reset() {
    this.rub = [0, 0, 0, 0]; // 0..1, how hard each tyre rubs over the road
    this.over = [0, 0, 0, 0]; // m/s by which its surface runs ahead of the road
    this.at = [null, null, null, null]; // where it touches the road
    this.burnout = false;
  }

  /** Gas and brake together on a standing car: the brakes hold it and the driven wheels spin. */
  wantsBurnout(gas, brake, speed, gear) {
    this.burnout = gas > 0.5 && brake > 0.5 && gear !== 0 && Math.abs(speed) < 1;
    return this.burnout;
  }

  /**
   * After the wheels have been updated.
   * @param sim VehiclePhysics @param fwd its forward direction @param o {force of the engine in newtons, brake 0..1, handbrake, gas}
   */
  update(dt, sim, fwd, { force, brake, handbrake, gas }) {
    const { spec } = this;
    const c = sim.controller;
    const v = sim.body.linvel();
    const w = sim.body.angvel();
    const m = sim.body.translation();
    const flat = Math.hypot(fwd.x, fwd.z) || 1;
    const [fx, fz] = [fwd.x / flat, fwd.z / flat];
    const spinners = this.burnout && this.driven.length === 4 ? [2, 3] : this.driven;
    for (let i = 0; i < 4; i++) {
      const at = c.wheelIsInContact(i) ? c.wheelContactPoint(i) : null;
      this.at[i] = at && { x: at.x, y: at.y, z: at.z };
      const pulling = spinners.includes(i) && !(handbrake && i > 1);
      // more pull than the tyre can hold; pulling away, the weight goes to the rear
      let spin = 0;
      if (this.burnout) spin = pulling ? (0.45 + 0.55 * gas) * 11 : 0;
      else if (pulling && Math.abs(sim.speed) < 16) {
        const grip = (i < 2 ? spec.grip.front * 0.86 : spec.grip.rear * 1.12) * sim.grip * ((spec.mass * G) / 4);
        const excess = Math.abs(force) / this.driven.length / grip - 0.72;
        spin = clamp(excess * 18, 0, 9) * (1 - Math.abs(sim.speed) / 16);
      }
      spin *= sim.reverse ? -1 : 1;
      this.over[i] += (spin - this.over[i]) * Math.min(1, dt * (Math.abs(spin) > Math.abs(this.over[i]) ? 7 : 5));
      let rub = 0;
      if (at) {
        const [rx, rz] = [at.x - m.x, at.z - m.z];
        const [vx, vz] = [v.x + w.y * rz, v.z - w.y * rx]; // of this corner of the car
        const s = c.wheelSteering(i) || 0;
        const [wx, wz] = [fx * Math.cos(s) + fz * Math.sin(s), fz * Math.cos(s) - fx * Math.sin(s)];
        const along = vx * wx + vz * wz;
        const side = Math.max(0, Math.abs(vx * wz - vz * wx) - FREE - Math.abs(along) * 0.035);
        const locked = handbrake && i > 1 ? Math.abs(along) : 0;
        // the brakes hold a wheel just short of locking: a faint line
        const braked = brake > 0.82 && Math.abs(along) > 4 ? 2.1 * Math.min(1, (brake - 0.82) / 0.12) : 0;
        rub = clamp((Math.hypot(side, Math.max(locked, braked, Math.abs(this.over[i]))) - 0.4) / FULL, 0, 1);
      }
      this.rub[i] = rub > this.rub[i] ? rub : Math.max(rub, this.rub[i] - dt * 4);
    }
  }

  /** The loudest of the four. */
  get most() {
    return Math.max(...this.rub);
  }
}
