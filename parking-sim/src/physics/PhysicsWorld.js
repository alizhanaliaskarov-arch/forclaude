// Rapier world with the static scenery. Knows nothing about rendering, so tests run it in Node.
export const STEP = 1 / 60;
export const GRASS_Y = -0.06;
export const CONE = { height: 0.7, radius: 0.17 };

export class PhysicsWorld {
  /**
   * @param RAPIER the initialised module
   * @param solids list from the scene builders:
   *   {type:'box', x, z, w, d, h, y?, rot?}   upright box standing on y (default 0)
   *   {type:'bump', x, z, w, d, h, slope}     low box with sloped sides that wheels can climb
   *   {type:'prism', pts, h, slope}           low convex plate with the outline [[x, z], ...]
   *   {type:'pole', x, z, r, h}
   *   {type:'hull', points, x, z, y?, rot}        convex shape around the given points
   *   {type:'land', points, index}            open ground of any shape
   *   low: true: touching it is not a crash
   *   wall: true marks buildings, which the camera must stay out of
   *   kind: what the driver is told after hitting it (see `kindOf`)
   */
  constructor(RAPIER, solids = []) {
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.accumulator = 0;
    this.walls = new Set(); // colliders that a camera must not look through
    this.low = new Set(); // ground, kerbs and wheel stops: touching them is not a crash
    this.kinds = new Map(); // collider handle -> name of the thing
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.add({ type: 'box', x: 0, z: 0, w: 5000, d: 5000, h: 1, y: GRASS_Y - 1 });
    solids.forEach((s) => this.add(s));
  }

  add(s) {
    const C = this.R.ColliderDesc;
    let desc;
    if (s.type === 'bump') {
      const k = s.slope;
      const p = [];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          p.push(sx * (s.w / 2 + k), 0, sz * (s.d / 2 + k), (sx * s.w) / 2, s.h, (sz * s.d) / 2);
        }
      }
      desc = C.convexHull(new Float32Array(p)).setTranslation(s.x, 0, s.z);
    } else if (s.type === 'prism') {
      const n = s.pts.length;
      const cx = s.pts.reduce((a, p) => a + p[0], 0) / n;
      const cz = s.pts.reduce((a, p) => a + p[1], 0) / n;
      const p = s.pts.flatMap(([x, z]) => {
        const l = Math.hypot(x - cx, z - cz) || 1;
        return [x, s.h, z, x + ((x - cx) / l) * s.slope, 0, z + ((z - cz) / l) * s.slope];
      });
      desc = C.convexHull(new Float32Array(p));
    } else if (s.type === 'hull') {
      const a = (s.rot || 0) / 2;
      desc = C.convexHull(s.points).setTranslation(s.x, s.y || 0, s.z).setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
    } else if (s.type === 'land') {
      desc = C.trimesh(s.points, s.index);
    } else if (s.type === 'pole') {
      desc = C.cylinder(s.h / 2, s.r).setTranslation(s.x, (s.y || 0) + s.h / 2, s.z);
    } else {
      const a = (s.rot || 0) / 2;
      desc = C.cuboid(s.w / 2, s.h / 2, s.d / 2)
        .setTranslation(s.x, (s.y || 0) + s.h / 2, s.z)
        .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
    }
    const collider = this.world.createCollider(desc.setFriction(0.5).setRestitution(0.05), this.fixed);
    if (s.wall) this.walls.add(collider.handle);
    if (s.low || s.type === 'land' || s.type === 'bump' || s.type === 'prism' || (s.type === 'box' && (s.y || 0) + s.h < 0.3)) this.low.add(collider.handle);
    this.kinds.set(collider.handle, s.kind || { hull: 'car', pole: 'pole' }[s.type] || (s.wall ? 'wall' : 'object'));
    return collider;
  }

  /** A traffic cone that can be knocked over. Its body tells where it is. */
  addCone(x, z) {
    const R = this.R;
    const body = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, CONE.height / 2, z).setAngularDamping(0.6));
    const collider = this.world.createCollider(R.ColliderDesc.cone(CONE.height / 2, CONE.radius).setMass(2.5).setFriction(0.8), body);
    this.kinds.set(collider.handle, 'cone');
    return body;
  }

  /** Takes away what add() returned. */
  remove(colliders) {
    for (const c of colliders) {
      for (const list of [this.walls, this.low, this.kinds]) list.delete(c.handle);
      this.world.removeCollider(c, false);
    }
  }

  removeBodies(bodies) {
    for (const b of bodies) {
      for (let i = 0; i < b.numColliders(); i++) this.kinds.delete(b.collider(i).handle);
      this.world.removeRigidBody(b);
    }
  }

  /** The first thing (not ground or kerb) that really touches one of the colliders, or null. */
  touching(colliders) {
    let kind = null;
    for (const own of colliders) {
      this.world.contactPairsWith(own, (other) => {
        if (kind || this.low.has(other.handle)) return;
        this.world.contactPair(own, other, (m) => {
          for (let i = 0; i < m.numContacts(); i++) if (m.contactDist(i) < 0.002 || m.contactImpulse(i) > 0) kind = this.kinds.get(other.handle) || 'object';
        });
      });
    }
    return kind;
  }

  /** Where things (not ground or kerbs) press on the colliders: {points: [{x, y, z}], other}, or null. */
  contacts(colliders) {
    const points = [];
    let other = null;
    for (const own of colliders) {
      this.world.contactPairsWith(own, (c) => {
        if (this.low.has(c.handle)) return;
        this.world.contactPair(own, c, (m) => {
          for (let i = 0; i < m.numSolverContacts(); i++) {
            const p = m.solverContactPoint(i);
            if (!p) continue;
            points.push({ x: p.x, y: p.y, z: p.z });
            other = c.handle;
          }
        });
      });
    }
    return points.length ? { points, other } : null;
  }

  /** Metres from a point along a level direction to the nearest obstacle, up to `max`. */
  distance(from, dir, max, body) {
    const seen = (c) => !this.low.has(c.handle);
    const hit = this.world.castRay(new this.R.Ray(from, dir), max, true, undefined, undefined, undefined, body, seen);
    return hit ? hit.timeOfImpact : max;
  }

  /** Height of the floor below a point: the ground, a bridge, a storey of a car park. */
  floorBelow({ x, y, z }) {
    const hit = this.world.castRay(new this.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 30, true, undefined, undefined, undefined, undefined, (c) => this.low.has(c.handle));
    return hit ? y - hit.timeOfImpact : 0;
  }

  /** How far one can see from `from` towards `to` before a building is in the way, 0..1. */
  clearView(from, to) {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const isWall = (c) => this.walls.has(c.handle);
    const hit = this.world.castRay(new this.R.Ray(from, d), 1, true, undefined, undefined, undefined, undefined, isWall);
    return hit ? hit.timeOfImpact : 1;
  }

  /** Runs whole fixed steps; returns how far we are into the next one (0..1) for interpolation. */
  advance(dt, before, after) {
    this.accumulator = Math.min(this.accumulator + dt, STEP * 6); // slow devices lose time, not stability
    while (this.accumulator >= STEP) {
      before(STEP);
      this.world.step();
      after(STEP);
      this.accumulator -= STEP;
    }
    return this.accumulator / STEP;
  }
}
