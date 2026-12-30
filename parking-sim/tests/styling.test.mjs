// The styling of the cars: the measured places are right, spoilers stand on the bodywork and
// stay inside the car's outline, a lowered car drives over what a car has to drive over, and
// the garage sells and keeps it all.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { loadModel } from './models.mjs';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { spoilersFor } from '../src/vehicle/Spoilers.js';
import { CARS, carById, lookOf } from '../src/vehicle/specs.js';
import { BANNERS, FITTING, SPOILERS, WRAPS, WRAP_COLORS } from '../src/vehicle/styling.js';
import { presetsOf, tune } from '../src/vehicle/tuning.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};

const ray = new THREE.Raycaster();
for (const [id, fit] of Object.entries(FITTING)) {
  const spec = carById(id);
  const meshes = [];
  const body = (await loadModel(id)).getObjectByName('body');
  body.traverse((o) => o.isMesh && !['m_wing', 'm_louvre'].includes(o.material.name) && meshes.push(o)); // a wing of its own gives way
  const down = (x, z) => {
    ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObjects(meshes, false)[0];
  };
  const off = Math.max(...[0, 0.2, 0.4, 0.5, 0.59].map((x, i) => Math.abs(down(x, fit.seat.z).point.y - fit.seat.y[i])));
  check(`${id}: the seat of the spoilers is where the bodywork is`, off < 0.004, `${(off * 1000).toFixed(1)} mm`);
  const pane = (sign, x) => {
    // from the bumper inwards: the first window, wires included, up to its frame
    const y = [];
    let gap = 0;
    for (let z = spec.length / 2; z > 0 && gap < 5; z -= 0.01) {
      const h = down(x, z * sign);
      if (h?.object.material.name === 'glass') gap = y.push(h.point.y) * 0;
      else if (y.length && h?.object.material.name !== 'defroster') gap++;
    }
    return [y[y.length - 1], y[0]];
  };
  const steep = 0.004 + 0.012 * Math.max((fit.front[0] - fit.front[2]) / fit.front[3], (fit.rear[0] - fit.rear[1]) / fit.rear[3]); // the rays are a centimetre apart
  const [f, fs, r, rs] = [pane(1, 0), pane(1, 0.5), pane(-1, 0), [0.5, 0.4, 0.28].map((x) => pane(-1, x)).find((p) => p[1] !== undefined)]; // the rear windows of the R8 and the Gallardo are narrow
  check(`${id}: the glass is where the words go`, f[0] - fit.front[0] < 0.06 && fs[0] - fit.front[1] < 0.06 && [[Math.min(f[0], fit.front[0]), fit.front[0]], [Math.min(fs[0], fit.front[1]), fit.front[1]], [f[1], fit.front[2]], [r[0], fit.rear[0]], [r[1], fit.rear[1]], [rs[1], fit.rear[2]]].every(([a, b]) => Math.abs(a - b) < steep));

  const lid = JSON.parse(body.userData.panels).find((p) => p.name === 'boot').id;
  for (const [name, set] of Object.entries(spoilersFor(id, lid))) {
    const box = new THREE.Box3();
    let good = true;
    for (const g of Object.values(set)) {
      g.computeBoundingBox();
      box.union(g.boundingBox);
      good &&= !g.attributes.position.array.some(Number.isNaN) && !g.attributes.normal.array.some(Number.isNaN) && g.attributes.aPanel.array.every((v) => v === lid);
    }
    check(`${id}: ${name} is sound, touches the lid and stays within the car`, good && box.min.z > -spec.length / 2 && Math.abs(box.max.x) < 0.75 && box.min.y < fit.seat.y[0], `z ${box.min.z.toFixed(2)}, top ${box.max.y.toFixed(2)}`);
  }
}
check('every offered spoiler exists', SPOILERS.slice(1).every((s) => s.id in spoilersFor('bmw', 6)));

await RAPIER.init();
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: true };
function drive(spec, extra) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 4000, d: 4000, h: 1, y: -1 }, ...extra]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const run = (seconds, input, until) => {
    for (let i = 0; i < seconds / STEP; i++) {
      car.step(STEP, { ...idle, ...input });
      world.world.step();
      car.afterStep();
      if (until?.()) return true;
    }
    return false;
  };
  run(1.5, {});
  return { car, run, y: () => car.body.translation().y, done: () => world.world.free() };
}
for (const id of Object.keys(FITTING)) {
  const heights = {};
  for (const s of presetsOf(id)) {
    for (const [work, levels] of [['', {}], [' tuned', { engine: 3, brakes: 3, chassis: 3, weight: 3 }]]) {
      const spec = tune(carById(id), levels, s.set);
      const flat = drive(spec, []);
      if (!work) heights[s.id] = flat.y();
      flat.run(30, { throttle: 0.7 }, () => flat.car.speed > 20);
      let roll = 0;
      flat.run(4, { steer: 1, throttle: 0.4 }, () => {
        const q = flat.car.body.rotation();
        roll = Math.max(roll, (Math.acos(1 - 2 * (q.x * q.x + q.z * q.z)) * 180) / Math.PI);
        return false;
      });
      flat.done();
      check(`${id} ${s.id}${work}: does not tip over`, roll < 14, roll.toFixed(1) + ' deg');
      // the kerb of a drive-in and a speed bump
      const kerb = drive(spec, [{ type: 'box', x: 0, z: 30, w: 40, d: 20, h: 0.1, y: 0 }]);
      const over = kerb.run(25, { throttle: 0.3 }, () => kerb.car.body.translation().z > 28);
      check(`${id} ${s.id}${work}: climbs a kerb of 10 cm`, over, `z ${kerb.car.body.translation().z.toFixed(1)}`);
      kerb.done();
    }
  }
  const off = presetsOf(id).map((s) => heights[s.id] - heights.factory - s.set.height / 100);
  check(`${id}: sits as high as promised`, off.every((d) => Math.abs(d) < 0.012), Object.values(heights).map((h) => (h * 100).toFixed(1)).join(' ') + ' cm');
}

// the shop
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = String(v)) };
const { Progress } = await import('../src/game/Progress.js');
const p = new Progress(60);
check('every car can be styled', CARS.every((c) => c.id in FITTING));
check('nothing is put on at first', CARS.every((c) => p.setup[c.id].height === 0 && p.looks[c.id].spoiler === 'none'));
const wing = SPOILERS.find((s) => s.id === 'wing');
check('all styling is free', [...SPOILERS, ...WRAPS, ...BANNERS].every((x) => p.has(x)) && p.money === 0);
for (const [k, v] of [['spoiler', 'wing'], ['wrap', 'flames'], ['banner', 'lower'], ['wrapColor', 'yellow']]) p.dress('bmw', k, v);
p.adjust('bmw', { height: -7, springs: 9 });
const again = new Progress(60);
check('and is kept', JSON.stringify(again.looks.bmw) === JSON.stringify(p.looks.bmw) && again.has(wing));
check('the height reaches the springs, no setting leaves its range', Math.abs(again.specOf('bmw').suspension.drop - 0.07) < 1e-9 && again.setup.bmw.springs === 3);
check('nothing new, nothing done', !again.adjust('bmw', { height: -20 }));
const look = lookOf(again.looks.bmw);
check('the look can be drawn', look.banner === 'Ниже некуда' && look.wrapColor === WRAP_COLORS.find((c) => c.id === 'yellow').color);
const forged = JSON.parse(store['parking-sim']);
Object.assign(forged.looks, { bmw: { spoiler: 'bigwing', stance: 'lift', wrap: 'nonsense' } });
forged.owned.push('lift', 'wing'); // bought when styling still cost money
store['parking-sim'] = JSON.stringify(forged);
forged.setup = { bmw: { height: 99, springs: 'x' }, mercedes: undefined };
forged.looks.mercedes = { stance: 'low' };
store['parking-sim'] = JSON.stringify(forged);
const f = new Progress(60);
{ // the kind of tyres and the slide
  const t = new Progress(60);
  t.adjust('bmw', { tyres: 'rain' });
  for (let i = 0; i < 5; i++) t.loosen('bmw', 1);
  t.setMode('bmw', 'drift');
  t.driftLike('gt86', 'deep');
  t.driftLike('supra', 'easy');
  for (let i = 0; i < 4; i++) t.drift('gt86', 'hand', -1);
  const back = new Progress(60);
  check('so are the tail and the mode, for each car by itself', back.setup.bmw.mode === 'drift' && back.setup.audi.mode === 'normal' && back.setup.bmw.tail === 3 && back.setup.audi.tail === 0);
  check('and what is set for DRIFT, within its limits', back.setup.gt86.lock === 2 && back.setup.gt86.hand === -2 && back.setup.gt86.swing === 0 && back.setup.supra.swing === -2 && back.setup.gt86.tail === 2 && back.setup.bmw.lock === 0);
  check('the tyres are kept and reach the car, a preset of the springs leaves them on', back.setup.bmw.tyres === 'rain' && back.specOf('bmw').tyres === 'rain' && (back.adjust('bmw', presetsOf('bmw')[1].set), back.setup.bmw.tyres === 'rain') && f.setup.mercedes.tyres === 'road');
}
check('a car lowered before the workshop had springs stays low, nonsense is put right', f.setup.mercedes.height === -4 && f.setup.bmw.height === 3 && f.setup.bmw.springs === 0);
check('what is not for this car stays off, the rest stays on', f.looks.bmw.spoiler === 'bigwing' && f.looks.bmw.wrap === 'plain');
delete forged.looks.bmw;
for (const k of Object.keys(forged.looks)) for (const key of ['stance', 'spoiler', 'wrap', 'wrapColor', 'banner']) delete forged.looks[k][key];
store['parking-sim'] = JSON.stringify(forged);
check('a save from before still opens', lookOf(new Progress(60).looks.bmw).spoiler === 'none');

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
