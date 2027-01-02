// What happens to the four tyres on the way: sliding wears them, a hard kerb or a splinter lets the air out.
// Plain numbers without any rendering; the grip, the drag and the height of the corner follow from them.
import { smooth } from './Tyres.js';

const ROAD = 1 / 160000; // of a tyre per metre that it rolls
const SLIDE = 1 / 2600; // per metre that it slides at full rub
const HARD = 3.3; // times its usual load: no speed bump presses a tyre that much, the edge of a kerb does
const BRUISE = 0.62; // what every further one does to the carcass: at 1 it tears
const BURST = 1.1; // seconds until a torn tyre is empty
const LEAK = 22; // seconds with a splinter in it
const CORD = 0.985; // nothing but the threads is left: the next slide tears it
export const SINK = 0.042; // metres that a wheel stands lower without air
export const WORN = 0.55; // from here on it is worth changing them
const fresh = () => [0, 0, 0, 0];
export const WHEELS = ['Переднее левое', 'Переднее правое', 'Заднее левое', 'Заднее правое'];

export class Rubber {
  constructor() {
    this.renew();
  }

  /** New tyres on all wheels. */
  renew() {
    this.wear = fresh(); // 0..1
    this.air = fresh().map(() => 1); // 0..1
    this.leak = fresh(); // per second
    this.bruise = fresh();
    this.pressed = fresh(); // how hard each wheel is being hit right now
    this.pause = 0; // one kerb takes one tyre
  }

  /** @param saved {wear, air} or anything else */
  load(saved) {
    this.renew();
    const ok = (list) => Array.isArray(list) && list.length === 4 && list.every((v) => v >= 0 && v <= 1);
    if (!ok(saved?.wear) || !ok(saved?.air)) return;
    this.wear = [...saved.wear];
    this.air = saved.air.map((a) => (a < 0.95 ? 0 : 1)); // whatever was leaking is empty by now
  }

  save() {
    const short = (v) => Math.round(v * 1000) / 1000;
    return { wear: this.wear.map(short), air: this.air.map(short) };
  }

  get flat() {
    return this.air.findIndex((a) => a < 0.6);
  }

  get worst() {
    return Math.max(...this.wear);
  }

  get average() {
    return this.wear.reduce((a, b) => a + b) / 4;
  }

  /** Is there anything that a workshop should do? */
  get tired() {
    return this.worst > WORN || this.air.some((a) => a < 0.95);
  }

  /** Lets the air out. @returns false when it was already going */
  pierce(i, seconds = LEAK) {
    const was = this.leak[i] > 0 || this.air[i] < 0.95;
    this.leak[i] = Math.max(this.leak[i], 1 / seconds);
    return !was;
  }

  /** The spare wheel. */
  change(i) {
    this.wear[i] = this.leak[i] = this.bruise[i] = this.pressed[i] = 0;
    this.air[i] = 1;
  }

  /**
   * One step of driving.
   * @param sim VehiclePhysics after its step @param splinters (x, z) => did the wheel just run over something sharp?
   * @returns null or {i, why: 'kerb', 'nail' or 'worn'} for a tyre that has just been hurt
   */
  step(dt, sim, splinters) {
    const { tyres, suspension } = sim;
    const { kind } = tyres;
    let event = null;
    this.pause = Math.max(0, this.pause - dt);
    const hurt = (i, why, seconds) => this.pierce(i, seconds) && (event = { i, why });
    for (let i = 0; i < 4; i++) {
      const w = tyres.wheels[i];
      const s = suspension.state[i];
      if (s.touching) {
        const slide = tyres.rub[i] ** 1.5 * Math.hypot(tyres.over[i], w.side);
        this.wear[i] = Math.min(1, this.wear[i] + (Math.abs(w.along) * ROAD + slide * SLIDE * (s.soft ? 0.25 : 1)) * (kind.wears || 1) * dt);
        if (this.wear[i] > CORD && tyres.rub[i] > 0.5) hurt(i, 'worn', BURST * 2);
      }
      // the blow of a step: its hardest moment counts, once
      const press = (s.press || 0) / suspension.corners[i].load;
      if (press > HARD) this.pressed[i] = Math.max(this.pressed[i], (press - HARD) * smooth(Math.abs(sim.speed), 4, 11));
      else if (this.pressed[i]) {
        this.bruise[i] += this.pressed[i] * BRUISE;
        this.pressed[i] = 0;
        if (this.bruise[i] >= 1 && !this.pause && hurt(i, 'kerb', BURST)) this.pause = 3;
        else this.bruise[i] = Math.min(this.bruise[i], 0.9);
      }
      const at = tyres.at[i];
      if (splinters && at && Math.abs(w.along) > 0.5 && splinters(at.x, at.z)) hurt(i, 'nail');
      if (this.leak[i]) this.air[i] = Math.max(0, this.air[i] - this.leak[i] * dt);
    }
    this.fit(sim);
    return event;
  }

  /** Hands the state of the tyres to the physics of the car. */
  fit(sim) {
    for (let i = 0; i < 4; i++) {
      sim.tyres.worn[i] = this.wear[i];
      sim.tyres.limp[i] = 1 - this.air[i];
      sim.suspension.sink[i] = SINK * (1 - this.air[i]);
    }
  }
}
