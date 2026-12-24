// The hour and the weather: the numbers behind the picture, what the rain does to the tyres, the pay, the save.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';
import { FIRST_SKY, TIMES, WEATHERS, WET_GRIP, atmosphere, hardship, varySky } from '../src/world/atmosphere.js';
import { Progress } from '../src/game/Progress.js';
import { EVENTS, inRain } from '../src/race/events.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};

const all = TIMES.flatMap((t) => WEATHERS.map((w) => ({ time: t.id, weather: w.id })));
const flat = (o) => Object.values(o).flat();
check('every hour goes with every weather', all.every((s) => flat(atmosphere(s)).every((v) => v !== undefined && !Number.isNaN(v))), all.length);
check('headlights by night and in murky weather only', all.every((s) => atmosphere(s).dark === (s.time !== 'day' || s.weather === 'rain' || s.weather === 'fog')));
check('only rain makes the road slippery', all.every((s) => atmosphere(s).grip === (s.weather === 'rain' ? WET_GRIP : 1)));
check('fog is thicker than rain, rain thicker than clear air', TIMES.every(({ id: time }) => atmosphere({ time, weather: 'fog' }).far < atmosphere({ time, weather: 'rain' }).far && atmosphere({ time, weather: 'rain' }).far < atmosphere({ time, weather: 'clear' }).far));

let sky = { ...FIRST_SKY, vary: true };
const seen = new Set();
let repeats = 0;
for (let i = 0; i < 400; i++) {
  const next = varySky(sky);
  if (next.time === sky.time && next.weather === sky.weather) repeats++;
  if (!next.vary) repeats++;
  seen.add(next.time + next.weather);
  sky = next;
}
check('it changes every time and gets round to everything', !repeats && seen.size === 12, `${seen.size} skies`);

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const p = new Progress(30);
const dry = p.tripPay(800, true);
p.setSky({ time: 'night', weather: 'rain' });
const again = new Progress(30);
check('the choice is saved', again.sky.time === 'night' && again.sky.weather === 'rain');
check('a trip through the rainy night pays a fifth more', Math.abs(again.tripPay(800, true) / dry - 1.2) < 0.06 && hardship(again.sky) === 0.2, `${dry} and ${again.tripPay(800, true)}`);
const key = [...store.keys()][0];
store.set(key, JSON.stringify({ levels: { 1: { stars: 3, time: 9 } }, sky: { time: 'noon', weather: 5, vary: 'yes' } }));
const odd = new Progress(30);
check('a damaged save falls back to a clear day', odd.sky.time === 'day' && odd.sky.weather === 'clear' && odd.sky.vary === false && odd.stars === 3);
store.set(key, JSON.stringify({ levels: { 1: { stars: 3, time: 9 } } }));
check('a save from before has a clear day', new Progress(30).sky.weather === 'clear' && new Progress(30).stars === 3);

check('more time for medals in the rain, but not more points', EVENTS.filter((e) => e.medals).every((e) => (e.kind === 'clock' ? inRain(e).medals === e.medals && inRain(e).clock.first > e.clock.first : e.kind === 'drift' ? inRain(e) === e : inRain(e).medals.every((t, i) => t > e.medals[i]))));

function stop(spec, grip) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 2000, d: 2000, h: 1, y: -1 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  car.grip = grip;
  const run = (input, until) => {
    for (let i = 0; i < 25 / STEP && !until(); i++) {
      car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false, reverse: false, ...input });
      world.world.step();
      car.afterStep();
    }
  };
  run({ throttle: 1 }, () => car.speed * 3.6 > 80);
  const from = car.pose().z;
  run({ brake: 1 }, () => car.speed < 0.3);
  const way = car.pose().z - from;
  world.world.free();
  return way;
}
for (const spec of CARS) {
  const [a, b] = [stop(spec, 1), stop(spec, WET_GRIP)];
  check(`${spec.id}: stopping from 80 km/h takes longer in the rain`, b > a * 1.06 && b < a * 1.35, `${a.toFixed(1)} and ${b.toFixed(1)} m`);
}
console.log(failed ? `${failed} FAILED` : 'weather: all passed');
process.exit(failed ? 1 : 0);
