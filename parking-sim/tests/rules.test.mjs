// The rules of the tasks: what counts as parked, what counts as a crash, when the next task opens.
import { loadSite } from './site.mjs';
import { LENGTH, LEVELS, CHAPTERS, sceneryOf, targetOf } from '../src/game/levels.js';
import { Session, measure } from '../src/game/Session.js';
import { Progress } from '../src/game/Progress.js';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { SEDAN } from '../src/vehicle/specs.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info}`);
};
const { RAPIER, shapes } = await loadSite();
check('car lengths used for the gaps match the models', shapes.every((s, i) => Math.abs(s.length - LENGTH[i]) < 0.03), shapes.map((s) => s.length).join(', '));

const level = LEVELS[0];
const t = targetOf(level);
const stay = (pose, seconds = 2, lvl = level, target = t) => {
  const s = new Session(lvl, target);
  for (let i = 0; i < seconds / STEP; i++) s.update(STEP, { speed: 0, ...pose }, null);
  return s;
};
const good = { x: t.x, z: t.z, yaw: t.yaw };
check('standing in the middle is parked', stay(good).state === 'done' && stay(good).result.stars === 3);
check('one second is not enough', stay(good, 1).state === 'drive');
check('rolling is not parked', stay({ ...good, speed: 0.4 }).state === 'drive');
check('the wrong way round is not parked', stay({ ...good, yaw: t.yaw + Math.PI }).fit.wrongWay && stay({ ...good, yaw: t.yaw + Math.PI }).state === 'drive');
check('over the line is not parked', stay({ ...good, x: t.x + 0.5 }).state === 'drive');
check('off centre costs a star', stay({ ...good, x: t.x + 0.3 }).result?.stars === 2);
check('crooked costs a star', stay({ ...good, yaw: t.yaw + 0.07 }).result?.stars === 2);
check('late costs a star', (() => { const s = new Session(level, t); s.time = level.par + 1; for (let i = 0; i < 120; i++) s.update(STEP, { ...good, speed: 0 }, null); return s.result.stars === 2; })());
check('side is measured to the left', measure({ x: 1, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0, w: 3, l: 6 }).side === 1);

// crashes with real contacts
const drive = (solids, cones, seconds = 4) => {
  const physics = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 400, d: 400, h: 1, y: -1 }, ...solids]);
  cones.forEach(([x, z]) => physics.addCone(x, z));
  const car = new VehiclePhysics(physics, SEDAN, { x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < seconds / STEP; i++) {
    car.step(STEP, { throttle: 0.4, brake: 0, steer: 0, handbrake: false, autoReverse: false, reverse: false });
    physics.world.step();
    car.afterStep();
    const hit = car.touching();
    if (hit) return [hit, car.pose().z + SEDAN.length / 2];
  }
  return [null];
};
check('open road: no crash', drive([], [])[0] === null);
check('a kerb and a wheel stop are no crash', drive([{ type: 'bump', x: 0, z: 9, w: 9, d: 0.3, h: 0.15, slope: 0.12 }, { type: 'bump', x: 0, z: 14, w: 2, d: 0.12, h: 0.14, slope: 0.08 }], [])[0] === null);
const [cone, coneAt] = drive([], [[0.3, 9]]);
check('a cone is', cone === 'cone' && Math.abs(coneAt - 8.9) < 0.15, coneAt?.toFixed(2));
check('a parked car is', drive([{ type: 'hull', points: shapes[0].points, x: 0, z: 12, rot: 0, kind: 'car' }], [])[0] === 'car');
check('a post is', drive([{ type: 'pole', x: 0.5, z: 9, r: 0.2, h: 5 }], [])[0] === 'pole');
check('passing a cone 10 cm away is not', drive([], [[SEDAN.outline[4][1] + 0.27, 9]])[0] === null);

const p = new Progress(LEVELS.length);
check('at first only task 1 is open', p.isOpen(1) && !p.isOpen(2));
p.record(1, { stars: 1, time: 20 });
p.record(1, { stars: 3, time: 25 });
check('the best result stays, the next task opens', p.levels[1].stars === 3 && p.levels[1].time === 20 && p.isOpen(2) && !p.isOpen(3));
check('five chapters of six', CHAPTERS.length === 5 && CHAPTERS.every((c) => c.levels.length === 6));
const id = (c) => [c.x, c.z, c.type].join();
check('weaker devices see a part of the same cars', LEVELS.every((l) => { const all = new Set(sceneryOf(l, 96).cars.map(id)); return sceneryOf(l, 60).cars.every((c) => all.has(id(c))); }));
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
