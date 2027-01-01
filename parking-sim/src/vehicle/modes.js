// The four modes of driving. A mode is a set of numbers for the physics: the steering, the pedal, the gearbox, the
// springs, the rear tyres and how far the electronics let the driven wheels spin. Nothing here ever turns the front
// wheels: they stand where the driver's steering wheel puts them.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// steer: wide = angle, in radians, that the whole steering wheel gives even at speed (Infinity: the whole lock always,
//   one to one); lock: [at least this much, and more], radians, for a car that is made to slide; turn: degrees of the on-screen wheel; limit: of the bend that half the wheel gives; rate: how fast the rack moves, ease: seconds it takes to get moving and to stop, hands: how fast a key turns the wheel [on, back]; beyond: the same past the
//   angle at which the tyres hold best
// gas: how much of the engine the first half of the pedal gives; quick: how fast a key presses the pedal
// box: hold = the gears are kept as if the pedal were at least this far down, time = of a shift, drag = engine braking
// spring, damp: [front, rear]; slip: what the traction control allows a wheel that pulls straight on; spin: what it adds in a
//   bend or a slide with the pedal down (cut: the slide, radians, in which it takes that away again; null = never); lock: slip under braking
// calm: the slide, radians, in which the engine is throttled (null = never)
// rear: grip of the rear tyres, side: [front, rear], the same only across, peak: [front, rear], how far the tyres give way before they hold best, after: what is left when they slide
//   (null = as the tyre is); share: of the engine's pull that all-wheel drive leaves to the front
export const MODES = [
  { id: 'normal', name: 'NORMAL', about: 'Спокойные газ и руль, электроника не даёт колёсам буксовать',
    steer: { wide: 0.12, limit: 1, rate: [1.9, 2.8], beyond: 0.6, ease: 0.12, hands: [2.6, 3.6] }, gas: 0.55, quick: 1, box: { hold: 0, time: 1, drag: 1 },
    spring: [1, 1], damp: [1, 1], slip: 0.12, spin: 0.06, cut: [0.1, 0.25], lock: 0.1, rear: 1, side: [0.96, 1.15], peak: [1, 1], after: null, share: 1, calm: [0.05, 0.13] },
  { id: 'drift', name: 'DRIFT', about: 'Корма скользит легко, руль и угол целиком на вас',
    steer: { wide: Infinity, lock: [0.68, 0], limit: 1, rate: [5, 6], beyond: 5, ease: 0.05, hands: [6.5, 8], turn: 100 }, gas: 0.8, quick: 2.5, box: { hold: 0.55, time: 0.6, drag: 0.8 },
    spring: [1.1, 0.9], damp: [1.1, 1], slip: 0.2, spin: 1.8, cut: null, lock: 0.1, rear: 0.76, side: [1, 1], peak: [1.8, 0.7], after: 0.96, share: 0.1, calm: null },
  { id: 'sport', name: 'SPORT', about: 'Острый газ, передачи держатся дольше, руль быстрее',
    steer: { wide: 0.26, limit: 1.08, rate: [2.9, 4.2], beyond: 1.1, ease: 0.08, hands: [3.8, 5] }, gas: 0.9, quick: 2, box: { hold: 0.35, time: 0.75, drag: 1.2 },
    spring: [1.25, 1.25], damp: [1.12, 1.12], slip: 0.12, spin: 0.5, cut: [0.3, 0.5], lock: 0.1, rear: 1, side: [1, 1.06], peak: [1, 1], after: null, share: 0.85, calm: [0.2, 0.45] },
  { id: 'race', name: 'RACE', about: 'Самые быстрые руль и газ, жёсткая подвеска, электроника почти не вмешивается',
    steer: { wide: 0.34, limit: 1.15, rate: [4, 6], beyond: 2.2, ease: 0.055, hands: [5.5, 7] }, gas: 1.1, quick: 3.5, box: { hold: 0.6, time: 0.5, drag: 1.4 },
    spring: [1.6, 1.6], damp: [1.25, 1.25], slip: 0.13, spin: 1.3, cut: null, lock: 0.12, rear: 1, side: [1, 1], peak: [1, 1], after: null, share: 0.8, calm: null },
];
/** The rivals in a race: plain tyres. The brakes that catch their tail are `stable` in VehiclePhysics. */
export const RIVAL = { ...MODES[0], side: [1, 1], calm: null };

// What the driver sets for DRIFT, for each car: steps from -DEGREE to DEGREE.
export const DEGREE = 2;
export const DRIFT = [
  { id: 'lock', name: 'Выворот колёс', ends: ['меньше', 'больше'] },
  { id: 'hand', name: 'Руль', ends: ['плавнее', 'острее'] },
  { id: 'gas', name: 'Газ', ends: ['мягче', 'резче'] },
  { id: 'swing', name: 'Кузов вращается', ends: ['спокойнее', 'живее'] },
];
export const DRIFTS = [
  { id: 'easy', name: 'Проще', set: { lock: 1, hand: 0, gas: -1, swing: -2, tail: -1 } },
  { id: 'usual', name: 'Обычно', set: { lock: 0, hand: 0, gas: 0, swing: 0, tail: 0 } },
  { id: 'deep', name: 'Боком', set: { lock: 2, hand: 1, gas: 1, swing: 0, tail: 2 } },
];
/** The mode as this driver wants it. @param set the setup of a car: {mode, lock, hand, gas, swing, tail} */
export function modeOf(set) {
  const mode = modeById(set.mode);
  if (mode.id !== 'drift') return mode;
  const { steer } = mode;
  const quick = 1.3 ** set.hand;
  return {
    ...mode,
    steer: { ...steer, lock: [steer.lock[0], steer.lock[1] + set.lock * 0.09], rate: steer.rate.map((r) => r * quick), hands: steer.hands.map((r) => r * quick), beyond: steer.beyond * quick, turn: steer.turn - set.hand * 15 },
    gas: mode.gas + set.gas * 0.2,
    quick: mode.quick * 1.4 ** set.gas,
    heft: 1.25 ** -set.swing, // of the car against turning round: more of it gives the driver more time
    rear: mode.rear - 0.025 * set.tail, // here a loose tail also grips less under the gas
  };
}

export const FIRST_MODE = 'normal';
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];

/** The angle at which the tyres hold best in a bend at this speed: more of it only rubs. */
function best(spec, speed, grip, mode) {
  const { max, lateralLimit } = spec.steer;
  return Math.min(max, Math.atan((spec.wheelbase * lateralLimit * mode.steer.limit * grip) / Math.max(1, speed * speed)) + 0.03);
}

/**
 * Where the driver's steering wheel puts the front wheels. It depends on the wheel, the speed and the mode, and on
 * nothing that the car does by itself.
 * @param x the steering wheel, -1..1 @returns {angle in radians, best: see above}
 */
export function steering(spec, x, speed, grip, mode) {
  const { max } = spec.steer;
  if (mode.steer.wide === Infinity) {
    const lock = mode.steer.lock ? Math.max(max, mode.steer.lock[0]) + mode.steer.lock[1] : max;
    return { angle: x * lock, best: lock };
  }
  const b = best(spec, speed, grip, mode);
  const wide = clamp(mode.steer.wide, b, max);
  return { angle: x * b + (wide - b) * x ** 3, best: b }; // fine in the middle, all of it at the end
}

/** The other way round, for the drivers that know the angle they want. @returns -1..1 */
export function wheelFor(spec, angle, speed, grip, mode) {
  let [a, b] = [-1, 1];
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (steering(spec, m, speed, grip, mode).angle < angle) a = m;
    else b = m;
  }
  return clamp((a + b) / 2, -1, 1);
}

/** How easily the tail lets go, set for each car: steps from -TAIL to TAIL. */
export const TAIL = 3;
/** Grip of the rear tyres to the side, of what they have. */
export const tailGrip = (n) => 1 - 0.035 * n;
/** Share of the engine that all-wheel drive leaves to the front. */
export const tailSplit = (n) => 1 - 0.2 * Math.max(0, n);
