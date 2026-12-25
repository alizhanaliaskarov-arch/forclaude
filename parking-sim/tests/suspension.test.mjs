// The springs, dampers and bars: every wheel for itself, no jumps, no trembling, whatever the settings.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { damper, manners, springsOf } from '../src/vehicle/Suspension.js';
import { CARS, carById } from '../src/vehicle/specs.js';
import { rangeOf, tune } from '../src/vehicle/tuning.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false };
const deg = 180 / Math.PI;

function drive(spec, solids = [], ground = null) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 4000, d: 8000, h: 1, y: -1 }, ...solids]);
  world.ground = ground;
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  const run = (seconds, input = {}, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      car.step(STEP, { ...idle, ...input });
      world.world.step();
      car.afterStep();
      if (each?.(i * STEP) === false) return i * STEP;
    }
    return seconds;
  };
  const tilt = () => {
    const q = car.body.rotation();
    return { pitch: Math.asin(2 * (q.w * q.x - q.y * q.z)) * deg, roll: Math.asin(2 * (q.x * q.y + q.w * q.z)) * deg };
  };
  run(1.5);
  return { car, run, tilt, y: () => car.body.translation().y, wheel: (i) => car.curr.wheels[i].y, done: () => world.world.free() };
}

check('a damper opens when it is hit fast', damper(1000, 1) < 800 && damper(1000, 0.1) === 100 && damper(1000, -1) === -damper(1000, 1));
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const spec of only.length ? only.map(carById) : CARS) {
  const say = (name, ok, info) => check(`${spec.id}: ${name}`, ok, info);
  const c = springsOf(spec);
  say('the springs carry the car', Math.abs(c.reduce((a, x) => a + x.load, 0) - spec.mass * 9.81) < 1);
  say('they give way more slowly than they come back', c.every((x) => x.rebound > x.bump));

  { // one wheel on a plank: the others stay where they are
    const { car, run, wheel, tilt, done } = drive(spec, [{ type: 'box', x: spec.trackHalf, z: spec.axles + spec.wheelbase / 2, w: 0.5, d: 0.8, h: 0.06, y: 0 }]);
    const w = [0, 1, 2, 3].map(wheel);
    say('a wheel on a plank moves by itself', w[0] - w[1] > 0.012 && w[2] < w[3] && car.suspension.state.every((s) => s.load > 0), w.map((v) => ((v - spec.wheelRadius) * 100).toFixed(1)).join(' ') + ' cm');
    run(1);
    say('the body leans over it only a little', Math.abs(tilt().roll) < 3 && Math.abs(tilt().pitch) < 2.5);
    done();
  }
  { // dropped from 25 cm: it swings once or twice and stands still
    const { car, run, y, done } = drive(spec);
    const rest = y();
    car.place(0, rest + 0.25, 0, 0);
    let [low, turns, dir, last, still] = [9, 0, 0, y(), 0];
    run(4, {}, (t) => {
      const now = y();
      low = Math.min(low, now);
      const d = Math.abs(now - last) < 0.0004 ? dir : Math.sign(now - last);
      if (d !== dir && Math.abs(now - rest) > 0.004) turns++;
      dir = d;
      last = now;
      if (Math.abs(now - rest) > 0.004) still = t;
    });
    say('lands softly and calms down', rest - low > 0.03 && rest - low < 0.14 && turns <= 4 && still < 1.7, `${((rest - low) * 100).toFixed(1)} cm down, still after ${still.toFixed(2)} s, ${turns} turns`);
    let shake = 0;
    const p = y();
    run(5, {}, () => void (shake = Math.max(shake, Math.abs(y() - p), Math.abs(car.body.angvel().x), Math.abs(car.body.angvel().z))));
    say('a parked car does not tremble', shake < 0.0015, shake.toExponential(1));
    done();
  }
  { // squat, dive and lean; smoothly
    const { car, run, tilt, wheel, done } = drive(spec);
    const level = tilt().pitch;
    let [squat, dive, jerk, was] = [0, 0, 0, tilt()];
    const watch = () => {
      const now = tilt();
      jerk = Math.max(jerk, Math.abs(now.pitch - was.pitch), Math.abs(now.roll - was.roll));
      was = now;
    };
    run(3, { throttle: 1 }, () => { watch(); squat = Math.min(squat, tilt().pitch - level); });
    const free = wheel(2) - spec.wheelRadius;
    run(1.4, { brake: 1 }, () => { watch(); dive = Math.max(dive, tilt().pitch - level); });
    say('the tail squats under power', squat < -0.25 && squat > -3 && free > -0.02, squat.toFixed(2) + ' deg');
    say('the nose dives under the brakes', dive > 0.6 && dive < 3.8, dive.toFixed(2) + ' deg');
    run(20, { throttle: 0.5 }, () => car.speed < 14);
    was = tilt();
    let [left, right] = [0, 0];
    run(2.2, { steer: 0.6, throttle: 0.3 }, () => { watch(); left = Math.max(left, Math.abs(tilt().roll)); });
    const outer = wheel(1) - wheel(0);
    run(2.4, { steer: -0.6, throttle: 0.3 }, () => { watch(); right = Math.max(right, Math.abs(tilt().roll)); });
    say('it leans outwards in both bends alike', left > 0.8 && left < 7.5 && Math.abs(left - right) < 1 && outer > 0.01, `${left.toFixed(1)} and ${right.toFixed(1)} deg`);
    say('and never jumps from one pose to another', jerk < 0.9, jerk.toFixed(2) + ' deg in a step');
    done();
  }
  { // what the garage says about it
    const { car, run, tilt, done } = drive(spec);
    run(30, { throttle: 0.6 }, () => car.speed < 16);
    let [k, n] = [0, 0];
    run(2.6, { steer: 0.55, throttle: 0.35 }, (t) => { if (t > 1.6) { k += Math.abs(tilt().roll) / (Math.abs(car.lateral) / 9.81); n++; } });
    const { roll } = manners(spec);
    say('the garage tells the right lean', Math.abs(k / n - roll) < 0.25 * roll + 0.3, `${(k / n).toFixed(1)} on the road, ${roll.toFixed(1)} in the garage`);
    done();
  }
  if (process.argv.includes('--quick')) continue;
  // every corner of the settings, a rough road, kerbs and full speed
  const [low, high] = rangeOf(spec.id, 'height');
  for (const height of [low, high]) for (const springs of [-3, 3]) for (const dampers of [-3, 3]) {
    const own = tune(spec, { chassis: springs > 0 ? 3 : 0 }, { height, springs, dampers });
    const waves = (x, z) => ({ lift: z > 250 && z < 252 ? 0.05 * Math.sin((Math.PI * (z - 250)) / 2) : 0, wave: 0.02 * Math.sin(z * 1.7) * Math.cos(x + z * 0.4) });
    const { car, run, tilt, y, done } = drive(own, [{ type: 'box', x: 0, z: 90, w: 40, d: 30, h: 0.1, y: 0 }], waves);
    const rest = y();
    let [far, up] = [0, 0];
    // a light hand on the wheel, as any driver has: hard springs on a slanting washboard do wander
    const hold = { throttle: 0.6, steer: 0 };
    let last = 0;
    run(16, hold, () => {
      const aside = car.curr.p.x;
      hold.steer = Math.max(-0.12, Math.min(0.12, -(aside * 0.02 + (aside - last) * 60 * 0.03)));
      last = aside;
      const t = tilt();
      far = Math.max(far, Math.abs(t.pitch), Math.abs(t.roll));
      up = Math.max(up, Math.abs(y() - rest - (car.curr.p.z > 74 && car.curr.p.z < 107 ? 0.05 : 0)));
    });
    const x = Math.abs(car.curr.p.x);
    run(9, { brake: 0.7 }, () => car.speed > 0.1);
    run(2, { brake: 0.3 });
    const stood = y();
    run(0.5, { brake: 0.3 });
    const s = Math.max(Math.abs(y() - stood) * 10, Math.abs(car.body.angvel().z));
    say(`height ${height}, springs ${springs}, dampers ${dampers}: stays in hand`, Number.isFinite(far) && far < 9 && up < 0.45 && x < 1 && s < 0.02, `${s.toExponential(1)} at rest, ${far.toFixed(1)} deg, ${(up * 100).toFixed(0)} cm, ${x.toFixed(2)} m aside`);
    done();
  }
  const [soft, hard] = [-3, 3].map((springs) => manners(tune(spec, {}, { springs })).roll);
  say('hard springs lean less', soft > hard * 1.7, `${soft.toFixed(1)} and ${hard.toFixed(1)} deg`);
}
{
  const [a, b, e] = ['bmw', 'mercedes', 'landcruiser'].map((id) => manners(carById(id)).roll);
  check('a sports car, a saloon and an off-roader lean differently', a < b && b < e, `${a.toFixed(1)}, ${b.toFixed(1)}, ${e.toFixed(1)} deg`);
  const { car, run, done } = drive(CARS[0]);
  const t0 = performance.now();
  run(20, { throttle: 0.4 });
  const ms = (performance.now() - t0) / 1200;
  check('a step costs little', ms < 0.5, ms.toFixed(3) + ' ms');
  void car;
  done();
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
