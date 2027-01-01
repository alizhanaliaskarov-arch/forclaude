// The city without a browser: its roads hang together, every address can be reached, the rules know their places.
// Run: npm run test:metro
import { layOut } from '../src/metro/layout.js';
import { MetroSite, within } from '../src/metro/site.js';
import { ROADS } from '../src/metro/map.js';
import { overlap } from '../src/metro/lots.js';
import { mulberry32 } from '../src/world/random.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
};
let t = performance.now();
const layout = layOut();
const { graph, lots } = layout;
const laid = performance.now() - t;
t = performance.now();
const site = new MetroSite(layout);
console.log(`plan ${laid | 0} ms, site ${(performance.now() - t) | 0} ms`);

const seen = new Set([graph.nodes[0]]);
const queue = [graph.nodes[0]];
while (queue.length) for (const l of queue.pop().legs) {
  const o = l.out ? l.edge.b : l.edge.a;
  if (o && !seen.has(o)) seen.add(o) && queue.push(o);
}
const km = ROADS.reduce((a, r) => a + r.path.length, 0) / 1000;
check('all roads hang together', seen.size === graph.nodes.length, `${ROADS.length} roads, ${km.toFixed(1)} km, ${graph.nodes.length} junctions`);

const { lanes } = site.net.build();
check('no lane ends in nothing', lanes.every((l) => l.next.length), `${lanes.length} lanes`);
const reach = (list, next) => {
  const got = new Set([list[0]]);
  const q = [list[0]];
  while (q.length) for (const n of next(q.pop())) if (!got.has(n)) got.add(n) && q.push(n);
  return got.size;
};
const { list } = site.routes;
check('from every street to every other one', reach(list, (g) => g.next.map((n) => n.to)) === list.length, `${list.length} stretches`);

const counts = {};
for (const s of site.spots) counts[s.kind] = (counts[s.kind] || 0) + 1;
check('enough of everything', counts.pump >= 60 && site.services.length >= 8 && site.washes.length >= 4 && site.salons.length >= 4 && lots.decks.length >= 4 && counts.bay > 1000, JSON.stringify(counts));
check('every place off the street has a way in', site.spots.every((s) => s.kind === 'bay' || s.yard || s.name === 'Аэродром'), site.spots.filter((s) => s.kind !== 'bay' && !s.yard && s.name !== 'Аэродром').map((s) => s.kind + s.name).slice(0, 5).join());
const at = new Map();
for (const h of lots.houses) at.set(h, { ...h, w: h.w, d: h.d });
const stuck = site.spots.filter((s) => s.kind !== 'deck' && [...at.values()].some((h) => overlap({ ...s, d: s.l }, h, -0.05)));
check('no house on a parking place', !stuck.length, stuck.slice(0, 4).map((s) => `${s.kind} ${s.x | 0},${s.z | 0}`).join(' '));
const wet = lots.houses.filter((h) => lots.room.at(h.x, h.z) < 0);
check('no house on a road', !wet.length, wet.map((h) => h.name).join());

const cars = site.cars(1);
const free = site.free(cars);
check('parked cars', cars.length > 1000 && free.length > 1000, `${cars.length} cars, ${free.length} free places`);

const rnd = mulberry32(5);
let [worst, long, bad, jumps] = [0, 0, [], 0];
let from = { ...site.start, up: 0 };
t = performance.now();
for (let i = 0; i < 400; i++) {
  const spot = i % 9 === 8 ? site[['services', 'washes', 'salons'][i % 3]][i % 4] : site.pick(free, from, i % 4 === 0, rnd);
  const t1 = performance.now();
  const r = site.route(from, spot);
  worst = Math.max(worst, performance.now() - t1);
  const direct = Math.hypot(from.x - spot.x, from.z - spot.z);
  if (!(r.length < direct * 2.6 + 900) || r.points.length < 2) bad.push(`${from.x | 0},${from.z | 0} -> ${spot.x | 0},${spot.z | 0}: ${r.length | 0} m for ${direct | 0}`);
  for (let k = 1; k < r.points.length; k++) {
    const [p, q] = [r.points[k - 1], r.points[k]];
    const l = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (l > 65 && !(Math.max(p[1], q[1]) > 1470) && !(Math.hypot(p[0] + 128, p[1] + 800) < 120)) { // the roads to the airfield and to the supermarket are straight pieces
      jumps++;
      if (jumps < 6) console.log(`      jump of ${l | 0} m at ${p.map(Math.round)} -> ${q.map(Math.round)}, way to ${spot.kind} ${spot.x | 0},${spot.z | 0}`);
    }
  }
  long = Math.max(long, r.length);
  from = { x: spot.x, z: spot.z, yaw: spot.yaw + (i % 2) * Math.PI, up: spot.y || 0 };
}
check('routes to 400 addresses', !bad.length, `${((performance.now() - t) / 400).toFixed(1)} ms each, at most ${worst.toFixed(0)} ms, the longest ${long | 0} m ${bad.slice(0, 5).join('; ')}`);
check('routes do not leap', !jumps, `${jumps} jumps`);
check('every address has a name', free.every((s) => site.describe(s).title && !/undefined/.test(JSON.stringify(site.describe(s).title))), site.describe(free[10]).title);
check('soft and hard ground', !site.onGrass(site.start.x, site.start.z) && !site.onGrass(300, 5) && site.onGrass(0, 20) && !site.onGrass(0, 1700) && site.onGrass(-1000, 1200));
check('names of streets', site.streetAt(300, 5) === 'Проспект Мира' && site.streetAt(0, 1700) === 'Аэродром', site.streetAt(300, 5));
check('the frame of a place', Math.abs(within({ x: 0, z: 0, yaw: Math.PI / 2 }, { x: 3, z: 0, yaw: 0 }).b - 3) < 1e-9);
console.log(`speed bumps ${lots.humps.length}`);
console.log(failed ? `${failed} FAILED` : 'metro: all passed');
process.exit(failed ? 1 : 0);
