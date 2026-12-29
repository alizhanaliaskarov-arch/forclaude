// How the cars behave at and beyond the limit of their tyres: calm driving, a hard bend, hard braking, pulling
// away, a slide that is held with the gas and the wheel, and the way out of it. Real physics, every car.
// Run: node tests/handling.test.mjs [car ...]
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { WET_GRIP } from '../src/world/atmosphere.js';
import { COMPOUNDS } from '../src/vehicle/compounds.js';
import { CARS } from '../src/vehicle/specs.js';
import { gripCurve } from '../src/vehicle/Tyres.js';
import { slideById } from '../src/vehicle/slides.js';
import { tune } from '../src/vehicle/tuning.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const deg = 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function drive(spec, { wet = false, help = 'normal', tail = 0 } = {}) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 4000, d: 8000, h: 1, y: -1 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  car.grip = wet ? WET_GRIP : 1;
  car.help = slideById(help);
  car.tyres.tail(tail);
  /** Degrees between where the nose points and where the car goes, + = it goes to the left of its nose. */
  const angle = () => {
    const v = car.body.linvel();
    const { yaw } = car.pose();
    const [f, l] = [v.x * Math.sin(yaw) + v.z * Math.cos(yaw), v.x * Math.cos(yaw) - v.z * Math.sin(yaw)];
    return Math.hypot(f, l) > 2 ? Math.atan2(l, f) * deg : 0;
  };
  const lean = () => {
    const q = car.body.rotation();
    return Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z))) * deg;
  };
  const run = (seconds, input = {}, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      car.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false, autoReverse: false, reverse: false, ...(typeof input === 'function' ? input() : input) });
      world.world.step();
      car.afterStep();
      if (each?.(i * STEP) === false) return i * STEP;
    }
    return seconds;
  };
  run(1.2);
  return { car, run, angle, lean, to: (v) => run(30, { throttle: 0.6 }, () => car.speed < v), done: () => world.world.free() };
}
/** Sideways grip in g on a circle that is driven as fast as it goes. */
function corner(spec, o) {
  const { car, run, to, done } = drive(spec, o);
  to(15);
  let best = 0;
  let mean = 0;
  run(2.5, { steer: 1, throttle: 0.3 }, (t) => {
    if (t > 0.8) mean += (Math.abs(car.body.angvel().y * car.speed) / 9.81 - mean) * 0.08;
    best = Math.max(best, mean);
  });
  done();
  return best;
}
/** Throws the tail out with the handbrake and holds it there with gas and wheel. @returns how long it slid, s, and the angles */
function drift(spec, target = 28) {
  const { car, run, angle, lean, to, done } = drive(spec);
  to(14);
  let kick = 0;
  run(0.7, { steer: 0.8, handbrake: true }, () => void (kick = Math.max(kick, Math.abs(angle()))));
  let [slid, low, high, tilt] = [0, 99, 0, 0];
  run(6, () => {
    const more = target - Math.abs(angle());
    return { throttle: clamp(0.55 + more * 0.03, 0, 1), steer: clamp(0.15 + more * 0.02, -1, 1) };
  }, (t) => {
    const a = Math.abs(angle());
    if (a > 10) slid += STEP;
    if (t > 1.5) [low, high] = [Math.min(low, a), Math.max(high, a)];
    tilt = Math.max(tilt, lean());
  });
  const speed = car.speed;
  // out of it: off the gas, wheel straight
  let calm = 0;
  const out = run(5, {}, () => {
    calm = Math.abs(angle()) < 4 && Math.abs(car.body.angvel().y) < 0.12 ? calm + STEP : 0;
    return calm < 0.3;
  });
  done();
  return { kick, slid, low, high, tilt, speed, out };
}

const c = gripCurve(0.78);
check('a tyre holds best at its peak and less when it slides', Math.abs(c(1) - 1) < 1e-9 && c(0.5) < 1 && c(3) < 0.95 && c(9) > 0.77 && c(9) < c(3));

const only = process.argv.slice(2);
for (const spec of CARS.filter((s) => !only.length || only.includes(s.id))) {
  const say = (name, ok, info) => check(`${spec.id}: ${name}`, ok, info);
  { // calm driving
    const { car, run, angle, to, done } = drive(spec);
    to(12);
    let [slide, shake, was, t] = [0, 0, null, 0];
    run(8, () => ({ throttle: 0.25, steer: 0.35 * Math.sin((t += STEP) * 1.2) }), () => {
      slide = Math.max(slide, Math.abs(car.drift) * deg);
      const w = car.body.angvel();
      if (was) shake = Math.max(shake, Math.abs(w.x - was.x), Math.abs(w.z - was.z));
      was = { ...w };
    });
    say('calm driving: follows the wheel, no slide, no trembling', slide < 5 && shake < 0.04 && Math.abs(angle()) < 5, `${slide.toFixed(1)} deg, ${shake.toFixed(3)} rad/s`);
    done();
  }
  { // a sudden bend at 80 km/h, and straight on again
    const { car, run, angle, lean, to, done } = drive(spec);
    to(22);
    let [slide, tilt] = [0, 0];
    const watch = () => void ([slide, tilt] = [Math.max(slide, Math.abs(angle())), Math.max(tilt, lean())]);
    run(1.2, { steer: 1 }, watch);
    run(1.2, { steer: -1 }, watch);
    run(2, {}, watch);
    say('a sudden swerve: leans, stays on its wheels and comes back', tilt > 0.7 && tilt < 9 && Math.abs(angle()) < 4 && Math.abs(car.body.angvel().y) < 0.1, `${slide.toFixed(0)} deg aside, leans ${tilt.toFixed(1)} deg`);
    done();
  }
  { // brakes
    const { car, run, angle, to, done } = drive(spec);
    to(25);
    let locked = 0;
    run(8, { brake: 1 }, () => {
      if (car.speed > 4 && car.tyres.wheels.some((w) => w.turn === 0)) locked++;
      return car.speed > 0.2;
    });
    const x = Math.abs(car.pose().x);
    say('hard braking: straight, and no wheel locks', x < 0.3 && locked === 0 && Math.abs(angle()) < 2, `${x.toFixed(2)} m aside`);
    done();
    // in a bend it still steers
    const b = drive(spec);
    b.to(20);
    b.run(1.2, { brake: 1, steer: 1 });
    const turned = b.car.pose().yaw * deg;
    say('and it can be steered meanwhile', turned > 10, `${turned.toFixed(0)} deg`);
    b.done();
  }
  { // pulling away
    const { car, run, done } = drive(spec);
    let spin = 0;
    run(2, { throttle: 1 }, () => void (spin = Math.max(spin, ...car.tyres.over)));
    say('a hard start: the wheels bite', spin < 4 && car.speed > 5 && Math.abs(car.pose().x) < 0.2, `${spin.toFixed(1)} m/s of spin, ${(car.speed * 3.6).toFixed(0)} km/h after 2 s`);
    done();
  }
  { // gas in a bend
    const power = (gas) => {
      const { car, run, angle, to, done } = drive(spec);
      to(12);
      run(1, { steer: 0.7, throttle: 0.35 });
      let most = 0;
      run(1.6, { steer: 0.7, throttle: gas }, () => void (most = Math.max(most, Math.abs(angle()))));
      const { speed } = car;
      done();
      return { most, speed };
    };
    const [calm, full] = [power(0.25), power(1)];
    say('a little gas in a bend: it holds', calm.most < 9, `${calm.most.toFixed(0)} deg`);
    if (spec.drive === 'rear') say('full gas in a bend: the tail comes round', full.most > 20, `${full.most.toFixed(0)} deg`);
    else say('full gas in a bend: it pulls itself out', full.most < 25, `${full.most.toFixed(0)} deg`);
  }
  { // the slide, and out of it
    const r = drift(spec);
    const info = `thrown to ${r.kick.toFixed(0)}, held ${r.low.toFixed(0)}..${r.high.toFixed(0)} deg for ${r.slid.toFixed(1)} s, straight after ${r.out.toFixed(1)} s`;
    say('the handbrake throws the tail out', r.kick > 8, info);
    if (spec.drive === 'rear') say('gas and wheel hold the slide', r.slid > 5.5 && r.low > 10 && r.high < 45, info);
    else say('without gas at the rear alone the slide ends by itself', r.low < 12, info);
    say('it ends when one lets go, without tipping over', r.out < 3.5 && r.tilt < 9, info);
  }
  { // stability control
    const { run, angle, to, done } = drive(spec, { help: 'off' });
    to(12);
    let most = 0;
    run(4, { steer: 0.7, throttle: 1 }, () => void (most = Math.max(most, Math.abs(angle()))));
    say('with stability control the gas starts no slide', most < 12, `${most.toFixed(0)} deg`);
    done();
  }
  { // the settings of the slide, with somebody who only floors the gas and holds the wheel
    const clumsy = (o) => {
      const { car, run, angle, to, done } = drive(spec, o);
      to(14);
      let [most, sum, n] = [0, 0, 0];
      const look = (t) => {
        const a = Math.abs(angle());
        most = Math.max(most, a);
        if (t > 1.5) [sum, n] = [sum + a, n + 1];
      };
      run(0.6, { steer: 0.8, handbrake: true }, look);
      run(5, { steer: 0.6, throttle: 1 }, look);
      let calm = 0;
      const out = run(5, {}, () => {
        calm = Math.abs(angle()) < 4 && Math.abs(car.body.angvel().y) < 0.12 ? calm + STEP : 0;
        return calm < 0.3;
      });
      done();
      return { most, mean: sum / n, out };
    };
    const [tight, usual, loose] = [-3, 0, 3].map((tail) => clumsy({ help: 'easy', tail }));
    const info = [tight, usual, loose].map((r) => `${r.mean.toFixed(0)} (${r.most.toFixed(0)}) deg`).join(', ');
    say('the easy slide never turns the car round and ends at once', [tight, usual, loose].every((r) => r.most < 42 && r.out < 3.5), info);
    if (spec.drive === 'rear') say('and it is held by the gas alone', usual.mean > 18 && loose.mean > 18, info);
    say('a loose tail slides more than a tight one', loose.mean >= tight.mean, info);
    if (spec.drive === 'rear') say('without help the same driver turns round', clumsy({ help: 'real' }).most > 90);
  }
  { // tyres
    const g = Object.fromEntries(COMPOUNDS.map(({ id }) => [id, [corner(tune(spec, {}, { tyres: id })), corner(tune(spec, {}, { tyres: id }), { wet: true })]]));
    const info = Object.entries(g).map(([k, v]) => `${k} ${v.map((x) => x.toFixed(2)).join('/')}`).join(', ');
    say('sport tyres hold best when it is dry, rain tyres when it is wet', g.sport[0] > g.road[0] && g.road[0] > g.drift[0] && g.rain[1] > g.road[1], info);
  }
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
