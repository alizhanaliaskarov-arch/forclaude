// Tuned cars in the real physics: every step has to be felt, the garage has to tell the truth,
// and no combination may tip a car over.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';
import { STEPS, sprint, stopping, tune } from '../src/vehicle/tuning.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: true };

function setup(spec) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 4000, d: 4000, h: 1, y: -1 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const run = (seconds, input = {}, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      car.step(STEP, { ...idle, ...input });
      world.world.step();
      car.afterStep();
      if (each?.() === false) return i * STEP;
    }
    return seconds;
  };
  run(1.5);
  return { car, run, done: () => world.world.free() };
}
const lean = (car) => {
  const q = car.body.rotation();
  return (Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z))) * 180) / Math.PI;
};

function measure(spec) {
  const a = setup(spec);
  const height = a.car.body.translation().y;
  const hundred = a.run(30, { throttle: 1 }, () => a.car.speed < 27.78);
  const drift = Math.abs(a.car.body.translation().x);
  const z = a.car.body.translation().z;
  a.run(10, { brake: 1 }, () => a.car.speed > 0.3);
  const stop = a.car.body.translation().z - z;
  a.done();
  return { height, hundred, stop, drift, ...corner(spec, 16) };
}
/** Full lock at the given speed. */
function corner(spec, v) {
  const b = setup(spec);
  b.run(30, { throttle: 0.6 }, () => b.car.speed < v);
  let [grip, roll, i] = [0, 0, 0];
  b.run(3.3, { steer: 1, throttle: 0.35 }, () => {
    if (i++ > 60) [grip, roll] = [Math.max(grip, Math.abs(b.car.body.angvel().y * b.car.speed) / 9.81), Math.max(roll, lean(b.car))];
  });
  // and a sudden change of direction
  b.run(1.5, { steer: -1, throttle: 0.35 }, () => void (roll = Math.max(roll, lean(b.car))));
  b.done();
  return { grip, roll };
}

for (const car of CARS) {
  const m = Array.from({ length: STEPS + 1 }, (_, n) => measure(tune(car, { engine: n, brakes: n, chassis: n, weight: n })));
  const rises = (f) => m.every((x, i) => !i || f(x, m[i - 1]));
  const list = (key, d) => m.map((x) => x[key].toFixed(d)).join(' ');
  check(`${car.id}: each step is faster`, rises((a, b) => a.hundred < b.hundred - 0.05), list('hundred', 2) + ' s');
  check(`${car.id}: each step stops sooner`, rises((a, b) => a.stop < b.stop - 0.5), list('stop', 1) + ' m');
  check(`${car.id}: each step corners harder`, rises((a, b) => a.grip > b.grip - 0.005) && m[STEPS].grip > m[0].grip + 0.03, list('grip', 2) + ' g');
  check(`${car.id}: each step leans less and never tips over`, m.every((x) => x.roll < 12) && m[STEPS].roll < m[0].roll, list('roll', 1) + ' deg');
  check(`${car.id}: sits lower`, m.every((x, i) => Math.abs(x.height + i * 0.01) < 0.012), list('height', 3) + ' m');
  check(`${car.id}: still drives straight`, m.every((x) => x.drift < 0.5));
  check(`${car.id}: the garage tells the right time`, m.every((x, i) => Math.abs(sprint(tune(car, { engine: i, brakes: i, chassis: i, weight: i })) - x.hundred) < 0.3), m.map((_, i) => sprint(tune(car, { engine: i, brakes: i, chassis: i, weight: i })).toFixed(2)).join(' '));
  check(`${car.id}: and the right way to a stop`, m.every((x, i) => Math.abs(stopping(tune(car, { engine: i, brakes: i, chassis: i, weight: i })) - x.stop) < 1.5), m.map((_, i) => stopping(tune(car, { engine: i, brakes: i, chassis: i, weight: i })).toFixed(1)).join(' '));
  for (const [name, levels] of [['chassis only', { chassis: 3 }], ['all but the chassis', { engine: 3, brakes: 3, weight: 3 }]]) {
    const worst = Math.max(...[12, 16, 22, 28].map((v) => corner(tune(car, levels), v).roll));
    check(`${car.id}: does not tip over, ${name}`, worst < 14, worst.toFixed(1) + ' deg');
  }
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
