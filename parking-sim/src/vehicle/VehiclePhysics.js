// The car as a rigid body on four sprung wheels. Local axes: +x left, +y up, +z forward;
// the origin is on the ground in the middle of the car, the same as in the 3D model.
import { Drivetrain } from './Drivetrain.js';
import { Tyres } from './Tyres.js';

const G = 9.81;
const CRAWL = 5; // m/s with an empty tank
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function rotate(q, v) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + q.y * tz - q.z * ty,
    y: v.y + q.w * ty + q.z * tx - q.x * tz,
    z: v.z + q.w * tz + q.x * ty - q.y * tx,
  };
}

const BAR = 0.3; // anti-roll bars, as a share of what the springs do against leaning; they stiffen the further it leans

export class VehiclePhysics {
  constructor(physics, spec, spawn) {
    this.physics = physics;
    this.spec = spec;
    this.spawn = spawn; // {x, z, yaw}
    const R = physics.R;
    const { world } = physics;

    const body = R.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(
        spec.mass,
        { x: 0, y: spec.comHeight, z: spec.axles + spec.comForward },
        spec.inertia,
        { x: 0, y: 0, z: 0, w: 1 },
      )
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

    const c = world.createVehicleController(this.body);
    c.indexUpAxis = 1;
    c.setIndexForwardAxis = 2;
    this.controller = c;
    const sus = spec.suspension;
    const sag = G / (4 * sus.stiffness);
    const hardY = spec.wheelRadius + sus.rest - sag + (sus.drop || 0); // at ride height when parked; a lowered body moves its springs up
    const zf = spec.wheelbase / 2;
    this.wheelPos = [
      { x: spec.trackHalf, z: spec.axles + zf },
      { x: -spec.trackHalf, z: spec.axles + zf },
      { x: spec.trackHalf, z: spec.axles - zf },
      { x: -spec.trackHalf, z: spec.axles - zf },
    ];
    this.hardY = hardY;
    this.under = [0, 1, 2, 3].map(() => ({ lift: 0, wave: 0 })); // see groundAt() in city/ground.js
    this.jolt = 0; // how fast the road pushes a wheel up, m/s: for the sound
    this.wheelPos.forEach((p, i) => {
      c.addWheel({ x: p.x, y: hardY, z: p.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, sus.rest, spec.wheelRadius);
      c.setWheelSuspensionStiffness(i, sus.stiffness);
      c.setWheelSuspensionCompression(i, sus.compression);
      c.setWheelSuspensionRelaxation(i, sus.relaxation);
      c.setWheelMaxSuspensionTravel(i, sus.travel);
      c.setWheelMaxSuspensionForce(i, spec.mass * G * 3);
      c.setWheelFrictionSlip(i, i < 2 ? spec.grip.front : spec.grip.rear);
      c.setWheelSideFrictionStiffness(i, 1);
    });

    this.drivetrain = new Drivetrain(spec);
    this.tyres = new Tyres(spec);
    this.spin = [0, 0, 0, 0];
    this.time = 0;
    this.power = 1; // less than 1 with a damaged engine
    this.grip = 1; // less than 1 on a wet road
    this.pull = 0; // steering that is bent by this angle
    this.dry = false; // no petrol: the last drops are enough to crawl
    this.reset();
  }

  /** Takes the car out of the world. */
  dispose() {
    const { world } = this.physics;
    world.removeVehicleController(this.controller);
    world.removeRigidBody(this.body);
  }

  /** Back to the start, or upright on the spot when `inPlace` is set. */
  reset(inPlace = false) {
    let { x, z, yaw } = this.spawn;
    if (inPlace) {
      const t = this.body.translation();
      const f = rotate(this.body.rotation(), { x: 0, y: 0, z: 1 });
      x = t.x;
      z = t.z;
      yaw = Math.atan2(f.x, f.z);
    }
    this.place(x, inPlace ? 0.4 : 0.02, z, yaw);
  }

  place(x, y, z, yaw) {
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0; // -1..1, + = left
    this.speed = 0;
    this.lateral = 0;
    this.reverse = false;
    this.braking = false;
    this.stopTime = 0;
    this.drivetrain.reset();
    this.tyres.reset();
    this.impact = this.before = null;
    this.prev = this.curr = this.snapshot();
  }

  snapshot() {
    const c = this.controller;
    return {
      p: { ...this.body.translation() },
      q: { ...this.body.rotation() },
      wheels: this.wheelPos.map((_, i) => ({
        y: this.hardY - this.under[i].wave - (c.wheelSuspensionLength(i) ?? this.spec.suspension.rest),
        steer: c.wheelSteering(i) || 0,
        spin: this.spin[i],
      })),
    };
  }

  /**
   * One physics step before world.step().
   * input: {throttle, brake, steer, handbrake, autoReverse}. With autoReverse the brake pedal
   * also reverses once the car has stopped (keyboard); otherwise `reverse` is set by a lever.
   */
  step(dt, input) {
    const { spec, controller: c, body } = this;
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

    // steering: the rack moves at a finite speed, and less lock is offered at speed
    const lock = Math.min(spec.steer.max, Math.atan((spec.wheelbase * spec.steer.lateralLimit * this.grip) / Math.max(1, abs * abs)) + 0.03);
    const goal = (clamp(input.steer, -1, 1) * lock) / spec.steer.max;
    const rate = (Math.abs(goal) < Math.abs(this.steer) ? 3.4 : 2.1) * dt;
    this.steer += clamp(goal - this.steer, -rate, rate);
    const angle = this.steer * spec.steer.max + this.pull;
    // Ackermann: the inner wheel turns tighter than the outer one
    const t = Math.tan(angle);
    const ack = (x) => Math.atan((spec.wheelbase * t) / (spec.wheelbase - x * t));
    c.setWheelSteering(0, ack(spec.trackHalf));
    c.setWheelSteering(1, ack(-spec.trackHalf));

    // engine
    const { rpm } = this.drivetrain;
    const force = this.drivetrain.update(dt, this.braking ? 0 : throttle, this.speed, this.reverse) * this.power;
    if (burnout) this.drivetrain.rpm = rpm + (spec.engine.redline * (0.35 + 0.45 * throttle) - rpm) * Math.min(1, dt * 5);
    const { driven } = this.tyres;
    for (let i = 0; i < 4; i++) {
      const pulling = driven.includes(i) && !(input.handbrake && i > 1);
      c.setWheelEngineForce(i, pulling ? force / driven.length : 0);
    }

    // brakes: Rapier takes an impulse per step, so newtons are multiplied by dt
    // auto hold: a stopped car stays put, and it does not roll against the selected gear
    // (for example after touching a wheel stop)
    const wrongWay = this.drivetrain.gear !== 0 && (this.reverse ? this.speed > 0.1 : this.speed < -0.1);
    const holding = throttle < 0.02 && (abs < 0.45 || (wrongWay && abs < 3)) ? 0.25 : 0;
    const pedal = Math.max(brake, holding) * spec.brakes.max * this.grip; // on a wet road the wheels would lock sooner
    const front = (pedal * spec.brakes.frontShare) / 2;
    const rear = (pedal * (1 - spec.brakes.frontShare)) / 2;
    const hb = input.handbrake ? spec.brakes.handbrake / 2 : 0;
    for (let i = 0; i < 4; i++) c.setWheelBrake(i, (i < 2 ? front : rear + hb) * dt);
    const rearGrip = input.handbrake && abs > 2 ? spec.grip.handbrakeRear : spec.grip.rear;
    for (let i = 0; i < 4; i++) c.setWheelFrictionSlip(i, (i < 2 ? spec.grip.front : rearGrip) * this.grip);

    // air drag, rolling resistance and engine braking act on the body as a whole
    const grounded = [0, 1, 2, 3].some((i) => c.wheelIsInContact(i));
    let resist = spec.drag * abs * abs;
    if (grounded) {
      resist += spec.rolling * spec.mass * G;
      if (throttle < 0.02) resist += this.drivetrain.engineBraking(this.speed);
    }
    const imp = -Math.min(resist * dt, abs * spec.mass) * Math.sign(this.speed);
    body.applyImpulse({ x: fwd.x * imp, y: fwd.y * imp, z: fwd.z * imp }, true);

    // Rapier applies tyre side forces close to the centre of mass, so the body would corner
    // flat. Add the missing overturning moment (mass x lateral acceleration x height).
    const lateral = grounded ? clamp(body.angvel().y * this.speed, -G * 1.1, G * 1.1) : 0;
    this.lateral += (lateral - this.lateral) * Math.min(1, dt * 10);
    // once the inner wheels lift, a real driver would let go: no more push, and the car falls back
    const down = [0, 1, 2, 3].filter((i) => c.wheelIsInContact(i)).length;
    const roll = (down < 4 ? 0 : spec.mass * this.lateral * spec.comHeight * dt) + this.antiRoll(dt, fwd);
    body.applyTorqueImpulse({ x: fwd.x * roll, y: fwd.y * roll, z: fwd.z * roll }, true);

    if (spec.slides && grounded && this.speed > 3) this.holdSlide(dt, v.x * fwd.z - v.z * fwd.x);

    this.feelGround(dt, q);
    c.updateVehicle(dt, this.physics.R.QueryFilterFlags.EXCLUDE_DYNAMIC); // wheels do not climb cones
    this.tyres.update(dt, this, fwd, { force, brake, handbrake: input.handbrake, gas: throttle });

    for (let i = 0; i < 4; i++) {
      const locked = input.handbrake && i > 1;
      if (!locked) this.spin[i] += ((this.speed + this.tyres.over[i]) / spec.wheelRadius) * dt;
    }
    this.time += dt;
    this.before = { v: { ...body.linvel() }, w: { ...body.angvel() } };
  }

  /** The bars between the left and right wheels: soft springs can be soft without the car lying down in a bend. */
  antiRoll(dt, fwd) {
    const { spec, controller: c, body } = this;
    const len = (i) => (c.wheelIsInContact(i) ? c.wheelSuspensionLength(i) : null) ?? spec.suspension.rest;
    const lean = (len(0) + len(2) - len(1) - len(3)) / (4 * spec.trackHalf);
    const stiffness = 4 * spec.mass * spec.suspension.stiffness * spec.trackHalf ** 2 * BAR; // N m per radian
    const w = body.angvel();
    const rate = w.x * fwd.x + w.y * fwd.y + w.z * fwd.z;
    const damping = 0.9 * Math.sqrt(stiffness * spec.inertia.z);
    return -(stiffness * lean * (1 + (lean / spec.suspension.lean) ** 2) + damping * rate) * dt;
  }

  /** Uneven ground: a wheel that is lifted by h presses its spring just as a mounting point does that sits h lower. */
  feelGround(dt, q) {
    const { ground } = this.physics;
    if (!ground) return;
    const at = this.body.translation();
    this.jolt = 0;
    this.wheelPos.forEach((p, i) => {
      const w = rotate(q, { x: p.x, y: 0, z: p.z });
      const now = ground(at.x + w.x, at.z + w.z);
      const old = this.under[i];
      this.jolt = Math.max(this.jolt, Math.min(9, (now.lift + now.wave - old.lift - old.wave) / dt));
      this.under[i] = now;
      this.controller.setWheelChassisConnectionPointCs(i, { x: p.x, y: this.hardY - now.lift - now.wave, z: p.z });
    });
  }

  /**
   * Set up for drifting, the car helps to hold a slide instead of spinning round.
   * @param left sideways speed, + = to the left
   */
  holdSlide(dt, left) {
    const { limit, stiffness, damping } = this.spec.slides;
    const angle = Math.atan2(left, this.speed);
    const w = this.body.angvel().y;
    const over = Math.max(0, Math.abs(angle) - limit) * Math.sign(angle);
    const further = w * angle < 0 ? Math.min(1, Math.abs(angle) / limit) : 0; // still turning in
    const y = this.spec.inertia.y * (stiffness * over - damping * further * w) * dt;
    this.body.applyTorqueImpulse({ x: 0, y, z: 0 }, true);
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
    const { x, z } = this.body.translation();
    const f = rotate(this.body.rotation(), { x: 0, y: 0, z: 1 });
    return { x, z, yaw: Math.atan2(f.x, f.z), speed: this.speed };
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
