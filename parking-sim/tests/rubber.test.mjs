// Wear, punctures and what they do to the drive.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS, carById } from '../src/vehicle/specs.js';
import { Rubber, SINK } from '../src/vehicle/Rubber.js';
import { modeById } from '../src/vehicle/modes.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? `  (${info})` : ''}`);
};
const GROUND = { type: 'box', x: 0, z: 0, w: 900, d: 900, h: 1, y: -1 };
const bump = (x, z) => ({ lift: z > 30 && z < 31.1 ? 0.055 * Math.sin((Math.PI * (z - 30)) / 1.1) : 0, wave: 0 });
function setup(spec, { solids = [], ground, rubber = new Rubber() } = {}) {
  const world = new PhysicsWorld(RAPIER, [GROUND, ...solids]);
  world.ground = ground;
  const sim = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const events = [];
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false };
  rubber.fit(sim);
  const run = (seconds, change = {}, until = () => false) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) {
      sim.step(STEP, { ...input, ...change });
      world.world.step();
      sim.afterStep();
      const e = rubber.step(STEP, sim);
      if (e) events.push(e);
    }
  };
  const roll = (v) => {
    sim.body.setLinvel({ x: 0, y: 0, z: v }, true);
    for (const w of sim.tyres.wheels) w.turn = v / spec.wheelRadius;
  };
  run(1);
  return { sim, rubber, run, roll, events };
}
const kerb = { type: 'box', x: 0, z: 40, w: 30, d: 20, h: 0.15, y: 0 };

for (const spec of CARS) {
  const over = (v, o, times = 1) => {
    const t = setup(spec, o);
    for (let n = 0; n < times && !t.events.length; n++) {
      t.sim.place(0, 0.02, 0, 0);
      t.run(0.5);
      t.roll(v);
      t.run(60 / v, {}, () => t.sim.pose().z > 46);
    }
    return t;
  };
  check(`${spec.id}: creeping up a kerb harms no tyre`, !over(2.5, { solids: [kerb] }).events.length);
  const fast = over(17, { solids: [kerb] }, 3);
  check(`${spec.id}: 60 km/h over a kerb tears one tyre, at the third time at the latest`, fast.events.length === 1 && fast.events[0].why === 'kerb' && fast.rubber.flat >= 0, JSON.stringify(fast.events));
  check(`${spec.id}: speed bumps harm no tyre, not even at 80 km/h`, !over(22, { ground: bump }).events.length);
}

const bmw = carById('bmw');
{
  const t = setup(bmw);
  t.rubber.pierce(0, 1);
  const before = t.sim.body.translation().y;
  t.run(3);
  const f = t.sim.suspension.state[0];
  check('without air the corner stands lower', t.rubber.flat === 0 && f.hub - bmw.wheelRadius < -0.8 * SINK && before - t.sim.body.translation().y > 0.004, `${((f.hub - bmw.wheelRadius) * 1000).toFixed(0)} mm`);
  t.roll(14);
  t.run(3, { throttle: 0.3 });
  const x = t.sim.pose().x;
  check('a flat tyre in front on the left pulls to the left', x > 0.3 && x < 14, `${x.toFixed(1)} m aside after 3 s`);
  t.run(5, { throttle: 1, steer: -0.06 });
  check('it still drives', t.sim.speed > 9, `${(t.sim.speed * 3.6).toFixed(0)} km/h`);
  t.rubber.change(0);
  t.run(1);
  check('the spare wheel puts it right', t.rubber.flat === -1 && Math.abs(t.sim.suspension.sink[0]) < 1e-9);
}
{
  const stop = (wear, grip) => {
    const rubber = new Rubber();
    rubber.wear.fill(wear);
    const t = setup(bmw, { rubber });
    t.sim.grip = grip;
    t.roll(27.8);
    t.run(0.1);
    const z = t.sim.pose().z;
    t.run(12, { brake: 1 }, () => t.sim.speed < 0.3);
    return t.sim.pose().z - z;
  };
  const [dry, dryWorn, wet, wetWorn] = [stop(0, 1), stop(1, 1), stop(0, 0.72), stop(1, 0.72)];
  check('worn tyres need longer to stop, above all on a wet road', dryWorn > dry * 1.06 && wetWorn / wet > dryWorn / dry + 0.1, [dry, dryWorn, wet, wetWorn].map((v) => v.toFixed(0)).join(', ') + ' m');
}
{
  const t = setup(bmw);
  t.roll(25);
  t.run(60, { throttle: 0.15 }, () => t.sim.pose().z > 400);
  check('driving hardly wears them', t.rubber.worst < 0.01, t.rubber.worst.toFixed(4));
  const d = setup(bmw);
  d.sim.mode = modeById('drift');
  d.run(60, { throttle: 1, steer: 1 });
  check('a minute of doughnuts shows on the rear tyres', d.rubber.wear[2] > 0.15 && d.rubber.wear[2] < 0.7 && d.rubber.wear[2] > d.rubber.wear[0] * 1.5, d.rubber.wear.map((v) => v.toFixed(2)).join(' '));
  const back = new Rubber();
  back.load(JSON.parse(JSON.stringify(d.rubber.save())));
  check('it is kept', back.wear.every((v, i) => Math.abs(v - d.rubber.wear[i]) < 0.001));
  back.load({ wear: [2, 0, 0, 0], air: [1, 1, 1, 1] });
  check('nonsense from the storage means new tyres', back.worst === 0);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
