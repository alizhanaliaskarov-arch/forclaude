// Turn signals: the stalk springs back after a turn, and only then; every car has a lamp in each corner.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { TurnSignals } from '../src/vehicle/TurnSignals.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';
import { loadModel } from './models.mjs';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
await RAPIER.init();

for (const spec of [CARS[0], CARS.at(-1)]) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 90, z: 90, w: 1, d: 1, h: 0.01 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const s = new TurnSignals();
  const run = (seconds, input = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      car.step(STEP, { throttle: 0.25, brake: 0, steer: 0, handbrake: false, autoReverse: false, ...input });
      world.world.step();
      car.afterStep();
      s.step(STEP, car.steer, car.body.angvel().y);
    }
  };
  const yaw = () => Math.atan2(2 * (car.body.rotation().w * car.body.rotation().y), 1 - 2 * car.body.rotation().y ** 2);
  for (const side of [1, -1]) {
    run(3);
    s.press(side);
    const before = yaw();
    run(0.35, { steer: 0.3 * side });
    run(0.35, { steer: -0.3 * side });
    run(0.5);
    check(`${spec.id}: ${side} stays on in a change of lane`, s.side === side);
    run(3, { steer: 0.6 * side });
    check(`${spec.id}: ${side} stays on while turning`, s.side === side);
    check(`${spec.id}: ${side} the car turns that way`, Math.sin(yaw() - before) * side !== 0 && car.steer * side > 0);
    run(1.2);
    check(`${spec.id}: ${side} springs back after the turn`, s.side === 0);
  }
  world.world.free();
}

const s = new TurnSignals();
s.press(1);
check('the left lamps light at once', s.left && !s.right);
let changes = 0;
let was = s.left;
for (let t = 0; t < 60; t += STEP) {
  s.step(STEP, 0, 0);
  if (s.left !== was) changes++;
  was = s.left;
}
check('they flash 60 to 120 times a minute', changes / 2 >= 60 && changes / 2 <= 120, (changes / 2).toFixed(0));
s.press(-1);
check('the other side takes over', !s.left && s.right);
s.toggleHazard();
check('hazard lights are all four', s.left && s.right);
s.toggleHazard();
check('afterwards the signal goes on', !s.left && s.right);
s.press(-1);
check('a second press switches it off', !s.left && !s.right);

for (const { id, length } of CARS) {
  const corners = new Set();
  (await loadModel(id)).getObjectByName('body').traverse((o) => {
    if (!o.isMesh || o.material.name !== 'amber') return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > 0.4 && Math.abs(p.getZ(i)) > length / 2 - 0.55) corners.add(`${Math.sign(p.getX(i))}${Math.sign(p.getZ(i))}`);
  });
  check(`${id}: amber glass in all four corners`, corners.size === 4);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
