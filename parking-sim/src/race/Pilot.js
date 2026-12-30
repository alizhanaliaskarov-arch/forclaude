// Drives a car along a line as fast as the bends allow, around whoever is in the way.
// Used by the rivals in a race and by the tests.
import { modeById, wheelFor } from '../vehicle/modes.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Pilot {
  /**
   * @param line from track.js @param spec of the car
   * @param skill 1 = everything the tyres give @param pace below 1: slower than it could, everywhere
   * @param s where on the line it starts @param room metres it may leave the line for passing
   * @param base metres beside the line where it drives by itself @param soft how much less gas it gives in a bend
   */
  constructor(line, spec, { skill = 0.9, pace = 1, s = 0, back = false, top = 70, grip = 8.6, wet = 1, room = 2.6, base = 0, gas, soft = 0.25, mode = modeById() } = {}) {
    Object.assign(this, { line, spec, s, back, room, skill, base, soft, mode, wet });
    const tall = spec.comHeight > 0.55 ? 0.85 : 1;
    this.speeds = line.speeds(grip * wet * tall * skill ** 1.5, 7.4 * wet * skill, top).map((v) => v * pace);
    this.gas = gas ?? (pace === 1 ? 1 : 0.2 + 0.7 * pace); // of the pedal
    this.ease = 1; // set from outside to let somebody catch up
    this.offset = base; // metres beside the line, + = left
    this.stuck = this.away = 0;
  }

  /**
   * @param pose {x, z, yaw, speed} @param others [{x, z, yaw, speed}] @param limit m/s for this moment
   * @returns input for VehiclePhysics.step
   */
  drive(dt, pose, others = [], limit = Infinity) {
    const { line, spec, back } = this;
    const v = Math.abs(pose.speed);
    const yaw = back ? pose.yaw + Math.PI : pose.yaw;
    const half = spec.wheelbase / 2 - spec.axles;
    const [x, z] = [pose.x - Math.sin(pose.yaw) * half, pose.z - Math.cos(pose.yaw) * half]; // rear axle
    const here = line.locate(pose.x, pose.z, this.s);
    this.s = here.s;
    this.side = here.side;

    // somebody in front: pass on the side with more room, or wait behind
    const far = line.index(this.s + 6);
    const [most, least] = [Math.min(this.room, line.left?.[far] ?? 0), -Math.min(this.room, line.right?.[far] ?? 0)];
    // nobody starts passing just before a bend or in it: there everybody needs the whole street
    let tight = false;
    for (let d = 0; d < 10 + v * 1.1 && !tight; d += 4) tight = Math.abs(line.at(this.s + d).bend) > 0.016;
    let want = this.base;
    let slow = Infinity;
    for (const o of others) {
      const [dx, dz] = [o.x - pose.x, o.z - pose.z];
      if (Math.abs(dx) + Math.abs(dz) > 34) continue;
      const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      if (ahead < -4.6 || ahead > 9 + Math.max(0, v - o.speed) * 1.6 + 5) continue;
      const theirs = line.locate(o.x, o.z, this.s + ahead, 7).side;
      const gap = theirs - here.side;
      if (ahead < 4.6) {
        // side by side: keep off
        if (Math.abs(gap) < 2.7) want = clamp(theirs - Math.sign(gap || 1) * 2.7, least, most);
        continue;
      }
      if (tight) {
        if (Math.abs(theirs - here.side) < 2.4) slow = Math.min(slow, Math.max(1.5, o.speed + (ahead - 7.5) * 0.8));
        continue;
      }
      if (Math.abs(theirs - this.offset) > 2.5) continue;
      const [left, right] = [theirs + 2.6, theirs - 2.6];
      const side = left > most ? right : right < least ? left : Math.abs(left - here.side) < Math.abs(right - here.side) ? left : right;
      want = clamp(side, least, most);
      if (Math.abs(theirs - here.side) < 2.1) slow = Math.min(slow, Math.max(1.5, o.speed + (ahead - 6.5) * 0.9));
    }
    this.offset += clamp(clamp(want, least, most) - this.offset, -3 * dt, 3 * dt);

    const look = back ? 4.4 + v * 0.3 : 4.2 + v * 0.42;
    const p = line.at(this.s + look);
    const [tx, tz] = [p.x + Math.cos(p.yaw) * this.offset, p.z - Math.sin(p.yaw) * this.offset];
    // a sliding car goes where it slides, not where its nose points
    const slide = back ? 0 : Math.sign(pose.drift || 0) * Math.max(0, Math.abs(pose.drift || 0) - 0.1);
    const err = wrap(Math.atan2(tx - x, tz - z) - yaw - slide);
    const bend = (2 * Math.sin(err)) / Math.max(3, Math.hypot(tx - x, tz - z));
    // and whoever sits at the wheel turns it into the slide themselves
    const turn = Math.atan(spec.wheelbase * bend) * (back ? -1 : 1);
    const angle = turn + slide * 0.75 * clamp((v - 3) / 4, 0, 1);
    const steer = wheelFor(spec, angle, pose.speed, this.wet, this.mode);
    const lock = Math.min(spec.steer.max, Math.atan((spec.wheelbase * spec.steer.lateralLimit) / Math.max(1, v * v)) + 0.03);

    // against a wall or another car: back off for a moment, with the wheels the other way
    this.stuck = v < 0.8 && limit > 2 && !this.away ? this.stuck + dt : 0;
    if (this.stuck > 1.4) this.away = 1.5;
    if (this.away > 0) {
      this.away -= dt;
      return { steer: -steer, throttle: 0.5, brake: 0, handbrake: false, autoReverse: false, reverse: !back };
    }
    this.away = 0;

    const goal = Math.min(limit, slow, this.speeds[line.index(this.s + v * 0.12)] * this.ease);
    const u = goal - v;
    return {
      steer,
      // the tyres that corner cannot pull as well, and a tail that comes round wants less gas
      throttle: u > 0 ? Math.min(this.gas, 0.25 + u * 0.5) * (1 - this.soft * clamp((Math.abs(turn / lock) - 0.35) / 0.65, 0, 1)) * (1 - 0.8 * clamp((Math.abs(pose.drift || 0) - 0.08) / 0.15, 0, 1)) : 0,
      brake: u < -0.35 ? Math.min(1, -u * 0.45) : 0,
      handbrake: false, autoReverse: false, reverse: back,
    };
  }
}
