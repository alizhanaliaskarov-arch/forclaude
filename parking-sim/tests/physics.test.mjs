// Drives the real vehicle code without a browser and checks it against real-car figures.
// Run: npm test                          (every car)
//      node tests/physics.test.mjs coupe van
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS, carById } from '../src/vehicle/specs.js';
import { LOT, PLAN, ROAD, perimeterLamps } from '../src/world/layout.js';
import { chooseParked } from '../src/world/ParkedCars.js';

await RAPIER.init();
// what differs from car to car: lowest and highest value that still feels like this kind of car
const EXPECT = {
  bmw: { hundred: [3.4, 4.8], stop: [30, 44], top: [250, 330], circle: [8, 12], grip: [0.75, 1.35], roll: [0.5, 5] },
  landcruiser: { hundred: [7.8, 9.4], stop: [36, 52], top: [185, 225], circle: [8, 12], grip: [0.6, 1.1], roll: [2, 8] },
  audi: { hundred: [5.1, 6.4], stop: [31, 45], top: [220, 275], circle: [8, 12], grip: [0.7, 1.3], roll: [0.8, 5.5] },
  porsche: { hold: 5, hundred: [2.6, 3.4], stop: [28, 42], top: [280, 340], circle: [8, 12], grip: [0.85, 1.45], roll: [0.4, 4.5] },
  mercedes: { hundred: [5.9, 7.2], stop: [32, 46], top: [220, 262], circle: [8, 12], grip: [0.7, 1.25], roll: [1, 6] },
  gt86: { hundred: [6.6, 8.4], stop: [30, 45], top: [205, 250], circle: [8, 12], grip: [0.7, 1.3], roll: [0.6, 5] },
  cls: { hundred: [3.2, 4.4], stop: [30, 44], top: [265, 330], circle: [8, 12.6], grip: [0.75, 1.35], roll: [0.6, 5] },
  etron: { hundred: [2.9, 4], stop: [30, 44], top: [225, 300], circle: [8, 12.6], grip: [0.75, 1.4], roll: [0.4, 4.5] },
  ghost: { hundred: [4.3, 5.6], stop: [32, 47], top: [235, 300], circle: [8, 13.6], grip: [0.65, 1.25], roll: [1, 7] },
  phantom: { hundred: [4.6, 6.2], stop: [32, 48], top: [235, 300], circle: [8, 14], grip: [0.6, 1.25], roll: [1, 7.5] },
  innova: { hundred: [8, 11.5], stop: [36, 52], top: [170, 230], circle: [8, 12.6], grip: [0.6, 1.1], roll: [1, 6.5] },
  r8: { hold: 4.5, hundred: [2.8, 3.8], stop: [28, 42], top: [280, 345], circle: [8, 12.2], grip: [0.85, 1.45], roll: [0.3, 4.5] },
  mustang: { hundred: [5.4, 7.2], stop: [32, 48], top: [185, 240], circle: [8, 13], grip: [0.6, 1.2], roll: [1, 7] },
  supra: { hundred: [4.5, 5.9], stop: [30, 44], top: [235, 280], circle: [8, 12], grip: [0.75, 1.35], roll: [0.6, 5] },
  gallardo: { hold: 4.5, hundred: [3.2, 4.3], stop: [28, 42], top: [280, 335], circle: [8, 12.2], grip: [0.85, 1.45], roll: [0.3, 4.5] },
  malibu: { hundred: [6.2, 8.2], stop: [32, 47], top: [205, 265], circle: [8, 12.6], grip: [0.65, 1.2], roll: [1, 6.5] },
  gentra: { hundred: [10.5, 14], stop: [33, 48], top: [165, 215], circle: [8, 12], grip: [0.6, 1.1], roll: [0.8, 6.5] },
  cobalt: { hundred: [10, 14], stop: [33, 48], top: [165, 215], circle: [8, 12], grip: [0.6, 1.1], roll: [0.8, 6.5] },
  m8: { hundred: [2.9, 3.9], stop: [29, 43], top: [270, 335], circle: [8, 12.6], grip: [0.8, 1.4], roll: [0.5, 5] },
  hilux: { hundred: [9, 12.5], stop: [34, 50], top: [160, 205], circle: [9, 14], grip: [0.55, 1.05], roll: [1.2, 8] },
};
let spec;
let expect;
const asphalt = { type: 'box', x: 0, z: 0, w: 4000, d: 12000, h: 1, y: -1 };
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: true };
let failed = 0;

function setup(solids = []) {
  const world = new PhysicsWorld(RAPIER, [asphalt, ...solids]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const run = (seconds, input = {}, each) => {
    const full = { ...idle, ...input };
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      car.step(STEP, full);
      world.world.step();
      car.afterStep();
      if (each && each(i * STEP) === false) return i * STEP;
    }
    return seconds;
  };
  run(1.5);
  return { car, run, pos: () => car.body.translation() };
}
function tilt(car) {
  const q = car.body.rotation();
  const up = 1 - 2 * (q.x * q.x + q.z * q.z);
  return (Math.acos(Math.min(1, up)) * 180) / Math.PI;
}
function check(name, value, lo, hi, unit = '') {
  const ok = Number.isFinite(value) && value >= lo && value <= hi;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${spec ? spec.id + ': ' : ''}${name}: ${value.toFixed(2)}${unit} (expected ${lo}..${hi})`);
}

function testCar() {
  {
    const { car, run, pos } = setup();
    check('ride height error at rest', pos().y, -0.03, 0.03, ' m');
    const a = { ...pos() };
    run(20);
    check('creep of a parked car in 20 s', Math.hypot(pos().x - a.x, pos().z - a.z), 0, 0.03, ' m');
    const t = run(30, { throttle: 1 }, () => car.speed < 27.78);
    check('0-100 km/h', t, ...expect.hundred, ' s');
    check('0-100 km/h as the garage tells it', t - spec.zeroToHundred, -0.15, 0.15, ' s off');
    check('drives straight (sideways drift)', Math.abs(pos().x), 0, 0.5, ' m');
    const z0 = pos().z;
    let pitch = 0;
    run(10, { brake: 1 }, () => { pitch = Math.max(pitch, tilt(car)); return car.speed > 0.3; });
    check('100-0 km/h', pos().z - z0, ...expect.stop, ' m');
    check('nose dive under braking', pitch, 0.5, 5, ' deg');
  }
  {
    const { car, run } = setup();
    run(60, { throttle: 1 });
    check('top speed', car.speed * 3.6, ...expect.top, ' km/h');
  }
  {
    const { car, run, pos } = setup();
    run(2, { brake: 1 });
    check('brake key at rest engages reverse and drives back', car.speed, -9.5, -1);
    run(3, { throttle: 1 });
    check('throttle key brakes, then drives forward', car.speed, 2, 20);
    run(4, { brake: 1 });
    check('gear is reverse again', car.reverse ? 1 : 0, 1, 1);
    check('x stays put', pos().x, -0.3, 0.3);
  }
  {
    const { car, run, pos } = setup();
    let min = 1e9, max = -1e9;
    run(2, { steer: 1 });
    const go = () => ({ steer: 1, throttle: car.speed < 2.2 ? 0.25 : 0 });
    for (let i = 0; i < 60 * 25; i++) {
      run(STEP, go());
      if (i > 200) { min = Math.min(min, pos().x); max = Math.max(max, pos().x); }
    }
    check('turning circle (centre of car)', max - min, ...expect.circle, ' m');
    check('left key turns left (+x)', max, 5, 12, ' m');
  }
  {
    const { car, run } = setup();
    run(30, { throttle: 0.6 }, () => car.speed < 16);
    let lat = 0, roll = 0;
    for (let i = 0; i < 200; i++) {
      run(STEP, { steer: 1, throttle: 0.35 });
      if (i > 60) { lat = Math.max(lat, Math.abs(car.body.angvel().y * car.speed)); roll = Math.max(roll, tilt(car)); }
    }
    check('cornering grip', lat / 9.81, ...expect.grip, ' g');
    check('body roll in a hard corner', roll, ...expect.roll, ' deg');
    check('no roll-over', tilt(car), 0, 8, ' deg');
  }
  {
    const { car, run } = setup();
    run(30, { throttle: 0.7 }, () => car.speed < 14);
    run(1.1, { steer: 1, handbrake: true });
    const v = car.body.linvel();
    const side = Math.sqrt(Math.max(0, v.x ** 2 + v.z ** 2 - car.speed ** 2));
    check('handbrake turn slides the tail (sideways speed)', side, 1.5, 14, ' m/s');
  }
  {
    const { car, run, pos } = setup([{ type: 'box', x: 0, z: 25, w: 20, d: 1, h: 3 }]);
    run(6, { throttle: 1 });
    check('a wall stops the car (nose position)', pos().z + spec.length / 2, 23.5, 24.7, ' m');
    check('stays upright after the crash', tilt(car), 0, 6, ' deg');
  }
  {
    const { car, run, pos } = setup([{ type: 'bump', x: 0, z: 12, w: 20, d: 0.3, h: 0.15, slope: 0.2 }]);
    let bump = 0;
    run(14, { throttle: 0.25 }, () => { bump = Math.max(bump, tilt(car)); return pos().z < 20; });
    check('climbs a curb', pos().z, 20, 21, ' m');
    check('curb tilts the body', bump, 0.7, 8, ' deg');
  }
  {
    // a wheel stop holds a car that rolls up to it at walking pace, and it does not bounce away
    const stop = { type: 'bump', x: 0, z: 6, w: 1.7, d: 0.12, h: 0.14, slope: 0.08 };
    for (const [kmh, lo, hi] of [[4, -0.7, 0], [expect.hold ?? 6, -0.7, 0], [14, 0.1, 12]]) {
      const { car, run, pos } = setup([stop]);
      car.body.setLinvel({ x: 0, y: 0, z: kmh / 3.6 }, true);
      car.body.setTranslation({ x: 0, y: pos().y, z: 6 - spec.wheelbase / 2 - spec.axles - 0.6 }, true);
      run(5);
      check(`front wheels against a wheel stop after arriving at ${kmh} km/h`, pos().z + spec.wheelbase / 2 + spec.axles - 6, lo, hi, ' m');
    }
  }
  {
    // a parked car is solid: driving into its side at 20 km/h must not pass through
    const points = new Float32Array([-0.9, 0.9].flatMap((x) => [-2.3, 2.3].flatMap((z) => [x, 0.25, z, x, 0.85, z, x * 0.75, 1.45, z * 0.4])));
    const { car, run, pos } = setup([{ type: 'hull', points, x: 0, z: 9, rot: Math.PI / 2 }]);
    car.body.setLinvel({ x: 0, y: 0, z: 20 / 3.6 }, true);
    run(3);
    check('a parked car stops the car (nose position)', pos().z + spec.length / 2, 7, 8.3, ' m');
  }
}

for (const c of process.argv.length > 2 ? process.argv.slice(2).map(carById) : CARS) {
  [spec, expect] = [c, EXPECT[c.id]];
  testCar();
}
spec = null;
{
  // the plan of the car park: every stall can be entered from an aisle, and its stop is at the far end
  const south = PLAN.rows[PLAN.rows.length - 1].z1;
  let bad = 0;
  for (const s of PLAN.stalls) {
    const open = s.z - s.nose * (LOT.stallDepth / 2);
    const aisle = PLAN.aisles.some((a) => Math.abs(Math.abs(a.z - open) - LOT.aisle / 2) < 0.01) || Math.abs(open - south) < 0.01;
    const stopAhead = (s.stopZ - s.z) * s.nose > 1.5;
    const facesStop = Math.sign(Math.cos(s.angle)) === s.nose;
    if (!aisle || !stopAhead || !facesStop) bad++;
  }
  check('stalls that cannot be entered from their aisle', bad, 0, 0);
  check('stalls', PLAN.stalls.length, 200, 260);

  // nothing stands where cars park or drive
  const boxes = PLAN.cells.map((s) => [s.x - 1.0, s.z - 2.45, s.x + 1.0, s.z + 2.45]);
  const lanes = [...PLAN.aisles.map((a) => [PLAN.x0, a.z - 3, PLAN.x1, a.z + 3]), [-ROAD.half, LOT.depth / 2, ROAD.half, ROAD.end]];
  const posts = [...PLAN.lamps, ...perimeterLamps()];
  const hits = posts.filter((p) => [...boxes, ...lanes].some(([x0, z0, x1, z1]) => p.x > x0 - 0.2 && p.x < x1 + 0.2 && p.z > z0 - 0.2 && p.z < z1 + 0.2));
  check('lamp posts in the way of cars', hits.length, 0, 0);

  const cars = chooseParked(PLAN.stalls.map((s) => ({ ...s })), 96);
  let close = 0;
  cars.forEach((a, i) => cars.slice(i + 1).forEach((b) => { if (Math.abs(a.x - b.x) < 2 && Math.abs(a.z - b.z) < 4.6) close++; }));
  check('parked cars', cars.length, 96, 96);
  check('parked cars that touch each other', close, 0, 0);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
