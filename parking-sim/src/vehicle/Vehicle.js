// Joins the simulated car (VehiclePhysics) and the visible one (CarModel).
import * as THREE from 'three';
import { VehiclePhysics } from './VehiclePhysics.js';

export class Vehicle {
  constructor(physics, model, spec, spawn) {
    this.physics = physics;
    this.spec = spec;
    this.model = model;
    this.sim = new VehiclePhysics(physics, spec, spawn);
    this.position = new THREE.Vector3();
    this.quaternion = model.root.quaternion;
    this.forward = new THREE.Vector3(0, 0, 1);
    this._a = new THREE.Quaternion();
    this._b = new THREE.Quaternion();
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
    });
    this.model.layContactShadow();
    this.model.setSteeringWheel(this.sim.steer * this.spec.steer.wheelTurns * Math.PI * 2);
    this.model.setLights({ brake: this.sim.braking, reverse: this.sim.reverse });
    this.model.setGauges(this.kmh, this.sim.drivetrain.rpm, this.sim.gearLabel);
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
