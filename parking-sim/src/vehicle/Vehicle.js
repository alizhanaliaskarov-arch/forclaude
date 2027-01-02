// Joins the simulated car (VehiclePhysics) and the visible one (CarModel).
import * as THREE from 'three';
import { Damage } from './Damage.js';
import { VehiclePhysics, rotate } from './VehiclePhysics.js';
import { Rubber } from './Rubber.js';
import { TurnSignals } from './TurnSignals.js';
import { HeadMotion, Pendulum } from '../controls/HeadMotion.js';

const FOLLOW = 15; // rad/s: how closely the steering wheel in the cabin follows
const HANDS = 10.5; // rad/s: as fast as it turns, 600 degrees in a second

export class Vehicle {
  constructor(physics, model, spec, spawn) {
    this.physics = physics;
    this.spec = spec;
    this.fuel = 1; // share of the tank, for the instruments
    this.model = model;
    this.sim = new VehiclePhysics(physics, spec, spawn);
    this.damage = new Damage(spec);
    this.rubber = new Rubber(); // the state of the tyres
    this.signals = new TurnSignals();
    this.head = new HeadMotion(); // of the driver
    this.hands = { turn: 0, speed: 0, was: 0 }; // the steering wheel in the cabin, radians
    this.swings = [new Pendulum(0.085, 0), new Pendulum(0.11, 0.4)]; // the dice under the mirror
    this.position = new THREE.Vector3();
    this.quaternion = model.root.quaternion;
    this.forward = new THREE.Vector3(0, 0, 1);
    this._a = new THREE.Quaternion();
    this._b = new THREE.Quaternion();
    this.sync(1);
  }

  /** The same car with other numbers, back at its spawn. */
  retune(spec) {
    const { spawn, grip, dry, manual, mode, tyres } = this.sim;
    this.sim.dispose();
    this.spec = this.damage.spec = spec;
    this.sim = new VehiclePhysics(this.physics, spec, spawn);
    this.sim.grip = grip;
    this.sim.dry = dry;
    this.sim.manual = manual;
    this.sim.mode = mode;
    this.sim.tyres.tail(tyres.loose);
    this.sim.power = this.damage.power;
    this.sim.pull = this.damage.pull;
    this.rubber.fit(this.sim);
    this.sync(1);
  }

  /** Places the model between the last two physics states (alpha 0..1). */
  sync(alpha) {
    const { prev, curr } = this.sim;
    const mix = (a, b) => a + (b - a) * alpha;
    this.position.set(mix(prev.p.x, curr.p.x), mix(prev.p.y, curr.p.y), mix(prev.p.z, curr.p.z));
    this.model.root.position.copy(this.position);
    this._a.copy(prev.q);
    this._b.copy(curr.q);
    this.quaternion.slerpQuaternions(this._a, this._b, alpha);
    this.forward.set(0, 0, 1).applyQuaternion(this.quaternion);
    curr.wheels.forEach((w, i) => {
      const o = prev.wheels[i];
      this.model.setWheelPose(i, mix(o.steer, w.steer), mix(o.y, w.y), mix(o.spin, w.spin));
      this.model.setRubber(i, mix(o.deep, w.deep), mix(o.aside, w.aside), 1 - this.sim.tyres.limp[i], this.sim.tyres.worn[i]);
    });
    this.model.leanWheels(this.spec.rigidAxle);
    this.model.dice.swing(this.swings.map((s) => s.at(alpha)));
    this.model.layContactShadow();
    this.model.setSteeringWheel(mix(this.hands.was, this.hands.turn));
    const { left, right } = this.signals;
    this.model.setLights({ brake: this.sim.braking, reverse: this.sim.reverse, left, right });
    this.model.setGauges({ kmh: this.kmh, rpm: this.sim.drivetrain.rpm, gear: this.sim.gearLabel, left, right, fuel: this.fuel, reverse: this.sim.reverse, steer: (curr.wheels[0].steer + curr.wheels[1].steer) / 2 });
  }

  /** After a physics step: what the driver and the dice feel. @param rough 0..1, off the asphalt */
  feel(dt, rough) {
    const { sim, head, spec } = this;
    this.grasp(dt);
    this.signals.step(dt, sim.steer, sim.body.angvel().y);
    const q = sim.body.rotation();
    const l = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, sim.body.linvel());
    if (sim.impact) head.hit(sim.impact.n, sim.impact.v);
    const { idle, redline, shake } = spec.engine;
    head.step(dt, { v: [l.x, l.y, l.z], turn: sim.body.angvel().y, steer: sim.steer, rpm: (sim.drivetrain.rpm - idle) / (redline - idle), shake, rough });
    for (const s of this.swings) s.step(dt, head.acc);
  }

  /** The steering wheel in the cabin follows the front wheels with the weight of a real one, never faster than two hands can turn it. */
  grasp(dt) {
    const { hands } = this;
    hands.was = hands.turn;
    const pull = FOLLOW * FOLLOW * (this.wheelAngle - hands.turn) - 2 * FOLLOW * hands.speed;
    hands.speed = THREE.MathUtils.clamp(hands.speed + pull * dt, -HANDS, HANDS);
    hands.turn += hands.speed * dt;
  }

  /** Where the steering wheel belongs for the way the front wheels stand, radians. */
  get wheelAngle() {
    return this.sim.steer * this.spec.steer.wheelTurns * Math.PI * 2;
  }

  /** The car has been put somewhere: nothing swings any more. */
  calm() {
    Object.assign(this.hands, { turn: this.wheelAngle, was: this.wheelAngle, speed: 0 });
    this.head.reset();
    this.signals.off();
    this.swings.forEach((s) => s.reset());
  }

  /** After a physics step: takes the damage of a crash. @returns the impact, or null */
  suffer() {
    const { impact } = this.sim;
    const hit = impact && this.damage.add(impact);
    if (!hit) return null;
    this.changed = this.changed === undefined || this.changed === hit ? hit : null; // null: more than one dent
    if (this.damage.stale) this.changed = null;
    this.damage.stale = false;
    this.sim.power = this.damage.power;
    this.sim.pull = this.damage.pull;
    return impact;
  }

  /** Before a picture is drawn: brings the bodywork up to date. */
  showDamage() {
    if (this.changed === undefined) return;
    this.model.showDamage(this.damage, this.changed);
    this.changed = undefined;
  }

  repair() {
    this.damage.repair();
    this.sim.power = 1;
    this.sim.pull = 0;
    this.changed = undefined;
    this.model.showDamage(this.damage);
  }

  /** Where smoke would come out of the bonnet. */
  bonnet(out) {
    return out.set(0, 0.85, this.spec.length / 2 - 0.75).applyQuaternion(this.quaternion).add(this.position);
  }

  get kmh() {
    return Math.abs(this.sim.speed) * 3.6;
  }

  dispose() {
    this.sim.dispose();
    this.model.root.removeFromParent();
    this.model.dispose();
  }

  reset(inPlace) {
    this.sim.reset(inPlace);
    this.sync(1);
  }
}
