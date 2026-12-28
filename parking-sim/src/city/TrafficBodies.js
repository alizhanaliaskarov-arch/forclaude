// Solid bodies for the traffic. A driving car is moved along its lane; when somebody runs into it,
// it becomes a loose, heavy thing until it drives on.
const MASS = 1450;
const BUS_MASS = 9000;

const turn = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

/** Do two rectangles {x, z, yaw, length, halfWidth} overlap? `slack` metres may be missing. */
export function overlap(a, b, slack = 0) {
  for (const o of [a, b]) {
    for (const [ux, uz] of [[Math.sin(o.yaw), Math.cos(o.yaw)], [Math.cos(o.yaw), -Math.sin(o.yaw)]]) {
      const r = (q) => Math.abs(Math.sin(q.yaw) * ux + Math.cos(q.yaw) * uz) * (q.length / 2) + Math.abs(Math.cos(q.yaw) * ux - Math.sin(q.yaw) * uz) * q.halfWidth;
      if (Math.abs((a.x - b.x) * ux + (a.z - b.z) * uz) > r(a) + r(b) + slack) return false;
    }
  }
  return true;
}

export class TrafficBodies {
  constructor(physics) {
    this.physics = physics;
  }

  place(car) {
    const { R, world, kinds } = this.physics;
    if (!car.body) {
      car.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().enabledRotations(false, true, false).setLinearDamping(0.5).setAngularDamping(1.2).setCcdEnabled(true));
      const shape = car.points ? R.ColliderDesc.convexHull(car.points) : R.ColliderDesc.cuboid(car.halfWidth, 1.3, car.length / 2).setTranslation(0, 1.65, 0);
      const c = world.createCollider(shape.setMass(car.bus ? BUS_MASS : MASS).setFriction(0.45).setRestitution(0.05), car.body);
      kinds.set(c.handle, 'traffic');
    }
    this.grab(car);
    car.body.setTranslation({ x: car.x, y: 0.02 + (car.up || 0), z: car.z }, true);
    car.body.setRotation(turn(car.yaw), true);
  }

  drive(car) {
    car.body.setNextKinematicTranslation({ x: car.x, y: 0.02 + (car.up || 0), z: car.z });
    car.body.setNextKinematicRotation(turn(car.yaw));
  }

  release(car) {
    const v = car.speedBefore || 0;
    car.body.setBodyType(this.physics.R.RigidBodyType.Dynamic, true);
    car.body.setLinvel({ x: Math.sin(car.yaw) * v, y: 0, z: Math.cos(car.yaw) * v }, true);
  }

  grab(car) {
    car.body.setBodyType(this.physics.R.RigidBodyType.KinematicPositionBased, true);
  }

  /** Where a loose car is now. */
  read(car) {
    const p = car.body.translation();
    const q = car.body.rotation();
    car.x = p.x;
    car.z = p.z;
    car.up = Math.max(0, p.y - 0.02);
    car.yaw = 2 * Math.atan2(q.y, q.w);
  }

  remove(car) {
    if (car.body) this.physics.removeBodies([car.body]);
    car.body = null;
  }

  /** Lets go of every car the player is about to run into, so that it gives way like a real one. */
  watch(traffic, player) {
    let met = null;
    const soon = 0.045;
    const ahead = (o, v) => ({ ...o, x: o.x + Math.sin(o.yaw) * v * soon, z: o.z + Math.cos(o.yaw) * v * soon });
    for (const car of traffic.cars) {
      if (Math.abs(car.x - player.x) + Math.abs(car.z - player.z) > (car.length + player.length) / 2 + 4) continue;
      if (Math.abs((car.up || 0) - (player.up || 0)) > 3) continue; // one is on the bridge, the other below it
      const v = car.state === 'hit' ? 0 : car.v;
      if (Math.abs(v) + Math.abs(player.speed) < 0.15) continue;
      if (!overlap(ahead(player, player.speed), ahead({ x: car.x, z: car.z, yaw: car.yaw, length: car.length, halfWidth: car.halfWidth }, v), 0.02)) continue;
      car.speedBefore = v;
      if (car.state !== 'hit') met = car;
      traffic.hit(car);
    }
    return met;
  }
}
