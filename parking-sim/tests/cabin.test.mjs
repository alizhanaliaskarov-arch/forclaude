// What the driver feels in the cabin, with the real physics: the head must react the right way,
// stay inside the cabin whatever happens, and come to rest again.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics, rotate } from '../src/vehicle/VehiclePhysics.js';
import { HeadMotion, Pendulum } from '../src/controls/HeadMotion.js';
import { CARS, carById } from '../src/vehicle/specs.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const asphalt = { type: 'box', x: 0, z: 0, w: 4000, d: 4000, h: 1, y: -1 };
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false };
const cm = (v) => `${(v * 100).toFixed(1)} cm`;

function ride(spec, solids = []) {
  const world = new PhysicsWorld(RAPIER, [asphalt, ...solids]);
  const sim = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const head = new HeadMotion();
  const dice = new Pendulum();
  const { idle: low, redline, shake } = spec.engine;
  const run = (seconds, input = {}, rough = 0) => {
    const seen = [];
    for (let i = 0; i < seconds / STEP; i++) {
      sim.step(STEP, { ...idle, ...input });
      world.world.step();
      sim.afterStep();
      const q = sim.body.rotation();
      const l = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, sim.body.linvel());
      if (sim.impact) head.hit(sim.impact.n, sim.impact.v);
      head.step(STEP, { v: [l.x, l.y, l.z], turn: sim.body.angvel().y, steer: sim.steer, rpm: (sim.drivetrain.rpm - low) / (redline - low), shake, rough });
      dice.step(STEP, head.acc);
      seen.push({ ...head.curr, stun: head.stun, dx: dice.x, dz: dice.z });
    }
    const all = (k, f) => f(...seen.map((s) => s[k]));
    return { seen, min: (k) => all(k, Math.min), max: (k) => all(k, Math.max), last: seen.at(-1), mean: (k, from = 0) => seen.slice(from).reduce((a, s) => a + s[k], 0) / (seen.length - from) };
  };
  run(1.5);
  return { sim, head, run };
}
const inside = (r) => Math.max(Math.abs(r.min('x')), r.max('x')) <= 0.075 && Math.max(Math.abs(r.min('y')), r.max('y')) <= 0.05 && Math.max(Math.abs(r.min('z')), r.max('z')) <= 0.101;

for (const spec of CARS) {
  const t = ride(spec);
  const still = t.run(3);
  const size = still.max('y') - still.min('y');
  const go = t.run(4, { throttle: 1 });
  const bend = t.run(2, { throttle: 0.3, steer: 0.35 }); // to the left
  t.run(1.5, { throttle: 0.3 });
  const stop = t.run(0.7, { brake: 1 });
  const rest = t.run(7, { brake: 1 }); // a fast one first has to come to a stop
  check(`${spec.id}: breathing and engine at a standstill`, size > 0.002 && size < 0.008 && Math.abs(still.max('pitch')) < 0.004, cm(size));
  check(`${spec.id}: pressed back, thrown forward`, go.min('z') < -0.012 && stop.max('z') > 0.02 && stop.max('pitch') > 0.005, `${cm(go.min('z'))}, ${cm(stop.max('z'))}`);
  check(`${spec.id}: leans out of the bend and looks into it`, bend.mean('x', 60) < -0.01 && bend.last.look > 0.03 && bend.mean('dx', 60) < -0.1, `${cm(bend.mean('x', 60))}, look ${((bend.last.look * 180) / Math.PI).toFixed(0)} deg, dice ${((bend.mean('dx', 60) * 180) / Math.PI).toFixed(0)} deg`);
  check(`${spec.id}: everything calms down`, Math.abs(rest.last.z) < 0.004 && Math.abs(rest.last.x) < 0.004 && Math.abs(rest.last.pitch) < 0.004 && Math.abs(rest.last.dz) < 0.08);
  check(`${spec.id}: stays inside the cabin`, [still, go, bend, stop, rest].every(inside));
}
const sedan = carById('sedan');
const nose = sedan.outline[0][0];
const wall = { type: 'box', x: 0, z: nose + 1.5, w: 30, d: 1, h: 3, wall: true };
const crash = (v) => {
  const t = ride(sedan, [wall]);
  t.sim.body.setLinvel({ x: 0, y: 0, z: v }, true);
  return t.run(5);
};
{
  const [soft, hard, mad] = [1, 8, 40].map(crash);
  check('a crash throws the head forward and stuns', hard.max('z') > 0.06 && hard.max('stun') > 0.2 && soft.max('stun') === 0, `${cm(hard.max('z'))}, ${hard.max('stun').toFixed(2)}`);
  check('even a mad one leaves it in the cabin', inside(mad) && inside(hard) && [mad, hard].every((r) => ['pitch', 'yaw', 'roll'].every((k) => Math.max(r.max(k), -r.min(k)) < 0.35)), `pitch ${((mad.max('pitch') * 180) / Math.PI).toFixed(0)} deg`);
  check('the picture is clear again soon', hard.last.stun < 0.02 && mad.last.stun < 0.05);
}
{
  const kerb = { type: 'box', x: 0, z: 8, w: 30, d: 3, h: 0.13 };
  const over = (solids, rough) => {
    const t = ride(sedan, solids);
    t.sim.body.setLinvel({ x: 0, y: 0, z: 5 }, true);
    const r = t.run(2.5, {}, rough);
    return r.max('y') - r.min('y');
  };
  const [flat, bump, grass] = [over([], 0), over([kerb], 0), over([], 1)];
  check('kerbs and grass are felt', bump > flat * 3 && grass > flat * 1.5, [flat, bump, grass].map(cm).join(', '));
}
{
  const a = new HeadMotion();
  a.step(STEP, { v: [0, 0, 20], turn: 0, steer: 0, rpm: 0 });
  a.step(STEP, { v: [0, 0, 20], turn: 0, steer: 0, rpm: 0 });
  check('a car that is put somewhere at speed does not jerk', Math.abs(a.curr.z) < 0.001);
  check('speed opens the picture', a.wide > 1.5 && a.wide <= 7, a.wide.toFixed(1));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
