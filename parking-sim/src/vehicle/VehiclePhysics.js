// The car as a rigid body on four sprung wheels. Local axes: +x left, +y up, +z forward;
// the origin is on the ground in the middle of the car, the same as in the 3D model.
import { Drivetrain } from './Drivetrain.js';
import { Suspension } from './Suspension.js';
import { Tyres, smooth } from './Tyres.js';
import { rotate } from './rotate.js';
import { modeById, steering } from './modes.js';

export { rotate };

const G = 9.81;
const CRAWL = 5; // m/s with an empty tank
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class VehiclePhysics {
  constructor(physics, spec, spawn) {
    this.physics = physics;
    this.spec = spec;
    this.spawn = spawn; // {x, z, yaw}
    const R = physics.R;
    const { world } = physics;

    const body = R.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(...this.weight())
      .setCcdEnabled(true)
      .setCanSleep(false);
    this.body = world.createRigidBody(body);
    const part = (shape, y = 0, z = 0) =>
      world.createCollider(
        shape
          .setTranslation(0, y, z)
          .setDensity(0)
          .setFriction(0.35)
          .setRestitution(0.1),
        this.body,
      );
    // the lower body follows the outline of the visible car: a touch must look like a touch
    const points = spec.outline.flatMap(([z, w]) => [-1, 1].flatMap((s) => [0.95, 1, 1, 0.93].flatMap((k, i) => [s * w * k, spec.levels[i], z])));
    this.colliders = [part(R.ColliderDesc.convexHull(new Float32Array(points))), part(R.ColliderDesc.roundCuboid(...spec.roof.half, 0.1), spec.roof.y, spec.roof.z)];

    const zf = spec.wheelbase / 2;
    this.wheelPos = [
      { x: spec.trackHalf, z: spec.axles + zf },
      { x: -spec.trackHalf, z: spec.axles + zf },
      { x: spec.trackHalf, z: spec.axles - zf },
      { x: -spec.trackHalf, z: spec.axles - zf },
    ];
    this.suspension = new Suspension(physics, spec, this.wheelPos);

    this.drivetrain = new Drivetrain(spec);
    this.tyres = new Tyres(spec);
    this.spin = [0, 0, 0, 0];
    this.time = 0;
    this.power = 1; // less than 1 with a damaged engine
    this.grip = 1; // less than 1 on a wet road
    this.pull = 0; // steering that is bent by this angle
    this.stable = false; // brakes that catch the tail: only for the rivals in a race
    this.mode = modeById('normal');
    this.dry = false; // no petrol: the last drops are enough to crawl
    this.reset();
  }

  /** The mass, its centre and the moments of inertia; `heft` of the mode is against turning round. */
  weight(heft = 1) {
    const { mass, comHeight, axles, comForward, inertia } = this.spec;
    return [mass, { x: 0, y: comHeight, z: axles + comForward }, { ...inertia, y: inertia.y * heft }, { x: 0, y: 0, z: 0, w: 1 }];
  }

  /** Takes the car out of the world. */
  dispose() {
    const { world } = this.physics;
    world.removeRigidBody(this.body);
  }

  /** Back to the start, or upright on the spot when `inPlace` is set. */
  reset(inPlace = false) {
    let { x, z, yaw } = this.spawn;
    let y = 0.02;
    if (inPlace) {
      const t = this.body.translation();
      const f = rotate(this.body.rotation(), { x: 0, y: 0, z: 1 });
      x = t.x;
      z = t.z;
      y = Math.max(0, this.physics.floorBelow({ x, y: t.y + 0.6, z })) + 0.4;
      yaw = Math.atan2(f.x, f.z);
    }
    this.place(x, y, z, yaw);
  }

  place(x, y, z, yaw) {
    this.physics.follow(x, z);
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0; // -1..1, + = left
    this.rack = 0; // how fast it changes
    this.speed = 0;
    this.lateral = 0;
    this.forward = 0;
    this.angles = [0, 0, 0, 0]; // of the wheels
    this.reverse = false;
    this.braking = false;
    this.stopTime = 0;
    this.drivetrain.reset();
    this.tyres.reset();
    this.suspension.reset();
    this.impact = this.before = null;
    this.prev = this.curr = this.snapshot();
  }

  snapshot() {
    return {
      p: { ...this.body.translation() },
      q: { ...this.body.rotation() },
      wheels: this.wheelPos.map((_, i) => {
        const s = this.suspension.state[i];
        const { deep, settled } = this.suspension.squash(i);
        return {
          y: this.suspension.mount - s.wave - s.length - settled,
          steer: this.angles[i],
          spin: this.spin[i],
          deep, // how far the road presses the rubber in
          aside: -clamp(this.tyres.wheels[i].y * 0.5, -0.026, 0.026), // and pulls it sideways
        };
      }),
    };
  }

  /**
   * One physics step before world.step().
   * input: {throttle, brake, steer, handbrake, autoReverse}. With autoReverse the brake pedal
   * also reverses once the car has stopped (keyboard); otherwise `reverse` is set by a lever.
   */
  step(dt, input) {
    const { spec, body } = this;
    const at = body.translation();
    this.physics.follow(at.x, at.z);
    let { throttle, brake } = input;
    const q = body.rotation();
    const v = body.linvel();
    const fwd = rotate(q, { x: 0, y: 0, z: 1 });
    this.speed = v.x * fwd.x + v.y * fwd.y + v.z * fwd.z;
    const abs = Math.abs(this.speed);
    this.slip = abs > 1 ? Math.abs(v.x * fwd.z - v.z * fwd.x) : 0; // sideways speed, for the sound of the tyres

    if (this.manual) this.reverse = this.drivetrain.gear < 0;
    else if (input.autoReverse) {
      if (this.reverse) [throttle, brake] = [brake, throttle]; // S drives backwards, W brakes
      this.stopTime = abs < 0.35 && brake > 0.1 && throttle < 0.1 ? this.stopTime + dt : 0;
      if (this.stopTime > 0.22) {
        this.reverse = !this.reverse;
        this.stopTime = 0;
      }
    } else if (input.reverse !== undefined && input.reverse !== this.reverse) {
      // the lever was moved while the car rolls the other way: the gas pedal stops it first
      if (abs < 1.2) this.reverse = input.reverse;
      else [throttle, brake] = [0, Math.max(brake, throttle)];
    }
    if (this.dry) throttle *= abs < CRAWL ? 0.45 : 0;
    this.braking = brake > 0.02;
    const burnout = !this.dry && this.tyres.wantsBurnout(throttle, brake, this.speed, this.drivetrain.gear);
    this.load = this.braking && !burnout ? 0 : throttle;

    this.turn(dt, clamp(input.steer, -1, 1), v, fwd);

    // engine; the gearbox looks at the road, the engine at the wheels it turns
    const { rpm } = this.drivetrain;
    const { tyres } = this;
    const loose = input.handbrake && spec.drive !== 'front'; // the clutch lets go
    const pace = loose ? this.speed : tyres.pace;
    const { calm } = this.mode; // the electronics take gas away, they never steer
    const eased = calm && !this.stable ? 1 - 0.92 * smooth(Math.abs(this.drift), ...calm) : 1;
    const force = this.drivetrain.update(dt, this.braking && !burnout ? 0 : throttle, pace, this.reverse, this.speed) * this.power * eased;
    if (burnout) this.drivetrain.rpm = rpm + (spec.engine.redline * (0.35 + 0.45 * throttle) - rpm) * Math.min(1, dt * 5);

    // brakes. Auto hold: a stopped car stays put, and it does not roll against the selected gear
    // (for example after touching a wheel stop)
    const wrongWay = this.drivetrain.gear !== 0 && (this.reverse ? this.speed > 0.1 : this.speed < -0.1);
    const holding = throttle < 0.02 && (abs < 0.45 || (wrongWay && abs < 3)) ? 0.5 : 0;
    const R = spec.wheelRadius;
    // the last metre of a stop: a driver lets the pedal come up a little, and the nose rises without a jerk
    const settle = brake < 0.02 || burnout || input.handbrake ? 1 : 0.3 + 0.7 * smooth(abs, 0.15, 1.6);
    const pedal = Math.max(brake * settle, holding, brake * (abs < 0.15 ? 0.3 : 0)) * spec.brakes.max * R * tyres.heavy;
    const { frontShare } = spec.brakes;
    const slows = throttle < 0.02 && !holding ? (this.drivetrain.engineBraking(this.speed) * R * tyres.heavy) / tyres.driven.length : 0;
    const brakes = [0, 1, 2, 3].map((i) => {
      if (burnout && i > 1 === (spec.drive !== 'front')) return 0;
      return (pedal * (i < 2 ? frontShare : 1 - frontShare)) / 2 + (tyres.driven.includes(i) ? slows : 0);
    });
    const hand = [0, 1, 2, 3].map((i) => (input.handbrake && i > 1 ? Math.max(spec.brakes.handbrake, spec.mass * G * 0.8) * R * 0.5 : 0));

    // air drag and rolling resistance act on the body as a whole
    const grounded = this.suspension.state.some((s) => s.touching);
    const resist = spec.drag * abs * abs + (grounded ? spec.rolling * spec.mass * G : 0);
    const imp = -Math.min(resist * dt, abs * spec.mass) * Math.sign(this.speed);
    body.applyImpulse({ x: fwd.x * imp, y: fwd.y * imp, z: fwd.z * imp }, true);

    const flags = this.physics.R.QueryFilterFlags.EXCLUDE_DYNAMIC; // wheels do not climb cones
    const states = this.suspension.step(dt, body, flags, this.lateral, this.forward);
    this.roll(dt, states, fwd, { torque: loose ? 0 : force * R * tyres.heavy, brake: brakes, hand, gas: throttle, slack: this.slack(throttle, input.steer), pedal: brake, handbrake: input.handbrake });

    for (let i = 0; i < 4; i++) this.spin[i] += tyres.wheels[i].turn * dt;
    this.time += dt;
    this.before = { v: { ...body.linvel() }, w: { ...body.angvel() } };
  }

  /** The front wheels go where the driver turns them, as fast as the rack moves, and nowhere else. */
  turn(dt, wanted, v, fwd) {
    const { spec, mode } = this;
    const { max } = spec.steer;
    // where the rear axle goes, seen from the car: more than a few degrees is a slide. Nothing here steers by it.
    const flat = Math.hypot(fwd.x, fwd.z) || 1;
    const left = (v.x * fwd.z - v.z * fwd.x) / flat - this.body.angvel().y * (spec.wheelbase / 2 + spec.comForward);
    this.drift = this.speed > 2 ? Math.atan2(left, this.speed) : 0;

    const { angle, best } = steering(spec, wanted, this.speed, this.grip, mode);
    const goal = angle / max;
    const { rate, beyond } = mode.steer;
    const out = Math.abs(goal) >= Math.abs(this.steer) && goal * this.steer >= 0;
    const pace = !out ? rate[1] : Math.abs(this.steer) * max > best - 0.005 ? beyond : rate[0];
    // hands have weight: the rack gets moving and comes to rest smoothly, it never starts or stops dead
    const gap = goal - this.steer;
    const force = pace / mode.steer.ease;
    const speed = Math.sign(gap) * Math.min(pace, Math.sqrt(1.6 * force * Math.abs(gap)), Math.abs(gap) / dt);
    this.rack += clamp(speed - this.rack, -force * dt, force * dt);
    if (Math.abs(this.rack * dt) >= Math.abs(gap) && this.rack * gap >= 0) {
      this.steer = goal;
      this.rack = speed;
    } else this.steer += this.rack * dt;
    // Ackermann: the inner wheel turns tighter than the outer one
    const t = Math.tan(this.steer * max + this.pull);
    const ack = (x) => Math.atan((spec.wheelbase * t) / (spec.wheelbase - x * t));
    this.angles[0] = ack(spec.trackHalf);
    this.angles[1] = ack(-spec.trackHalf);
  }

  /**
   * Slip that the traction control allows the driven wheels. Going straight they pull best just before they
   * spin; how much more they may in a bend or a slide with the pedal down is a matter of the mode.
   */
  slack(gas, steer) {
    const { slip, spin, cut } = this.mode;
    if (this.stable) return slip;
    const drift = Math.abs(this.drift);
    const left = cut ? 1 - smooth(drift, ...cut) : 1;
    return slip + spin * left * smooth(gas, 0.3, 0.85) * Math.max(smooth(drift, 0.12, 0.3), smooth(Math.abs(steer), 0.3, 0.7));
  }

  /** Hands the forces of the springs and the tyres to the body. */
  roll(dt, states, fwd, o) {
    const { body, spec, tyres } = this;
    const com = body.worldCom();
    const v = body.linvel();
    const spin = body.angvel();
    // the plane of the road under the wheels
    const n = { x: 0, y: 0, z: 0 };
    for (const s of states) if (s.touching) for (const k of ['x', 'y', 'z']) n[k] += s.hit.normal[k];
    const l = Math.hypot(n.x, n.y, n.z);
    if (l < 0.5 || n.y / l < 0.5) Object.assign(n, { x: 0, y: 1, z: 0 });
    else for (const k of ['x', 'y', 'z']) n[k] /= l;
    const d = fwd.x * n.x + fwd.y * n.y + fwd.z * n.z;
    const m = Math.hypot(fwd.x - n.x * d, fwd.y - n.y * d, fwd.z - n.z * d) || 1;
    const f = { x: (fwd.x - n.x * d) / m, y: (fwd.y - n.y * d) / m, z: (fwd.z - n.z * d) / m };
    const left = { x: n.y * f.z - n.z * f.y, y: n.z * f.x - n.x * f.z, z: n.x * f.y - n.y * f.x };
    const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

    const q = body.rotation();
    const spots = states.map((s, i) => {
      const r = rotate(q, { x: this.wheelPos[i].x, y: 0, z: this.wheelPos[i].z });
      const t = body.translation();
      return { x: t.x + r.x, y: s.touching ? s.hub - spec.wheelRadius : t.y + r.y, z: t.z + r.z };
    });
    const places = spots.map((p) => {
      const r = { x: p.x - com.x, y: p.y - com.y, z: p.z - com.z };
      return { f: dot(r, f), l: dot(r, left) };
    });
    if (this.stable) this.steady(o.brake);
    const jolts = tyres.solve(dt, { along: dot(v, f), side: dot(v, left), yaw: dot(spin, n), mass: spec.mass, inertia: spec.inertia.y * (this.mode.heft || 1) }, {
      ...o, places, angle: this.angles, load: states.map((s) => s.load), soft: states.map((s) => s.soft), grip: this.grip,
    });

    let [ahead, aside] = [0, 0];
    states.forEach((s, i) => {
      const p = spots[i];
      if (s.hit && s.force > 0) {
        // the spring pushes along the leg; the edge of a step pushes the wheel back
        const k = s.force * dt;
        body.applyImpulseAtPoint({ x: s.hit.normal.x * k, y: s.hit.normal.y * k, z: s.hit.normal.z * k }, p, true);
        if (s.push) body.applyImpulseAtPoint({ x: fwd.x * s.push * dt, y: 0, z: fwd.z * s.push * dt }, { ...p, y: s.hub }, true);
      }
      const j = jolts[i];
      if (!j.f && !j.l) return;
      ahead += j.f;
      aside += j.l;
      // The force of a tyre leans the body around the axis that the links let it roll around, and they hold a
      // part of the squat and the dive: what they carry themselves goes from tyre to tyre, see Suspension.
      const high = (y) => ({ x: p.x + n.x * y, y: p.y + n.y * y, z: p.z + n.z * y });
      body.applyImpulseAtPoint({ x: left.x * j.l, y: left.y * j.l, z: left.z * j.l }, high(spec.suspension.centre[i > 1 ? 1 : 0]), true);
      body.applyImpulseAtPoint({ x: f.x * j.f, y: f.y * j.f, z: f.z * j.f }, high(spec.comHeight * spec.suspension.anti), true);
    });
    // what the car feels, m/s²: the links pass it on to the tyres in the next step
    const ease = Math.min(1, dt * 25);
    this.lateral += (aside / spec.mass / dt - this.lateral) * ease;
    this.forward += (ahead / spec.mass / dt - this.forward) * ease;
    tyres.listen(dt, states.map((s, i) => (s.touching ? spots[i] : null)), { brake: o.pedal, handbrake: o.handbrake });
  }

  /** One of MODES. It can be changed while the car drives. */
  get mode() {
    return this.now;
  }

  set mode(mode) {
    if ((mode.heft || 1) !== (this.now?.heft || 1)) this.body.setAdditionalMassProperties(...this.weight(mode.heft), true);
    this.now = mode;
    this.drivetrain.mode = mode;
    this.tyres.setMode(mode);
    this.suspension.setMode(mode);
  }

  /** Brakes the front wheel on the outside when the tail steps out. */
  steady(brakes) {
    const { spec, drift } = this;
    const much = smooth(Math.abs(drift), 0.06, 0.16);
    if (!much) return;
    brakes[drift > 0 ? 0 : 1] += much * spec.brakes.max * 0.4 * spec.wheelRadius; // drift > 0: the tail goes left, in a bend to the right
  }

  /** How fast the road pushes a wheel up, m/s: for the sound. */
  get jolt() {
    return this.suspension.jolt;
  }

  /**
   * What hit the car in the last step, in the terms of Damage.add(), or null. All forces but those of
   * contacts are part of the speed before the step, so whatever changed since then is the crash.
   */
  findImpact() {
    if (!this.before) return null;
    const { v, w } = this.before;
    const [v1, w1] = [this.body.linvel(), this.body.angvel()];
    const [ax, az] = [v1.x - v.x, v1.z - v.z];
    const change = Math.hypot(ax, az);
    if (change < 0.12) return null;
    const touch = this.physics.contacts(this.colliders);
    if (!touch) return null;
    const { points, other } = touch;
    const q = this.body.rotation();
    const back = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
    const c = this.body.translation();
    const push = rotate(back, { x: ax / change, y: 0, z: az / change });
    const flat = Math.hypot(push.x, push.z) || 1;
    const n = [push.x / flat, push.z / flat];
    let [s0, u0, u1, y] = [Infinity, Infinity, -Infinity, 0];
    const mid = { x: 0, z: 0 };
    for (const p of points) {
      const l = rotate(back, { x: p.x - c.x, y: p.y - c.y, z: p.z - c.z });
      s0 = Math.min(s0, l.x * n[0] + l.z * n[1]);
      const u = l.x * n[1] - l.z * n[0];
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      y += l.y / points.length;
      mid.x += p.x / points.length;
      mid.z += p.z / points.length;
    }
    if (s0 > -0.3) return null; // pushed from inside: the solver untangling two bodies
    // a corner that is hit gives way faster than the whole car
    const dw = w1.y - w.y;
    const [rx, rz] = [mid.x - c.x, mid.z - c.z];
    const strength = ((ax + dw * rz) * ax + (az - dw * rx) * az) / change;
    return { n, s0, u0, u1, y, v: Math.max(change, strength), time: this.time, other, world: { ...mid, y: c.y + y, dx: ax / change, dz: az / change } };
  }

  /** What the body is touching right now: 'car', 'pole', 'cone', 'wall', 'object' or null. */
  touching() {
    return this.physics.touching(this.colliders);
  }

  /** Heading (0 = south, growing towards east) and place on the plan. */
  pose() {
    const { x, y, z } = this.body.translation();
    const f = rotate(this.body.rotation(), { x: 0, y: 0, z: 1 });
    return { x, z, yaw: Math.atan2(f.x, f.z), speed: this.speed, up: y, drift: this.drift || 0 };
  }

  afterStep() {
    this.prev = this.curr;
    this.curr = this.snapshot();
    this.impact = this.findImpact();
  }

  /** Does the driver change the gears? */
  get manual() {
    return this.drivetrain.manual;
  }

  set manual(on) {
    this.drivetrain.manual = on;
    if (!on && this.drivetrain.gear === 0) this.drivetrain.gear = 1;
  }

  /** @param dir 1 up, -1 down @returns null, or why the gear does not go in */
  shift(dir) {
    return this.manual ? this.drivetrain.shift(dir, this.speed) : 'end';
  }

  get gearLabel() {
    if (this.manual) return this.reverse ? 'R' : String(this.drivetrain.gear || 'N');
    return this.reverse ? 'R' : `D${this.drivetrain.gear}`;
  }
}
