// How the cars behave at and beyond the limit of their tyres: calm driving, a hard bend, hard braking, pulling
// away, a slide that is held with the gas and the wheel, and the way out of it. Real physics, every car.
// Run: node tests/handling.test.mjs [car ...]
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { WET_GRIP } from '../src/world/atmosphere.js';
import { COMPOUNDS } from '../src/vehicle/compounds.js';
import { CARS, power as horses } from '../src/vehicle/specs.js';
import { gripCurve } from '../src/vehicle/Tyres.js';
import { DRIFTS, MODES, modeById, modeOf, wheelFor } from '../src/vehicle/modes.js';
import { tune } from '../src/vehicle/tuning.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';

await RAPIER.init();
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' ? '' : ': ' + info}`);
};
const deg = 180 / Math.PI;
const LATE = 9; // steps between what somebody sees and what the hands do: 0.15 s
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function drive(spec, { wet = false, mode = 'normal', tail = 0 } = {}) {
  const world = new PhysicsWorld(RAPIER, [{ type: 'box', x: 0, z: 0, w: 4000, d: 8000, h: 1, y: -1 }]);
  const car = new VehiclePhysics(world, spec, { x: 0, z: 0, yaw: 0 });
  car.grip = wet ? WET_GRIP : 1;
  car.mode = typeof mode === 'string' ? modeById(mode) : mode;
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
/**
 * Somebody who throws the tail out with the handbrake, holds it there and drives out of it. The hands and the foot are
 * the only help: they see the car a sixth of a second late and turn the wheel no faster than a hand does.
 */
function drift(spec, { mode = 'drift', target = 25, tail = 0 } = {}) {
  const { car, run, angle, lean, to, done } = drive(spec, { mode, tail });
  to(14);
  let kick = 0;
  run(0.5, { steer: 0.7, handbrake: true }, () => void (kick = Math.max(kick, Math.abs(angle()))));
  const seen = [];
  let hand = 0.7;
  let [slid, low, high, tilt, counter] = [0, 99, 0, 0, 0];
  const max = Math.max(spec.steer.max, car.mode.steer.lock[0]) + car.mode.steer.lock[1];
  const hold = (goal, gas) => () => {
    seen.push([car.drift, car.body.angvel().y, car.speed]);
    const at = (n) => seen[Math.max(0, seen.length - 1 - n)];
    const [a, b] = [at(LATE), at(LATE + 4)]; // what was seen, and where it was going
    const [slide, yaw] = [0, 1].map((i) => a[i] + ((a[i] - b[i]) / 4) * LATE * 0.8);
    const v = Math.max(5, a[2]);
    // the wheels point where the nose goes; in a slide to the left the tail goes right: slide < 0
    const off = slide + goal / deg;
    // out of it: the wheels point where the car goes
    const want = !goal ? clamp(slide, -0.6, 0.6) * 0.95 : slide + (yaw * spec.wheelbase) / v + off * 0.6 - (yaw - 6 / v) * 0.25;
    hand += clamp(want / max - hand, -6 * STEP, 6 * STEP);
    hand = clamp(hand, -1, 1);
    return { steer: hand, throttle: clamp(gas + (goal ? off * 1.2 : 0), 0, 1) };
  };
  run(7, hold(target, 0.55), (t) => {
    const a = Math.abs(angle());
    if (a > 8) slid += STEP;
    if (t > 2.5) [low, high] = [Math.min(low, a), Math.max(high, a)];
    tilt = Math.max(tilt, lean());
    counter = Math.max(counter, (-car.steer * spec.steer.max) / max);
  });
  const fast = car.speed * 3.6;
  let calm = 0;
  const out = run(6, hold(0, 0), () => {
    calm = Math.abs(angle()) < 4 && Math.abs(car.body.angvel().y) < 0.15 ? calm + STEP : 0;
    return calm < 0.3;
  });
  done();
  return { kick, slid, low, high, tilt, counter, out, fast };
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
    const power = (gas, mode) => {
      const { car, run, angle, to, done } = drive(spec, { mode });
      to(12);
      run(1, { steer: 0.7, throttle: 0.35 });
      let most = 0;
      run(1.6, { steer: 0.7, throttle: gas }, () => void (most = Math.max(most, Math.abs(angle()))));
      const { speed } = car;
      done();
      return { most, speed };
    };
    const [calm, full] = [power(0.25), power(1, 'race')];
    say('a little gas in a bend: it holds', calm.most < 9, `${calm.most.toFixed(0)} deg`);
    if (spec.drive === 'rear') say('RACE: full gas in a bend: the tail comes round', full.most > 20, `${full.most.toFixed(0)} deg`);
    else say('RACE: full gas in a bend: it pulls itself out', full.most < 45, `${full.most.toFixed(0)} deg`);
  }
  { // the wheels obey the hands and nothing else
    let worst = 0;
    let most = 0;
    for (const { id } of MODES) {
      const { car, run, angle, to, done } = drive(spec, { mode: id });
      to(16);
      run(0.8, { steer: 1, handbrake: true });
      run(0.5, { steer: 0, throttle: 1 }); // the hands bring the wheel to the middle…
      run(3, { steer: 0, throttle: 0.5 }, () => {
        worst = Math.max(worst, ...car.angles.map(Math.abs)); // …and there it stays, wherever the car goes
        most = Math.max(most, Math.abs(angle()));
      });
      done();
    }
    say('in no mode do the wheels turn by themselves in a slide', worst === 0 && most > 8, `${worst} deg in slides of up to ${most.toFixed(0)} deg`);
    const { car, run, to, done } = drive(spec, { mode: 'drift' });
    to(12);
    run(1, { steer: 0.5, throttle: 0.6 });
    const [a, b] = [Infinity, -Infinity];
    let span = [a, b];
    run(3, { steer: 0.5, throttle: 0.8 }, () => void (span = [Math.min(span[0], car.steer), Math.max(span[1], car.steer)]));
    done();
    const half = Math.max(1, car.mode.steer.lock[0] / spec.steer.max) / 2;
    say('DRIFT: the wheels stand exactly where the wheel is held', Math.abs(span[0] - half) < 1e-6 && Math.abs(span[1] - half) < 1e-6, span.map((x) => x.toFixed(3)).join('..'));
  }
  { // NORMAL: full gas in a bend
    const { run, angle, to, done } = drive(spec);
    to(12);
    let most = 0;
    run(4, { steer: 0.7, throttle: 1 }, () => void (most = Math.max(most, Math.abs(angle()))));
    done();
    say('NORMAL: the gas starts no slide', most < 14, `${most.toFixed(0)} deg`);
  }
  { // DRIFT: thrown out, held by hand, and out of it
    const r = drift(spec);
    const info = `thrown to ${r.kick.toFixed(0)}, held ${r.low.toFixed(0)}..${r.high.toFixed(0)} deg for ${r.slid.toFixed(1)} s, ${(r.counter * 100).toFixed(0)}% of the lock the other way, at ${r.fast.toFixed(0)} km/h, straight after ${r.out.toFixed(1)} s`;
    // a van with 100 hp per ton does not keep the wheels spinning: its tail comes out with the handbrake only
    // neither does a front-wheel drive: its gas pulls the car straight again
    const powered = spec.drive !== 'front' && horses(spec) / spec.mass >= 0.11;
    if (!powered) say('DRIFT: with little power the handbrake or the gas still brings the tail out', r.kick > 5 || (r.slid > 6 && r.low > 6), info);
    else say('DRIFT: hands and gas hold the slide', r.slid > 6 && r.low > 6 && r.high < 45, info);
    say('DRIFT: and take the car out of it', r.out < 4 && r.tilt < 10, info);
    // the three ways it can be set in the garage
    const ways = DRIFTS.map((d) => drift(spec, { mode: modeOf({ mode: 'drift', ...d.set }), tail: d.set.tail, target: 38 }));
    const told = ways.map((w, i) => `${DRIFTS[i].id} ${w.low.toFixed(0)}..${w.high.toFixed(0)} deg at ${w.fast.toFixed(0)} km/h, out in ${w.out.toFixed(1)} s`).join(', ');
    if (powered) say('DRIFT: each preset holds a slide and lets go of it, the last one slides deepest', ways.every((w) => w.slid > 6 && w.low > 10 && w.high < 50 && w.out < 4) && ways[2].low + ways[2].high > ways[0].low + ways[0].high, told);
    // who never turns the wheel back is turned round
    const { run, angle, to, done } = drive(spec, { mode: 'drift' });
    to(14);
    let most = 0;
    run(0.6, { steer: 0.8, handbrake: true });
    run(5, { steer: 0.8, throttle: 1 }, () => void (most = Math.max(most, Math.abs(angle()))));
    done();
    say('DRIFT: nobody catches the car but the driver', most > (spec.drive === 'rear' ? 80 : 25), `${most.toFixed(0)} deg`);
  }
  { // what the modes do to the car, in numbers
    const m = Object.fromEntries(MODES.map(({ id }) => {
      const b = drive(spec, { mode: id });
      b.to(12);
      let [half, slide, tilt] = [0, 0, 0];
      const from = b.car.speed;
      b.run(1.5, { throttle: 0.5 });
      half = (b.car.speed - from) * 3.6;
      b.done();
      const s = drive(spec, { mode: id });
      s.to(18);
      let [react, was] = [0, 0];
      react = s.run(1, { steer: 1 }, () => s.car.body.angvel().y < 0.35);
      s.run(1.2, { steer: 1 }, () => void (tilt = Math.max(tilt, s.lean())));
      was = s.car.suspension.corners[0].k;
      s.done();
      const g = drive(spec, { mode: id });
      g.to(12);
      g.run(1, { steer: 0.7, throttle: 0.35 });
      g.run(1.6, { steer: 0.7, throttle: 1 }, () => void (slide = Math.max(slide, Math.abs(g.angle()))));
      g.done();
      return [id, { half, react, tilt, slide, k: was }];
    }));
    const row = (f) => MODES.map(({ id }) => f(m[id])).join(' / ');
    say('half the pedal gives more in SPORT and most in RACE', m.sport.half > m.normal.half && m.race.half > m.sport.half * 0.98 && m.race.half > m.normal.half, row((x) => `${x.half.toFixed(0)}`) + ' km/h more after 1.5 s');
    say('the car answers the wheel sooner in SPORT and soonest in RACE', m.sport.react <= m.normal.react && m.race.react <= m.sport.react, row((x) => x.react.toFixed(2)) + ' s');
    say('it leans least in RACE', m.race.tilt < m.normal.tilt, row((x) => x.tilt.toFixed(1)) + ' deg');
    say('and slides most in DRIFT', m.drift.slide >= Math.max(m.normal.slide, m.sport.slide), row((x) => x.slide.toFixed(0)) + ' deg');
  }
  { // another mode while driving
    const { car, run, to, done } = drive(spec);
    to(20);
    const y = car.body.translation().y;
    let jump = 0;
    for (const { id } of [...MODES, MODES[0]]) {
      car.mode = modeById(id);
      run(0.5, { throttle: 0.2 }, () => void (jump = Math.max(jump, Math.abs(car.body.translation().y - y))));
    }
    say('the mode can be changed on the move without a jolt', jump < 0.02 && Math.abs(car.pose().x) < 0.3, `${(jump * 1000).toFixed(0)} mm`);
    done();
  }
  { // how easily the tail lets go
    const [tight, loose] = [-3, 3].map((tail) => {
      const { run, angle, to, done } = drive(spec, { mode: 'drift', tail });
      to(12);
      let sum = 0;
      run(1.2, { steer: 0.7, throttle: 0.6 }, () => void (sum += Math.abs(angle())));
      done();
      return sum * STEP;
    });
    say('a loose tail slides more than a tight one', loose >= tight - 0.4, `${tight.toFixed(1)}, ${loose.toFixed(1)}`);
  }
  { // tyres
    const g = Object.fromEntries(COMPOUNDS.map(({ id }) => [id, [corner(tune(spec, {}, { tyres: id })), corner(tune(spec, {}, { tyres: id }), { wet: true })]]));
    const info = Object.entries(g).map(([k, v]) => `${k} ${v.map((x) => x.toFixed(2)).join('/')}`).join(', ');
    say('sport tyres hold best when it is dry, rain tyres when it is wet', g.sport[0] > g.road[0] && g.road[0] > g.drift[0] && g.rain[1] > g.road[1], info);
  }
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
