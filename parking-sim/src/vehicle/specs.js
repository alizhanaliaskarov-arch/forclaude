// Numbers that make each car drive like itself. Units: metres, kilograms, newtons, radians.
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
  comForward: 0.06,
  inertia: { x: 2450, y: 2700, z: 620 }, // pitch, yaw, roll

  wheelbase: 2.8,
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
    stiffness: 30, // per kg of car mass and wheel: about 1.7 Hz body bounce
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
    voice: 1, // pitch of its sound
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
  engine: { redline: 6300, torque: torque(168), braking: 36, voice: 1.12 },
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
  suspension: { rest: 0.34, travel: 0.2, stiffness: 25 },
  grip: { front: 0.96, rear: 1.0, handbrakeRear: 0.62 },
  steer: { max: 36 * deg, lateralLimit: 9.6 },
  engine: { redline: 6000, torque: torque(305), braking: 60, voice: 0.86 },
  gearbox: { final: 3.9 },
  drag: 0.66,
});

export const COUPE = car({
  id: 'coupe',
  tank: 55, // litres
  range: 9.5, // kilometres with a full tank, scaled to a small town
  flap: [4.05, 0.79], // fuel door on the right: metres behind the front bumper, height
  name: 'Купе',
  about: 'Низкое и очень резвое. Разгоняется быстрее всех, поэтому с газом осторожнее.',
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
  engine: { redline: 7200, torque: [[800, 220], [1500, 330], [2500, 410], [4000, 430], [5500, 420], [6500, 380], [7300, 280]], braking: 60, voice: 1.0 },
  gearbox: { ratios: [3.3, 2.1, 1.5, 1.15, 0.9, 0.72], final: 3.2, shiftTime: 0.12 },
  drag: 0.42,
});

export const VAN = car({
  id: 'van',
  tank: 60, // litres
  range: 11.5, // kilometres with a full tank, scaled to a small town
  flap: [4.45, 0.83], // fuel door on the right: metres behind the front bumper, height
  name: 'Минивэн',
  about: 'Самый длинный. Зато колёса выворачиваются сильнее, чем у остальных.',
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
  suspension: { stiffness: 27 },
  grip: { front: 0.97, rear: 1.02, handbrakeRear: 0.6 },
  steer: { max: 39 * deg, lateralLimit: 9.6 },
  engine: { redline: 6000, torque: torque(245), braking: 55, voice: 0.92 },
  gearbox: { final: 3.8 },
  drag: 0.68,
});

export const CARS = [SEDAN, HATCH, SUV, VAN, COUPE]; // in the order of the garage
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
  ['twin', 'Двойные спицы', 0],
  ['star', 'Пять лучей', 0],
  ['aero', 'Обтекаемые', 2000],
  ['multi', 'Тонкие спицы', 3500],
  ['turbine', 'Турбина', 5000],
  ['mesh', 'Сетка', 7000],
].map(([id, name, price]) => ({ id, name, price }));

export const TINTS = [
  { id: 'factory', name: 'Заводские', price: 0, color: 0x0b1117, opacity: 0.8, metalness: 0.1 },
  { id: 'dark', name: 'Чёрные', price: 1000, color: 0x040506, opacity: 0.97, metalness: 0.1 },
  { id: 'mirror', name: 'Зеркальные', price: 3000, color: 0x8fa3b3, opacity: 0.97, metalness: 0.95 },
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
  suv: { paint: 'green', rim: 'star', rimColor: 'silver' },
  coupe: { paint: 'orange', rim: 'twin', rimColor: 'black' },
  van: { paint: 'navy', rim: 'twin', rimColor: 'silver' },
};
export const firstLook = (id) => ({ ...FIRST_LOOK[id], tint: 'factory' });

/** Names from the saved game -> what CarModel wants. */
export const lookOf = ({ paint, rim, rimColor, tint }) => ({
  tint: TINTS.find((t) => t.id === tint),
  paint: PAINTS.find((p) => p.id === paint).color,
  rim,
  rimColor: RIM_COLORS.find((c) => c.id === rimColor).color,
});
