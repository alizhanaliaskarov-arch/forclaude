// Rapier world with the static scenery. Knows nothing about rendering, so tests run it in Node.
export const STEP = 1 / 60;
export const GRASS_Y = -0.06;

export class PhysicsWorld {
  /**
   * @param RAPIER the initialised module
   * @param solids list from the scene builders:
   *   {type:'box', x, z, w, d, h, y?, rot?}   upright box standing on y (default 0)
   *   {type:'bump', x, z, w, d, h, slope}     low box with sloped sides that wheels can climb
   *   {type:'pole', x, z, r, h}
   */
  constructor(RAPIER, solids = []) {
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.accumulator = 0;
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
    } else if (s.type === 'pole') {
      desc = C.cylinder(s.h / 2, s.r).setTranslation(s.x, s.h / 2, s.z);
    } else {
      const a = (s.rot || 0) / 2;
      desc = C.cuboid(s.w / 2, s.h / 2, s.d / 2)
        .setTranslation(s.x, (s.y || 0) + s.h / 2, s.z)
        .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
    }
    return this.world.createCollider(desc.setFriction(0.5).setRestitution(0.05), this.fixed);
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
