// The springs on real ground: speed bumps, the waves of the asphalt, a lawn. Every car, real physics.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { HUMP, road } from '../src/city/ground.js';
import { layOut } from '../src/metro/layout.js';
import { MetroSite } from '../src/metro/site.js';
import { FrameClock } from '../src/core/FrameClock.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
await RAPIER.init();
const site = new MetroSite(layOut());
const { groundAt } = site;
const HUMPS = site.lots.humps;

check('every bump lies on a street, away from the junctions', HUMPS.every((h) => h.s > h.edge.from + 8 && h.s < h.edge.to - 8), HUMPS.length);
const crowded = HUMPS.filter((h) => site.spots.some((s) => s.kind === 'bay' && Math.hypot(s.x - h.x, s.z - h.z) < 5));
check('none lies in front of a parking pocket', !crowded.length, crowded.map((h) => `${h.x | 0},${h.z | 0}`).join(' '));
const { lanes } = site.net.build();
check('traffic knows every bump in both directions', lanes.reduce((n, l) => n + site.humpsOn(l).length, 0) === 2 * HUMPS.length, lanes.reduce((n, l) => n + site.humpsOn(l).length, 0));
road.humps = false;
check('contests have none', groundAt(HUMPS[0].x, HUMPS[0].z).lift === 0);
road.humps = true;
check('they are as high as they look', Math.abs(groundAt(HUMPS[0].x, HUMPS[0].z).lift - HUMP.height) < 0.001);

/** Drives the car over a bump at `kmh`; the bump lies across z = 0. */
function over(spec, kmh, ground) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 90, z: 90, w: 1, d: 1, h: 0.01 }]);
  world.ground = ground;
  const v = kmh / 3.6;
  const car = new VehiclePhysics(world, spec, { x: 0, z: -v * 2.5 - 3, yaw: 0 });
  const tilt = () => {
    const q = car.body.rotation();
    return { pitch: (Math.asin(2 * (q.w * q.x - q.y * q.z)) * 180) / Math.PI, roll: (Math.asin(2 * (q.x * q.y + q.w * q.z)) * 180) / Math.PI };
  };
  const out = { up: -9, down: 9, pitch: 0, wheel: 0, air: 0, late: 0, roll: 0 };
  for (let t = 0; t < 9; t += STEP) {
    const now = Math.abs(car.speed);
    if (t > 0.6 && t < 0.62) car.body.setLinvel({ x: 0, y: 0, z: v }, true);
    car.step(STEP, { throttle: t > 0.6 && now < v ? 0.3 : 0, brake: 0, steer: 0, handbrake: false, autoReverse: false });
    world.world.step();
    car.afterStep();
    if (t < 1.5) out.rest = car.curr.p.y;
    else {
      const { pitch, roll } = tilt();
      const y = car.curr.p.y - out.rest;
      out.up = Math.max(out.up, y);
      out.down = Math.min(out.down, y);
      out.pitch = Math.max(out.pitch, Math.abs(pitch));
      out.roll = Math.max(out.roll, Math.abs(roll));
      if (car.curr.p.z > v * 3) out.late = Math.max(out.late, Math.abs(y));
      const ys = car.curr.wheels.map((w) => w.y);
      out.wheel = Math.max(out.wheel, Math.max(...ys) - Math.min(...ys));
    }
  }
  out.x = car.curr.p.x;
  out.far = car.curr.p.z;
  world.world.free();
  return out;
}
const bump = (x, z) => ({ lift: Math.abs(z) < 0.67 ? HUMP.height * Math.cos((Math.PI * z) / 1.34) ** 2 : 0, wave: 0 });
const cm = (v) => (v * 100).toFixed(1);
for (const spec of CARS) {
  const [slow, fast] = [over(spec, 15, bump), over(spec, 60, bump)];
  check(`${spec.id}: slowly over a bump, it nods and rises`, slow.pitch > 0.6 && slow.pitch < 4 && slow.up > 0.012 && slow.up < 0.07, `${slow.pitch.toFixed(1)} deg, ${cm(slow.up)} cm`);
  check(`${spec.id}: the wheels work in their arches`, slow.wheel > 0.02 && slow.wheel < 0.12, `${cm(slow.wheel)} cm`);
  check(`${spec.id}: sways afterwards and calms down`, slow.down < -0.002 && slow.late < 0.012, `${cm(slow.down)} cm, later ${cm(slow.late)} cm`);
  check(`${spec.id}: at 60 km/h it stays on course`, Math.abs(fast.x) < 0.3 && fast.roll < 4 && fast.pitch < 7 && fast.far > 60 && fast.up < 0.2, `${fast.pitch.toFixed(1)} deg, up ${cm(fast.up)} cm`);
}
const asphalt = over(CARS[0], 50, (x, z) => ({ ...groundAt(x - 213, z - 170), lift: 0 }));
const LAWN = { x: -1000, z: 1200 };
check('the lawn of this test is one', [-60, 0, 60].every((z) => site.onGrass(LAWN.x, LAWN.z + z)));
const lawn = over(CARS[0], 30, (x, z) => ({ ...groundAt(x + LAWN.x, z + LAWN.z), lift: 0 }));
check('asphalt is felt, but only just', asphalt.up - asphalt.down > 0.001 && asphalt.up - asphalt.down < 0.02 && asphalt.pitch < 0.8, `${cm(asphalt.up - asphalt.down)} cm`);
check('a lawn shakes the car', lawn.up - lawn.down > 0.008 && lawn.pitch + lawn.roll > 0.5 && lawn.roll < 5, `${cm(lawn.up - lawn.down)} cm, ${lawn.pitch.toFixed(1)} and ${lawn.roll.toFixed(1)} deg`);
// nothing trembles on a street: jolts in m/s², street by street, as fast as people drive there
for (const spec of CARS) {
  for (const kmh of [30, 60, 100]) {
    const world = new PhysicsWorld(RAPIER);
    world.ground = (x, z) => ({ ...groundAt(x, z), lift: 0 });
    const car = new VehiclePhysics(world, spec, { x: -213, z: -170, yaw: 0 });
    let [sum, n, vy] = [0, 0, 0];
    for (let i = 0; i < 480; i++) {
      if (i === 60) car.body.setLinvel({ x: 0, y: 0, z: kmh / 3.6 }, true);
      car.step(STEP, { throttle: i > 60 && car.speed < kmh / 3.6 ? 0.3 : 0, brake: 0, steer: 0, handbrake: false, autoReverse: false });
      world.world.step();
      car.afterStep();
      const now = car.body.linvel().y;
      if (i > 180) [sum, n] = [sum + ((now - vy) / STEP) ** 2, n + 1];
      vy = now;
    }
    const shake = Math.sqrt(sum / n);
    if (kmh === 100 || shake > 0.35) check(`${spec.id}: does not tremble at ${kmh} km/h`, shake < 0.35, shake.toFixed(2) + ' m/s²');
    world.world.free();
  }
}
{ // pictures at an even pace, the code runs up to 5 ms late: the world must move evenly and lose no time
  const clock = new FrameClock();
  let [t, total, worst] = [0, 0, 0];
  clock.tick(0);
  for (let i = 1; i <= 900; i++) {
    t = (i * 1000) / 60 + (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * 5;
    const dt = clock.tick(t);
    total += dt;
    if (i > 60) worst = Math.max(worst, Math.abs(dt - 1 / 60));
  }
  check('uneven pictures move the world evenly', worst < 0.0015 && Math.abs(total - t / 1000) < 0.02, `${(worst * 1000).toFixed(2)} ms, ${((total - t / 1000) * 1000).toFixed(1)} ms off`);
  const hitch = clock.tick(t + 80);
  check('a hitch is caught up at once', hitch > 0.07 && hitch <= 0.1, hitch.toFixed(3));
  let slow = 0;
  for (let i = 1; i <= 60; i++) slow += clock.tick(t + 80 + i * 33.3);
  check('another pace is taken on', Math.abs(slow - 1.998) < 0.05, slow.toFixed(3));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
