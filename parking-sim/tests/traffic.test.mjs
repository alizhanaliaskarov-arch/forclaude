// Ten minutes of city traffic without a browser: nobody touches anybody, nobody runs a red light,
// nobody waits for ever.
import { NODES } from '../src/city/plan.js';
import { road } from '../src/city/ground.js';
import { lightAt } from '../src/city/network.js';
import { Traffic } from '../src/city/Traffic.js';
import { overlap } from '../src/city/TrafficBodies.js';

const STEP = 1 / 60;
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const TYPES = [
  { length: 4.15, halfWidth: 0.9, weight: 4 },
  { length: 4.6, halfWidth: 0.945, weight: 4 },
  { length: 4.7, halfWidth: 0.93, weight: 5 },
  { length: 11.6, halfWidth: 1.25, weight: 1, bus: true },
];

const net = new Traffic(TYPES);
check('every lane leads somewhere', net.lanes.every((l) => l.next.length > 0), `${net.lanes.length} lanes, ${net.ways.length} ways, ${NODES.length} junctions`);
{
  let jump = 0;
  for (const w of net.ways) for (const [p, q] of [[w.from.at(w.from.length), w.at(0)], [w.at(w.length), w.to.at(0)]]) jump = Math.max(jump, Math.hypot(p.x - q.x, p.z - q.z), Math.abs(Math.sin(p.yaw - q.yaw)));
  check('the ways join the lanes without a jump', jump < 0.01, jump.toFixed(4));
}
for (const n of NODES.filter((q) => q.lights)) {
  let both = false;
  for (let t = 0; t < 80; t += 0.1) both ||= lightAt(n, 'n', t) !== 'red' && lightAt(n, 'n', t) !== 'ready' && ['green', 'yellow'].includes(lightAt(n, 'e', t));
  if (both) check('crossing streets are never green together', false);
}

function run(name, { count, seconds, seed, player, near = [0, 3000], start = { x: 0, z: 0 }, changes = 0 }) {
  const t = new Traffic(TYPES, { count, seed, near });
  const me = player?.(0);
  t.start(me || start);
  let [touch, red, wait, jerk, distance] = [0, 0, 0, 0, 0];
  let where = '';
  let changed = 0;
  let hop = 0;
  const before = new Map();
  for (let i = 0; i < seconds / STEP; i++) {
    const p = player?.(i * STEP) || null;
    for (const c of t.cars) before.set(c, [c.path, c.v, c.x, c.z]);
    t.step(STEP, p);
    for (const c of t.cars) {
      const [path, v, x, z] = before.get(c);
      if (path.beside && c.path === path.beside) changed++;
      hop = Math.max(hop, Math.hypot(c.x - x, c.z - z) - c.v * STEP);
      distance += c.v * STEP;
      if (path !== c.path && path !== c.path.beside && path.kind === 'lane') {
        const n = net.nodes[path.node];
        // the middle of the car gets here a second after its nose has passed the line
        if (n.lights && lightAt(n, path.leg, t.time) === 'red' && lightAt(n, path.leg, t.time - 1) === 'red' && c.v > 4 && t.time > 4) red++; // those put down right at the line do not count
      }
      if (c.v > 0.2) jerk = Math.max(jerk, (v - c.v) / STEP); // the last centimetres do not count
      if (c.waiting > wait) [wait, where] = [c.waiting, `${c.x.toFixed(0)}, ${c.z.toFixed(0)}`];
    }
    if (i % 6 === 0) {
      for (let a = 0; a < t.cars.length; a++) {
        for (let b = a + 1; b < t.cars.length; b++) {
          const [p1, p2] = [t.cars[a], t.cars[b]];
          if (Math.abs(p1.x - p2.x) + Math.abs(p1.z - p2.z) < 14 && Math.abs(p1.up - p2.up) < 3 && overlap(p1, p2, -0.1)) {
            if (!touch) where = `${p1.path.kind} ${p1.path.turn || ''} / ${p2.path.kind} ${p2.path.turn || ''} at ${p1.x.toFixed(0)}, ${p1.z.toFixed(0)} t ${t.time.toFixed(0)}`;
            touch++;
          }
        }
        if (p && overlap(t.cars[a], p, -0.1)) touch++;
      }
    }
  }
  const mean = (distance / t.cars.length / seconds) * 3.6;
  check(`${name}: nobody touches`, touch === 0, touch ? `${touch}, ${where}` : `${t.cars.length} cars`);
  check(`${name}: nobody runs a red light`, red === 0, red);
  check(`${name}: nobody waits for ever`, wait < 70, `${wait.toFixed(0)} s at ${where}`);
  check(`${name}: it flows`, mean > (count > 60 ? 9 : 15), `${mean.toFixed(1)} km/h on average`);
  check(`${name}: nobody jumps`, hop < 0.06, `${hop.toFixed(3)} m`);
  if (changes) check(`${name}: they overtake`, changed >= changes, `${changed} times`);
  check(`${name}: no emergency stops`, jerk < 7.6, `${jerk.toFixed(1)} m/s2`);
}
const me = { length: 4.7, halfWidth: 0.93, speed: 0, yaw: Math.PI / 2 };
const PARTS = {
  usual: () => run('usual traffic', { count: 40, seconds: 600, seed: 3 }),
  rush: () => run('rush hour', { count: 90, seconds: 600, seed: 9 }),
  bay: () => run('a car parked in a bay', { count: 60, seconds: 200, seed: 5, player: () => ({ ...me, x: -75, z: 306.25 }) }),
  // around somebody who drives from one city to the other
  highway: () => run('along the highway', { count: 60, seconds: 340, seed: 12, near: [40, 260], start: { x: 850, z: -9 }, changes: 5 }),
  skyline: () => run('in the business district', { count: 60, seconds: 300, seed: 8, near: [40, 260], start: { x: 835, z: 380 } }),
  lake: () => run('over the bridge', { count: 50, seconds: 260, seed: 3, near: [40, 260], start: { x: 470, z: 340 } }),
  hill: () => run('through the tunnel', { count: 50, seconds: 260, seed: 6, near: [40, 260], start: { x: 1215, z: 265 } }),
  works: () => run('at the interchange and the works', { count: 70, seconds: 400, seed: 11, near: [40, 300], start: { x: 900, z: -150 } }),
  country: () => run('in the country', { count: 50, seconds: 340, seed: 7, near: [40, 300], start: { x: -120, z: -430 } }),
  forest: () => run('along the wood', { count: 40, seconds: 260, seed: 5, near: [40, 300], start: { x: 420, z: -420 } }),
  queue,
};

function queue() {
  // somebody stands in the lane for a minute, then leaves
  const t = new Traffic(TYPES, { count: 70, seed: 4, near: [25, 330] });
  const p = { ...me, x: 60, z: 163.5 };
  t.start(p);
  let close = Infinity;
  let honks = 0;
  for (let i = 0; i < 60 * 60; i++) {
    t.step(STEP, p, () => false);
    for (const c of t.cars) if (overlap(c, p)) close = 0;
    honks += t.events.splice(0).filter((e) => e.type === 'honk').length;
  }
  const queue = t.cars.filter((c) => c.path.kind === 'lane' && Math.abs(c.z - 163.5) < 0.1 && c.x < 60 && c.x > -130 && c.v < 0.2);
  check('cars stop behind the player and queue', close > 0 && queue.length > 0, `${queue.length} waiting, ${honks} honks`);
  for (let i = 0; i < 60 * 25; i++) t.step(STEP, { ...p, x: 0, z: 0 }, () => false);
  check('and drive on afterwards', queue.every((c) => c.x > 60 || c.path.kind !== 'lane' || Math.abs(c.z - 163.5) > 1), '');
}
road.humps = true;
const only = process.argv.slice(2);
for (const [name, part] of Object.entries(PARTS)) if (!only.length || only.includes(name)) part();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
