// Solids that are only built near a car: a wall far away must be there in time, and stop the car.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { CARS } from '../src/vehicle/specs.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const world = new PhysicsWorld(RAPIER);
const wall = world.addNear({ type: 'box', x: 0, z: 600, w: 60, d: 1, h: 4, wall: true });
const poles = Array.from({ length: 2000 }, (_, i) => world.addNear({ type: 'pole', x: 8 + (i % 20) * 3, z: 5 * Math.floor(i / 20), r: 0.1, h: 5 }));
const car = new VehiclePhysics(world, CARS[0], { x: 0, z: 0, yaw: 0 });
const go = (seconds, input) => {
  for (let t = 0; t < seconds; t += STEP) {
    car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input });
    world.world.step();
    car.afterStep();
  }
};
check('far things are not built', !wall.collider && world.world.colliders.len() < 1000, world.world.colliders.len());
let top = 0;
let touched = null;
for (let i = 0; i < 40 && !touched; i++) {
  go(0.5, { throttle: 1 });
  top = Math.max(top, car.speed);
  touched = car.touching();
}
check('a wall stops the car at full speed', touched === 'wall' && car.pose().z < 600 && top > 40, `${touched}, z ${car.pose().z.toFixed(1)}, ${(top * 3.6).toFixed(0)} km/h`);
check('what lies behind is dropped', !poles[0].collider);
world.remove([wall]);
check('taken away for good', !wall.collider && !world.things.has(wall));
car.place(0, 0.05, 20, 0);
check('a car put elsewhere finds its surroundings at once', !!poles[80].collider);
world.remove(poles);
go(6);
check('nothing is left', world.things.size === 0 && world.live.size === 0 || [...world.live].every((c) => !c.items.size), world.things.size);
console.log(failed ? `${failed} FAILED` : 'near: all passed');
process.exit(failed ? 1 : 0);
