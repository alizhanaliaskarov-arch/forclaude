// Drives through the whole city with the real physics: every trip follows the route the player is shown.
// Run: npm run test:metro          node tests/metrodrive.test.mjs solo 1 4
import { fork } from 'node:child_process';
import { loadMetro } from './site.mjs';
import { along } from '../src/city/trip.js';
import { Traffic } from '../src/city/Traffic.js';
import { TrafficBodies } from '../src/city/TrafficBodies.js';
import { setHere } from '../src/city/here.js';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { CARS } from '../src/vehicle/specs.js';
import { wheelFor } from '../src/vehicle/modes.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { carSolids } from '../src/world/ParkedCars.js';
import { mulberry32 } from '../src/world/random.js';

const [what, n] = process.argv.slice(2);
if (!what) {
  const jobs = [['solo', 0], ['solo', 1], ['solo', 2], ['solo', 3], ['solo', 4], ['solo', 5], ['busy', 0], ['busy', 1]];
  const codes = await Promise.all(jobs.map(([w, i]) => new Promise((done) => fork(new URL(import.meta.url), [w, i]).on('exit', done))));
  const bad = codes.filter((c) => c).length;
  console.log(bad ? `${bad} parts FAILED` : 'driving in the city: all passed');
  process.exit(bad ? 1 : 0);
}
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const { RAPIER, solids, shapes, site } = await loadMetro();
setHere(site);
const parked = site.cars(1);
const free = site.free(parked);
const physics = new PhysicsWorld(RAPIER);
for (const s of [...solids, ...carSolids(parked, shapes)]) physics.addNear(s); // as the game does
physics.ground = site.groundAt;
const types = [...shapes.map((s) => ({ ...s, weight: 4 })), { length: 11.6, halfWidth: 1.25, weight: 1, bus: true }];
const bodies = new TrafficBodies(physics);

/** @returns what happened on the way from `from` to the place */
function trip(spec, from, spot, count = 0, seed = 1) {
  const car = new VehiclePhysics(physics, spec, from);
  car.place(from.x, 0.05 + (from.y || 0), from.z, from.yaw);
  const half = Math.max(...spec.outline.map(([, w]) => w));
  const traffic = new Traffic(types, { net: site.net, count, seed, bodies, near: [40, 260] });
  const me = () => ({ ...car.pose(), length: spec.length, halfWidth: half });
  for (let i = 0; i < 60; i++) {
    car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: true });
    physics.world.step();
    car.afterStep();
  }
  traffic.start(me());
  const { points, length } = site.route(car.pose(), spot);
  // places by their distance along the way, so that a long route is quick to follow
  const line = [];
  for (let d = 0; d < length; d += 1) line.push(along({ points }, d));
  // to the kerb, or to the gate of the yard: between parked cars this simple driver is lost
  const last = line.length - 1 - (spot.kind === 'bay' || spot.name === 'Аэродром' ? 14 : spot.yard ? 14 + Math.hypot(points.at(-2)[0] - spot.x, points.at(-2)[1] - spot.z) : 5);
  let [d, hits, stuck, t, top, air] = [0, 0, 0, 0, 0, 0];
  const where = [];
  let was = false;
  for (; t < 420 && d < last && stuck < (count ? 110 : 20); t += STEP) {
    const p = me();
    const ahead = (k) => line[Math.max(0, Math.min(line.length - 1, Math.round(d + k)))];
    while (d < last && Math.hypot(ahead(0).x - p.x, ahead(0).z - p.z) < 3.2 + Math.abs(p.speed) * 0.45) d += 0.5;
    const aim = ahead(0);
    const err = wrap(Math.atan2(aim.x - p.x, aim.z - p.z) - p.yaw);
    let want = 23;
    for (let k = 0; k < 12 + p.speed * 4.2; k += 4) { // slow enough for the bends to come
      const [a, b, c] = [ahead(k - 5), ahead(k), ahead(k + 5)];
      const turn = Math.abs(wrap(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z))) / 5;
      want = Math.min(want, Math.sqrt(2.6 / Math.max(0.004, turn) + 2 * 2.6 * Math.max(0, k - 3)));
    }
    if (Math.abs(err) > 0.35) want = Math.min(want, 4);
    else if (Math.abs(err) > 0.1) want = Math.min(want, Math.max(5, p.speed)); // no more gas before the bend is over
    for (const h of site.lots.humps) if (Math.hypot(h.x - p.x, h.z - p.z) < 12) want = Math.min(want, 6);
    if (d > last - 25) want = Math.min(want, 5);
    for (const c of traffic.cars) {
      if (Math.abs((c.up || 0) - p.up) > 3) continue;
      const [dx, dz] = [c.x - p.x, c.z - p.z];
      const on = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
      const side = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw));
      if (on > 0 && on < 10 + c.length / 2 + p.speed * 1.7 && side < 2.3 + on * 0.05) want = Math.min(want, Math.max(0, (on - c.length / 2 - 5) * 0.7));
    }
    traffic.step(STEP, p, () => true);
    bodies.watch(traffic, p);
    const gap = Math.max(4, Math.hypot(aim.x - p.x, aim.z - p.z));
    car.step(STEP, { throttle: want > p.speed ? Math.min(0.75, (want - p.speed) * 0.4) : 0, brake: want < p.speed - 0.4 ? Math.min(1, (p.speed - want) * 0.35) : 0, steer: wheelFor(spec, Math.atan((2 * spec.wheelbase * Math.sin(err)) / gap), p.speed, 1, car.mode), handbrake: false, autoReverse: false, reverse: false });
    physics.world.step();
    car.afterStep();
    const hit = car.touching();
    if (hit) hits++;
    if (hit && !was) where.push(`${hit} ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    was = !!hit;
    top = Math.max(top, p.speed);
    if (Math.abs(p.speed) < 0.3) stuck += STEP;
    else if (!count) stuck = 0;
    if (car.body.linvel().y > 2.5 && !air++) where.push(`up ${p.x.toFixed(0)},${p.z.toFixed(0)} at ${(p.speed * 3.6).toFixed(0)}`);
  }
  const p = car.pose();
  if (d < last && count) console.log('      near by:', traffic.cars.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 30).map((c) => `${c.x.toFixed(0)},${c.z.toFixed(0)} ${(c.speed ?? c.v ?? 0).toFixed(1)} ${c.lane?.road?.id || ''}`).join(' | '));
  traffic.clear();
  car.dispose();
  return { ok: d >= last, hits, where, t, top, length, p, air, title: site.describe(spot).title };
}

const rnd = mulberry32(100 + Number(n) * 7 + (what === 'busy' ? 50 : 0));
let from = { ...site.home, y: 0 };
let before = null; // the place the last trip went to
/** In a lane near a place, the way that leads to the next one: this simple driver cannot turn round in a street. */
function startNear(place, next) {
  const list = site.routes.list.filter((g) => !['ramp', 'motorway', 'circle'].includes(g.road.kind)).map((g) => {
    const p = g.trace.reduce((a, b) => (Math.hypot(b.x - place.x, b.z - place.z) < Math.hypot(a.x - place.x, a.z - place.z) ? b : a));
    return { away: Math.hypot(p.x - place.x, p.z - place.z), x: p.x, z: p.z, yaw: p.yaw, y: p.y || 0 };
  }).sort((a, b) => a.away - b.away);
  return list.find((p) => {
    const q = along(site.route({ ...p, up: p.y }, next), 14);
    return Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw) > 0.9;
  });
}
let metres = 0;
if (what === 'solo') {
  for (let i = 0; i < 7; i++) {
    const spec = CARS[(Number(n) * 7 + i) % CARS.length];
    const errands = [site.services, site.washes, site.pumps, site.salons, free.filter((s) => s.name === 'Аэродром')];
    const spot = i % 3 === 2 ? errands[(Number(n) + i) % 5][Math.floor(rnd() * 4)] : site.pick(free, from, i % 2 === 0, rnd);
    if (before) from = startNear(before, spot);
    const r = trip(spec, from, spot);
    metres += r.length;
    check(`${spec.id}: ${r.title}`, r.ok && r.hits < 4 && !r.air, `${r.length.toFixed(0)} m in ${r.t.toFixed(0)} s, up to ${(r.top * 3.6).toFixed(0)} km/h, ${r.hits} hits ${r.where.slice(0, 4).join('; ')}${r.ok ? '' : `, stopped at ${r.p.x.toFixed(0)},${r.p.z.toFixed(0)}`}${r.air ? `, ${r.air} steps in the air` : ''}`);
    before = spot;
  }
} else {
  for (let i = 2 * n; i < 2 * n + 2; i++) {
    const spot = site.pick(free.filter((s) => s.kind === 'bay'), site.home, i > 1, rnd);
    const r = trip(CARS[i * 3], site.home, spot, 40, i + 3);
    metres += r.length;
    check(`through the traffic: ${r.title}`, r.ok && r.hits < 90 /* it changes lanes without looking */, `${r.length.toFixed(0)} m in ${r.t.toFixed(0)} s, touched for ${(r.hits * STEP).toFixed(1)} s ${r.where.slice(0, 4).join('; ')}${r.ok ? '' : `, stopped at ${r.p.x.toFixed(0)},${r.p.z.toFixed(0)}`}`);
  }
}
console.log(`${what} ${n}: ${(metres / 1000).toFixed(1)} km`);
process.exit(failed ? 1 : 0);
