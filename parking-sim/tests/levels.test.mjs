// Proves that every parking task can be done: an autopilot drives the real car through each of them.
// Run: npm run test:levels            (all, in parallel)
//      node tests/levels.test.mjs 7 12 r3   (only these; r = random task with that seed)
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS, randomLevel, sceneryOf, targetOf } from '../src/game/levels.js';
import { Session } from '../src/game/Session.js';
import { SEDAN } from '../src/vehicle/specs.js';

const args = process.argv.slice(2);
if (!args.length) {
  const jobs = [...LEVELS.map((l) => String(l.number)), ...Array.from({ length: 10 }, (_, i) => 'r' + (i + 1))];
  const n = Math.min(4, availableParallelism());
  const codes = await Promise.all(
    Array.from({ length: n }, (_, k) => new Promise((done) => fork(new URL(import.meta.url), jobs.filter((_, i) => i % n === k)).on('exit', done))),
  );
  const bad = codes.reduce((a, c) => a + (c ?? 1), 0);
  console.log(bad ? `${bad} FAILED` : `all ${jobs.length} tasks passed`);
  process.exit(bad ? 1 : 0);
}

const { loadSite } = await import('./site.mjs');
const { PhysicsWorld, STEP } = await import('../src/physics/PhysicsWorld.js');
const { VehiclePhysics } = await import('../src/vehicle/VehiclePhysics.js');
const { carSolids } = await import('../src/world/ParkedCars.js');
const { Driver, legsOf, makeProbe, plan } = await import('./autopilot.mjs');
const site = await loadSite();
let failed = 0;

for (const arg of args) {
  const level = arg[0] === 'r' ? randomLevel(+arg.slice(1)) : LEVELS[arg - 1];
  const scene = sceneryOf(level, 96);
  const physics = new PhysicsWorld(site.RAPIER, [...site.solids, ...scene.solids, ...carSolids(scene.cars, site.shapes)]);
  scene.cones.forEach(([x, z]) => physics.addCone(x, z));
  const car = new VehiclePhysics(physics, SEDAN, level.start);
  const target = targetOf(level);
  const session = new Session(level, target);
  const tick = (input) => {
    car.step(STEP, input);
    physics.world.step();
    car.afterStep();
  };
  const still = { throttle: 0, brake: 1, steer: 0, handbrake: false, autoReverse: false, reverse: false };
  for (let i = 0; i < 30; i++) tick(still);
  let verdict = car.touching() ? `touches ${car.touching()} at the start` : null;
  let way = null;
  for (const margin of [0.22, 0.14, 0.08]) {
    if (verdict || way) break;
    way = plan(makeProbe(physics, car.body, margin), level.start, session.gates, target, level.mode);
    if (way) way.margin = margin;
  }
  if (!verdict && !way) verdict = 'no way found';
  if (way) {
    const driver = new Driver(way);
    for (let t = 0; t < 240 && session.state === 'drive'; t += STEP) {
      tick(driver.step(car.pose()));
      session.update(STEP, car.pose(), car.touching());
    }
    const p = car.pose();
    if (session.state !== 'done') verdict = `${session.state} ${session.hit || ''} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} gate ${session.gate} ${JSON.stringify(session.fit)}`;
  }
  const r = session.result;
  if (r && r.stars < 3) verdict = `only ${r.stars} stars: ${r.time.toFixed(0)} s of ${level.par}, off ${r.offset.toFixed(2)} m, ${r.angle.toFixed(1)} deg`;
  if (verdict) failed++;
  const moves = way ? legsOf(way).length : 0;
  console.log(
    `${verdict ? 'FAIL' : 'ok  '} ${arg.padStart(3)} ${level.title}: ` +
      (verdict || `${way.length / 2} m in ${moves} moves, margin ${way.margin} m, ${r.time.toFixed(0)} s (star ${level.par} s), off ${r.offset.toFixed(2)} m, ${r.angle.toFixed(1)} deg`),
  );
  physics.world.free();
}
process.exit(failed);
