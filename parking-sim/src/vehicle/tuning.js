// What the workshop can do to a car: four kinds of work, three steps each, all of it free. A tuned car is a new set of
// numbers in the same form as in specs.js, so the physics does not know about tuning.
import { Drivetrain } from './Drivetrain.js';

export const UPGRADES = [
  { id: 'engine', name: 'Двигатель' },
  { id: 'brakes', name: 'Тормоза' },
  { id: 'chassis', name: 'Подвеска и шины' },
  { id: 'weight', name: 'Облегчение' },
];
export const STEPS = 3;
export const stock = () => Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));

const TORQUE = [1, 1.08, 1.16, 1.25];
const BRAKES = [1, 1.07, 1.14, 1.2];
const STIFFNESS = [1, 1.15, 1.3, 1.5];
const GRIP = [1, 1.04, 1.08, 1.12];
const DROP = [0, 0.01, 0.02, 0.03]; // metres
const MASS = [1, 0.97, 0.94, 0.9];

/**
 * @param spec from specs.js @param levels {engine, brakes, chassis, weight}, each 0..STEPS
 * @param drop metres the body sits lower for its looks (higher when below zero)
 */
export function tune(spec, levels, drop = 0) {
  const { engine: e, brakes: b, chassis: c, weight: w } = { ...stock(), ...levels };
  // more grip would tip a tall car over
  const grip = spec.comHeight > 0.55 ? 1 + (GRIP[c] - 1) / 2 : GRIP[c];
  const { inertia: i } = spec;
  return {
    ...spec,
    mass: Math.round(spec.mass * MASS[w]),
    inertia: { x: i.x * MASS[w], y: i.y * MASS[w], z: i.z * MASS[w] },
    engine: { ...spec.engine, torque: spec.engine.torque.map(([rpm, t]) => [rpm, t * TORQUE[e]]) },
    brakes: { ...spec.brakes, max: spec.brakes.max * BRAKES[b] },
    suspension: { ...spec.suspension, stiffness: spec.suspension.stiffness * STIFFNESS[c], drop: DROP[c] + drop },
    grip: { ...spec.grip, front: spec.grip.front * grip, rear: spec.grip.rear * grip },
    steer: { ...spec.steer, lateralLimit: spec.steer.lateralLimit * grip },
  };
}

/** Seconds from 0 to 100 km/h, worked out without the physics engine. */
export function sprint(spec) {
  const d = new Drivetrain(spec);
  const dt = 1 / 60;
  let [v, t] = [0, 0];
  while (v < 27.78 && t < 60) {
    v += ((d.update(dt, 1, v, false) - spec.drag * v * v - spec.rolling * spec.mass * 9.81) / spec.mass) * dt;
    t += dt;
  }
  return t;
}

/** Metres from 100 km/h to a stop. */
export function stopping(spec) {
  const dt = 1 / 60;
  let pedal = spec.brakes.max / spec.mass;
  // the rear wheels of a tall car get light: a part of the extra force is lost
  // (a short and tall one lifts them early)
  const enough = spec.comHeight / spec.wheelbase > 0.25 ? 9.6 : spec.comHeight > 0.5 ? 11 : Infinity;
  if (pedal > enough) pedal = enough + (pedal - enough) * 0.6;
  let [v, s] = [27.78, 0];
  while (v > 0) {
    v -= (pedal + (spec.drag * v * v) / spec.mass + spec.rolling * 9.81) * dt;
    s += v * dt;
  }
  return s;
}
