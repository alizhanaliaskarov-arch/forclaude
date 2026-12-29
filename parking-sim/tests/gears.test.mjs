// The gearbox by hand: every car, with the real physics.
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { CARS } from '../src/vehicle/specs.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
await RAPIER.init();
function setup(spec, manual = true) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 90, z: 90, w: 1, d: 1, h: 0.01 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  car.manual = manual;
  const run = (seconds, input = {}, each) => {
    let t = 0;
    for (; t < seconds; t += STEP) {
      if (each && each(t) === false) break;
      car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false, ...input });
      world.world.step();
      car.afterStep();
    }
    return t;
  };
  run(0.5);
  return { car, run, box: car.drivetrain };
}
/** A driver who follows the arrow in the instruments. */
const follow = (car, throttle) => {
  const a = car.drivetrain.advice(car.speed, throttle);
  if (a) car.shift(a);
};

for (const spec of CARS) {
  const say = (t) => `${spec.id}: ${t}`;
  {
    const { car, run } = setup(spec, false);
    run(4, { throttle: 1, reverse: true });
    const back = car.speed;
    run(4, { throttle: 1, reverse: false });
    check(say('the lever on D while rolling back: gas stops the car and drives on'), back < -4 && car.speed > 3, `${back.toFixed(1)} to ${car.speed.toFixed(1)} m/s`);
  }
  {
    const { car, run, box } = setup(spec);
    const t = run(30, { throttle: 1 }, () => { follow(car, 1); return car.speed < 27.78; });
    check(say('whoever follows the arrow is as quick as the automatic'), Math.abs(t - spec.zeroToHundred) < 0.8, `${t.toFixed(1)} s, automatic ${spec.zeroToHundred}`);
    run(1.5, { throttle: 0.2 }, () => follow(car, 0.2));
    if (spec.gearbox.ratios.length > 2) check(say('no gear too low for the speed'), (() => { let r; for (let i = 0; i < 6 && !r; i++) r = car.shift(-1); return r === 'fast' && box.gear > 1; })(), `stays in ${box.gear}`);
    let top = 0;
    const g = box.gear;
    run(6, { throttle: 1 }, () => { top = Math.max(top, car.speed); });
    check(say('it never shifts by itself, the limiter holds the revs'), box.gear === g && box.wheelRpm(top) < spec.engine.redline * 1.03, `${(top * 3.6).toFixed(0)} km/h in ${g}`);
    // reverse only at rest
    while (box.gear > 0) box.gear--;
    check(say('no reverse on the move'), car.shift(-1) === 'reverse' && box.gear === 0);
    check(say('out of neutral on the move a fitting gear goes in'), car.shift(1) === null && (box.gear > 1 || spec.gearbox.ratios.length < 3) && box.wheelRpm(car.speed) < spec.engine.redline, box.gear);
  }
  {
    const { car, run, box } = setup(spec);
    car.shift(-1);
    run(2, { throttle: 1 });
    check(say('in neutral only the engine turns'), car.gearLabel === 'N' && Math.abs(car.speed) < 0.05 && box.rpm > spec.engine.redline * 0.9, box.rpm.toFixed(0));
    car.shift(-1);
    run(2, { throttle: 0.6 });
    check(say('in reverse it drives back'), car.gearLabel === 'R' && car.reverse && car.speed < -2, car.speed.toFixed(1));
    check(say('and does not take a forward gear while it rolls back'), car.shift(1) === null && car.shift(1) === 'reverse');
  }
  if (spec.gearbox.ratios.length > 2) { // an electric car has too few gears to compare
    const pull = (gear) => { const { car, run, box } = setup(spec); box.gear = gear; run(1.2, { throttle: 1 }); return car.speed; };
    const [a, b, c] = [1, 2, 4].map(pull);
    check(say('the higher the gear, the slower the start'), a > b * 1.15 && b > c * 1.3 && c > 0.2, [a, b, c].map((v) => (v * 3.6).toFixed(0)).join(', ') + ' km/h after 1.2 s');
    const coast = (gear) => { const { car, run, box } = setup(spec); box.gear = gear; car.body.setLinvel({ x: 0, y: 0, z: 12 }, true); run(2); return 12 - car.speed; };
    const [low, high, none] = [2, Math.min(5, spec.gearbox.ratios.length), 0].map(coast);
    check(say('a low gear holds the car back'), low > high * 1.3 && high > none, [low, high, none].map((v) => v.toFixed(1)).join(', '));
  }
}
{
  const { car, run, box } = setup(CARS[0]);
  run(1, { brake: 1, autoReverse: true });
  check('the brake is only a brake', !car.reverse && Math.abs(car.speed) < 0.05);
  box.gear = 0;
  car.manual = false;
  run(6, { throttle: 1, autoReverse: true });
  check('switched back to automatic it shifts by itself', box.gear > 1 && car.gearLabel === `D${box.gear}`, car.gearLabel);
  car.place(0, 0.02, 0, 0);
  car.manual = true;
  box.gear = 3;
  car.place(0, 0.02, 0, 0);
  check('put back on its place it is in first, still by hand', car.manual && box.gear === 1);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
