// Crashes with the real physics: how hard, where the dents are, and what they do to the car.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { Damage } from '../src/vehicle/Damage.js';
import { CARS, carById } from '../src/vehicle/specs.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const asphalt = { type: 'box', x: 0, z: 0, w: 4000, d: 4000, h: 1, y: -1 };
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false };

function setup(spec, solids = []) {
  const world = new PhysicsWorld(RAPIER, [asphalt, ...solids]);
  const sim = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const damage = new Damage(spec);
  const run = (seconds, input = {}) => {
    for (let i = 0; i < seconds / STEP; i++) {
      sim.step(STEP, { ...idle, ...input });
      world.world.step();
      sim.afterStep();
      if (sim.impact) damage.add(sim.impact);
      sim.power = damage.power;
      sim.pull = damage.pull;
    }
  };
  run(1);
  return { sim, damage, run };
}
/** Throws the car at something. @param v speed along +z @param x sideways */
function crash(spec, solids, v, vx = 0) {
  const t = setup(spec, solids);
  t.sim.body.setLinvel({ x: vx, y: 0, z: v }, true);
  t.run(1.2);
  return t;
}
const wall = (z) => ({ type: 'box', x: 0, z: z + 0.5, w: 30, d: 1, h: 3, wall: true });
const total = (d) => d.hits.reduce((a, h) => a + h.v, 0);
const o = {};

for (const spec of CARS) {
  const nose = spec.outline[0][0];
  const { damage: d } = crash(spec, [wall(nose + 1)], 10);
  const tip = d.at(0, 0.6, nose, o).dz;
  const door = d.at(spec.trackHalf, 0.7, 0, {}).dx;
  check(`${spec.id}: 36 km/h into a wall flattens the nose only`, tip < -0.09 && Math.abs(door) < 0.005 && d.zones.front > 0.5 && d.zones.rear === 0, `${(tip * 100).toFixed(0)} cm, condition ${d.health} %`);
}

const sedan = carById('sedan');
const nose = sedan.outline[0][0];
{
  const list = [1.5, 4, 8, 14].map((v) => crash(sedan, [wall(nose + 1)], v).damage);
  check('the harder the crash, the worse the car', list.every((d, i) => !i || d.loss > list[i - 1].loss * 1.4), list.map((d) => `${d.health} %`).join(', '));
  check('a crash costs about its speed', [1.5, 4, 8, 14].every((v, i) => total(list[i]) > v * 0.75 && total(list[i]) < v * 1.35), list.map((d) => total(d).toFixed(1)).join(', '));
  check('it takes a hard crash to weaken the engine', list[0].power > 0.97 && list[3].power < 0.65 && list[3].power >= 0.4, list.map((d) => d.power.toFixed(2)).join(', '));
}
{
  const { damage: d } = crash(sedan, [{ type: 'pole', x: 0.62, z: nose + 1, r: 0.12, h: 4 }], 9);
  check('a post at the front left dents that corner', d.at(0.62, 0.6, nose - 0.1, o).dz < -0.08 && Math.abs(d.at(-0.62, 0.6, nose - 0.1, {}).dz) < Math.abs(o.dz) / 3, `${(o.dz * 100).toFixed(0)} cm`);
  check('and bends the steering to the left', d.pull > 0.005, d.pull.toFixed(3));
}
{
  const { damage: d } = crash(sedan, [{ type: 'box', x: 1.7, z: 0, w: 1, d: 20, h: 3, wall: true }], 0, 6);
  check('sideways into a wall: dents in the left side', d.zones.left > 0.2 && d.at(0.9, 0.65, 0.2, o).dx < -0.03 && d.at(-0.9, 0.65, 0.2, {}).dx === 0, `${(o.dx * 100).toFixed(0)} cm`);
  check('the wheels stay clear', Math.abs(d.at(0.9, 0.6, sedan.wheelbase / 2, {}).dx) < 0.06);
}
{
  const { damage: d } = crash(sedan, [wall(nose + 0.1)], 0.25);
  check('a gentle touch leaves nothing', d.health === 100 && !d.hits.length);
}
{
  const { damage: d, run } = crash(sedan, [{ type: 'bump', x: 0, z: 9, w: 12, d: 0.3, h: 0.12, slope: 0.05 }], 7);
  run(1.5);
  check('kerbs do no damage', d.health === 100);
  run(6, { throttle: 1, steer: 0.4 });
  run(3, { brake: 1 });
  check('neither does driving', d.health === 100);
}
{
  // no folds that go through each other: neighbouring points keep their order
  const { damage: d } = crash(sedan, [wall(nose + 1)], 25);
  for (let i = 0; i < 12; i++) d.add({ n: [0, -1], s0: -nose, u0: -0.6, u1: 0.6, y: 0.6, v: 12, time: 10 + i });
  let worst = 1;
  for (const x of [-0.7, -0.2, 0.3, 0.8]) for (const y of [0.4, 0.6, 0.8, 0.95]) for (let z = nose; z > 0; z -= 0.02) worst = Math.min(worst, (z + d.at(x, y, z, {}).dz - (z - 0.02) - d.at(x, y, z - 0.02, {}).dz) / 0.02);
  check('a wreck does not turn inside out', worst > 0, worst.toFixed(2));
  check('the worst car still moves', d.health === 0 && d.power >= 0.4 && Math.abs(d.at(0, 0.6, nose, {}).dz) <= 0.3);
  for (let i = 0; i < 60; i++) d.add({ n: [1, 0], s0: -0.9, u0: i % 3 - 1, u1: i % 3 - 1, y: 0.6, v: 2, time: 100 + i });
  check('the list of dents stays short', d.hits.length <= 18);
  d.repair();
  check('repaired is like new', d.health === 100 && d.power === 1 && d.pull === 0 && d.at(0, 0.6, nose, {}).dz === 0);
}
{
  const time = (power) => {
    const t = setup(sedan);
    t.damage.engine = (1 - power) / 0.6;
    let s = 0;
    while (t.sim.speed < 16.7 && s < 60) {
      t.run(0.25, { throttle: 1 });
      s += 0.25;
    }
    return s;
  };
  const [good, bad] = [time(1), time(0.4)];
  check('a damaged engine is slow, but it goes', bad > good * 1.6 && bad < 30, `0-60 km/h in ${good} and ${bad} s`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
