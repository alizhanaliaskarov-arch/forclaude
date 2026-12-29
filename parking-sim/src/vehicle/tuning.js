// What the workshop can do to a car: four kinds of work, three steps each, all of it free. A tuned car is a new set of
// numbers in the same form as in specs.js, so the physics does not know about tuning.
import { compoundById } from './compounds.js';
import { Drivetrain } from './Drivetrain.js';
import { FITTING } from './styling.js';

export const UPGRADES = [
  { id: 'engine', name: 'Двигатель' },
  { id: 'brakes', name: 'Тормоза' },
  { id: 'chassis', name: 'Подвеска и шины' },
  { id: 'weight', name: 'Облегчение' },
];
export const STEPS = 3;
export const stock = () => Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));

/** What the driver can set on the springs, in steps: centimetres of height, stiffness, damping. */
export const SETUP = [
  { id: 'height', name: 'Высота', ends: ['ниже', 'выше'] }, // its range depends on the car
  { id: 'springs', name: 'Пружины', range: [-3, 3], ends: ['мягче', 'жёстче'] },
  { id: 'dampers', name: 'Амортизаторы', range: [-3, 3], ends: ['мягче', 'жёстче'] },
];
/** Lowest and highest step of a setting on this car. */
export const rangeOf = (id, key) => SETUP.find((s) => s.id === key).range || FITTING[id].heights;
export const FACTORY = { height: 0, springs: 0, dampers: 0 };
/** Ready-made settings for the buttons in the garage. */
export const presetsOf = (id) => {
  const [low, high] = FITTING[id].heights;
  return [
    { id: 'factory', name: 'Заводская', set: FACTORY },
    { id: 'comfort', name: 'Комфорт', set: { height: 0, springs: -2, dampers: -1 } },
    { id: 'sport', name: 'Спорт', set: { height: -3, springs: 2, dampers: 2 } },
    high > 4 ? { id: 'rough', name: 'Бездорожье', set: { height: high - 1, springs: -1, dampers: 1 } } : { id: 'floor', name: 'В пол', set: { height: low, springs: 3, dampers: 2 } },
  ];
};
const SPRING_STEP = 1.18;
const DAMPER_STEP = 1.2;

const TORQUE = [1, 1.08, 1.16, 1.25];
const BRAKES = [1, 1.07, 1.14, 1.2];
const STIFFNESS = [1, 1.15, 1.3, 1.5];
const GRIP = [1, 1.04, 1.08, 1.12];
const DROP = [0, 0.01, 0.02, 0.03]; // metres
const MASS = [1, 0.97, 0.94, 0.9];

/**
 * @param spec from specs.js @param levels {engine, brakes, chassis, weight}, each 0..STEPS
 * @param set how the driver set up the springs, see SETUP, and the kind of tyres, see compounds.js
 */
export function tune(spec, levels, set) {
  const { height, springs, dampers, tyres = spec.tyres } = { ...FACTORY, ...set };
  const { engine: e, brakes: b, chassis: c, weight: w } = { ...stock(), ...levels };
  // more grip would tip a tall car over
  const grip = spec.comHeight > 0.55 ? 1 + (GRIP[c] - 1) / 2 : GRIP[c];
  const { inertia: i } = spec;
  const k = STIFFNESS[c] * SPRING_STEP ** springs;
  // hz goes with the root of the stiffness; the damping stays the same share of it
  const axle = (a) => ({ ...a, hz: a.hz * Math.sqrt(k), bump: a.bump * DAMPER_STEP ** dampers, rebound: a.rebound * DAMPER_STEP ** dampers });
  return {
    ...spec,
    tyres,
    mass: Math.round(spec.mass * MASS[w]),
    inertia: { x: i.x * MASS[w], y: i.y * MASS[w], z: i.z * MASS[w] },
    engine: { ...spec.engine, torque: spec.engine.torque.map(([rpm, t]) => [rpm, t * TORQUE[e]]) },
    brakes: { ...spec.brakes, max: spec.brakes.max * BRAKES[b] },
    suspension: { ...spec.suspension, front: axle(spec.suspension.front), rear: axle(spec.suspension.rear), drop: DROP[c] - height / 100 },
    grip: { ...spec.grip, front: spec.grip.front * grip, rear: spec.grip.rear * grip },
    steer: { ...spec.steer, lateralLimit: spec.steer.lateralLimit * grip },
  };
}

/** What the tyres of both axles can pass on, in newtons, while `force` of it speeds the car up (or slows it down, below 0). */
function hold(spec, force) {
  const best = force < 0 ? 1.05 : 0.98; // the control keeps them close to their best
  const { grip } = compoundById(spec.tyres);
  const front = 0.5 + spec.comForward / spec.wheelbase;
  const shift = (force * spec.comHeight) / spec.wheelbase; // weight that goes to the rear
  const axle = (own, share, load) => {
    const rest = share * spec.mass * 9.81;
    return own * grip * best * (1 - 0.09 * (load / rest - 1)) * load;
  };
  return [axle(spec.grip.front, front, front * spec.mass * 9.81 - shift), axle(spec.grip.rear, 1 - front, (1 - front) * spec.mass * 9.81 + shift)];
}
/** Seconds from 0 to 100 km/h, worked out without the physics engine. */
export function sprint(spec) {
  const d = new Drivetrain(spec);
  const dt = 1 / 60;
  const front = spec.drive === 'rear' ? 0 : spec.drive === 'front' ? 1 : (spec.split ?? 0.4);
  let [v, t, last] = [0, 0, 0];
  while (v < 27.78 && t < 60) {
    const f = d.update(dt, 1, v, false);
    const most = hold(spec, last);
    last = Math.min(f * front, most[0]) + Math.min(f * (1 - front), most[1]);
    v += ((last - spec.drag * v * v - spec.rolling * spec.mass * 9.81) / spec.mass) * dt;
    t += dt;
  }
  return t;
}

/** Metres from 100 km/h to a stop. */
export function stopping(spec) {
  const dt = 1 / 60;
  const { max, frontShare } = spec.brakes;
  let [v, s, last] = [27.78, 0, 1];
  while (v > 0) {
    const most = hold(spec, -last);
    const want = Math.min(max * frontShare, most[0]) + Math.min(max * (1 - frontShare), Math.max(0, most[1]));
    last += (want - last) * Math.min(1, dt * 40); // the pads and the tyres need a moment
    v -= ((last + spec.drag * v * v) / spec.mass + spec.rolling * 9.81) * dt;
    s += v * dt;
  }
  return s;
}
