// The springs on real ground: speed bumps, the waves of the asphalt, a lawn. Every car, real physics.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { HUMP, HUMPS, groundAt, humpClear, humpsOn, road } from '../src/city/ground.js';
import { buildNetwork } from '../src/city/network.js';
import { SPOTS } from '../src/city/plan.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
await RAPIER.init();

check('every bump lies on a street, away from the junctions', HUMPS.every(humpClear), HUMPS.filter((h) => !humpClear(h)).map((h) => `${h.x},${h.z}`).join(' '));
check('none lies in front of a parking pocket', HUMPS.every((h) => SPOTS.every((s) => Math.hypot(s.x - h.x, s.z - h.z) > 6.5)), HUMPS.filter((h) => SPOTS.some((s) => Math.hypot(s.x - h.x, s.z - h.z) <= 6.5)).map((h) => `${h.x},${h.z}`).join(' '));
const { lanes } = buildNetwork();
check('traffic knows every bump in both directions', lanes.reduce((n, l) => n + humpsOn(l).length, 0) === 2 * HUMPS.length, lanes.reduce((n, l) => n + humpsOn(l).length, 0));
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
const asphalt = over(CARS[0], 50, (x, z) => ({ ...groundAt(x, z + 300), lift: 0 }));
const lawn = over(CARS[0], 30, (x, z) => ({ lift: 0, wave: (groundAt(x, z + 300).wave * 0.036) / 0.01 })); // x = 0, z = 300 is a street: the same waves, as high as on a lawn
check('asphalt is felt, but only just', asphalt.up - asphalt.down > 0.001 && asphalt.up - asphalt.down < 0.02 && asphalt.pitch < 0.8, `${cm(asphalt.up - asphalt.down)} cm`);
check('a lawn shakes the car', lawn.up - lawn.down > 0.008 && lawn.pitch + lawn.roll > 0.5 && lawn.roll < 5, `${cm(lawn.up - lawn.down)} cm, ${lawn.pitch.toFixed(1)} and ${lawn.roll.toFixed(1)} deg`);
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
