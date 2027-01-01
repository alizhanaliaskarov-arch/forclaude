// The multi-storey car parks with the real physics: every car of the garage drives up all the ramps,
// parks on the roof, and comes down again without touching anything.
import { D, RAMP } from '../src/city/decks.js';
import { roomFor } from '../src/city/trip.js';
import { Session } from '../src/game/Session.js';
import { CARS } from '../src/vehicle/specs.js';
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
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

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
  const [lane, down] = [RAMP.d1 - 1.8, RAMP.d0 + 1.8];
  const wide = Math.max(0, spec.wheelbase - 2.8);
  const round = (s, from, to) => { // half a turn at one end, from one lane into the other
    const mid = (from + to) / 2;
    const r = Math.abs(to - from) / 2;
    return Array.from({ length: 13 }, (_, i) => [s * (14.4 - wide * 0.4 + Math.sin((i / 12) * Math.PI) * Math.min(r, 5.4)), mid - Math.sign(to - from) * Math.cos((i / 12) * Math.PI) * r]);
  };
  const front = 8.4 - wide * 0.7;
  const back = D - front;
  const up = [[17.2, -6], [17.4, 9], [17, 13], [15, 16.6], [12, lane]];
  for (let k = 0; k < deck.levels; k++) {
    if (k) up.push(...round(1, front, lane));
    up.push([9, lane], [-10, lane]);
    if (k < deck.levels - 1) up.push(...round(-1, lane, front), [-8, front], [8, front]);
  }
  const target = roomFor(spot.s, spec.length);
  const [ta, td] = deck.local(target.x, target.z);
  // round the top floor to the back aisle, past the place
  const pass = [...round(-1, lane, front), [-8, front], [10, front], ...round(1, front, back), [10, back], [ta - 6, back]];
  const heights = [];
  let hit = null;
  let belly = 0;
  const say = () => { const [a, d] = deck.local(car.body.translation().x, car.body.translation().z); return `${hit} at ${a.toFixed(1)}, ${d.toFixed(1)}, height ${car.pose().up.toFixed(1)}`; };
  const follow = (points, { reverse = false, speed = 2.6, near = 0.7, look = 2.6 } = {}) => {
    const pts = points.map((p) => deck.at(...p));
    let i = 0;
    let s = 0;
    for (let t = 0; t < 240; t += STEP) {
      const p = car.pose();
      const f = reverse ? -1 : 1;
      const q = [p.x - f * 0, p.z];
      // walk along the line
      while (i < pts.length - 2 && project(q, pts[i], pts[i + 1]) >= 1) i++;
      s = project(q, pts[i], pts[i + 1]);
      let left = look;
      let j = i;
      let at = lerp(pts[i], pts[i + 1], Math.max(0, s));
      while (left > 0 && j < pts.length - 1) {
        const l = Math.hypot(pts[j + 1][0] - at[0], pts[j + 1][1] - at[1]);
        if (l >= left) { at = lerp(at, pts[j + 1], left / l); left = 0; } else { left -= l; at = pts[++j]; }
      }
      if (left > 0 && j === pts.length - 1) { const [u, v] = [pts.at(-2), pts.at(-1)]; const l = Math.hypot(v[0] - u[0], v[1] - u[1]); at = [v[0] + ((v[0] - u[0]) / l) * left, v[1] + ((v[1] - u[1]) / l) * left]; }
      const [dx, dz] = [at[0] - p.x, at[1] - p.z];
      const e = wrap(Math.atan2(dx, dz) - p.yaw - (reverse ? Math.PI : 0));
      const curve = (2 * Math.sin(e)) / Math.max(1.5, Math.hypot(dx, dz));
      const steer = Math.max(-1, Math.min(1, (f * Math.atan(curve * spec.wheelbase * 1.15)) / spec.steer.max));
      const v = car.speed * f;
      const end = Math.hypot(pts.at(-1)[0] - p.x, pts.at(-1)[1] - p.z);
      const goal = Math.min(speed, 0.5 + end * 0.6);
      const push = Math.max(0, Math.min(1, (goal - v) * 0.9 + 0.12));
      const hold = v > goal + 0.5 ? Math.min(0.5, (v - goal) * 0.4) : 0;
      if (i >= pts.length - 2 && (end < near || s >= 0.98)) return true;
      car.step(STEP, { throttle: reverse ? hold : push, brake: reverse ? push : hold, steer, handbrake: 0 });
      physics.world.step();
      car.afterStep();
      heights.push(car.pose().up);
      hit = physics.touching(car.colliders || [car.collider].filter(Boolean));
      if (hit) return false;
      if (car.body.linvel() && Math.abs(car.pose().up - heights.at(-2)) > 0.1) belly++;
    }
    hit = 'too slow';
    return false;
  };
  const project = (q, a, b) => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1);
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const stop = () => { for (let i = 0; i < 90; i++) { car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: 1 }); physics.world.step(); car.afterStep(); } };
  const label = `${spec.id}, ${deck.name}`;
  const climbed = follow(up);
  check(`${label}: up to the roof`, climbed && car.pose().up > deck.top - 0.6, climbed ? `${car.pose().up.toFixed(2)} of ${deck.top}, after ${heights.length / 60 | 0} s` : say());
  if (climbed) {
    const there = follow(pass);
    if (there) stop();
    check(`${label}: along the top floor`, there, there ? '' : say());
    if (there) {
      const way = [[ta - 6, back], [-12, back], ...round(-1, back, down)];
      for (let k = deck.levels; k > 0; k--) {
        way.push([-9, down], [10, down]);
        if (k > 1) way.push(...round(1, down, back), [8, back], [-8, back], ...round(-1, back, down));
      }
      way.push([12, down], [15.4, 13.9], [18, 12], [18.6, 8.5], [17.4, 2], [17.2, -5]);
      const out = follow(way);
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
