// The multi-storey car parks with the real physics: every car of the garage drives up all the ramps,
// parks on the roof, and comes down again without touching anything.
import { D } from '../src/city/decks.js';
import { roomFor } from '../src/city/trip.js';
import { Session } from '../src/game/Session.js';
import { CARS } from '../src/vehicle/specs.js';
import { follow, waysOf } from './ramps.mjs';
import { loadMetro } from './site.mjs';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { carSolids } from '../src/world/ParkedCars.js';

/** node tests/decks.test.mjs [car ...] */
const only = process.argv.slice(2);
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const world = await loadMetro();
const { site, solids, shapes, RAPIER } = world;
const DECKS = site.lots.decks;
const parked = site.cars(1);
const open = site.free(parked);

if (!only.length) {
  check('there are car parks', DECKS.length >= 4, DECKS.map((k) => `${k.name} ${k.spots.length}`).join());
  const free = open;
  for (const k of DECKS) {
    const n = free.filter((s) => s.deck === k);
    check(`${k.name}: free places on every floor`, Array.from({ length: k.levels + 1 }, (_, i) => n.filter((s) => s.level === i).length).every((c) => c > 4), n.length);
    check(`${k.name}: the frame turns with the building`, k.spots.every((s) => { const [a, d] = k.local(s.x, s.z); const [x, z] = k.at(a, d); return Math.hypot(x - s.x, z - s.z) < 1e-6 && d > 0 && d < D; }));
  }
  check('the floor is part of the name', /1 этаж/.test(site.describe(DECKS[0].spots[0]).title) && /Крыша/.test(site.describe(DECKS[0].spots.at(-1)).title));
  check('the city knows their places', site.spots.filter((s) => s.kind === 'deck').length === DECKS.reduce((n, k) => n + k.spots.length, 0));
}

/** Follows points [a, d] of the car park's frame; the ramps follow from where they lie. */
function tour(spec, deck) {
  const physics = new PhysicsWorld(RAPIER);
  for (const s of [...solids.filter((s) => s.points ? !s.x : deck.covers(s.x, s.z, 90)), ...carSolids(parked.filter((c) => deck.covers(c.x, c.z, 60)), shapes)]) physics.addNear(s);
  const n = Math.atan2(deck.n[0], deck.n[1]);
  const [x, z] = deck.at(17.2, -6);
  const car = new VehiclePhysics(physics, spec, { x, z, yaw: n });
  const spot = open.filter((s) => s.deck === deck && s.level === deck.levels && s.row === 1).map((s) => ({ s, a: deck.local(s.x, s.z)[0] })).filter(({ a }) => a > -8 && a < 9).sort((p, q) => q.a - p.a)[0];
  const { down, lane, front, back, round, up } = waysOf(spec);
  const target = roomFor(spot.s, spec.length);
  const [ta, td] = deck.local(target.x, target.z);
  // round the top floor to the back aisle, past the place
  const pass = [...round(-1, lane, front), [-8, front], [10, front], ...round(1, front, back), [10, back], [ta - 6, back]];
  const heights = [];
  let hit = null;
  const say = () => { const [a, d] = deck.local(car.body.translation().x, car.body.translation().z); return `${hit} at ${a.toFixed(1)}, ${d.toFixed(1)}, height ${car.pose().up.toFixed(1)}`; };
  const go = (points) => {
    const done = follow(car, spec, deck, points, (input) => {
      car.step(STEP, input);
      physics.world.step();
      car.afterStep();
      heights.push(car.pose().up);
      return physics.touching(car.colliders);
    });
    hit = done === true ? null : done;
    return done === true;
  };
  const stop = () => { for (let i = 0; i < 90; i++) { car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: 1 }); physics.world.step(); car.afterStep(); } };
  const label = `${spec.id}, ${deck.name}`;
  const climbed = go(up(deck.levels));
  check(`${label}: up to the roof`, climbed && car.pose().up > deck.top - 0.6, climbed ? `${car.pose().up.toFixed(2)} of ${deck.top}, after ${heights.length / 60 | 0} s` : say());
  if (climbed) {
    const there = go(pass);
    if (there) stop();
    check(`${label}: along the top floor`, there, there ? '' : say());
    if (there) {
      const way = [[ta - 6, back], [-12, back], ...round(-1, back, down)];
      for (let k = deck.levels; k > 0; k--) {
        way.push([-9, down], [10, down]);
        if (k > 1) way.push(...round(1, down, back), [8, back], [-8, back], ...round(-1, back, down));
      }
      way.push([12, down], [15.4, 13.9], [18, 12], [18.6, 8.5], [17.4, 2], [17.2, -5]);
      const out = go(way);
      check(`${label}: and down again`, out && car.pose().up < 0.4, out ? '' : say());
    }
  }
  const t = new Session({ mode: 'any', par: Infinity }, target, spec);
  car.place(target.x, target.y + 0.02, target.z, target.yaw);
  let done = null;
  for (let i = 0; i < 200 && done !== 'done'; i++) { car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: 1 }); physics.world.step(); car.afterStep(); done = t.update(STEP, car.pose(), null) || done; }
  const below = new Session({ mode: 'any', par: Infinity }, target, spec);
  for (let i = 0; i < 120; i++) below.update(STEP, { ...car.pose(), up: 0 }, null);
  check(`${label}: the place counts, but only on its own floor`, done === 'done' && below.state !== 'done', done);
  car.reset(true);
  for (let i = 0; i < 60; i++) { car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: 1 }); physics.world.step(); car.afterStep(); }
  check(`${label}: "back on the wheels" stays on the floor`, Math.abs(car.pose().up - deck.top) < 0.2, car.pose().up.toFixed(2));
  physics.world.free();
}
CARS.forEach((spec, i) => {
  if (only.length ? !only.includes(spec.id) : false) return;
  tour(spec, DECKS[i % DECKS.length]);
});
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
