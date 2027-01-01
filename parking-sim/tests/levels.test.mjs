// Proves that every parking task can be done: an autopilot drives the real car through each of them.
// Run: npm run test:levels            (all, in parallel)
//      node tests/levels.test.mjs 7 12 r3   (only these; r = random task with that seed)
//      add --stance=floor for a lowered car (low, floor, lift, soft),
//      add --car=van for another car, --tuned for one with all the work done, --manual for gears by hand, npm run test:cars takes all of them
import { FIRST_MODE, modeById } from '../src/vehicle/modes.js';
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS, forCar, randomLevel, sceneryOf, settle, targetOf } from '../src/game/levels.js';
import { Session } from '../src/game/Session.js';
import { carById } from '../src/vehicle/specs.js';
import { WET_GRIP } from '../src/world/atmosphere.js';
import { tune } from '../src/vehicle/tuning.js';

const which = process.argv.find((a) => a.startsWith('--car='));
const tuned = process.argv.includes('--tuned');
const wet = process.argv.includes('--wet');
const manual = process.argv.includes('--manual'); // gears by hand
const stance = process.argv.find((a) => a.startsWith('--stance='))?.slice(9) || 'factory';
const spec = tune(carById(which ? which.slice(6) : 'bmw'), tuned ? { engine: 3, brakes: 3, chassis: 3, weight: 3 } : {}, { factory: {}, low: { height: -4 }, floor: { height: -7, springs: 3, dampers: 2 }, soft: { springs: -3, dampers: -3 }, lift: { height: 5 } }[stance]);
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!args.length) {
  const jobs = [...LEVELS.map((l) => String(l.number)), ...Array.from({ length: 10 }, (_, i) => 'r' + (i + 1))];
  const n = Math.min(4, availableParallelism());
  const codes = await Promise.all(
    Array.from({ length: n }, (_, k) => new Promise((done) => fork(new URL(import.meta.url), [...jobs.filter((_, i) => i % n === k), `--car=${spec.id}`, `--stance=${stance}`, ...(tuned ? ['--tuned'] : []), ...(wet ? ['--wet'] : []), ...(manual ? ['--manual'] : [])]).on('exit', done))),
  );
  const bad = codes.reduce((a, c) => a + (c ?? 1), 0);
  console.log(bad ? `${spec.id}: ${bad} FAILED` : `${spec.id}: all ${jobs.length} tasks passed`);
  process.exit(bad ? 1 : 0);
}

const { loadMetro } = await import('./site.mjs');
const { PhysicsWorld, STEP } = await import('../src/physics/PhysicsWorld.js');
const { VehiclePhysics } = await import('../src/vehicle/VehiclePhysics.js');
const { carSolids } = await import('../src/world/ParkedCars.js');
const { follow, waysOf } = await import('./ramps.mjs');
const { Driver, useCar, legsOf, makeProbe, plan } = await import('./autopilot.mjs');
useCar(spec);
const site = await loadMetro();
const streets = site.site.cars(1);
/** What stands near the task: the rest of the city plays no part. */
const around = (l, reach) => (o) => Math.hypot(o.x - l.start.x, o.z - l.start.z) < reach + Math.max(o.w || 0, o.d || 0) || o.w > 400 || o.d > 400 || (o.points && !o.x && o.low); // the ramps of the car parks lie where their points are
let failed = 0;

/** One drive. The route keeps `margin` metres from everything. @param haste see Driver */
function attempt(task, margin, haste) {
  const level = forCar(task, spec.length);
  const scene = sceneryOf(level, 96, streets);
  const physics = new PhysicsWorld(site.RAPIER, [...site.solids, ...scene.solids, ...carSolids(scene.cars, site.shapes)].filter(around(level, 300)));
  scene.cones.forEach(([x, z]) => physics.addCone(x, z));
  const car = new VehiclePhysics(physics, spec, level.start);
  car.mode = modeById(process.env.MODE || FIRST_MODE); // as the game comes
  if (wet || level.sky?.weather === 'rain') car.grip = WET_GRIP;
  const target = targetOf(level);
  const session = new Session(level, target, spec);
  car.manual = manual;
  const tick = (input) => {
    if (manual && input.reverse !== car.reverse) for (let i = 0; i < 2; i++) car.shift(input.reverse ? -1 : 1);
    car.step(STEP, input);
    physics.world.step();
    car.afterStep();
  };
  try {
    const still = { throttle: 0, brake: 1, steer: 0, handbrake: false, autoReverse: false, reverse: false };
    for (let i = 0; i < 30; i++) tick(still);
    if (car.touching()) return { verdict: `touches ${car.touching()} at the start` };
    let from = level.start;
    if (target.y) { // up the ramps first; the search knows one floor only
      const way = waysOf(spec);
      const up = follow(car, spec, level.deck, [...way.up(level.deck.levelOf(target.y), true), ...way.round(-1, way.lane, way.front)], (input) => {
        tick({ ...input, autoReverse: false, reverse: false });
        session.update(STEP, car.pose(), car.touching());
        return car.touching();
      });
      if (up !== true) return { verdict: `${up} on the way up, height ${car.pose().up.toFixed(1)}` };
      while (Math.abs(car.pose().speed) > 0.05) tick(still);
      from = car.pose();
    }
    const way = plan(makeProbe(physics, car.body, margin, target.y), from, session.gates, target, level.mode, margin > 0.2 ? 1 : 1.6);
    if (!way) return { verdict: 'no way found' };
    const driver = new Driver(way, haste);
    for (let t = 0; t < 240 && session.state === 'drive'; t += STEP) {
      tick(driver.step(car.pose()));
      session.update(STEP, car.pose(), car.touching());
    }
    const p = car.pose();
    if (session.state !== 'done') return { verdict: `${session.state} ${session.hit || ''} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} gate ${session.gate} ${JSON.stringify(session.fit)}` };
    const r = session.result;
    const text = `${way.length / 2} m in ${legsOf(way).length} moves, margin ${margin} m, ${r.time.toFixed(0)} s (star ${level.par} s), off ${r.offset.toFixed(2)} m, ${r.angle.toFixed(1)} deg`;
    return r.stars < 3 ? { verdict: `only ${r.stars} stars: ${text}` } : { text };
  } finally {
    physics.world.free();
  }
}

for (const arg of args) {
  const level = arg[0] === 'r' ? randomLevel(+arg.slice(1)) : settle(LEVELS[arg - 1], site.site);
  let run;
  const missed = [];
  for (const [margin, haste] of [[0.22, 1], [0.17, 1], [0.12, 1], [0.08, 1], [0.17, 0.6]]) {
    run = attempt(level, margin, haste);
    if (!run.verdict) break;
    missed.push(`${margin}${haste < 1 ? ' slowly' : ''}: ${run.verdict}`);
  }
  if (run.verdict) failed++;
  console.log(`${run.verdict ? 'FAIL' : 'ok  '} ${arg.padStart(3)} ${level.title}: ${run.verdict ? missed.join(' | ') : run.text}`);
}
process.exit(failed);
