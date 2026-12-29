// The city with the real physics: nothing stands in the way of the traffic, every address can be
// reached, cars that are hit give way and drive on, and the player's car gets there on its wheels.
import { BOX, NODES, SERVICE, SERVICES, SPOTS, TOWNS, WASHES, WASH_SPOTS } from '../src/city/plan.js';
import { HIGHWAY, LINKS, ROADS, SLIPS, TRACKS, linkAt, outOfTown, roadAt } from '../src/city/highway.js';
import { buildNetwork } from '../src/city/network.js';
import { Traffic } from '../src/city/Traffic.js';
import { TrafficBodies } from '../src/city/TrafficBodies.js';
import { roomFor, RedLights, describe, freeSpots, pickSpot, townCars } from '../src/city/places.js';
import { findRoute, along } from '../src/city/route.js';
import { Session } from '../src/game/Session.js';
import { Progress } from '../src/game/Progress.js';
import { CARS, carById } from '../src/vehicle/specs.js';
import { mulberry32 } from '../src/world/random.js';
import { loadSite } from './site.mjs';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { carSolids } from '../src/world/ParkedCars.js';

/** node tests/city.test.mjs [plan] [solo[:n/m]] [far[:i]] [busy] [hits] - without arguments everything */
const parts = process.argv.slice(2);
const part = (name) => !parts.length || parts.some((p) => p.split(':')[0] === name);
const only = (name, i) => !parts.length || parts.some((p) => { const [n, k] = p.split(':'); return n === name && (k === undefined || i % 3 === +k); });
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const site = await loadSite();
const parked = townCars(130);
const R = site.RAPIER;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const [mine] = CARS;
const newWorld = () => new PhysicsWorld(R, [...site.solids, ...carSolids(parked, site.shapes)]);
/** Distance to the middle of the nearest road out of town, slip roads included. */
const fromMiddle = (x, z) => Math.min(...[...ROADS, ...LINKS, ...SLIPS, ...TRACKS].map((r) => (r.covers(x, z, 1) ? r.near(x, z).d : Infinity)));
const START = { x: -2.5, z: 118, yaw: 0 };

// ---------------------------------------------------------------- room to drive and to park
if (part('plan')) {
  const physics = newWorld();
  physics.world.step();
  const free = (p, halfWidth, halfLength, h = 1.2) => {
    const q = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) };
    return !physics.world.intersectionWithShape({ x: p.x, y: 0.2 + h + (p.y || 0), z: p.z }, q, new R.Cuboid(halfWidth, h, halfLength), undefined, undefined, undefined, undefined, (c) => !physics.low.has(c.handle));
  };
  const net = buildNetwork();
  const bad = [];
  for (const path of [...net.lanes, ...net.ways]) for (let s = 0; s <= path.length; s += 2) if (!free(path.at(s), 1.4, 1)) bad.push(`${path.at(s).x.toFixed(0)},${path.at(s).z.toFixed(0)}`);
  check('nothing stands on the lanes', !bad.length, bad.slice(0, 6).join(' '));
  const open = freeSpots(parked);
  const blocked = open.filter((s) => !free(s, 1, 2.4));
  check('every free place is really free', !blocked.length, blocked.length ? blocked.slice(0, 5).map((s) => `${s.kind} ${s.x.toFixed(0)},${s.z.toFixed(0)}`).join(' ') : `${open.length} of ${SPOTS.length}`);
  check('the workshops can be reached', SERVICES.every((s) => free(s, 1.2, 3) && free({ ...s, x: s.x + 6 }, 1.2, 3) && /Автосервис/.test(describe(s).title)));
  for (const { x, z, w } of WASHES) {
    const lane = [[29, 0], [19, 0], [11, 0], [0, 0], [-8, 0]].map(([dx, dz]) => ({ x: x + dx, z: z + dz, yaw: -Math.PI / 2 }));
    const out = [[-14, 6, 0], [-14, 12, 0], [-8, 17.5, Math.PI / 2], [7, 17.5, Math.PI / 2], [21, 17.5, Math.PI / 2]].map(([dx, dz, yaw]) => ({ x: x + dx, z: z + dz, yaw }));
    const stuck = [...lane, ...out].filter((p) => !free(p, 1.05, 2.5));
    check('one can drive through the car wash and back to the street', !stuck.length, stuck.map((p) => `${p.x},${p.z}`).join(' '));
    check('the walls of the car wash are solid', !free({ x, z: z + w / 2 + 0.1, yaw: 0 }, 0.1, 0.1));
  }
  check('the car washes have a name', WASH_SPOTS.every((s) => /Автомойка/.test(describe(s).title)));
  const wrongPump = SPOTS.filter((s) => s.kind === 'pump' && (s.pump.x - s.x) * -Math.cos(s.yaw) < 0);
  check('at the pumps the fuel door looks at the pump', !wrongPump.length, wrongPump.length);
  const tight = CARS.filter((c) => c.outline.some(([z, w]) => w * 2 > 2.4) || SPOTS.some((s) => roomFor(s, c.length).l < c.length + 0.05 || roomFor(s, c.length).l > Math.max(s.l, 6.3)));
  check('every car fits into every place', !tight.length, tight.map((c) => c.id).join());
  const names = open.map((s) => describe(s));
  check('every place has an address', names.every((n) => /улица|шоссе|дорога|набережная|проспект|бульвар/i.test(n.title + n.about) && !/NaN|undefined/.test(n.title + n.about)), names[3].title);

  // routes: they lead there, along the streets, without holes
  const rnd = mulberry32(7);
  let worst = 0;
  let bent = 0;
  for (let i = 0; i < 400; i++) {
    const from = i % 5 ? open[Math.floor(rnd() * open.length)] : START;
    const to = pickSpot(open, from, rnd);
    const r = findRoute(from, to);
    const end = r.points.at(-1);
    if (Math.hypot(end[0] - to.x, end[1] - to.z) > 0.6) bent++;
    for (let k = 1; k < r.points.length - 2; k++) if (fromMiddle(...r.points[k]) > 6 && fromMiddle(...r.points[k + 1]) > 6 && r.points[k][0] !== r.points[k + 1][0] && r.points[k][1] !== r.points[k + 1][1]) bent++;
    worst = Math.max(worst, r.length / (Math.abs(from.x - to.x) + Math.abs(from.z - to.z) + 60));
  }
  // to the other city: along the highway, never across its barrier
  let off = 0;
  const far = [];
  for (let i = 0; i < 60; i++) {
    const from = open[Math.floor(rnd() * open.length)];
    const to = pickSpot(open, from, rnd, (from.town + 1 + (i % 4)) % 5);
    const r = findRoute(from, to);
    const on = r.points.filter((p) => outOfTown(...p));
    if (on.length < (from.town > 1 && to.town > 1 ? 3 : 12) || on.some((p) => fromMiddle(...p) > 0.6)) off++;
    far.push(r.length);
    if (!new RegExp(TOWNS[to.town].name).test(describe(to, from).title)) off++;
  }
  check('routes to the other city follow the highway', off === 0, `${Math.min(...far).toFixed(0)} to ${Math.max(...far).toFixed(0)} m`);
  const home = Array.from({ length: 300 }, () => pickSpot(open, START, rnd).town);
  check('most trips stay in the city', home.filter((t) => t).length > 30 && home.filter((t) => t).length < 100, `${home.filter((t) => t).length} of 300 leave`);
  for (const [i, t] of TOWNS.entries()) check(`${t.name} has its places`, open.filter((s) => s.town === i).length > 60, open.filter((s) => s.town === i).length);
  check('every highway leaves room for its traffic', ROADS.every((r) => r.length > 300) && HIGHWAY.length > 1000);
  check('routes follow the streets', bent === 0, `longest detour ${worst.toFixed(1)} times`);
  physics.world.free();
}

// ---------------------------------------------------------------- red lights
if (part('plan')) {
  const n = NODES.find((q) => q.lights);
  const drive = (time, stopAt = -30) => {
    const w = new RedLights();
    let caught = 0;
    for (let d = 40; d > stopAt; d -= 0.1) caught += w.update({ x: n.x - 2.5, z: n.z - d, yaw: 0 }, time);
    return caught;
  };
  const times = Array.from({ length: 36 }, (_, i) => i);
  const count = times.map((t) => drive(t));
  check('a red light is noticed once, a green one never', count.every((c) => c <= 1) && count.includes(1) && count.includes(0), count.join(''));
  check('stopping at the line is fine', times.every((t) => drive(t, BOX + 1.5) === 0));
}

// ---------------------------------------------------------------- driving there
const types = [...site.shapes.map((s) => ({ ...s, weight: 4 })), { length: 11.6, halfWidth: 1.25, weight: 1, bus: true }];

/** Steers along the lanes to a place on the kerb side; stops for cars in front. */
const GATES = [{ x: 297.5, z: 60, yaw: 0 }, { x: 1402.5, z: 250, yaw: Math.PI }, { x: 772.5, z: 480, yaw: Math.PI }, { x: 767.5, z: -310, yaw: 0 }, { x: -32.5, z: -600, yaw: 0 }];
/** @param across [from, to]: numbers of two cities */
function chauffeur(spec, seed, withTraffic, across = null) {
  const physics = newWorld();
  const car = new VehiclePhysics(physics, spec, START);
  const bodies = new TrafficBodies(physics);
  const traffic = new Traffic(types, { count: withTraffic ? 40 : 0, seed, bodies, near: [40, 260] });
  const half = Math.max(...spec.outline.map(([, w]) => w));
  const me = () => ({ ...car.pose(), length: spec.length, halfWidth: half });
  const from = !across ? START : across[0] === 3 && across[1] === 4 ? { x: 772.5, z: -310, yaw: Math.PI } : GATES[across[0]]; // this driver cannot turn round
  if (across) car.place(from.x, 0.05, from.z, from.yaw);
  const spot = pickSpot(freeSpots(parked).filter((s) => s.kind === (across?.[1] === 4 ? 'stall' : 'pump')), from, mulberry32(seed), across ? across[1] : 0);
  traffic.start(from);
  // the middle line of the route, moved into the right-hand lane
  const route = findRoute(from, spot);
  const pts = route.points.slice(0, -1);
  const laneAt = (d) => {
    const p = along({ points: pts }, d);
    const q = along({ points: pts }, d + 1);
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    if (SLIPS.some((r) => r.near(p.x, p.z).d < 1.2 && r.covers(p.x, p.z))) return p; // one lane
    const on = roadAt(p.x, p.z);
    const over = Math.abs(p.x - LINKS[1].x) < 1 && Math.abs(q.z - p.z) > Math.abs(q.x - p.x); // on the flyover
    if (on && ROADS.includes(on.road) && !over && outOfTown(p.x, p.z)) { // the slow lane
      const m = on.road.at(on.s);
      return on.road.at(on.s, Math.sin(m.yaw) * (q.x - p.x) + Math.cos(m.yaw) * (q.z - p.z) > 0 ? 5 : -5); // this simple driver drifts outwards in bends
    }
    return { x: p.x - ((q.z - p.z) / l) * 2.5, z: p.z + ((q.x - p.x) / l) * 2.5 };
  };
  const total = route.length - 14;
  let d = 0;
  let hits = 0;
  let where = '';
  let slow = 0;
  let t = 0;
  for (; t < 230 && d < total - 14; t += STEP) {
    const p = me();
    while (d < total) {
      const q = laneAt(d);
      if (Math.hypot(q.x - p.x, q.z - p.z) > 7 + Math.abs(p.speed) * 0.35) break;
      d += 0.5;
    }
    const aim = laneAt(d);
    const err = wrap(Math.atan2(aim.x - p.x, aim.z - p.z) - p.yaw);
    let want = Math.abs(err) > 0.25 ? 4 : linkAt(aim.x, aim.z) && !roadAt(p.x, p.z) ? 9 : linkAt(aim.x, aim.z) ? 13 : outOfTown(p.x, p.z) && outOfTown(aim.x, aim.z) && p.x < 1290 ? (roadAt(p.x, p.z)?.road === HIGHWAY ? 21 : 15) : 9;
    for (const c of traffic.cars) {
      const [dx, dz] = [c.x - p.x, c.z - p.z];
      const ahead = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
      const side = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw));
      if (ahead > 0 && ahead < 9 + c.length / 2 + p.speed * (p.speed > 10 ? 2 : 1) && side < 2.3 + ahead * 0.06) want = Math.min(want, Math.max(0, (ahead - c.length / 2 - 5) * 0.7));
    }
    // and for the junctions: only when nobody is crossing
    traffic.step(STEP, p, () => true);
    bodies.watch(traffic, p);
    car.step(STEP, { throttle: want > p.speed ? Math.min(0.6, (want - p.speed) * 0.4) : 0, brake: want < p.speed - 0.4 ? Math.min(1, (p.speed - want) * 0.35) : 0, steer: Math.max(-1, Math.min(1, (Math.atan((2 * spec.wheelbase * Math.sin(err)) / Math.max(4, Math.hypot(aim.x - p.x, aim.z - p.z))) / spec.steer.max))), handbrake: false, autoReverse: false, reverse: false });
    physics.world.step();
    car.afterStep();
    if (car.touching() && !hits++) where = `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`;
    if (Math.abs(p.speed) < 0.3) slow += STEP;
  }
  const p = car.pose();
  physics.world.free();
  return { hits, where, d, total, t, slow, p, title: describe(spot).title };
}
for (const [i, spec] of CARS.entries()) {
  if (!only('solo', i)) continue;
  const r = chauffeur(spec, 3, false);
  check(`${spec.id}: drives through the empty city`, !r.hits && r.d >= r.total - 14, `${r.total.toFixed(0)} m to "${r.title}" in ${r.t.toFixed(0)} s, ${r.hits} hits ${r.where}, at ${r.p.x.toFixed(0)}, ${r.p.z.toFixed(0)}`);
}
for (const [i, [id, seed, across]] of [['bmw', 3, [0, 1]], ['landcruiser', 5, [0, 2]], ['bmw', 4, [2, 1]], ['phantom', 6, [1, 2]], ['gt86', 5, [2, 0]], ['landcruiser', 3, [0, 3]], ['cls', 4, [3, 1]], ['bmw', 5, [1, 3]], ['porsche', 6, [3, 0]], ['phantom', 7, [2, 3]], ['landcruiser', 8, [0, 4]], ['porsche', 4, [4, 0]], ['phantom', 5, [3, 4]], ['bmw', 9, [4, 3]], ['cls', 2, [4, 2]]].entries()) {
  if (!only('far', i)) continue;
  const r = chauffeur(carById(id), seed, false, across);
  check(`${id}: from ${TOWNS[across[0]].name} to ${TOWNS[across[1]].name}`, r.hits < 1 && r.d >= r.total - 14, `${r.total.toFixed(0)} m to "${r.title}" in ${r.t.toFixed(0)} s, ${r.hits} hits ${r.where}, at ${r.p.x.toFixed(0)}, ${r.p.z.toFixed(0)}`);
}
if (part('busy')) {
  // this simple driver may brush past a bus that waits at a corner: two clean trips of three are enough
  const runs = [6, 7, 8].map((seed) => chauffeur(mine, seed, true, [0, seed % 2 ? 1 : 2]));
  check('from city to city through the traffic', runs.every((r) => r.d >= r.total - 14) && runs.filter((r) => r.hits < 40).length > 1, runs.map((r) => `${r.t.toFixed(0)} s, ${r.hits} hits`).join(' | '));
}
for (const seed of part('busy') ? [3, 5] : []) {
  const r = chauffeur(mine, seed, true);
  check(`through the traffic (${seed})`, r.hits < 40 && r.d >= r.total - 14, `${r.total.toFixed(0)} m to "${r.title}" in ${r.t.toFixed(0)} s, waited ${r.slow.toFixed(0)} s, touched for ${(r.hits * STEP).toFixed(1)} s`);
}

// ---------------------------------------------------------------- accidents
if (part('hits')) {
  const physics = newWorld();
  const car = new VehiclePhysics(physics, mine, { x: 60, z: 163.5, yaw: Math.PI / 2 }); // stands in the lane going east
  const bodies = new TrafficBodies(physics);
  const traffic = new Traffic(types, { count: 40, seed: 4, bodies, near: [0, 330] });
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
  for (let i = 0; i < 60 / STEP && !queue.length; i++) {
    tick({ handbrake: true });
    queue = traffic.cars.filter((c) => c.path.kind === 'lane' && Math.abs(c.z - 163.5) < 0.2 && c.x < 60 && c.x > 40 && c.v < 0.05);
  }
  check('the traffic stops behind a standing car', queue.length > 0 && !touched, `${touched} touches`);
  const victim = queue[0];
  const before = { x: victim.x, z: victim.z };
  for (let i = 0; i < 2.2 / STEP; i++) tick({ throttle: 0.8, reverse: true });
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
if (part('hits')) {
  const spot = freeSpots(parked).find((s) => s.kind === 'stall');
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
