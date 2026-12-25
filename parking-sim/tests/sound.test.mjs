// The engines, without listening to them: does each loop have the right pitch, no click where it closes,
// enough for a phone's small speaker, and is it a sound of its own?
import { ENGINES, RATE, engineLoop, pointsOf } from '../src/audio/engines.js';
import { CARS } from '../src/vehicle/specs.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(ok ? 'ok  ' : 'FAIL', name, info);
};

/** Strength of one frequency in a loop. */
function tone(x, hz) {
  let [a, b] = [0, 0];
  const w = (2 * Math.PI * hz) / RATE;
  for (let i = 0; i < x.length; i++) {
    a += x[i] * Math.cos(w * i);
    b += x[i] * Math.sin(w * i);
  }
  return Math.hypot(a, b) / x.length;
}
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** Share of the energy above a phone speaker's lower end, roughly. */
function audible(x) {
  const k = 1 - Math.exp((-2 * Math.PI * 250) / RATE);
  let low = 0;
  const y = x.map((v) => v - (low += k * (v - low)));
  return rms(y) ** 2 / rms(x) ** 2;
}

const prints = [];
for (const { id, engine } of CARS) {
  const p = ENGINES[id];
  check(`${id}: has an engine of its own`, !!p);
  const points = pointsOf(engine);
  check(`${id}: covers idle to the limiter`, points[0] === engine.idle && points.at(-1) === engine.redline && points.every((v, i) => !i || v / points[i - 1] < 2), points.join(' '));
  const print = [];
  let [seam, quiet, finite, pitch, small] = [0, 9, true, true, 1];
  for (const rpm of [points[0], points[2], points[4]]) {
    for (const load of [0, 1]) {
      const x = engineLoop(p, rpm, load);
      finite &&= x.every((v) => Math.abs(v) <= 1.05);
      let step = 0;
      for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
      seam = Math.max(seam, Math.abs(x[0] - x.at(-1)) / step);
      quiet = Math.min(quiet, rms(x));
      small = Math.min(small, audible(x));
      // what repeats every cycle and every firing is there; what lies between the orders is not
      const turn = rpm / 120;
      const orders = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((k) => tone(x, turn * k));
      pitch &&= tone(x, turn * p.at.length) + tone(x, turn * p.at.length * 2) > 3 * tone(x, turn * (p.at.length + 0.5));
      const all = Math.hypot(...orders);
      print.push(...orders.map((v) => v / all));
    }
  }
  check(`${id}: loops close without a click`, finite && seam <= 1.01, seam.toFixed(2));
  check(`${id}: fires as often as its cylinders say`, pitch);
  check(`${id}: loud enough, also on a phone`, quiet > 0.15 && small > 0.06, `${quiet.toFixed(2)} ${(small * 100).toFixed(0)} %`);
  prints.push([id, print]);
}
let [least, pair] = [9, ''];
prints.forEach(([a, x], i) => prints.slice(i + 1).forEach(([b, y]) => {
  const d = Math.hypot(...x.map((v, k) => v - y[k]));
  if (d < least) [least, pair] = [d, `${a} ${b}`];
}));
check('no two cars sound the same', least > 0.12, `${pair} ${least.toFixed(2)}`);

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
