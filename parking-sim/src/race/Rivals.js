// The other cars in a race: the same physics as the player's car, driven by a Pilot along the line.
import { VehiclePhysics } from '../vehicle/VehiclePhysics.js';
import { HATCH, SEDAN, SUV, carById } from '../vehicle/specs.js';
import { RIVAL } from '../vehicle/modes.js';
import { TYPES } from '../world/ParkedCars.js';
import { stock, tune } from '../vehicle/tuning.js';
import { LANES } from './events.js';
import { Pilot } from './Pilot.js';

const FORM = { bmw: HATCH, landcruiser: SUV, mercedes: SEDAN }; // the cars of the rivals have milder engines and brakes than the player's
const PAINT = [0x6d3a96, 0x2f6fb5, 0xe9e6dc, 0x2c7a4b, 0x2b2d31];
const HOLD = { throttle: 0, brake: 0, steer: 0, handbrake: true, autoReverse: false };

/** The same car with an engine, brakes and tyres that make it as quick as the player's. @param pull share of the engine's force */
export function match(spec, me, pull = 1) {
  const k = (spec.mass * spec.wheelRadius) / (me.mass * me.wheelRadius);
  return {
    ...spec,
    drive: me.drive,
    split: me.split,
    engine: { ...me.engine, torque: me.engine.torque.map(([rpm, t]) => [rpm, t * k * pull]), braking: me.engine.braking * k },
    gearbox: me.gearbox,
    drag: (me.drag * spec.mass) / me.mass,
    brakes: { ...spec.brakes, max: (me.brakes.max * spec.mass) / me.mass },
    grip: me.grip,
  };
}

export class Rivals {
  /** @param physics PhysicsWorld @param shapes of the parked cars, for their sizes */
  constructor(physics) {
    this.physics = physics;
    this.cars = [];
    this.gone = []; // knocked out: [{id, lap}]
  }

  /** @param event with rivals [[car, pace, tuning], ...] @param layout from layoutOf(event) @param grip of the road, 1 = dry
   * @param me the player's car, for events that match the rivals to it */
  start(event, layout, grip = 1, me = null) {
    this.clear();
    this.line = layout.line;
    this.laps = layout.laps;
    this.chase = event.chase;
    this.cars = (event.rivals || []).map(([id, pace, work], i) => {
      const own = tune(match(carById(id), FORM[id]), { ...stock(), ...work });
      const spec = event.match && me ? match(own, me, event.pull) : own;
      // a soft car cannot use all of its tyres in a bend: then neither does the rival
      const room = event.route?.wide ? event.route.edge - 1.6 : 2.6;
      const tyres = event.match && me ? Math.min(1.15, me.grip.front, me.steer.lateralLimit / 10.35) : 1;
      const spot = layout.grid[i];
      const sim = new VehiclePhysics(this.physics, spec, spot);
      for (const c of sim.colliders) this.physics.kinds.set(c.handle, 'rival');
      sim.grip = grip;
      sim.mode = RIVAL;
      sim.stable = true; // the player's car has no such thing
      const s = this.line.locate(spot.x, spot.z, this.line.from - 10, 25).s;
      const car = {
        id: i, type: TYPES.indexOf(id), sim, body: sim.body, spec, pilot: new Pilot(this.line, spec, { pace, s, top: event.top ?? (event.side ? 70 : 36), wet: grip * tyres, base: event.side ? LANES : 0, gas: event.gas, soft: 0, room }),
        length: spec.length, halfWidth: Math.max(...spec.outline.map(([, w]) => w)), paint: PAINT[i], path: {}, left: 0, right: 0, stuck: 0, done: null, v: 0, state: 'race',
      };
      this.show(car);
      car.prev = { x: car.x, z: car.z, yaw: car.yaw, y: car.y, q: car.q };
      car.distance = s;
      return car;
    });
  }

  clear() {
    for (const c of this.cars) {
      for (const k of c.sim.colliders) this.physics.kinds.delete(k.handle);
      c.sim.dispose();
    }
    this.cars = [];
    this.gone = [];
  }

  /** Takes somebody out of the race and off the street. */
  retire(id, lap) {
    const car = this.cars.find((c) => c.id === id);
    if (!car) return;
    for (const k of car.sim.colliders) this.physics.kinds.delete(k.handle);
    car.sim.dispose();
    this.cars = this.cars.filter((c) => c !== car);
    this.gone.push({ id, lap });
  }

  /** Copies the state of the body to where the drawing and the map read it. */
  show(car) {
    const p = car.sim.pose();
    const t = car.sim.body.translation();
    Object.assign(car, { x: p.x, z: p.z, yaw: p.yaw, v: p.speed, y: t.y, q: { ...car.sim.body.rotation() }, turn: car.sim.steer * car.spec.steer.max, spin: car.sim.spin[0] * car.spec.wheelRadius, braking: car.sim.braking });
  }

  get distance() {
    return this.line.closed ? this.laps * this.line.length : this.line.to;
  }

  /**
   * Before each physics step. @param player {x, z, yaw, speed} @param running false before the start
   * @param reached metres the player has driven: whoever is far ahead takes it easier */
  before(dt, player, running, reached = Infinity) {
    for (const car of this.cars) {
      const { sim, pilot } = car;
      const pose = sim.pose();
      if (!running) {
        sim.step(dt, HOLD);
        continue;
      }
      pilot.ease = 1 - 0.1 * Math.max(0, Math.min(1, (pilot.s - reached - 25) / 60));
      if (this.chase) pilot.ease += 0.07 * Math.max(0, Math.min(1, (reached - pilot.s - 8) / 30));
      const others = [player, ...this.cars.filter((o) => o !== car).map((o) => ({ x: o.x, z: o.z, yaw: o.yaw, speed: o.v }))];
      // after the finish they roll on slowly; where the course ends, they stop
      const left = this.line.closed ? Infinity : this.line.length - pilot.s - 6;
      const limit = car.done ? (this.line.closed ? 10 : Math.max(0, Math.min(10, left * 0.5))) : Infinity;
      sim.step(dt, pilot.drive(dt, pose, others, limit));
      this.unstick(car, dt, pose, player);
    }
  }

  /** Somebody who cannot get away is put back on the line, when nobody is close. */
  unstick(car, dt, pose, player) {
    const lost = Math.abs(car.pilot.side) > 6 || Math.cos(pose.yaw - this.line.at(car.pilot.s).yaw) < 0.2;
    car.stuck = (Math.abs(pose.speed) < 1 && !car.done) || lost ? car.stuck + dt : 0;
    if (car.stuck < 3) return;
    const p = this.line.at(car.pilot.s);
    if ([player, ...this.cars.filter((o) => o !== car)].some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 7)) return;
    car.sim.place(p.x, 0.05, p.z, p.yaw);
    car.stuck = 0;
  }

  /** After each physics step. @param time of the race, or null before the start */
  after(time) {
    for (const car of this.cars) {
      car.prev = { x: car.x, z: car.z, yaw: car.yaw, y: car.y, q: car.q };
      car.sim.afterStep();
      this.show(car);
      car.distance = car.pilot.s;
      if (car.done === null && time !== null && car.pilot.s >= this.distance - 0.5) car.done = time;
    }
  }
}
