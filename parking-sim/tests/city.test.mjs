// The city with the real physics: nothing stands in the way of the traffic, every place is free and big
// enough, cars that are hit give way and drive on. The long trips are in metrodrive.test.mjs.
import { road } from '../src/city/ground.js';
import { Traffic } from '../src/city/Traffic.js';
import { TrafficBodies } from '../src/city/TrafficBodies.js';
import { roomFor } from '../src/city/trip.js';
import { Session } from '../src/game/Session.js';
import { Progress } from '../src/game/Progress.js';
import { CARS } from '../src/vehicle/specs.js';
import { loadMetro } from './site.mjs';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { carSolids } from '../src/world/ParkedCars.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const { RAPIER: R, solids, shapes, site } = await loadMetro();
road.humps = true;
const parked = site.cars(1);
const open = site.free(parked);
const [mine] = CARS;
const all = [...solids, ...carSolids(parked, shapes)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- room to drive and to park
{
  const physics = new PhysicsWorld(R, all);
  physics.world.step();
  const free = (p, halfWidth, halfLength, h = 0.6) => {
    const q = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) };
    return !physics.world.intersectionWithShape({ x: p.x, y: 0.35 + h + (p.y || 0), z: p.z }, q, new R.Cuboid(halfWidth, h, halfLength), undefined, undefined, undefined, undefined, (c) => !physics.low.has(c.handle));
  };
  const net = site.net.build();
  const bad = new Set();
  let metres = 0;
  for (const path of [...net.lanes, ...net.ways]) for (let s = 0; s <= path.length; s += 2, metres += 2) {
    const p = path.at(s);
    if (Math.abs(p.y || 0) < 0.5 && !free(p, 1.3, 1)) bad.add(`${p.x.toFixed(0)},${p.z.toFixed(0)}`);
  }
  check('nothing stands on the lanes', !bad.size, bad.size ? [...bad].slice(0, 6).join(' ') : `${(metres / 1000).toFixed(0)} km`);
  const blocked = open.filter((s) => s.kind !== 'deck' && !free(s, 0.95, 2.35));
  check('every free place is really free', !blocked.length, blocked.length ? `${blocked.length}: ${blocked.slice(0, 6).map((s) => `${s.kind} ${s.x.toFixed(0)},${s.z.toFixed(0)}`).join(' ')}` : open.length);
  check('the workshops can be reached', site.services.every((s) => free(s, 1.1, 2.6) && /Автосервис/.test(site.describe(s).title)), site.services.length);
  check('the car washes have a name and room', site.washes.every((s) => free(s, 1.05, 2.5) && /Автомойка/.test(site.describe(s).title)), site.washes.length);
  const tight = CARS.filter((c) => open.some((s) => roomFor(s, c.length).l < c.length + 0.05));
  check('every car fits into every place', !tight.length, tight.map((c) => c.id).join());
  physics.world.free();
}

// ---------------------------------------------------------------- red lights
{
  const n = site.lamps[0];
  const leg = n.legs.find((l) => l.inLanes);
  const lane = leg.inLanes[0];
  const drive = (time, stopAt = -12) => {
    let caught = 0;
    let old = lane.at(lane.length - 30);
    for (let d = 30; d > stopAt; d -= 0.1) {
      const e = lane.at(lane.length);
      const p = d > 0 ? lane.at(lane.length - d) : { ...e, x: e.x - Math.sin(e.yaw) * d, z: e.z - Math.cos(e.yaw) * d };
      caught += site.ranRed(p, old, time) ? 1 : 0;
      old = p;
    }
    return caught;
  };
  const count = Array.from({ length: 36 }, (_, i) => drive(i));
  check('a red light is noticed once, a green one never', count.every((c) => c <= 1) && count.includes(1) && count.includes(0), count.join(''));
  check('stopping at the line is fine', Array.from({ length: 36 }, (_, i) => drive(i, 1.5)).every((c) => !c));
}

// ---------------------------------------------------------------- accidents
{
  const types = [...shapes.map((s) => ({ ...s, weight: 4 })), { length: 11.6, halfWidth: 1.25, weight: 1, bus: true }];
  const physics = new PhysicsWorld(R);
  for (const s of all) physics.addNear(s); // as the game does
  const lane = site.net.build().lanes.find((l) => !l.beside && l.edge && !l.highway && l.length > 110 && Math.abs(wrap(l.at(10).yaw - l.at(100).yaw)) < 0.01);
  const car = new VehiclePhysics(physics, mine, lane.at(80)); // stands in the lane
  const bodies = new TrafficBodies(physics);
  const traffic = new Traffic(types, { count: 60, seed: 4, bodies, near: [35, 330], net: site.net });
  const me = () => ({ ...car.pose(), length: 4.7, halfWidth: 0.93 });
  traffic.start(me());
  let touched = 0;
  const tick = (input) => {
    traffic.step(STEP, me(), () => false);
    bodies.watch(traffic, me());
    car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false, reverse: false, ...input });
    physics.world.step();
    car.afterStep();
    if (car.touching()) touched++;
  };
  let queue = [];
  for (let i = 0; i < 90 / STEP && !queue.length; i++) {
    tick({ handbrake: true });
    queue = traffic.cars.filter((c) => c.path.road === lane.road && c.path.back === lane.back && c.s < 80 && c.s > 62 && c.path.off === lane.off && c.v < 0.05);
  }
  check('the traffic stops behind a standing car', queue.length > 0 && !touched, `${touched} touches`);
  const victim = queue[0];
  const before = { x: victim.x, z: victim.z };
  for (let i = 0; i < 2.6 / STEP; i++) tick({ throttle: 0.8, reverse: true });
  const pushed = Math.hypot(victim.x - before.x, victim.z - before.z);
  check('a car that is hit gives way', victim.state === 'hit' && touched > 0 && pushed > 0.05 && pushed < 15, `pushed ${pushed.toFixed(2)} m, touched ${touched}`);
  for (let i = 0; i < 1.5 / STEP; i++) tick({ throttle: 0.6 });
  for (let i = 0; i < 4 / STEP; i++) tick({ throttle: 0.35 });
  const p = car.pose();
  check('and nobody flies away', Math.abs(p.speed) < 40 && Math.abs(car.body.translation().y) < 1.5 && Number.isFinite(p.x));
  for (let i = 0; i < 30 / STEP; i++) tick({ handbrake: true });
  check('afterwards it drives on in its lane', victim.state === 'drive' && !victim.shift, `${victim.state}, shift ${JSON.stringify(victim.shift)}`);
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) tick({ handbrake: true });
  const ms = (performance.now() - t0) / 600;
  check('one step of the whole city is quick', ms < 5, `${ms.toFixed(2)} ms`);
  physics.world.free();
}

// ---------------------------------------------------------------- arriving, records
{
  const spot = open.find((s) => s.kind === 'stall');
  const s = new Session({ mode: 'any', par: Infinity }, spot, mine);
  let done = null;
  for (let i = 0; i < 200 && !done; i++) done = s.update(STEP, { x: spot.x, z: spot.z, yaw: spot.yaw + Math.PI, speed: 0 }, null);
  check('either way round counts', done === 'done');
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
  store['parking-sim'] = JSON.stringify({ levels: { 1: { stars: 3, time: 9 } } });
  const p = new Progress(30);
  [true, true, false, true].forEach((c) => p.arrive(c, 500));
  const q = new Progress(30);
  check('trips are kept, older saves still work', q.trips.done === 4 && q.trips.clean === 1 && q.trips.best === 2 && q.stars === 3, JSON.stringify(q.trips));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
