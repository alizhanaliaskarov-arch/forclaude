// Numbers that make each car drive like itself. Units: metres, kilograms, newtons, radians.
import { BANNERS, PLAIN_STYLE, WRAP_COLORS } from './styling.js';
const deg = Math.PI / 180;

export const SEDAN = {
  id: 'sedan',
  tank: 50, // litres
  range: 13, // kilometres with a full tank, scaled to a small town
  flap: [4.3, 0.8], // fuel door on the right: metres behind the front bumper, height
  name: 'Седан',
  about: 'Спокойный и послушный. На нём проще всего учиться.',
  price: 0, // roubles
  zeroToHundred: 7.3, // seconds, as the physics test measures it
  mass: 1480,
  comHeight: 0.5, // centre of mass above the ground
  comForward: 0.06, // from the middle between the axles
  inertia: { x: 2450, y: 2700, z: 620 }, // pitch, yaw, roll

  wheelbase: 2.8,
  axles: 0, // the middle between the axles lies this far in front of the middle of the car
  trackHalf: 0.79,
  wheelRadius: 0.335,
  length: 4.7,
  // plan view of the bodywork without the door mirrors: [z, half-width]; see tools/outline.mjs
  outline: [[2.36, 0.73], [2.3, 0.83], [2.2, 0.885], [2, 0.91], [1, 0.925], [-1, 0.925], [-2, 0.895], [-2.2, 0.862], [-2.3, 0.813], [-2.35, 0.747]],
  levels: [0.27, 0.36, 0.86, 0.98], // heights where the lower body starts, is widest from and to, and ends
  roof: { y: 1.14, z: -0.4, half: [0.6, 0.2, 0.9] }, // half sizes, before 10 cm of rounding
  glass: [0.95, 0.35, -1.15, -1.72], // windscreen and rear window on the plan view, front to back

  suspension: {
    rest: 0.3, // free length of the spring
    travel: 0.16,
    stiffness: 25, // per kg of car mass and wheel: about 1.6 Hz body bounce
    lean: 0.045, // radians it may lean before the anti-roll bars get firm
    compression: 1.9,
    relaxation: 2.9,
  },
  grip: { front: 1.02, rear: 1.06, handbrakeRear: 0.62 },
  drive: 'rear', // or 'front', 'all'

  steer: { max: 36 * deg, wheelTurns: 1.25, lateralLimit: 10.5 },
  brakes: { max: 14500, frontShare: 0.62, handbrake: 7000 }, // newtons at the road

  engine: {
    idle: 850,
    redline: 6500,
    // rpm, N·m
    torque: [[800, 140], [1500, 200], [2500, 240], [4000, 250], [5200, 235], [6000, 205], [6600, 150]],
    braking: 45,
    shake: 1, // how much of it is felt in the cabin
  },
  gearbox: { ratios: [3.6, 2.15, 1.45, 1.08, 0.86, 0.7], reverse: 3.4, final: 3.6, efficiency: 0.88, shiftTime: 0.22 },
  drag: 0.5, // N per (m/s)^2
  rolling: 0.013,
};

const torque = (peak, shape = SEDAN.engine.torque) => shape.map(([rpm, t]) => [rpm, Math.round((t / 250) * peak)]);

/** Another car: what is not named is the sedan's. Moments of inertia follow mass and size. */
function car({ engine, suspension, brakes, gearbox, steer, ...rest }) {
  const { mass: m, length: l } = rest;
  return {
    ...SEDAN,
    inertia: { x: 0.075 * m * l * l, y: 0.0826 * m * l * l, z: 0.42 * m },
    ...rest,
    engine: { ...SEDAN.engine, ...engine },
    suspension: { ...SEDAN.suspension, ...suspension },
    brakes: { max: 9.8 * m, frontShare: 0.62, handbrake: 4.7 * m, ...brakes },
    gearbox: { ...SEDAN.gearbox, ...gearbox },
    steer: { ...SEDAN.steer, ...steer },
  };
}

export const HATCH = car({
  id: 'hatch',
  tank: 45, // litres
  range: 14, // kilometres with a full tank, scaled to a small town
  flap: [3.72, 0.83], // fuel door on the right: metres behind the front bumper, height
  name: 'Хэтчбек',
  about: 'Короче седана на полметра и разворачивается на пятачке.',
  price: 0,
  zeroToHundred: 9,
  mass: 1190,
  comHeight: 0.52,
  comForward: 0.12,
  wheelbase: 2.6,
  trackHalf: 0.765,
  wheelRadius: 0.315,
  length: 4.15,
  outline: [[2.096, 0.26], [2.055, 0.694], [2.026, 0.78], [1.974, 0.828], [1.916, 0.854], [1.729, 0.883], [1.434, 0.901], [-1.03, 0.899], [-1.655, 0.867], [-1.815, 0.849], [-1.928, 0.824], [-2.01, 0.772], [-2.04, 0.726], [-2.056, 0.66], [-2.071, 0.27]],
  levels: [0.27, 0.37, 0.88, 1.0],
  roof: { y: 1.17, z: -0.65, half: [0.58, 0.22, 0.85] },
  glass: [0.92, 0.38, -1.52, -1.86],
  drive: 'front',
  grip: { front: 1.0, rear: 1.05, handbrakeRear: 0.6 },
  steer: { max: 37 * deg },
  engine: { redline: 6300, torque: torque(168), braking: 36 },
  drag: 0.44,
});

export const SUV = car({
  id: 'suv',
  tank: 60, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [4.12, 0.94], // fuel door on the right: metres behind the front bumper, height
  name: 'Внедорожник',
  about: 'Тяжёлый и высокий, сильнее кренится. Тянет всеми четырьмя колёсами.',
  price: 15000,
  zeroToHundred: 7.8,
  mass: 1940,
  comHeight: 0.62,
  comForward: 0.04,
  wheelbase: 2.72,
  trackHalf: 0.8,
  wheelRadius: 0.365,
  length: 4.6,
  outline: [[2.319, 0.26], [2.274, 0.775], [2.258, 0.817], [2.191, 0.877], [2.125, 0.901], [1.998, 0.921], [1.483, 0.954], [-0.975, 0.943], [-1.776, 0.926], [-2.104, 0.884], [-2.177, 0.861], [-2.245, 0.811], [-2.264, 0.778], [-2.277, 0.727], [-2.31, 0.273]],
  levels: [0.39, 0.5, 1.02, 1.13],
  roof: { y: 1.34, z: -0.8, half: [0.6, 0.24, 0.98] },
  glass: [0.98, 0.45, -1.82, -2.08],
  drive: 'all',
  suspension: { rest: 0.34, travel: 0.2, stiffness: 21, lean: 0.06 },
  grip: { front: 0.96, rear: 1.0, handbrakeRear: 0.62 },
  steer: { max: 36 * deg, lateralLimit: 9.6 },
  engine: { redline: 6000, torque: torque(305), braking: 60 },
  gearbox: { final: 3.9 },
  drag: 0.66,
});

export const COUPE = car({
  id: 'coupe',
  tank: 55, // litres
  range: 9.5, // kilometres with a full tank, scaled to a small town
  flap: [4.05, 0.79], // fuel door on the right: metres behind the front bumper, height
  name: 'Купе',
  about: 'Низкое и очень резвое. Срывается с места мгновенно, поэтому с газом осторожнее.',
  price: 45000,
  zeroToHundred: 4.4,
  mass: 1460,
  comHeight: 0.44,
  comForward: -0.05,
  wheelbase: 2.65,
  trackHalf: 0.805,
  wheelRadius: 0.345,
  length: 4.45,
  outline: [[2.245, 0.26], [2.199, 0.752], [2.183, 0.798], [2.148, 0.844], [2.115, 0.869], [2.046, 0.898], [1.67, 0.944], [-1.469, 0.944], [-1.824, 0.923], [-2.057, 0.889], [-2.131, 0.856], [-2.189, 0.794], [-2.214, 0.66], [-2.224, 0.273]],
  levels: [0.25, 0.32, 0.82, 0.93],
  roof: { y: 1.02, z: -0.55, half: [0.5, 0.15, 0.72] },
  glass: [0.76, 0.12, -1.05, -1.78],
  suspension: { rest: 0.27, travel: 0.12, stiffness: 42, compression: 2.6, relaxation: 3.8 },
  grip: { front: 1.12, rear: 1.18, handbrakeRear: 0.62 },
  steer: { max: 35 * deg, wheelTurns: 1.1, lateralLimit: 11.6 },
  engine: { redline: 7200, torque: [[800, 220], [1500, 330], [2500, 410], [4000, 430], [5500, 420], [6500, 380], [7300, 280]], braking: 60 },
  gearbox: { ratios: [3.3, 2.1, 1.5, 1.15, 0.9, 0.72], final: 3.2, shiftTime: 0.12 },
  drag: 0.42,
});

export const VAN = car({
  id: 'van',
  tank: 60, // litres
  range: 11.5, // kilometres with a full tank, scaled to a small town
  flap: [4.45, 0.83], // fuel door on the right: metres behind the front bumper, height
  name: 'Минивэн',
  about: 'Почти пять метров. Зато колёса выворачиваются сильнее, чем у остальных.',
  price: 25000,
  zeroToHundred: 9.8,
  mass: 1870,
  comHeight: 0.6,
  comForward: 0.08,
  wheelbase: 2.97,
  trackHalf: 0.81,
  wheelRadius: 0.345,
  length: 4.85,
  outline: [[2.447, 0.26], [2.399, 0.766], [2.383, 0.812], [2.316, 0.88], [2.228, 0.914], [2.106, 0.934], [1.957, 0.944], [-0.485, 0.954], [-1.956, 0.931], [-2.181, 0.912], [-2.274, 0.894], [-2.343, 0.863], [-2.384, 0.82], [-2.398, 0.791], [-2.416, 0.66], [-2.43, 0.273]],
  levels: [0.29, 0.39, 0.99, 1.12],
  roof: { y: 1.4, z: -0.72, half: [0.62, 0.3, 1.2] },
  glass: [1.38, 0.7, -2.04, -2.26],
  drive: 'front',
  suspension: { stiffness: 23, lean: 0.055 },
  grip: { front: 0.97, rear: 1.02, handbrakeRear: 0.6 },
  steer: { max: 39 * deg, lateralLimit: 9.6 },
  engine: { redline: 6000, torque: torque(245), braking: 55 },
  gearbox: { final: 3.8 },
  drag: 0.68,
});

// Five plain domestic cars of an invented make. Light, on narrow tyres, with modest engines.
export const U70 = car({
  id: 'u70',
  tank: 43, // litres
  range: 14, // kilometres with a full tank, scaled to a small town
  flap: [3.9, 0.8], // fuel door on the right: metres behind the front bumper, height
  name: 'Угра 70',
  about: 'Простой городской седан: лёгкий, недорогой, с большим багажником.',
  price: 0,
  zeroToHundred: 10.2,
  mass: 1090,
  comHeight: 0.5,
  comForward: 0.12,
  wheelbase: 2.492,
  trackHalf: 0.705,
  wheelRadius: 0.298,
  length: 4.35,
  outline: [[2.197, 0.26], [2.16, 0.647], [2.126, 0.717], [2.074, 0.764], [2.035, 0.782], [1.923, 0.808], [1.76, 0.823], [1.311, 0.843], [-0.844, 0.852], [-1.663, 0.817], [-1.973, 0.782], [-2.052, 0.758], [-2.119, 0.714], [-2.142, 0.678], [-2.155, 0.632], [-2.171, 0.255]],
  levels: [0.25, 0.35, 0.87, 0.98],
  roof: { y: 1.12, z: -0.33, half: [0.52, 0.2, 0.75] },
  glass: [0.92, 0.3, -0.97, -1.48],
  drive: 'front',
  suspension: { stiffness: 26 },
  grip: { front: 0.96, rear: 1.01, handbrakeRear: 0.58 },
  steer: { max: 36 * deg, lateralLimit: 9.8 },
  engine: { redline: 6200, torque: torque(134), braking: 32, shake: 1.4 },
  gearbox: { final: 3.75 },
  drag: 0.42,
});

export const U01 = car({
  id: 'u01',
  tank: 39, // litres
  range: 12, // kilometres with a full tank, scaled to a small town
  flap: [3.56, 0.76], // fuel door on the right: metres behind the front bumper, height
  name: 'Угра 01',
  about: 'Классика с круглыми фарами и хромом. Задний привод и узкие шины: в поворотах её легко занести.',
  price: 4000,
  zeroToHundred: 12.8,
  mass: 955,
  comHeight: 0.46,
  comForward: 0.04,
  wheelbase: 2.424,
  trackHalf: 0.672,
  wheelRadius: 0.285,
  length: 4.07,
  outline: [[2.036, 0.721], [2.022, 0.754], [1.973, 0.804], [1.94, 0.817], [-1.905, 0.822], [-1.973, 0.804], [-2.022, 0.754], [-2.036, 0.721]],
  levels: [0.25, 0.35, 0.8, 0.92],
  roof: { y: 1.11, z: -0.28, half: [0.54, 0.19, 0.6] },
  glass: [0.8, 0.36, -0.96, -1.24],
  suspension: { stiffness: 23, lean: 0.07, compression: 1.8, relaxation: 2.7 },
  rigidAxle: true, // a beam at the back
  grip: { front: 0.92, rear: 0.92, handbrakeRear: 0.55 },
  steer: { max: 37 * deg, wheelTurns: 1.45, lateralLimit: 9.2 },
  engine: { redline: 6000, torque: torque(93), braking: 28, shake: 2.3 },
  gearbox: { final: 4.3 },
  drag: 0.5,
});

export const U09 = car({
  id: 'u09',
  tank: 43, // litres
  range: 14, // kilometres with a full tank, scaled to a small town
  flap: [3.6, 0.74], // fuel door on the right: metres behind the front bumper, height
  name: 'Угра 09',
  about: 'Угловатый хэтчбек с длинным носом. Самая лёгкая машина в гараже, поэтому бодрая.',
  price: 6000,
  zeroToHundred: 10.8,
  mass: 925,
  comHeight: 0.49,
  comForward: 0.14,
  wheelbase: 2.46,
  trackHalf: 0.69,
  wheelRadius: 0.288,
  length: 4.006,
  outline: [[2.024, 0.26], [1.99, 0.714], [1.97, 0.769], [1.915, 0.799], [1.412, 0.83], [-0.008, 0.847], [-0.926, 0.845], [-1.837, 0.799], [-1.958, 0.773], [-1.976, 0.753], [-1.991, 0.682], [-2, 0.277]],
  levels: [0.25, 0.35, 0.8, 0.92],
  roof: { y: 1.07, z: -0.52, half: [0.52, 0.2, 0.74] },
  glass: [0.86, 0.24, -1.42, -1.8],
  drive: 'front',
  suspension: { stiffness: 26 },
  grip: { front: 0.94, rear: 0.99, handbrakeRear: 0.55 },
  steer: { max: 36 * deg, wheelTurns: 1.35, lateralLimit: 9.6 },
  engine: { redline: 6100, torque: torque(108), braking: 28, shake: 1.8 },
  gearbox: { final: 3.8 },
  drag: 0.43,
});

export const U44 = car({
  id: 'u44',
  tank: 42, // litres
  range: 10, // kilometres with a full tank, scaled to a small town
  flap: [3.255, 0.86], // fuel door on the right: metres behind the front bumper, height
  name: 'Угра 4×4',
  about: 'Маленький вездеход: самый короткий в гараже, полный привод, бордюры ему нипочём.',
  price: 10000,
  zeroToHundred: 12.7,
  mass: 1210,
  comHeight: 0.51,
  comForward: 0.08,
  wheelbase: 2.2,
  trackHalf: 0.715,
  wheelRadius: 0.343,
  length: 3.74,
  outline: [[1.9, 0.26], [1.871, 0.751], [1.857, 0.785], [1.808, 0.834], [1.775, 0.847], [-0.284, 0.859], [-1.775, 0.847], [-1.808, 0.834], [-1.857, 0.785], [-1.871, 0.751]],
  levels: [0.38, 0.48, 0.93, 1.05],
  roof: { y: 1.28, z: -0.5, half: [0.56, 0.22, 0.76] },
  glass: [0.73, 0.3, -1.41, -1.64],
  drive: 'all',
  suspension: { rest: 0.35, travel: 0.21, stiffness: 23, lean: 0.065 },
  rigidAxle: true, // a beam at the back
  grip: { front: 0.92, rear: 0.96, handbrakeRear: 0.58 },
  steer: { max: 36 * deg, wheelTurns: 1.4, lateralLimit: 8.8 },
  engine: { redline: 6000, torque: torque(126), braking: 40, shake: 2.4 },
  gearbox: { final: 4.4 },
  drag: 0.66,
});

export const U24 = car({
  id: 'u24',
  tank: 55, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [4.36, 0.8], // fuel door on the right: metres behind the front bumper, height
  name: 'Угра 24',
  about: 'Большой седан из прошлого: хром, мягкая подвеска и длинный багажник. Кренится и никуда не спешит.',
  price: 8000,
  zeroToHundred: 13.2,
  mass: 1420,
  comHeight: 0.46,
  comForward: 0.05,
  wheelbase: 2.8,
  trackHalf: 0.735,
  wheelRadius: 0.315,
  length: 4.84,
  outline: [[2.421, 0.791], [2.407, 0.825], [2.358, 0.874], [2.325, 0.887], [-2.29, 0.892], [-2.358, 0.874], [-2.407, 0.825], [-2.421, 0.791]],
  levels: [0.25, 0.35, 0.84, 0.96],
  roof: { y: 1.16, z: -0.35, half: [0.56, 0.2, 0.76] },
  glass: [0.86, 0.36, -1.19, -1.5],
  suspension: { stiffness: 20, lean: 0.048, compression: 1.7, relaxation: 2.6 },
  rigidAxle: true, // a beam at the back
  grip: { front: 0.88, rear: 0.9, handbrakeRear: 0.55 },
  steer: { max: 37 * deg, wheelTurns: 1.5, lateralLimit: 8.8 },
  engine: { redline: 5200, torque: [[700, 122], [1500, 152], [2500, 170], [3500, 163], [4500, 138], [5300, 102]], braking: 38, shake: 1.9 },
  gearbox: { final: 4.1 },
  drag: 0.56,
});

// Four more of the newer make: for work, for the road's end, for the back seat and for the fast lane.
export const PICKUP = car({
  id: 'pickup',
  tank: 75, // litres
  range: 12, // kilometres with a full tank, scaled to a small town
  flap: [3.88, 1.045], // fuel door on the right: metres behind the front bumper, height
  name: 'Пикап',
  about: 'Длиннее всех в гараже. Дизель тянет с самых низов, а кузов накрыт крышкой.',
  price: 20000,
  zeroToHundred: 9,
  mass: 2080,
  comHeight: 0.62,
  comForward: 0.16,
  wheelbase: 3.16,
  trackHalf: 0.81,
  wheelRadius: 0.385,
  length: 5.14,
  outline: [[2.59, 0.26], [2.544, 0.794], [2.528, 0.836], [2.507, 0.862], [2.441, 0.903], [2.268, 0.935], [1.666, 0.966], [-1.58, 0.957], [-2.385, 0.933], [-2.451, 0.923], [-2.515, 0.891], [-2.535, 0.863], [-2.552, 0.777], [-2.579, 0.273]],
  levels: [0.42, 0.53, 1.04, 1.16],
  roof: { y: 1.45, z: -0.19, half: [0.62, 0.24, 0.72] },
  glass: [1.26, 0.75, -0.96, -1.1],
  drive: 'all',
  suspension: { rest: 0.35, travel: 0.21, stiffness: 23, lean: 0.055 },
  rigidAxle: true, // a beam at the back
  grip: { front: 0.94, rear: 0.97, handbrakeRear: 0.6 },
  steer: { max: 39 * deg, wheelTurns: 1.35, lateralLimit: 9.2 },
  engine: { redline: 4600, torque: [[800, 230], [1400, 380], [2000, 430], [3000, 420], [3800, 350], [4700, 220]], braking: 80, shake: 1.6 },
  gearbox: { final: 3.5 },
  drag: 0.78,
});

export const FRAME = car({
  id: 'frame',
  tank: 80, // litres
  range: 9.5, // kilometres with a full tank, scaled to a small town
  flap: [4.15, 1.02], // fuel door on the right: metres behind the front bumper, height
  name: 'Рамник',
  about: 'Квадратный и тяжёлый, на раме. Сидишь выше всех, а под капотом восемь цилиндров.',
  price: 35000,
  zeroToHundred: 5.6,
  mass: 2380,
  comHeight: 0.59,
  comForward: 0.05,
  wheelbase: 2.85,
  trackHalf: 0.785,
  wheelRadius: 0.39,
  length: 4.67,
  outline: [[2.365, 0.26], [2.336, 0.806], [2.322, 0.84], [2.273, 0.889], [2.24, 0.902], [-0.884, 0.913], [-2.24, 0.902], [-2.273, 0.889], [-2.322, 0.84], [-2.336, 0.806]],
  levels: [0.47, 0.57, 1.03, 1.16],
  roof: { y: 1.5, z: -0.66, half: [0.68, 0.3, 1.2] },
  glass: [1.08, 0.72, -2.02, -2.15],
  drive: 'all',
  suspension: { rest: 0.35, travel: 0.21, stiffness: 24, lean: 0.06 },
  grip: { front: 0.95, rear: 0.99, handbrakeRear: 0.6 },
  steer: { max: 37 * deg, wheelTurns: 1.3, lateralLimit: 9 },
  engine: { redline: 6000, torque: torque(560), braking: 85, shake: 1.3 },
  gearbox: { final: 3.6 },
  drag: 0.95,
});

export const EXEC = car({
  id: 'exec',
  tank: 70, // litres
  range: 12, // kilometres with a full tank, scaled to a small town
  flap: [4.62, 0.82], // fuel door on the right: metres behind the front bumper, height
  name: 'Бизнес-седан',
  about: 'Пять метров тишины. Едет мягко и быстро, но место для него ещё надо найти.',
  price: 40000,
  zeroToHundred: 4.9,
  mass: 1980,
  comHeight: 0.5,
  comForward: 0.02,
  wheelbase: 3.1,
  trackHalf: 0.815,
  wheelRadius: 0.36,
  length: 5.1,
  outline: [[2.566, 0.26], [2.524, 0.785], [2.508, 0.83], [2.473, 0.872], [2.395, 0.911], [2.261, 0.932], [1.824, 0.96], [-1.588, 0.959], [-2.222, 0.918], [-2.367, 0.891], [-2.46, 0.847], [-2.503, 0.804], [-2.521, 0.761], [-2.537, 0.66], [-2.547, 0.27]],
  levels: [0.27, 0.36, 0.89, 1.01],
  roof: { y: 1.18, z: -0.45, half: [0.62, 0.2, 0.98] },
  glass: [0.99, 0.4, -1.25, -1.84],
  drive: 'all',
  suspension: { stiffness: 22, compression: 2.0, relaxation: 3.0 },
  grip: { front: 1.05, rear: 1.09, handbrakeRear: 0.62 },
  steer: { max: 38 * deg, lateralLimit: 10.4 },
  engine: { redline: 6200, torque: torque(540), braking: 70, shake: 0.6 },
  gearbox: { final: 3.1, shiftTime: 0.16 },
  drag: 0.46,
});

export const SUPER = car({
  id: 'super',
  tank: 80, // litres
  range: 8, // kilometres with a full tank, scaled to a small town
  flap: [4.15, 0.76], // fuel door on the right: metres behind the front bumper, height
  name: 'Суперкар',
  about: 'Мотор за спиной, крыша по пояс. Быстрее в гараже нет ничего, а бордюры он не любит.',
  price: 90000,
  zeroToHundred: 3,
  mass: 1440,
  comHeight: 0.4,
  comForward: -0.14,
  wheelbase: 2.68,
  trackHalf: 0.82,
  wheelRadius: 0.35,
  length: 4.5,
  outline: [[2.271, 0.26], [2.224, 0.757], [2.208, 0.805], [2.173, 0.854], [2.141, 0.881], [2.018, 0.925], [1.727, 0.96], [-1.553, 0.965], [-1.882, 0.942], [-2.052, 0.918], [-2.11, 0.901], [-2.187, 0.853], [-2.21, 0.824], [-2.231, 0.75], [-2.247, 0.307]],
  levels: [0.23, 0.3, 0.78, 0.9],
  roof: { y: 0.97, z: -0.3, half: [0.48, 0.15, 0.6] },
  glass: [1.06, 0.35, -0.85, -1.5],
  drive: 'all',
  suspension: { rest: 0.26, travel: 0.11, stiffness: 48, compression: 3.0, relaxation: 4.2 },
  grip: { front: 1.2, rear: 1.27, handbrakeRear: 0.62 },
  steer: { max: 35 * deg, wheelTurns: 1.0, lateralLimit: 12.4 },
  engine: { redline: 8400, torque: [[900, 260], [2000, 420], [3500, 520], [5000, 560], [6500, 570], [7600, 530], [8500, 400]], braking: 70, shake: 1.2 },
  gearbox: { ratios: [3.2, 2.2, 1.65, 1.3, 1.06, 0.86], final: 3.5, shiftTime: 0.08 },
  drag: 0.44,
});

// The cars of Uzbek streets, of another invented make: small, plain and tireless, and one big one.
export const KARVON = car({
  id: 'karvon',
  tank: 50, // litres
  range: 13, // kilometres with a full tank, scaled to a small town
  flap: [4.02, 0.78], // fuel door on the right: metres behind the front bumper, height
  name: 'Чинор Карвон',
  about: 'Седан девяностых, на котором выучился ездить весь город. Простой, лёгкий и всё прощает.',
  price: 0,
  zeroToHundred: 10.9,
  mass: 1025,
  comHeight: 0.48,
  comForward: 0.12,
  wheelbase: 2.52,
  axles: 0.128,
  trackHalf: 0.7,
  wheelRadius: 0.29,
  length: 4.516,
  outline: [[2.279, 0.26], [2.253, 0.62], [2.23, 0.748], [2.207, 0.775], [2.131, 0.802], [1.94, 0.819], [1.543, 0.835], [0.087, 0.851], [-0.751, 0.852], [-2.138, 0.801], [-2.218, 0.774], [-2.237, 0.74], [-2.25, 0.613], [-2.255, 0.281]],
  levels: [0.25, 0.35, 0.84, 0.95],
  roof: { y: 1.08, z: -0.25, half: [0.52, 0.19, 0.76] },
  glass: [0.98, 0.36, -0.88, -1.36],
  drive: 'front',
  suspension: { stiffness: 24, lean: 0.055, compression: 1.8, relaxation: 2.7 },
  grip: { front: 0.94, rear: 0.99, handbrakeRear: 0.56 },
  steer: { max: 36 * deg, wheelTurns: 1.4, lateralLimit: 9.6 },
  engine: { redline: 6200, torque: torque(118), braking: 30, shake: 1.6 },
  gearbox: { final: 3.8 },
  drag: 0.42,
});

export const GILOS = car({
  id: 'gilos',
  tank: 35, // litres
  range: 13, // kilometres with a full tank, scaled to a small town
  flap: [3.14, 0.8], // fuel door on the right: metres behind the front bumper, height
  name: 'Чинор Гилос',
  about: 'Круглые глаза и три с половиной метра длины: самая короткая в гараже, встанет в любую щель.',
  price: 3000,
  zeroToHundred: 14.3,
  mass: 800,
  comHeight: 0.48,
  comForward: 0.1,
  wheelbase: 2.34,
  axles: -0.027,
  trackHalf: 0.64,
  wheelRadius: 0.264,
  length: 3.497,
  outline: [[1.77, 0.26], [1.746, 0.562], [1.701, 0.638], [1.656, 0.681], [1.589, 0.709], [1.472, 0.736], [1.086, 0.752], [-0.811, 0.757], [-1.336, 0.738], [-1.525, 0.719], [-1.652, 0.673], [-1.709, 0.619], [-1.732, 0.532], [-1.744, 0.281]],
  levels: [0.26, 0.36, 0.86, 0.99],
  roof: { y: 1.15, z: -0.42, half: [0.48, 0.23, 0.74] },
  glass: [0.91, 0.35, -1.25, -1.56],
  drive: 'front',
  suspension: { stiffness: 27, lean: 0.055 },
  grip: { front: 0.9, rear: 0.95, handbrakeRear: 0.55 },
  steer: { max: 37 * deg, wheelTurns: 1.35, lateralLimit: 9 },
  engine: { idle: 900, redline: 6200, torque: torque(70), braking: 22, shake: 2 },
  gearbox: { final: 4.2 },
  drag: 0.42,
});

export const NON = car({
  id: 'non',
  tank: 37, // litres
  range: 12, // kilometres with a full tank, scaled to a small town
  flap: [2.98, 0.74], // fuel door on the right: metres behind the front bumper, height
  name: 'Чинор Нон',
  about: 'Фургончик-буханка: мотор под сиденьями, двери вбок, носа почти нет. Не спешит, зато всё видно.',
  price: 5000,
  zeroToHundred: 17.2,
  mass: 870,
  comHeight: 0.5,
  comForward: 0.02,
  wheelbase: 1.84,
  axles: 0.082,
  trackHalf: 0.6,
  wheelRadius: 0.262,
  length: 3.485,
  outline: [[1.762, 0.26], [1.753, 0.517], [1.712, 0.667], [1.666, 0.685], [1.49, 0.699], [-0.316, 0.723], [-1.636, 0.681], [-1.707, 0.663], [-1.729, 0.617], [-1.74, 0.259]],
  levels: [0.26, 0.36, 0.9, 1.02],
  roof: { y: 1.4, z: -0.3, half: [0.5, 0.32, 1.05] },
  glass: [1.38, 0.96, -1.4, -1.6],
  suspension: { rest: 0.32, travel: 0.18, stiffness: 30, lean: 0.065 },
  rigidAxle: true, // a beam at the back
  grip: { front: 0.82, rear: 0.88, handbrakeRear: 0.55 },
  steer: { max: 37 * deg, wheelTurns: 1.5, lateralLimit: 7.4 },
  engine: { idle: 900, redline: 5800, torque: torque(70), braking: 24, shake: 2.2 },
  gearbox: { final: 4.9 },
  drag: 0.56,
});

export const OSMON = car({
  id: 'osmon',
  tank: 47, // litres
  range: 13, // kilometres with a full tank, scaled to a small town
  flap: [4.05, 0.85], // fuel door on the right: metres behind the front bumper, height
  name: 'Чинор Осмон',
  about: 'Высокий и просторный, любимец таксистов. Мягко едет и помещает пять человек с вещами.',
  price: 12000,
  zeroToHundred: 10.9,
  mass: 1170,
  comHeight: 0.52,
  comForward: 0.12,
  wheelbase: 2.62,
  axles: 0.059,
  trackHalf: 0.745,
  wheelRadius: 0.312,
  length: 4.479,
  outline: [[2.259, 0.26], [2.235, 0.666], [2.211, 0.76], [2.196, 0.788], [2.149, 0.823], [2.068, 0.844], [1.757, 0.867], [-0.825, 0.875], [-1.622, 0.857], [-2.021, 0.83], [-2.133, 0.809], [-2.19, 0.776], [-2.207, 0.753], [-2.22, 0.705], [-2.236, 0.281]],
  levels: [0.27, 0.37, 0.92, 1.04],
  roof: { y: 1.18, z: -0.28, half: [0.54, 0.2, 0.78] },
  glass: [1.06, 0.4, -0.93, -1.45],
  drive: 'front',
  suspension: { stiffness: 23 },
  grip: { front: 0.95, rear: 1.0, handbrakeRear: 0.58 },
  steer: { max: 37 * deg, lateralLimit: 9.6 },
  engine: { redline: 6300, torque: torque(136), braking: 32, shake: 1.2 },
  gearbox: { final: 3.8 },
  drag: 0.44,
});

export const SHAMOL = car({
  id: 'shamol',
  tank: 60, // litres
  range: 13, // kilometres with a full tank, scaled to a small town
  flap: [4.08, 0.81], // fuel door on the right: metres behind the front bumper, height
  name: 'Чинор Шамол',
  about: 'Плавные линии и фары каплями. Тише и крепче «Карвона», хорошо держит поворот.',
  price: 14000,
  zeroToHundred: 10.2,
  mass: 1235,
  comHeight: 0.5,
  comForward: 0.12,
  wheelbase: 2.6,
  axles: 0.077,
  trackHalf: 0.74,
  wheelRadius: 0.31,
  length: 4.515,
  outline: [[2.279, 0.26], [2.25, 0.657], [2.225, 0.746], [2.208, 0.775], [2.156, 0.814], [2.068, 0.836], [1.74, 0.861], [1.31, 0.868], [-0.915, 0.864], [-1.592, 0.853], [-2.096, 0.808], [-2.171, 0.781], [-2.209, 0.752], [-2.23, 0.711], [-2.246, 0.584], [-2.254, 0.282]],
  levels: [0.26, 0.36, 0.88, 0.99],
  roof: { y: 1.12, z: -0.3, half: [0.53, 0.19, 0.78] },
  glass: [0.96, 0.3, -0.94, -1.52],
  drive: 'front',
  suspension: { stiffness: 27, compression: 2, relaxation: 3 },
  grip: { front: 0.99, rear: 1.04, handbrakeRear: 0.6 },
  steer: { max: 36 * deg, lateralLimit: 10 },
  engine: { redline: 6300, torque: torque(152), braking: 34, shake: 1 },
  gearbox: { final: 3.8 },
  drag: 0.42,
});

export const SULTON = car({
  id: 'sulton',
  tank: 60, // litres
  range: 12.5, // kilometres with a full tank, scaled to a small town
  flap: [4.5, 0.815], // fuel door on the right: metres behind the front bumper, height
  name: 'Чинор Султон',
  about: 'Самый важный «Чинор»: почти пять метров, крыша одной линией, турбомотор.',
  price: 30000,
  zeroToHundred: 6.6,
  mass: 1570,
  comHeight: 0.5,
  comForward: 0.12,
  wheelbase: 2.83,
  axles: 0.066,
  trackHalf: 0.8,
  wheelRadius: 0.352,
  length: 4.922,
  outline: [[2.48, 0.26], [2.435, 0.787], [2.419, 0.826], [2.351, 0.878], [2.251, 0.901], [1.898, 0.925], [1.235, 0.932], [-1.312, 0.927], [-1.778, 0.918], [-2.262, 0.875], [-2.343, 0.853], [-2.416, 0.805], [-2.434, 0.768], [-2.451, 0.66], [-2.459, 0.273]],
  levels: [0.28, 0.37, 0.89, 1.0],
  roof: { y: 1.14, z: -0.4, half: [0.58, 0.19, 0.88] },
  glass: [0.96, 0.3, -1.05, -1.86],
  drive: 'front',
  suspension: { stiffness: 24 },
  grip: { front: 1.06, rear: 1.09, handbrakeRear: 0.62 },
  steer: { max: 37 * deg, lateralLimit: 10.4 },
  engine: { redline: 6300, torque: [[800, 160], [1500, 265], [2500, 305], [4000, 305], [5200, 285], [6000, 235], [6400, 170]], braking: 50, shake: 0.7 },
  gearbox: { final: 3.3, shiftTime: 0.18 },
  drag: 0.44,
});

// in the order of the garage: the free ones, then by price
export const CARS = [SEDAN, HATCH, U70, KARVON, GILOS, U01, NON, U09, U24, U44, OSMON, SHAMOL, SUV, PICKUP, VAN, SULTON, FRAME, EXEC, COUPE, SUPER];
export const carById = (id) => CARS.find((c) => c.id === id);
export const modelOf = (spec) => `./models/${spec.id}.glb`;

/** Horsepower at the best engine speed. */
export const power = ({ engine }) => Math.round(Math.max(...engine.torque.map(([rpm, t]) => (t * rpm) / 7024)));

/** Diameter of the circle the outer front wheel draws at full lock, metres. */
export const turningCircle = ({ wheelbase: l, steer, trackHalf }) => 2 * Math.hypot(l / Math.tan(steer.max) + trackHalf, l);

export const PAINTS = [
  ['cherry', 'Вишнёвый', 0xb01822],
  ['orange', 'Оранжевый', 0xc4501a],
  ['yellow', 'Жёлтый', 0xd9a514],
  ['green', 'Зелёный', 0x24523a],
  ['sky', 'Голубой', 0x3f7fae],
  ['navy', 'Синий', 0x163f86],
  ['white', 'Белый', 0xe8e9ea],
  ['silver', 'Серебристый', 0x9aa0a6],
  ['graphite', 'Графитовый', 0x3b4046],
  ['black', 'Чёрный', 0x0d0e10],
].map(([id, name, color]) => ({ id, name, color }));

export const RIMS = [
  ['twin', 'Двойные спицы'],
  ['star', 'Пять лучей'],
  ['steel', 'Штампованные'],
  ['aero', 'Обтекаемые'],
  ['eight', 'Восемь спиц'],
  ['multi', 'Тонкие спицы'],
  ['turbine', 'Турбина'],
  ['mesh', 'Сетка'],
].map(([id, name]) => ({ id, name }));

export const TINTS = [
  { id: 'factory', name: 'Заводские', color: 0x0b1117, opacity: 0.8, metalness: 0.1 },
  { id: 'dark', name: 'Чёрные', color: 0x040506, opacity: 0.97, metalness: 0.1 },
  { id: 'mirror', name: 'Зеркальные', color: 0x8fa3b3, opacity: 0.97, metalness: 0.95 },
];

export const RIM_COLORS = [
  ['silver', 'Серебристый', 0xc9cdd2],
  ['graphite', 'Графитовый', 0x4a4e54],
  ['black', 'Чёрный', 0x101113],
  ['bronze', 'Бронзовый', 0x8a6238],
  ['white', 'Белый', 0xe9eaea],
].map(([id, name, color]) => ({ id, name, color }));

const FIRST_LOOK = {
  sedan: { paint: 'cherry', rim: 'twin', rimColor: 'silver' },
  hatch: { paint: 'yellow', rim: 'star', rimColor: 'graphite' },
  u70: { paint: 'silver', rim: 'star', rimColor: 'silver' },
  u01: { paint: 'white', rim: 'steel', rimColor: 'silver' },
  u09: { paint: 'cherry', rim: 'steel', rimColor: 'silver' },
  u44: { paint: 'green', rim: 'steel', rimColor: 'white' },
  suv: { paint: 'green', rim: 'star', rimColor: 'silver' },
  coupe: { paint: 'orange', rim: 'twin', rimColor: 'black' },
  van: { paint: 'navy', rim: 'twin', rimColor: 'silver' },
  u24: { paint: 'white', rim: 'steel', rimColor: 'silver' },
  pickup: { paint: 'graphite', rim: 'star', rimColor: 'black' },
  frame: { paint: 'green', rim: 'star', rimColor: 'silver' },
  exec: { paint: 'navy', rim: 'twin', rimColor: 'silver' },
  super: { paint: 'yellow', rim: 'twin', rimColor: 'black' },
  karvon: { paint: 'white', rim: 'steel', rimColor: 'silver' },
  gilos: { paint: 'yellow', rim: 'steel', rimColor: 'silver' },
  non: { paint: 'white', rim: 'steel', rimColor: 'white' },
  osmon: { paint: 'silver', rim: 'star', rimColor: 'silver' },
  shamol: { paint: 'navy', rim: 'multi', rimColor: 'silver' },
  sulton: { paint: 'black', rim: 'twin', rimColor: 'silver' },
};
export const firstLook = (id) => ({ ...FIRST_LOOK[id], tint: 'factory', ...PLAIN_STYLE });

/** Names from the saved game -> what CarModel wants. */
export const lookOf = ({ paint, rim, rimColor, tint, spoiler, wrap, wrapColor, banner }) => ({
  spoiler,
  wrap,
  wrapColor: WRAP_COLORS.find((c) => c.id === wrapColor).color,
  banner: BANNERS.find((b) => b.id === banner).text,
  tint: TINTS.find((t) => t.id === tint),
  paint: PAINTS.find((p) => p.id === paint).color,
  rim,
  rimColor: RIM_COLORS.find((c) => c.id === rimColor).color,
});
