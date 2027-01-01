// Petrol, dirt, the car wash and what opens on the cars.
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Vector3 } from 'three';
import { CAN, Filling, PETROL, Washing, burn, clean, soiled } from '../src/game/upkeep.js';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { Panels, roomFor } from '../src/vehicle/Panels.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS, SEDAN } from '../src/vehicle/specs.js';
import { UPGRADES, STEPS, tune } from '../src/vehicle/tuning.js';

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
const { Progress } = await import('../src/game/Progress.js');
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const near = (a, b, e) => Math.abs(a - b) < e;

// ---------------------------------------------------------------- petrol
for (const c of CARS) {
  let [fuel, metres] = [c.tank, 0];
  while (fuel > 0) {
    fuel -= burn(c, 0.2, 0.35, STEP); // 43 km/h
    metres += 0.2;
  }
  check(`${c.id}: a tank lasts about as long as the numbers say`, metres > c.range * 800 && metres < c.range * 1100, `${(metres / 1000).toFixed(1)} of ${c.range} km`);
}
const fill = (fuel, want, money) => {
  const f = new Filling(SEDAN, fuel, want, money);
  let level = fuel;
  for (let i = 0; i < 3000 && !f.done; i++) level = f.update(0.016);
  return { f, level };
};
const full = fill(8, Infinity, 9000);
check('a full tank is full and costs its litres', near(full.level, 50, 1e-6) && full.f.cost === 42 * PETROL, full.f.cost);
check('ten litres are ten litres', near(fill(8, CAN, 9000).level, 18, 1e-6));
check('nobody fills more than there is money for', near(fill(8, Infinity, 1100).level, 28, 1e-6));
check('without money there is still a can', near(fill(0, Infinity, 0).level, CAN, 1e-6));
check('the tank never runs over', near(fill(45, CAN, 9000).level, 50, 1e-6));

// ---------------------------------------------------------------- dirt
const drive = (km, how) => { let d = 0; for (let m = 0; m < km * 1000; m++) d = soiled(d, 1, how); return d; };
check('a dry road makes a car dusty, not filthy', clean(drive(1)) && !clean(drive(2.5)) && drive(3) < 0.6, drive(3).toFixed(2));
check('rain and grass are worse', drive(1, { rain: 1 }) > 1.8 * drive(1) && drive(0.3, { grass: true }) > 3 * drive(0.3));
check('it never gets past the top', drive(80, { rain: 1, grass: true }) <= 1);
{
  const w = new Washing(0.8, 2.8);
  let jump = 0;
  let last = w.line;
  let steps = 0;
  while (!w.done && steps++ < 5000) {
    w.update(0.02);
    if (!w.done) jump = Math.max(jump, Math.abs(w.line - last));
    last = w.line;
  }
  check('the gantry runs without jumps, and the car comes out clean', jump < 0.05 && w.look()[0] === 0 && near(steps * 0.02, Washing.LENGTH, 0.1), jump.toFixed(3));
}

// ---------------------------------------------------------------- what is kept
{
  store['parking-sim'] = JSON.stringify({ levels: {}, money: 500 });
  const p = new Progress(30);
  check('an old save gets petrol and a clean car', CARS.every((c) => p.state[c.id].fuel === c.tank * 0.6 && p.state[c.id].dirt === 0));
  const shiny = p.tripPay(800, true);
  p.now.dirt = 0.7;
  p.now.fuel = 12.5;
  check('a clean car brings a tenth more', near(shiny / p.tripPay(800, true), 1.1, 0.03), `${shiny} and ${p.tripPay(800, true)}`);
  p.save();
  const q = new Progress(30);
  check('petrol and dirt are kept', q.now.dirt === 0.7 && q.now.fuel === 12.5 && q.state.bmw.fuel === 12.5);
  store['parking-sim'] = JSON.stringify({ money: 5, state: { bmw: { fuel: 900, dirt: -3 }, suv: { fuel: 'x' } } });
  const r = new Progress(30);
  check('nonsense in the save is ignored', Math.abs(r.now.fuel - 35.4) < 0.01 && r.now.dirt === 0);
  const best = tune(SEDAN, Object.fromEntries(UPGRADES.map((u) => [u.id, STEPS])));
  check('tuning leaves the tank alone', best.tank === SEDAN.tank && best.flap === SEDAN.flap);
}

// ---------------------------------------------------------------- without petrol
await RAPIER.init();
const ground = { type: 'box', x: 0, z: 0, w: 1, d: 1, h: 0.001 };
const run = (solids, spec = SEDAN) => {
  const physics = new PhysicsWorld(RAPIER, [ground, ...solids]);
  const sim = new VehiclePhysics(physics, spec, { x: 40, z: 40, yaw: 0 });
  const go = (seconds, input) => { for (let i = 0; i < seconds / STEP; i++) physics.advance(STEP, (h) => sim.step(h, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }), () => sim.afterStep()); };
  go(1, { handbrake: true });
  return { physics, sim, go };
};
for (const spec of CARS) {
  const { sim, go } = run([], spec);
  sim.dry = true;
  go(12, { throttle: 1 });
  check(`${spec.id}: with an empty tank it still crawls`, sim.speed > 2.5 && sim.speed < 6.5, `${(sim.speed * 3.6).toFixed(0)} km/h`);
}

// ---------------------------------------------------------------- doors
for (const spec of CARS) {
  const file = readFileSync(new URL(`../public/models/${spec.id}.glb`, import.meta.url));
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  const list = JSON.parse(json.nodes.find((n) => n.extras?.panels).extras.panels);
  const panels = new Panels(list);
  const want = { bmw: 4, mercedes: 6, landcruiser: 6, porsche: 4, audi: 6, gt86: 4, cls: 6, etron: 6, ghost: 6, phantom: 6, innova: 6, r8: 4, mustang: 4, supra: 4, gallardo: 4, malibu: 6, gentra: 6, cobalt: 6, m8: 4, hilux: 6 }[spec.id]; // two or four doors, bonnet, boot
  check(`${spec.id}: ${want} parts open`, panels.names.length === want, panels.names.join(' '));
  const open = run([], spec);
  check(`${spec.id}: all the way in the open`, panels.items.every((p) => roomFor(p, spec, open.sim) === 1), panels.items.map((p) => roomFor(p, spec, open.sim).toFixed(1)).join(' '));
  // a wall 45 cm beside each flank and right behind the car
  const half = Math.max(...spec.outline.map(([, w]) => w));
  const walls = [-1, 1].map((s) => ({ type: 'box', x: 40 + s * (half + 0.45 + 0.25), z: 40, w: 0.5, d: 12, h: 3 }));
  walls.push({ type: 'box', x: 40, z: 40 - spec.length / 2 - 0.6, w: 6, d: 0.5, h: 3 });
  const tight = run(walls, spec);
  const doors = panels.items.filter((p) => p.angle && p.name.startsWith('door'));
  const parts = doors.map((p) => roomFor(p, spec, tight.sim));
  check(`${spec.id}: beside a wall doors open a part of the way`, parts.every((k) => k > 0.1 && k < 0.75), parts.map((k) => k.toFixed(2)).join(' '));
  // the edge of the door really stays on this side of the wall
  const past = doors.map((p, i) => {
    const m = panels.matrix(p, parts[i], new Matrix4());
    const edge = new Vector3(p.pivot[0], p.pivot[1], p.pivot[2] - p.reach).applyMatrix4(m);
    return Math.abs(edge.x) - (half + 0.45);
  });
  check(`${spec.id}: and do not touch it`, past.every((d) => d < 0.02), past.map((d) => d.toFixed(2)).join(' '));
  check(`${spec.id}: no room for the boot`, roomFor(panels.get('boot'), spec, tight.sim) === 0 && panels.set('boot', true, 0) === false && !panels.anyOpen);
}
{
  const p = new Panels([{ id: 5, name: 'hood', pivot: [0, 1, 1], axis: [1, 0, 0], angle: -1 }]);
  p.set('hood', true);
  for (let i = 0; i < 100; i++) p.update(0.016);
  const still = p.uniforms.uPanels.value[5].equals(new Matrix4());
  p.set('hood', false);
  for (let i = 0; i < 100; i++) p.update(0.016);
  check('it opens, shuts and says so', !still && p.uniforms.uPanels.value[5].equals(new Matrix4()) && !p.ajar && p.sounds.map((s) => s.open).join() === 'true,false');
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
