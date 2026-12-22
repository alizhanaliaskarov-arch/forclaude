// Rapier world with the static scenery. Knows nothing about rendering, so tests run it in Node.
export const STEP = 1 / 60;
export const GRASS_Y = -0.06;

export class PhysicsWorld {
  /**
   * @param RAPIER the initialised module
   * @param solids list from the scene builders:
   *   {type:'box', x, z, w, d, h, y?, rot?}   upright box standing on y (default 0)
   *   {type:'bump', x, z, w, d, h, slope}     low box with sloped sides that wheels can climb
   *   {type:'prism', pts, h, slope}           low convex plate with the outline [[x, z], ...]
   *   {type:'pole', x, z, r, h}
   *   {type:'hull', points, x, z, rot}        convex shape around the given points
   *   wall: true marks buildings, which the camera must stay out of
   */
  constructor(RAPIER, solids = []) {
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.accumulator = 0;
    this.walls = new Set(); // colliders that a camera must not look through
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
      desc = C.convexHull(s.points).setTranslation(s.x, 0, s.z).setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
    } else if (s.type === 'pole') {
      desc = C.cylinder(s.h / 2, s.r).setTranslation(s.x, s.h / 2, s.z);
    } else {
      const a = (s.rot || 0) / 2;
      desc = C.cuboid(s.w / 2, s.h / 2, s.d / 2)
        .setTranslation(s.x, (s.y || 0) + s.h / 2, s.z)
        .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
    }
    const collider = this.world.createCollider(desc.setFriction(0.5).setRestitution(0.05), this.fixed);
    if (s.wall) this.walls.add(collider.handle);
    return collider;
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
