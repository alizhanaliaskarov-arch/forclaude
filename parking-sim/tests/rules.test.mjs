// The rules of the tasks: what counts as parked, what counts as a crash, when the next task opens.
import { loadMetro } from './site.mjs';
import { LENGTH, LEVELS, CHAPTERS, sceneryOf, settle, targetOf } from '../src/game/levels.js';
import { Session, measure } from '../src/game/Session.js';
import { Progress } from '../src/game/Progress.js';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS, PAINTS, RIMS, RIM_COLORS, SEDAN, TINTS, firstLook, power, rimsOf } from '../src/vehicle/specs.js';
import { STEPS, UPGRADES } from '../src/vehicle/tuning.js';
import { roubles, tripPay } from '../src/game/money.js';
import { bodyPoints, loadModel } from './models.mjs';
import { TIMES, WEATHERS } from '../src/world/atmosphere.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info}`);
};
const { RAPIER, shapes, site } = await loadMetro();
check('car lengths used for the gaps match the models', shapes.every((s, i) => Math.abs(s.length - LENGTH[i]) < 0.03), shapes.map((s) => s.length).join(', '));

const level = LEVELS[0];
const t = targetOf(level);
const stay = (pose, seconds = 2, lvl = level, target = t) => {
  const s = new Session(lvl, target, SEDAN);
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
check('late costs a star', (() => { const s = new Session(level, t, SEDAN); s.time = level.par + 1; for (let i = 0; i < 120; i++) s.update(STEP, { ...good, speed: 0 }, null); return s.result.stars === 2; })());
check('side is measured to the left', measure({ x: 1, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0, w: 3, l: 6 }, SEDAN.outline).side === 1);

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

// the cars: what the physics believes has to be what the player sees
const wheels = await loadModel('wheels');
const own = Object.fromEntries(await Promise.all(CARS.map(async (c) => [c.id, await loadModel(c.id)]))); // each brings its own
check('every rim design is in the model', RIMS.every((r) => (own[r.only] ?? wheels).getObjectByName('rim_' + r.id)));
for (const c of CARS) {
  check(`${c.id}: offers its own rims and those that fit everybody`, rimsOf(c.id).length === RIMS.length - CARS.length + 1 && rimsOf(c.id).some((r) => r.only === c.id));
  const ud = (await loadModel(c.id)).getObjectByName('body').userData;
  check(`${c.id}: wheels and length match the model`, [[ud.wheelbase, c.wheelbase], [ud.track_half, c.trackHalf], [ud.wheel_radius, c.wheelRadius], [ud.length, c.length], [ud.length / 2 - ud.front_axle, c.wheelbase / 2 + c.axles]].every(([a, b]) => Math.abs(a - b) < 0.006));
  // how far the visible body sticks out of the outline, measured square to its edges
  const o = c.outline;
  const edges = [[[o[0][0], 0], o[0]], ...o.slice(1).map((b, i) => [o[i], b]), [o[o.length - 1], [o[o.length - 1][0], 0]]];
  const beyond = ([z, x]) => Math.max(...edges.map(([a, b]) => ((b[0] - a[0]) * (a[1] - x) - (b[1] - a[1]) * (a[0] - z)) / Math.hypot(b[0] - a[0], b[1] - a[1])));
  const over = Math.max(...(await bodyPoints(c.id)).map(beyond));
  check(`${c.id}: nothing sticks out of the crash outline`, over < 0.025, `${(over * 100).toFixed(1)} cm`);
  const look = firstLook(c.id);
  check(`${c.id}: first look exists and is free`, PAINTS.some((q) => q.id === look.paint) && RIM_COLORS.some((q) => q.id === look.rimColor) && RIMS.some((q) => q.id === look.rim));
}

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
const p = new Progress(LEVELS.length);
check('at first only task 1 is open', p.isOpen(1) && !p.isOpen(2));
p.record(1, { stars: 1, time: 20 });
p.record(1, { stars: 3, time: 25 });
p.record(1, { stars: 3, time: 26 });
check('the best result stays, the next task opens', p.levels[1].stars === 3 && p.levels[1].time === 20 && p.isOpen(2) && !p.isOpen(3));
const [mine] = CARS;
check('three new stars bring 3000, doing it again brings little', p.money === 3000 + 300, p.money);
const other = { id: 'test', price: 9000 };
check('no money, no car', !p.has(other) && !p.buy(other) && p.money === 3300);
for (let i = 2; i <= 4; i++) p.record(i, { stars: 3, time: 20 });
check('buying takes the price, once', p.money === 12300 && p.buy(other) && p.has(other) && p.money === 3300 && !p.buy(other) && p.money === 3300);
p.dress('bmw', 'paint', 'navy');
check('work on a car is free and can be undone', p.upgrade('bmw', 'brakes') && p.upgrade('bmw', 'brakes', 0) && !p.upgrade('bmw', 'brakes', 0) && p.upgrade('bmw', 'engine') && p.money === 3300 && p.tuning.bmw.engine === 1 && p.tuning.bmw.brakes === 0);
check('the car gets stronger', power(p.specOf('bmw')) > power(mine));
const again = new Progress(LEVELS.length);
check('car, look, money, tuning and what was bought are kept', again.car === 'bmw' && again.looks.bmw.paint === 'navy' && again.money === 3300 && again.has(other) && again.tuning.bmw.engine === 1);
check('a bill takes no more than there is', again.pay(5000) === 3300 && again.money === 0);
for (let i = 0; i < 9; i++) for (const u of UPGRADES) again.upgrade('bmw', u.id);
check('three steps each, not more', UPGRADES.every((u) => again.tuning.bmw[u.id] === STEPS));
check('trips: longer and cleaner pays more', tripPay(800, true, 0) === 1000 && tripPay(800, false, 9) === 500 && tripPay(800, true, 5) === 1500 && tripPay(800, true, 99) === 2000);
check('money reads well', roubles(1234567) === '1\u00a0234\u00a0567\u00a0₽' && roubles(0) === '0\u00a0₽');
store['parking-sim'] = JSON.stringify({ levels: {}, car: 'coupe', money: -5, owned: 'x', tuning: { bmw: { engine: 99 } }, looks: { bmw: { paint: 'nonsense', rim: 'mesh' } } });
const forged = new Progress(LEVELS.length);
check('a broken save does not break the garage', forged.car === 'bmw' && forged.looks.bmw.paint === 'blue' && forged.looks.bmw.rim === 'mesh' && forged.money === 0 && forged.tuning.bmw.engine === 0);
store['parking-sim'] = JSON.stringify({ levels: { 1: { stars: 3, time: 9 } }, settings: { sound: false } });
const older = new Progress(LEVELS.length);
check('progress from before the garage is kept', older.stars === 3 && older.car === 'bmw' && older.settings.sound === false);
const twenty = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, { stars: 3, time: 9 }]));
store['parking-sim'] = JSON.stringify({ levels: twenty, car: 'coupe', trips: { done: 2, clean: 2, best: 2 }, looks: { coupe: { rim: 'mesh' } } });
const veteran = new Progress(LEVELS.length);
check('a save with a car that is gone opens with the BMW, the stars turn into money', veteran.car === 'bmw' && veteran.stars === 60 && veteran.money === 61400, veteran.money);
check('rims and tints are free', [...RIMS, ...TINTS].every((x) => veteran.has(x)));
veteran.save();
check('that happens once', new Progress(LEVELS.length).money === 61400);
check('seventeen chapters of six, every title once', CHAPTERS.length === 17 && CHAPTERS.every((c) => c.levels.length === 6) && new Set(LEVELS.map((l) => l.title)).size === LEVELS.length);
check('no more cones and barriers than the game can show', LEVELS.every((l) => { const s = sceneryOf(l, 0); return s.cones.length <= 60 && s.barriers.filter((_, i) => i % 2).length <= 60 && s.barriers.length <= 120; }));
check('the weather of a task exists', LEVELS.every((l) => !l.sky || (TIMES.some((t) => t.id === l.sky.time) && WEATHERS.some((w) => w.id === l.sky.weather))));
const streets = site.cars(1);
const tasks = LEVELS.map((l) => settle(l, site));
check('every task has the cars of the city around it, none of them in the way', tasks.every((l) => {
  const { cars } = sceneryOf(l, 96, streets);
  const t = targetOf(l);
  const near = cars.filter((c) => Math.hypot(c.x - t.x, c.z - t.z) < 60);
  return cars.length > 300 && near.every((c, i) => Math.hypot(c.x - t.x, c.z - t.z, (c.y || 0) - (t.y || 0)) > 2 && near.every((d, j) => j <= i || Math.hypot(c.x - d.x, c.z - d.z, (c.y || 0) - (d.y || 0)) > 2));
}));
const id = (c) => [c.x, c.z, c.type].join();
check('weaker devices see a part of the same cars', LEVELS.every((l) => { const all = new Set(sceneryOf(l, 96).cars.map(id)); return sceneryOf(l, 60).cars.every((c) => all.has(id(c))); }));
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
