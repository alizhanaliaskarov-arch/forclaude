// Which wheels slide when, for the marks and the smoke; and the horn in the traffic.
// Run: node tests/tyres.test.mjs [car ...]
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';
import { Traffic } from '../src/city/Traffic.js';
import { layOut } from '../src/metro/layout.js';
import { MetroSite } from '../src/metro/site.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  (${info})`);
};
const only = process.argv.slice(2);
for (const spec of CARS.filter((c) => !only.length || only.includes(c.id))) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 4000, d: 12000, h: 1, y: -1 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  /** @returns how hard each wheel rubbed at most */
  const run = (seconds, input = {}, until) => {
    const most = [0, 0, 0, 0];
    for (let i = 0; i < seconds / STEP; i++) {
      car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false, reverse: false, ...input });
      world.world.step();
      car.afterStep();
      car.tyres.rub.forEach((r, k) => (most[k] = Math.max(most[k], r)));
      if (until?.()) break;
    }
    return most;
  };
  const show = (a) => a.map((v) => v.toFixed(2)).join(' ');
  const to = (v) => run(20, { throttle: 0.6 }, () => car.speed > v);
  run(1);
  let r = run(3, { throttle: 0.4 }).map((v, i) => Math.max(v, to(11)[i]));
  r = run(3, { throttle: 0.25, steer: 0.5 }).map((v, i) => Math.max(v, r[i]));
  r = run(6, { brake: 0.5 }).map((v, i) => Math.max(v, r[i]));
  check(`${spec.id}: calm driving leaves no marks`, Math.max(...r) < 0.05, show(r));
  to(17);
  r = run(0.8, { brake: 1 });
  check(`${spec.id}: braking hard leaves faint ones without smoke`, r.every((v) => v > 0.1 && v < 0.32), show(r));
  to(14);
  r = run(1.5, { steer: 0.8, handbrake: true });
  check(`${spec.id}: the handbrake makes the rear tyres smoke`, r[2] > 0.8 && r[3] > 0.8, show(r));
  run(8, { brake: 1 });
  const a = car.pose();
  r = run(2, { throttle: 1, brake: 1 });
  const b = car.pose();
  const smoking = r.filter((v) => v > 0.8).length;
  check(`${spec.id}: gas and brake together: two wheels spin, the car stays`, smoking === 2 && Math.hypot(a.x - b.x, a.z - b.z) < 0.1, `${show(r)}, ${Math.round(car.drivetrain.rpm)} rpm`);
  check(`${spec.id}: the engine revs, but not into the red`, car.drivetrain.rpm > spec.engine.redline * 0.6 && car.drivetrain.rpm < spec.engine.redline);
  run(1.5);
  check(`${spec.id}: then it is over`, car.tyres.most === 0 && car.drivetrain.rpm < spec.engine.idle + 100, `${Math.round(car.drivetrain.rpm)} rpm`);
}
if (!only.length) {
  const traffic = new Traffic([{ length: 4.4, halfWidth: 0.9, weight: 1 }], { count: 30, seed: 3, net: new MetroSite(layOut()).net });
  const me = { x: 300, z: 0, yaw: 0, speed: 0, length: 4.7, halfWidth: 0.92 };
  traffic.start(me);
  const car = traffic.cars[0];
  const at = (d) => ({ ...me, yaw: car.yaw, x: car.x - Math.sin(car.yaw) * d, z: car.z - Math.cos(car.yaw) * d });
  traffic.step(STEP, at(12), () => true);
  traffic.heard();
  check('the horn: the car ahead hurries', car.hurry > 5, `${car.hurry}`);
  car.hurry = 0;
  traffic.step(STEP, at(-12), () => true);
  traffic.heard();
  check('...one behind does not', !(car.hurry > 0));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
