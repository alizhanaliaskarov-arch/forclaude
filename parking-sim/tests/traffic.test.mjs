// Ten minutes of city traffic without a browser: nobody touches anybody, nobody runs a red light,
// nobody waits for ever.
import { road } from '../src/city/ground.js';
import { Traffic } from '../src/city/Traffic.js';
import { overlap } from '../src/city/TrafficBodies.js';
import { layOut } from '../src/metro/layout.js';
import { MetroSite } from '../src/metro/site.js';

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

const site = new MetroSite(layOut());
const streets = site.net;
const net = new Traffic(TYPES, { net: streets });
check('every lane leads somewhere', net.lanes.every((l) => l.next.length > 0), `${net.lanes.length} lanes, ${net.ways.length} ways, ${net.nodes.length} junctions`);
{
  let jump = 0;
  for (const w of net.ways) for (const [p, q] of [[w.from.at(w.from.length), w.at(0)], [w.at(w.length), w.to.at(0)]]) jump = Math.max(jump, Math.hypot(p.x - q.x, p.z - q.z), Math.abs(Math.sin(p.yaw - q.yaw)) - 0.08);
  check('the ways join the lanes without a jump', jump < 0.01, jump.toFixed(4));
}
{
  let both = 0;
  const go = (n, l, t) => ['green', 'yellow'].includes(streets.light(n, l, t));
  for (const n of site.lamps) for (let t = 0; t < 80; t += 0.25) for (const a of n.legs) for (const b of n.legs) if (a.phase !== b.phase && go(n, a, t) && go(n, b, t)) both++;
  check('crossing streets are never green together', !both, `${site.lamps.length} junctions with lights`);
}

function run(name, { count, seconds, seed, player, near = [0, 3000], start = { x: 0, z: 0 }, changes = 0 }) {
  const t = new Traffic(TYPES, { count, seed, near, net: streets });
  const me = player?.(0);
  t.start(me || start);
  let [touch, red, wait, jerk, distance] = [0, 0, 0, 0, 0];
  let where = '';
  let hot = '';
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
      if (path !== c.path && c.path.kind === 'way' && path.kind === 'lane' && path.leg) {
        const n = net.nodes[path.node];
        // the middle of the car gets here a second after its nose has passed the line
        if (n.lights && streets.light(n, path.leg, t.time) === 'red' && streets.light(n, path.leg, t.time - (c.v > 14 ? 1.5 : 1)) === 'red' && c.v > 4 && t.time > 4) { red++; hot += ` ${path.road.id} at ${c.x.toFixed(0)}, ${c.z.toFixed(0)}, ${c.v.toFixed(0)} m/s, red for ${[1, 2, 3, 4, 5, 6, 7, 8].findIndex((q) => streets.light(n, path.leg, t.time - q) !== 'red') + 1} s`; } // those put down right at the line do not count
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
  check(`${name}: nobody runs a red light`, red === 0, red + hot);
  check(`${name}: nobody waits for ever`, wait < 70, `${wait.toFixed(0)} s at ${where}`);
  check(`${name}: it flows`, mean > (count > 60 ? 9 : 15), `${mean.toFixed(1)} km/h on average`);
  check(`${name}: nobody jumps`, hop < 0.06, `${hop.toFixed(3)} m`);
  if (changes) check(`${name}: they overtake`, changed >= changes, `${changed} times`);
  check(`${name}: no emergency stops`, jerk < 7.6, `${jerk.toFixed(1)} m/s2`);
}
const me = { length: 4.7, halfWidth: 0.93, speed: 0 };
const PARTS = {
  centre: () => run('in the centre', { count: 60, seconds: 300, seed: 3, near: [0, 420], start: { x: 0, z: 0 } }),
  rush: () => run('rush hour in the centre', { count: 90, seconds: 300, seed: 9, near: [0, 600], start: { x: 200, z: 100 } }),
  ring: () => run('at an interchange of the ring road', { count: 50, seconds: 300, seed: 12, near: [0, 500], start: { x: -1100, z: 0 }, changes: 3 }),
  flats: () => run('between the blocks of flats', { count: 45, seconds: 300, seed: 8, near: [0, 420], start: { x: -740, z: 440 } }),
  shops: () => run('in the shopping district', { count: 50, seconds: 300, seed: 6, near: [0, 450], start: { x: 950, z: -100 } }),
  works: () => run('at the works', { count: 40, seconds: 300, seed: 11, near: [0, 450], start: { x: 950, z: 560 } }),
  country: () => run('in the country', { count: 40, seconds: 300, seed: 7, near: [0, 800], start: { x: -1700, z: 500 } }),
  queue,
};

function queue() {
  // somebody stands in the lane for a minute, then leaves
  const lane = net.lanes.find((l) => !l.beside && l.edge && !l.highway && l.length > 110 && Math.abs(l.at(10).yaw - l.at(100).yaw) < 0.01);
  const t = new Traffic(TYPES, { count: 70, seed: 4, near: [35, 330], net: streets });
  const own = t.lanes[lane.id];
  const p = { ...me, ...own.at(70) };
  t.start(p);
  let close = Infinity;
  let honks = 0;
  for (let i = 0; i < 60 * 60; i++) {
    t.step(STEP, p, () => false);
    for (const c of t.cars) if (overlap(c, p)) close = 0;
    honks += t.events.splice(0).filter((e) => e.type === 'honk').length;
  }
  const queue = t.cars.filter((c) => c.path === own && c.s < 70 && c.v < 0.2);
  check('cars stop behind the player', close > 0 && queue.length > 0, `${queue.length} waiting, ${honks} honks`);
  for (let i = 0; i < 60 * 25; i++) t.step(STEP, { ...p, x: p.x + 60, z: p.z + 60 }, () => false);
  check('and drive on afterwards', queue.every((c) => c.path !== own || c.s > 72), '');
}
road.humps = true;
const only = process.argv.slice(2);
for (const [name, part] of Object.entries(PARTS)) if (!only.length || only.includes(name)) part();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
