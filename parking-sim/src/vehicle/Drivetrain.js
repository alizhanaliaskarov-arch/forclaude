// Engine and gearbox: throttle + wheel speed in, force at the road out. The gearbox shifts by itself,
// or by hand (`manual`); the clutch works by itself either way.
import { modeById } from './modes.js';

export class Drivetrain {
  constructor(spec) {
    this.spec = spec;
    this.manual = false;
    this.mode = modeById(); // how the pedal and the gearbox answer
    this.reset();
  }

  reset() {
    this.gear = 1; // -1 reverse, 0 neutral (by hand only), 1..n forward
    this.rpm = this.spec.engine.idle;
    this.shiftTimer = 0;
    this.sinceShift = 1;
  }

  torqueAt(rpm) {
    const t = this.spec.engine.torque;
    if (rpm <= t[0][0]) return t[0][1];
    for (let i = 1; i < t.length; i++) {
      if (rpm <= t[i][0]) {
        const [r0, a] = t[i - 1];
        const [r1, b] = t[i];
        return a + ((b - a) * (rpm - r0)) / (r1 - r0);
      }
    }
    return 0; // rev limiter
  }

  ratio(gear = this.gear) {
    if (gear === 0) return 0;
    const g = this.spec.gearbox;
    return (gear < 0 ? g.reverse : g.ratios[gear - 1]) * g.final;
  }

  /** Revs of the engine if it were locked to the wheels. */
  wheelRpm(speed, gear = this.gear) {
    return ((Math.abs(speed) / this.spec.wheelRadius) * 60 * this.ratio(gear)) / (2 * Math.PI);
  }

  /**
   * One gear up (1) or down (-1) by hand. @returns null, or why not: 'end' (no such gear), 'reverse' (the car
   * still rolls the other way), 'fast' (the engine would turn too fast)
   */
  shift(dir, speed) {
    const { engine, gearbox } = this.spec;
    let to = this.gear + dir;
    if (to < -1 || to > gearbox.ratios.length) return 'end';
    if (to === -1 && speed > 1.5) return 'reverse';
    if (to === 1 && speed < -1.5) return 'reverse';
    // out of neutral on the move: the lowest gear that fits
    if (this.gear === 0 && dir > 0) while (to < gearbox.ratios.length && this.wheelRpm(speed, to) > engine.redline * 0.92) to++;
    if (to > 0 && dir < 0 && this.wheelRpm(speed, to) > engine.redline) return 'fast';
    this.gear = to;
    this.shiftTimer = gearbox.shiftTime * this.mode.box.time;
    this.sinceShift = 0;
    return null;
  }

  /** What a driver should do now: 1 shift up, -1 shift down, 0 nothing. */
  advice(speed, throttle) {
    if (!this.manual || this.shiftTimer > 0 || this.gear < 0) return 0;
    if (this.gear === 0) return throttle > 0.05 ? 1 : 0;
    const rpm = this.wheelRpm(speed);
    if (rpm > this.spec.engine.redline * (0.45 + 0.5 * throttle) && this.gear < this.spec.gearbox.ratios.length) return 1;
    return this.gear > 1 && rpm < 1150 ? -1 : 0;
  }

  /**
   * @param speed of the driven wheels in m/s (negative when rolling backwards) @param road speed of the car, for
   * choosing the gear: wheels that spin for a moment are no reason to shift @returns newtons, signed
   */
  update(dt, throttle, speed, reverse, road = speed) {
    const { engine, gearbox } = this.spec;
    if (!this.manual && reverse !== this.gear < 0) {
      this.gear = reverse ? -1 : 1;
      this.shiftTimer = 0;
    }
    const seen = road + (speed - road) * 0.4;
    const wheelRpm = (gear) => this.wheelRpm(seen, gear);

    this.sinceShift += dt;
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    else if (!this.manual && this.gear > 0 && this.sinceShift > 0.6) {
      const rpm = wheelRpm(this.gear);
      // at full throttle close to the red line, wherever this engine has it
      const top = engine.redline > 7300 ? engine.redline * 0.93 : engine.redline < 6000 ? engine.redline * 0.97 : 6200;
      const keen = Math.max(throttle, this.mode.box.hold);
      const up = 2300 + keen * (top - 2300);
      const down = 1150 + keen * 1500;
      let next = this.gear;
      if (rpm > up && this.gear < gearbox.ratios.length) next++;
      else if (rpm < down && this.gear > 1 && wheelRpm(this.gear - 1) < up * 0.92) next--;
      if (next !== this.gear) {
        this.gear = next;
        this.shiftTimer = gearbox.shiftTime * this.mode.box.time;
        this.sinceShift = 0;
      }
    }

    // the torque converter lets the engine rev above the wheels when pulling away
    const coupled = this.wheelRpm(speed);
    const slip = engine.idle + throttle * (this.gear === 0 ? engine.redline - engine.idle : 1500);
    const target = Math.min(engine.redline + 100, Math.max(coupled, slip));
    this.rpm += (target - this.rpm) * Math.min(1, dt * 12);

    if (this.shiftTimer > 0 || throttle <= 0 || this.gear === 0) return 0;
    if (this.manual && coupled > engine.redline) return 0; // the limiter
    const revs = Math.max(coupled, slip);
    // closing the throttle a little must not feel like an on/off switch: soften the pedal
    const pedal = throttle * (this.mode.gas + (1 - this.mode.gas) * throttle);
    const limit = this.gear < 0 ? Math.min(1, Math.max(0, 9.4 - Math.abs(road))) : 1; // about 32 km/h in reverse
    // by hand one can be in too high a gear: the engine labours
    const labour = this.manual && this.gear > 1 ? Math.min(1, Math.max(0.8 - 0.12 * this.gear, coupled / 1100)) : 1;
    // strong engines are held back in the low gears, or they would only spin the tyres
    const share = (this.gear > 0 && gearbox.share?.[this.gear - 1]) || 1;
    const f = (this.torqueAt(revs) * share * labour * pedal * this.ratio() * gearbox.efficiency * limit) / this.spec.wheelRadius;
    return this.gear < 0 ? -f : f;
  }

  /** Engine braking at the road with the throttle closed, newtons (always positive). */
  engineBraking(speed) {
    if (Math.abs(speed) < 1.5) return 0;
    // a driver who shifts by hand feels the revs: a low gear holds the car back
    const revs = this.manual ? 0.4 + (1.2 * this.wheelRpm(speed)) / this.spec.engine.redline : 1;
    return (this.spec.engine.braking * this.ratio() * revs * this.mode.box.drag) / this.spec.wheelRadius / 2.5;
  }
}
