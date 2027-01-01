// Numbers that make each car drive like itself. Units: metres, kilograms, newtons, radians.
import { BANNERS, PLAIN_STYLE, WRAP_COLORS } from './styling.js';
const deg = Math.PI / 180;

/** Writes the numbers of both axles out. */
function suspension({ hz, bump, rebound, bar, ...rest }) {
  const axle = (i) => ({ hz: hz[i], bump, rebound, bar: bar[i] });
  return { ...rest, front: axle(0), rear: axle(1) };
}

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

  // hz: how quickly the body sways on the springs of an axle; bump, rebound: damping as a share of what
  // would stop it at once; bar: the anti-roll bar, as a share of the springs; up, down: metres a wheel
  // can move; centre: height of the axis it rolls around;
  // anti: share of dive and squat that the links hold; unsprung: kg of one wheel with its hub;
  // tyre: N/m of the tyre
  suspension: suspension({ hz: [1.45, 1.6], bump: 0.3, rebound: 0.5, bar: [0.9, 0.5], up: 0.08, down: 0.09, centre: [0.05, 0.1], anti: 0.35, unsprung: [42, 40], tyre: 210000 }),
  grip: { front: 1.02, rear: 1.06 },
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
function car({ engine, springs, brakes, gearbox, steer, ...rest }) {
  const { mass: m, length: l } = rest;
  return {
    ...SEDAN,
    inertia: { x: 0.075 * m * l * l, y: 0.0826 * m * l * l, z: 0.42 * m },
    ...rest,
    engine: { ...SEDAN.engine, ...engine },
    suspension: springs ? suspension(springs) : SEDAN.suspension,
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
  grip: { front: 1.0, rear: 1.05 },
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
  springs: { hz: [1.35, 1.5], bump: 0.32, rebound: 0.52, bar: [0.9, 0.5], up: 0.1, down: 0.11, centre: [0.07, 0.13], anti: 0.35, unsprung: [52, 52], tyre: 240000 },
  grip: { front: 0.96, rear: 1.0 },
  steer: { max: 36 * deg, lateralLimit: 9.6 },
  engine: { redline: 6000, torque: torque(305), braking: 60 },
  gearbox: { final: 3.9 },
  drag: 0.66,
});

const credit = (title, model, author, page) => `3D-модель: <a href="https://sketchfab.com/3d-models/${model}" target="_blank" rel="noopener">${title}</a>, автор <a href="https://sketchfab.com/${page}" target="_blank" rel="noopener">${author}</a>, лицензия <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, с изменениями.`;

export const BMW = car({
  id: 'bmw',
  tank: 59, // litres
  range: 9.5, // kilometres with a full tank, scaled to a small town
  flap: [3.88, 0.92], // fuel door on the right: metres behind the front bumper, height
  name: 'BMW M4 Competition',
  about: 'Рядная шестёрка с двумя турбинами, 510 сил и задний привод. С газом поаккуратнее: заднюю ось легко сорвать в занос.',
  // the licence of the model asks for the author's name, see CREDITS.md
  credit: '3D-модель: <a href="https://sketchfab.com/3d-models/2021-bmw-m4-competition-d3f07b471d9f4a2c9a2acf79d88a3645" target="_blank" rel="noopener">2021 BMW M4 Competition</a>, автор <a href="https://sketchfab.com/ricylegend" target="_blank" rel="noopener">Ricy</a>, лицензия <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, с изменениями.',
  price: 0,
  zeroToHundred: 3.9,
  mass: 1800,
  comHeight: 0.48,
  comForward: 0.03,
  wheelbase: 2.845,
  axles: 0.109,
  trackHalf: 0.804,
  wheelRadius: 0.344,
  length: 4.794,
  outline: [[2.396, 0.2], [2.362, 0.368], [2.242, 0.697], [2.104, 0.879], [1.959, 0.957], [1.771, 0.972], [1.092, 0.982], [-1.529, 0.976], [-1.678, 0.969], [-2.141, 0.824], [-2.171, 0.803], [-2.304, 0.648], [-2.394, 0.481]],
  levels: [0.24, 0.32, 0.8, 0.96],
  roof: { y: 1.13, z: -0.42, half: [0.52, 0.17, 0.82] },
  glass: [0.92, 0.3, -1.08, -1.8],
  springs: { hz: [1.95, 2.15], bump: 0.38, rebound: 0.62, bar: [1.0, 0.65], up: 0.07, down: 0.075, centre: [0.06, 0.11], anti: 0.35, unsprung: [44, 46], tyre: 290000 },
  grip: { front: 1.15, rear: 1.27 },
  steer: { max: 36 * deg, wheelTurns: 1.1, lateralLimit: 11.6 },
  brakes: { max: 21000, handbrake: 8800 },
  engine: { redline: 7200, torque: [[800, 279], [1500, 450], [2300, 643], [2750, 697], [5000, 697], [5500, 651], [6250, 573], [7000, 505], [7300, 420]], braking: 70, shake: 0.9 },
  gearbox: { ratios: [5.0, 3.2, 2.14, 1.72, 1.31, 1, 0.82, 0.64], reverse: 3.48, final: 3.15, shiftTime: 0.1, share: [0.7, 1] },
  drag: 0.46,
});

export const MERCEDES = car({
  id: 'mercedes',
  tank: 80, // litres
  range: 12, // kilometres with a full tank, scaled to a small town
  flap: [3.95, 0.88], // fuel door on the right: metres behind the front bumper, height
  name: 'Mercedes E-класс W212',
  about: 'Большой спокойный седан: V6 на 306 сил, задний привод и мягкая подвеска. Четыре двери, кожа и дерево в салоне.',
  credit: '3D-модель: <a href="https://sketchfab.com/3d-models/mercedes-e-class-w212-119c5e10733142b197aa53b86f6aeb04" target="_blank" rel="noopener">Mercedes E Class W212</a>, автор <a href="https://sketchfab.com/better_peter" target="_blank" rel="noopener">Peter_D</a>, лицензия <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, с изменениями.',
  price: 0,
  zeroToHundred: 6.5,
  mass: 1790,
  comHeight: 0.5,
  comForward: 0.04,
  wheelbase: 2.87,
  axles: 0.14,
  trackHalf: 0.803,
  wheelRadius: 0.33,
  length: 4.879,
  outline: [[2.433, 0.26], [2.262, 0.718], [2.202, 0.805], [2.147, 0.846], [1.967, 0.904], [1.587, 0.934], [-1.539, 0.942], [-1.929, 0.891], [-2.165, 0.844], [-2.278, 0.798], [-2.356, 0.706], [-2.399, 0.571], [-2.428, 0.335]],
  levels: [0.24, 0.34, 0.84, 1.0],
  roof: { y: 1.17, z: -0.45, half: [0.54, 0.19, 0.9] },
  glass: [0.95, 0.32, -1.2, -1.85],
  springs: { hz: [1.25, 1.4], bump: 0.35, rebound: 0.58, bar: [1.5, 0.75], up: 0.09, down: 0.095, centre: [0.06, 0.1], anti: 0.35, unsprung: [45, 43], tyre: 235000 },
  grip: { front: 1.04, rear: 1.1 },
  steer: { max: 36 * deg, wheelTurns: 1.3, lateralLimit: 10.2 },
  brakes: { max: 17600, handbrake: 8400 },
  engine: { idle: 750, redline: 6500, torque: [[750, 220], [1500, 300], [2500, 350], [3500, 370], [5250, 370], [6000, 350], [6500, 331], [6700, 260]], braking: 55, shake: 0.5 },
  gearbox: { ratios: [4.38, 2.86, 1.92, 1.37, 1, 0.82, 0.73], reverse: 3.42, final: 3.07, shiftTime: 0.2, share: [0.82, 0.9] },
  drag: 0.42,
});

export const LANDCRUISER = car({
  id: 'landcruiser',
  tank: 93, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [4.05, 1.02], // fuel door on the right: metres behind the front bumper, height
  name: 'Toyota Land Cruiser 200',
  about: 'Большой внедорожник: V8 на 309 сил, полный привод и высокая посадка. Бордюры ему нипочём, но в поворотах он кренится.',
  credit: '3D-модель: <a href="https://sketchfab.com/3d-models/toyota-land-cruiser-5d9786f638b24c8ead09bb158dc8812d" target="_blank" rel="noopener">Toyota_land_cruiser</a>, автор <a href="https://sketchfab.com/JeanWallace10" target="_blank" rel="noopener">Jean-llace cars™</a>, лицензия <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, с изменениями.',
  price: 0,
  zeroToHundred: 8.6,
  mass: 2650,
  comHeight: 0.68,
  comForward: 0.05,
  wheelbase: 2.838,
  axles: 0.119,
  trackHalf: 0.774,
  wheelRadius: 0.393,
  length: 4.99,
  outline: [[2.472, 0.333], [2.435, 0.502], [2.227, 0.879], [2.191, 0.91], [2.072, 0.946], [1.955, 0.96], [0.857, 0.98], [-1.806, 0.976], [-2.282, 0.954], [-2.343, 0.944], [-2.388, 0.91], [-2.413, 0.864], [-2.439, 0.773], [-2.464, 0.607], [-2.485, 0.356]],
  levels: [0.33, 0.45, 1.05, 1.24],
  roof: { y: 1.55, z: -0.7, half: [0.62, 0.27, 1.35] },
  glass: [1.2, 0.4, -1.95, -2.3],
  springs: { hz: [1.3, 1.42], bump: 0.36, rebound: 0.58, bar: [1.4, 0.5], up: 0.11, down: 0.125, centre: [0.1, 0.24], anti: 0.35, unsprung: [68, 82], tyre: 280000 },
  grip: { front: 0.98, rear: 1.02 },
  steer: { max: 35 * deg, wheelTurns: 1.45, lateralLimit: 8 },
  brakes: { max: 25500, handbrake: 11500 },
  drive: 'all',
  split: 0.45, // of the engine that goes to the front
  engine: { idle: 700, redline: 5800, torque: [[700, 270], [1500, 360], [2500, 410], [3400, 439], [4500, 425], [5500, 395], [5800, 360], [6000, 280]], braking: 75, shake: 0.6 },
  gearbox: { ratios: [3.33, 1.96, 1.35, 1, 0.73, 0.59], reverse: 3.06, final: 3.91, shiftTime: 0.22, share: [0.95, 1] },
  drag: 0.72,
});

export const PORSCHE = car({
  id: 'porsche',
  tank: 67, // litres
  range: 9.5, // kilometres with a full tank, scaled to a small town
  flap: [1.35, 0.95], // fuel door on the right: metres behind the front bumper, height
  name: 'Porsche 911 Turbo S',
  about: 'Мотор за задней осью, 650 сил и полный привод. Стартует быстрее всех и держится за дорогу, как приклеенный. Багажник спереди.',
  credit: credit('Porsche 911 Turbo S', 'porsche-911-turbo-s-081cf9a708bb4b8b8f14d55b56ffdfe9', '3d cars studio', '3DC_STUDIO'),
  price: 0,
  zeroToHundred: 3.1,
  mass: 1640,
  comHeight: 0.45,
  comForward: -0.1,
  wheelbase: 2.452,
  axles: 0.027,
  trackHalf: 0.782,
  wheelRadius: 0.345,
  length: 4.535,
  outline: [[2.281, 0.26], [2.187, 0.464], [1.985, 0.79], [1.914, 0.842], [1.818, 0.879], [1.663, 0.912], [-0.924, 0.95], [-1.551, 0.948], [-1.636, 0.936], [-1.899, 0.832], [-1.985, 0.787], [-2.098, 0.693], [-2.207, 0.513], [-2.252, 0.275]],
  levels: [0.22, 0.3, 0.72, 0.88],
  roof: { y: 1.05, z: -0.42, half: [0.5, 0.16, 0.75] },
  glass: [0.978, 0.228, -0.878, -1.618],
  springs: { hz: [1.85, 1.95], bump: 0.4, rebound: 0.64, bar: [0.95, 0.6], up: 0.065, down: 0.07, centre: [0.05, 0.1], anti: 0.4, unsprung: [42, 48], tyre: 300000 },
  grip: { front: 1.13, rear: 1.23 },
  steer: { max: 31 * deg, wheelTurns: 1.1, lateralLimit: 12.2 },
  brakes: { max: 20500, handbrake: 8400 },
  drive: 'all',
  split: 0.22, // of the engine that goes to the front
  engine: { idle: 800, redline: 7000, torque: [[800, 200], [1500, 480], [2200, 740], [2500, 800], [4000, 800], [5500, 780], [6750, 676], [7200, 560]], braking: 70, shake: 0.9 },
  gearbox: { ratios: [4.89, 3.17, 2.15, 1.56, 1.18, 0.94, 0.76, 0.61], reverse: 3.99, final: 3.02, shiftTime: 0.08, share: [0.62, 0.8] },
  drag: 0.48,
});

export const AUDI = car({
  id: 'audi',
  tank: 58, // litres
  range: 11.5, // kilometres with a full tank, scaled to a small town
  flap: [3.85, 0.85], // fuel door on the right: metres behind the front bumper, height
  name: 'Audi A5 Sportback',
  about: 'Пятидверное купе: 265 сил и полный привод. Цепкий и предсказуемый в любую погоду, а в багажник влезет что угодно.',
  credit: credit('Audi A5 Sportback S Line - 2021', 'audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9', 'Unn Interativa', 'unninterativa'),
  price: 0,
  zeroToHundred: 5.7,
  mass: 1610,
  comHeight: 0.49,
  comForward: 0.1,
  wheelbase: 2.792,
  axles: 0.064,
  trackHalf: 0.792,
  wheelRadius: 0.341,
  length: 4.757,
  outline: [[2.391, 0.26], [2.334, 0.451], [2.187, 0.707], [2.089, 0.806], [2.003, 0.861], [1.885, 0.905], [1.834, 0.913], [-1.395, 0.93], [-1.695, 0.915], [-1.946, 0.851], [-2.175, 0.768], [-2.213, 0.747], [-2.274, 0.671], [-2.334, 0.504], [-2.369, 0.261]],
  levels: [0.23, 0.33, 0.82, 0.97],
  roof: { y: 1.13, z: -0.45, half: [0.52, 0.17, 0.9] },
  glass: [1.089, 0.299, -1.169, -1.859],
  springs: { hz: [1.55, 1.7], bump: 0.36, rebound: 0.58, bar: [1.3, 0.75], up: 0.08, down: 0.085, centre: [0.05, 0.1], anti: 0.38, unsprung: [44, 42], tyre: 250000 },
  grip: { front: 1.06, rear: 1.1 },
  steer: { max: 35 * deg, wheelTurns: 1.2, lateralLimit: 10.8 },
  brakes: { max: 16500, handbrake: 7800 },
  drive: 'all',
  split: 0.4, // of the engine that goes to the front
  engine: { idle: 800, redline: 6500, torque: [[800, 170], [1300, 300], [1600, 370], [4300, 370], [5250, 354], [6000, 305], [6500, 270], [6700, 210]], braking: 48, shake: 0.6 },
  gearbox: { ratios: [3.19, 2.19, 1.52, 1.06, 0.74, 0.56, 0.43], reverse: 2.75, final: 5.3, shiftTime: 0.1, share: [0.72, 0.8] },
  drag: 0.42,
});

export const GT86 = car({
  id: 'gt86',
  tank: 50, // litres
  range: 10.5, // kilometres with a full tank, scaled to a small town
  flap: [3.25, 0.82], // fuel door on the right: metres behind the front bumper, height
  name: 'Toyota GT86',
  about: 'Лёгкое купе: 200 сил и задний привод. Не самое быстрое, зато послушно скользит, и на нём проще всего учиться дрифту.',
  credit: credit('Toyota GT86 3D Model (Free)', 'toyota-gt86-3d-model-free-ec05296ddf2f4c22a570512245d1fba0', 'Mpgs.studio', 'mpgs.studio'),
  price: 0,
  zeroToHundred: 7.4,
  mass: 1260,
  comHeight: 0.45,
  comForward: 0.06,
  wheelbase: 2.479,
  axles: -0.027,
  trackHalf: 0.749,
  wheelRadius: 0.314,
  length: 4.24,
  outline: [[2.131, 0.26], [1.942, 0.598], [1.816, 0.761], [1.735, 0.815], [1.592, 0.87], [1.494, 0.881], [-1.333, 0.872], [-1.54, 0.861], [-1.642, 0.838], [-1.811, 0.754], [-2.002, 0.587], [-2.038, 0.537], [-2.077, 0.426], [-2.103, 0.284]],
  levels: [0.21, 0.3, 0.72, 0.88],
  roof: { y: 1.03, z: -0.42, half: [0.48, 0.16, 0.7] },
  glass: [0.82, 0.12, -0.88, -1.61],
  springs: { hz: [1.8, 1.9], bump: 0.4, rebound: 0.62, bar: [1.1, 0.55], up: 0.07, down: 0.075, centre: [0.05, 0.1], anti: 0.38, unsprung: [36, 36], tyre: 220000 },
  grip: { front: 1.05, rear: 1.03 },
  steer: { max: 31.5 * deg, wheelTurns: 1.15, lateralLimit: 10.6 },
  brakes: { max: 13200, handbrake: 6400 },
  engine: { idle: 800, redline: 7400, torque: [[800, 100], [1500, 151], [2700, 174], [3800, 165], [5000, 178], [6400, 187], [7000, 182], [7400, 168], [7600, 128]], braking: 36, shake: 0.9 },
  gearbox: { ratios: [3.63, 2.19, 1.54, 1.21, 1, 0.77], reverse: 3.44, final: 4.1, shiftTime: 0.2 },
  drag: 0.38,
});

export const CLS = car({
  id: 'cls',
  tank: 80, // litres
  range: 10, // kilometres with a full tank, scaled to a small town
  flap: [4.05, 0.92], // fuel door on the right: metres behind the front bumper, height
  name: 'Mercedes-AMG CLS 63',
  about: 'Четырёхдверное купе с большим V8: 585 сил и полный привод. Снаружи строгий костюм, под капотом гроза.',
  credit: credit('Mercedesbenz-amg-cls', 'mercedesbenz-amg-cls-1679823c75984162b54c77b0defb72c5', 'efeekinci2k13', 'efeekinci2k13'),
  price: 0,
  zeroToHundred: 3.7,
  mass: 1870,
  comHeight: 0.5,
  comForward: 0.1,
  wheelbase: 2.938,
  axles: 0.135,
  trackHalf: 0.807,
  wheelRadius: 0.343,
  length: 4.988,
  outline: [[2.493, 0.26], [2.399, 0.538], [2.234, 0.815], [2.176, 0.869], [2.071, 0.915], [1.83, 0.936], [0.039, 0.949], [-1.633, 0.948], [-2.187, 0.832], [-2.277, 0.797], [-2.358, 0.731], [-2.407, 0.654], [-2.444, 0.543], [-2.485, 0.26]],
  levels: [0.22, 0.32, 0.86, 1.0],
  roof: { y: 1.17, z: -0.42, half: [0.53, 0.18, 0.9] },
  glass: [1.094, 0.344, -1.174, -1.904],
  springs: { hz: [1.6, 1.7], bump: 0.38, rebound: 0.6, bar: [1.2, 0.7], up: 0.08, down: 0.085, centre: [0.05, 0.1], anti: 0.4, unsprung: [46, 46], tyre: 280000 },
  grip: { front: 1.08, rear: 1.13 },
  steer: { max: 35 * deg, wheelTurns: 1.2, lateralLimit: 11 },
  brakes: { max: 20500, handbrake: 8800 },
  drive: 'all',
  split: 0.28, // of the engine that goes to the front
  engine: { idle: 700, redline: 6500, torque: [[700, 240], [1200, 520], [1750, 800], [5000, 800], [5500, 747], [6200, 610], [6500, 540], [6700, 420]], braking: 70, shake: 0.8 },
  gearbox: { ratios: [4.38, 2.86, 1.92, 1.37, 1, 0.82, 0.73], reverse: 3.42, final: 2.65, shiftTime: 0.1, share: [0.7, 0.8] },
  drag: 0.47,
});

export const ETRON = car({
  id: 'etron',
  electric: true, // the tank below is its battery, in kilowatt-hours
  tank: 84,
  range: 9, // kilometres when full, scaled to a small town
  flap: [1.25, 0.8], // charging socket on the right: metres behind the front bumper, height
  name: 'Audi RS e-tron GT',
  about: 'Электрическая: 598 сил, полный привод и почти полная тишина. Тянет сразу, без ожидания, а вместо бензина заряжается у колонки.',
  credit: credit('Audi e-Tron GT - made with Blender', 'audi-e-tron-gt-made-with-blender-a48a8c4ac4474c47b8ddf5bba754db40', 'gbarzu', 'gbarzu'),
  price: 0,
  zeroToHundred: 3.7,
  mass: 2290,
  comHeight: 0.42,
  comForward: 0.02,
  wheelbase: 2.914,
  axles: 0.04,
  trackHalf: 0.829,
  wheelRadius: 0.365,
  length: 4.989,
  outline: [[2.493, 0.26], [2.427, 0.523], [2.301, 0.742], [2.224, 0.818], [2.04, 0.938], [1.872, 0.97], [1.669, 0.978], [-1.601, 0.978], [-1.833, 0.961], [-2.013, 0.901], [-2.222, 0.8], [-2.309, 0.728], [-2.399, 0.611], [-2.448, 0.479], [-2.48, 0.293]],
  levels: [0.22, 0.32, 0.82, 0.97],
  roof: { y: 1.08, z: -0.45, half: [0.52, 0.17, 0.9] },
  glass: [1.075, 0.405, -1.245, -1.875],
  springs: { hz: [1.65, 1.72], bump: 0.4, rebound: 0.62, bar: [1.05, 0.65], up: 0.075, down: 0.08, centre: [0.05, 0.1], anti: 0.42, unsprung: [50, 50], tyre: 320000 },
  grip: { front: 1.1, rear: 1.15 },
  steer: { max: 35 * deg, wheelTurns: 1.15, lateralLimit: 11.4 },
  brakes: { max: 25500, handbrake: 10800 },
  drive: 'all',
  split: 0.36, // of the engine that goes to the front
  engine: { idle: 900, redline: 14000, torque: [[0, 600], [7000, 600], [8500, 494], [10000, 420], [12000, 350], [14000, 300], [14200, 200]], braking: 55, shake: 0.05 },
  gearbox: { ratios: [2, 1.06], reverse: 1.6, final: 7.25, shiftTime: 0.05, share: [0.92, 1] },
  drag: 0.42,
});

export const GHOST = car({
  id: 'ghost',
  tank: 82, // litres
  range: 9, // kilometres with a full tank, scaled to a small town
  flap: [4.4, 0.98], // fuel door on the right: metres behind the front bumper, height
  name: 'Rolls-Royce Ghost',
  about: 'Два с половиной тонны тишины: V12 на 571 силу, полный привод и мягкий ход. Задние двери открываются назад.',
  credit: credit('Rolls Royce Ghost', 'rolls-royce-ghost-a45a10b1225644739475f8dd541f8875', 'Jagguz_wrld', 'jagathkrishna148'),
  price: 0,
  zeroToHundred: 5.2,
  mass: 2550,
  comHeight: 0.58,
  comForward: 0.04,
  wheelbase: 3.372,
  axles: 0.11,
  trackHalf: 0.823,
  wheelRadius: 0.395,
  length: 5.546,
  outline: [[2.771, 0.26], [2.741, 0.396], [2.54, 0.745], [2.457, 0.86], [2.292, 0.953], [2.235, 0.965], [1.689, 0.985], [-1.157, 0.998], [-1.805, 0.982], [-2.011, 0.963], [-2.344, 0.867], [-2.482, 0.817], [-2.621, 0.74], [-2.703, 0.584], [-2.766, 0.263]],
  levels: [0.24, 0.36, 0.95, 1.12],
  roof: { y: 1.38, z: -0.5, half: [0.58, 0.2, 1.15] },
  glass: [1.163, 0.363, -1.483, -2.073],
  springs: { hz: [1.15, 1.25], bump: 0.34, rebound: 0.56, bar: [1.35, 0.9], up: 0.105, down: 0.11, centre: [0.06, 0.11], anti: 0.45, unsprung: [58, 58], tyre: 300000 },
  grip: { front: 0.98, rear: 1.08 },
  steer: { max: 40 * deg, wheelTurns: 1.35, lateralLimit: 8.8 },
  brakes: { max: 26500, handbrake: 11500 },
  drive: 'all',
  split: 0.34, // of the engine that goes to the front
  engine: { idle: 600, redline: 6000, torque: [[600, 380], [1000, 620], [1600, 850], [4250, 850], [5000, 802], [6000, 650], [6200, 420]], braking: 80, shake: 0.25 },
  gearbox: { ratios: [5, 3.2, 2.14, 1.72, 1.31, 1, 0.82, 0.64], reverse: 3.46, final: 2.81, shiftTime: 0.16, share: [0.62, 0.82] },
  drag: 0.56,
});

export const PHANTOM = car({
  id: 'phantom',
  tank: 90, // litres
  range: 9, // kilometres with a full tank, scaled to a small town
  flap: [4.75, 0.98], // fuel door on the right: metres behind the front bumper, height
  name: 'Rolls-Royce Phantom',
  about: 'Почти шесть метров: самая длинная в гараже, парковать её целое искусство. V12, 571 сила, задний привод.',
  credit: credit('2022 Rolls-Royce Phantom Extended Series II', '2022-rolls-royce-phantom-extended-series-ii-1923bdcbc32f442e97dd49201aa2c928', 'ig.ghazigfx', 'ig.ghazigfx'),
  price: 0,
  zeroToHundred: 5.6,
  mass: 2700,
  comHeight: 0.6,
  comForward: 0.2,
  wheelbase: 3.759,
  axles: 0.274,
  trackHalf: 0.827,
  wheelRadius: 0.396,
  length: 5.99,
  outline: [[3.001, 0.26], [2.973, 0.368], [2.884, 0.589], [2.743, 0.873], [2.675, 0.912], [2.592, 0.94], [2.515, 0.955], [2.155, 0.976], [1.298, 0.984], [-1.717, 0.984], [-1.975, 0.97], [-2.734, 0.776], [-2.816, 0.707], [-2.907, 0.512], [-2.97, 0.269]],
  levels: [0.24, 0.36, 0.97, 1.14],
  roof: { y: 1.42, z: -0.35, half: [0.58, 0.21, 1.25] },
  glass: [1.415, 0.755, -1.605, -2.145],
  springs: { hz: [1.08, 1.18], bump: 0.33, rebound: 0.55, bar: [1.3, 0.85], up: 0.11, down: 0.115, centre: [0.06, 0.11], anti: 0.45, unsprung: [60, 60], tyre: 310000 },
  grip: { front: 0.97, rear: 1.1 },
  steer: { max: 43 * deg, wheelTurns: 1.4, lateralLimit: 8.4 },
  brakes: { max: 28000, handbrake: 12000 },
  drive: 'rear',
  engine: { idle: 600, redline: 6000, torque: [[600, 400], [1000, 640], [1700, 900], [4250, 900], [5000, 802], [6000, 640], [6200, 420]], braking: 85, shake: 0.2 },
  gearbox: { ratios: [5, 3.2, 2.14, 1.72, 1.31, 1, 0.82, 0.64], reverse: 3.46, final: 2.81, shiftTime: 0.17, share: [0.68, 0.9] },
  drag: 0.6,
});

export const INNOVA = car({
  id: 'innova',
  tank: 52, // litres
  range: 12, // kilometres with a full tank, scaled to a small town
  flap: [4.0, 0.95], // fuel door on the right: metres behind the front bumper, height
  name: 'Toyota Innova Zenix',
  about: 'Семейный гибрид на семь мест с красной кожей и стеклянной крышей. 186 сил, передний привод, бензина почти не просит.',
  credit: credit('Toyota Kijang Innova Zenix 2023 (highpoly)', 'toyota-kijang-innova-zenix-2023-highpoly-c8e1bbc9292b4e198dba839c32f02fa9', '3dShowroom', '3dshowroom'),
  price: 0,
  zeroToHundred: 9.2,
  mass: 1670,
  comHeight: 0.62,
  comForward: 0.18,
  wheelbase: 2.854,
  axles: 0.022,
  trackHalf: 0.772,
  wheelRadius: 0.336,
  length: 4.755,
  outline: [[2.378, 0.26], [2.353, 0.451], [2.316, 0.562], [2.204, 0.733], [2.108, 0.84], [2.044, 0.876], [1.849, 0.91], [1.613, 0.92], [-1.291, 0.924], [-1.808, 0.917], [-1.947, 0.903], [-2.157, 0.864], [-2.206, 0.845], [-2.273, 0.792], [-2.305, 0.745], [-2.36, 0.487], [-2.372, 0.26]],
  levels: [0.25, 0.36, 0.98, 1.16],
  roof: { y: 1.5, z: -0.7, half: [0.6, 0.23, 1.25] },
  glass: [1.228, 0.538, -2.08, -2.288],
  springs: { hz: [1.35, 1.45], bump: 0.33, rebound: 0.55, bar: [0.95, 0.5], up: 0.09, down: 0.1, centre: [0.08, 0.13], anti: 0.3, unsprung: [40, 38], tyre: 220000 },
  grip: { front: 0.92, rear: 0.96 },
  steer: { max: 36 * deg, wheelTurns: 1.45, lateralLimit: 7.4 },
  brakes: { max: 15500, handbrake: 7400 },
  drive: 'front',
  engine: { idle: 750, redline: 6600, torque: [[750, 162], [1500, 207], [3000, 229], [4400, 229], [5600, 216], [6600, 190], [6800, 124]], braking: 40, shake: 0.7 },
  gearbox: { ratios: [3.8, 2.35, 1.6, 1.2, 0.95, 0.76], reverse: 3.4, final: 3.95, shiftTime: 0.14 },
  drag: 0.5,
});

export const R8 = car({
  id: 'r8',
  tank: 73, // litres
  range: 9, // kilometres with a full tank, scaled to a small town
  flap: [2.98, 0.84], // fuel door on the right: metres behind the front bumper, height
  name: 'Audi R8 V10',
  about: 'Мотор V10 стоит за сиденьями, под стеклом. 620 сил, полный привод и широкий обвес. Быстро меняет направление и громко поёт на высоких оборотах.',
  credit: `${credit('Audi R8', 'audi-r8-e17e438f076f4427a58d93aa779edaed', 'wallon', 'realwallon')} ${credit('Audi A5 Sportback S Line - 2021', 'audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9', 'Unn Interativa', 'unninterativa').replace('3D-модель', 'Салон')}`,
  price: 0,
  zeroToHundred: 3.2,
  mass: 1660,
  comHeight: 0.42,
  comForward: -0.2,
  wheelbase: 2.575,
  axles: -0.193,
  trackHalf: 0.833,
  wheelRadius: 0.347,
  length: 4.43,
  outline: [[2.09, 0.26], [1.85, 0.711], [1.479, 0.952], [1.356, 0.968], [-1.268, 1.03], [-1.731, 1.025], [-2.027, 0.764], [-2.084, 0.677], [-2.135, 0.546], [-2.201, 0.327]],
  levels: [0.2, 0.3, 0.68, 0.84],
  roof: { y: 1, z: -0.28, half: [0.5, 0.16, 0.62] },
  glass: [1.105, 0.395, -0.785, -1.705],
  springs: { hz: [1.95, 2.05], bump: 0.42, rebound: 0.64, bar: [1, 0.7], up: 0.06, down: 0.065, centre: [0.045, 0.09], anti: 0.4, unsprung: [42, 46], tyre: 300000 },
  grip: { front: 1.16, rear: 1.22 },
  steer: { max: 33 * deg, wheelTurns: 1.1, lateralLimit: 12.4 },
  brakes: { max: 20800, handbrake: 8600 },
  drive: 'all',
  split: 0.2, // of the engine that goes to the front
  engine: { idle: 900, redline: 8500, torque: [[900, 300], [2000, 440], [3500, 520], [5000, 560], [6600, 580], [8000, 542], [8500, 470], [8700, 330]], braking: 62, shake: 0.7 },
  gearbox: { ratios: [3.69, 2.24, 1.6, 1.23, 0.96, 0.77, 0.62], reverse: 3.2, final: 4.0, shiftTime: 0.08, share: [0.85, 1] },
  drag: 0.47,
});

export const MUSTANG = car({
  id: 'mustang',
  tank: 76, // litres
  range: 8, // kilometres with a full tank, scaled to a small town
  flap: [4.3, 0.82], // fuel door on the right: metres behind the front bumper, height
  name: 'Ford Mustang Mach 1',
  about: 'Классика 1969 года. Большой V8 под капотом, 340 сил и задний привод. Кузов заметно кренится, а зад легко уходит в занос, поэтому газ нажимайте плавно.',
  credit: credit('Ford Mustang Mach 1', 'ford-mustang-mach-1-fd8d342bb5ad45a999c5908fa0311b58', 'BaldGuyMartin', 'BaldGuyMartin'),
  price: 0,
  zeroToHundred: 6.2,
  mass: 1560,
  comHeight: 0.52,
  comForward: 0.12,
  wheelbase: 2.735,
  axles: 0.052,
  trackHalf: 0.78,
  wheelRadius: 0.333,
  length: 4.76,
  outline: [[2.353, 0.26], [2.261, 0.742], [2.225, 0.822], [2.142, 0.958], [-0.905, 0.979], [-1.67, 0.966], [-2.274, 0.921], [-2.365, 0.889]],
  levels: [0.23, 0.32, 0.72, 0.9],
  roof: { y: 1.1, z: -0.3, half: [0.52, 0.17, 0.68] },
  glass: [0.65, 0.29, -0.78, -1.66],
  springs: { hz: [1.45, 1.55], bump: 0.34, rebound: 0.56, bar: [0.9, 0.35], up: 0.08, down: 0.09, centre: [0.06, 0.16], anti: 0.28, unsprung: [44, 62], tyre: 220000 },
  grip: { front: 0.98, rear: 1.0 },
  steer: { max: 34 * deg, wheelTurns: 1.5, lateralLimit: 9.2 },
  brakes: { max: 15200, handbrake: 7200 },
  engine: { idle: 750, redline: 5800, torque: [[750, 380], [1600, 500], [2600, 565], [3400, 590], [4200, 555], [5200, 459], [5800, 360], [6000, 250]], braking: 72, shake: 1.6 },
  gearbox: { ratios: [2.78, 1.93, 1.36, 1], reverse: 2.78, final: 3.0, shiftTime: 0.28, share: [0.66, 0.92] },
  drag: 0.74,
});

export const SUPRA = car({
  id: 'supra',
  tank: 70, // litres
  range: 9.5, // kilometres with a full tank, scaled to a small town
  flap: [3.75, 0.8], // fuel door on the right: metres behind the front bumper, height
  name: 'Toyota Supra',
  about: 'Легенда девяностых, 1994 год. Рядная «шестёрка» с двумя турбинами: 330 сил и задний привод. Держит дорогу крепко, а на ручнике красиво уходит в занос.',
  credit: credit('Toyota Supra MK IV (1994)', 'toyota-supra-mk-iv-1994-eb9bb1eb41db431cb078088ae1ce45f8', 'Martin Trafas', 'TinoD2').replace('</a>, лицензия', '</a>, салон из <a href="https://sketchfab.com/3d-models/audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9" target="_blank" rel="noopener">Audi A5 Sportback S Line - 2021</a>, автор Unn Interativa, лицензия'),
  price: 0,
  zeroToHundred: 5.1,
  mass: 1550,
  comHeight: 0.48,
  comForward: 0.05,
  wheelbase: 2.541,
  axles: 0.03,
  trackHalf: 0.745,
  wheelRadius: 0.334,
  length: 4.515,
  outline: [[2.268, 0.26], [2.197, 0.477], [2.127, 0.592], [2.017, 0.706], [1.786, 0.83], [1.705, 0.859], [1.144, 0.902], [-1.466, 0.899], [-1.639, 0.881], [-1.854, 0.799], [-2.095, 0.683], [-2.163, 0.614], [-2.2, 0.536], [-2.238, 0.377], [-2.247, 0.259]],
  levels: [0.23, 0.3, 0.68, 0.88],
  roof: { y: 1.08, z: -0.45, half: [0.52, 0.17, 0.75] },
  glass: [0.77, 0.05, -0.92, -1.78],
  springs: { hz: [1.75, 1.85], bump: 0.4, rebound: 0.62, bar: [1.1, 0.5], up: 0.07, down: 0.075, centre: [0.05, 0.11], anti: 0.36, unsprung: [40, 42], tyre: 225000 },
  grip: { front: 1.08, rear: 1.09 },
  steer: { max: 32 * deg, wheelTurns: 1.2, lateralLimit: 10.8 },
  brakes: { max: 16400, handbrake: 7600 },
  engine: { idle: 750, redline: 6800, torque: [[750, 194], [1500, 313], [2500, 421], [4000, 475], [5000, 459], [5700, 407], [6400, 355], [6800, 310], [7000, 210]], braking: 48, shake: 0.7 },
  gearbox: { ratios: [3.83, 2.36, 1.69, 1.31, 1, 0.79], reverse: 3.28, final: 3.27, shiftTime: 0.2, share: [0.87, 1] },
  drag: 0.47,
});

export const GALLARDO = car({
  id: 'gallardo',
  tank: 80, // litres
  range: 8.5, // kilometres with a full tank, scaled to a small town
  flap: [2.99, 0.84], // fuel door on the right: metres behind the front bumper, height
  name: 'Lamborghini Gallardo',
  about: 'Итальянский клин 2010 года. Мотор V10 под стеклом за спиной, 560 сил и полный привод. Низкий, острый в поворотах и очень громкий.',
  credit: credit('Lamborghini Gallardo 2010', 'lamborghini-gallardo-2010-ff0eb2242d0e42eb8b7034b4db639e56', 'temp0.crazy', 'temp0.crazy').replace('</a>, лицензия', '</a>, салон из <a href="https://sketchfab.com/3d-models/audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9" target="_blank" rel="noopener">Audi A5 Sportback S Line - 2021</a>, автор Unn Interativa, лицензия'),
  price: 0,
  zeroToHundred: 3.7,
  mass: 1520,
  comHeight: 0.41,
  comForward: -0.17,
  wheelbase: 2.542,
  axles: -0.165,
  trackHalf: 0.806,
  wheelRadius: 0.321,
  length: 4.345,
  outline: [[2.162, 0.05], [2.13, 0.3], [1.955, 0.76], [1.836, 0.83], [1.708, 0.885], [1.52, 0.94], [1.261, 0.944], [-1.775, 0.935], [-1.87, 0.925], [-2.047, 0.8], [-2.138, 0.5], [-2.159, 0.3]],
  levels: [0.2, 0.3, 0.66, 0.82],
  roof: { y: 0.97, z: -0.25, half: [0.5, 0.15, 0.55] },
  glass: [1.35, 0.29, -0.71, -0.79],
  springs: { hz: [1.95, 2.05], bump: 0.42, rebound: 0.64, bar: [1, 0.7], up: 0.06, down: 0.065, centre: [0.045, 0.09], anti: 0.4, unsprung: [40, 44], tyre: 290000 },
  grip: { front: 1.15, rear: 1.21 },
  steer: { max: 33 * deg, wheelTurns: 1.1, lateralLimit: 12.2 },
  brakes: { max: 18800, handbrake: 8000 },
  drive: 'all',
  split: 0.2, // of the engine that goes to the front
  engine: { idle: 900, redline: 8300, torque: [[900, 290], [2000, 420], [3500, 490], [5000, 525], [6500, 540], [8000, 490], [8300, 440], [8500, 310]], braking: 62, shake: 0.8 },
  gearbox: { ratios: [3.09, 2.11, 1.57, 1.24, 0.98, 0.77], reverse: 2.9, final: 4.1, shiftTime: 0.12, share: [0.72, 0.95] },
  drag: 0.45,
});

export const MALIBU = car({
  id: 'malibu',
  tank: 60, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [3.9, 0.88], // fuel door on the right: metres behind the front bumper, height
  name: 'Chevrolet Malibu',
  about: 'Большой седан 2021 года, в Узбекистане его знают все. Турбомотор 2.0 на 250 сил, передний привод и мягкий, тихий ход.',
  credit: credit('2021 Chevrolet Malibu 2LZ Premier', '2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424', 'twr422', 'twr422'),
  price: 0,
  zeroToHundred: 6.9,
  mass: 1530,
  comHeight: 0.53,
  comForward: 0.2,
  wheelbase: 2.87,
  axles: 0.007,
  trackHalf: 0.811,
  wheelRadius: 0.348,
  length: 4.935,
  outline: [[2.457, 0.26], [2.255, 0.648], [2.146, 0.795], [2.11, 0.824], [2.012, 0.871], [1.795, 0.918], [-1.119, 0.928], [-1.832, 0.913], [-2.15, 0.834], [-2.345, 0.761], [-2.372, 0.737], [-2.404, 0.673], [-2.431, 0.572], [-2.461, 0.28]],
  levels: [0.22, 0.32, 0.84, 1.0],
  roof: { y: 1.206, z: -0.49, half: [0.55, 0.17, 1.023] },
  glass: [1.168, 0.378, -1.308, -2.038],
  springs: { hz: [1.4, 1.55], bump: 0.32, rebound: 0.54, bar: [1.1, 0.65], up: 0.09, down: 0.095, centre: [0.06, 0.11], anti: 0.36, unsprung: [44, 40], tyre: 240000 },
  grip: { front: 1.05, rear: 1.05 },
  steer: { max: 35 * deg, wheelTurns: 1.25, lateralLimit: 10 },
  brakes: { max: 15200, handbrake: 8600 },
  drive: 'front',
  engine: { idle: 750, redline: 6400, torque: [[750, 160], [1300, 290], [1700, 350], [4400, 353], [5300, 335], [6000, 285], [6400, 245], [6600, 190]], braking: 46, shake: 0.65 },
  gearbox: { ratios: [4.69, 3.31, 3.01, 2.45, 1.92, 1.45, 1, 0.75, 0.62], reverse: 2.96, final: 3.17, shiftTime: 0.18, share: [0.7, 0.82] },
  drag: 0.44,
});

export const GENTRA = car({
  id: 'gentra',
  tank: 60, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [3.6, 0.82], // fuel door on the right: metres behind the front bumper, height
  name: 'Chevrolet Gentra',
  about: 'Самая народная машина Узбекистана. Мотор 1.5 на 105 сил, передний привод: едет спокойно, зато проходит везде и прощает ошибки.',
  credit: credit('Gentra', 'gentra-99f158337e2741ac9af2848675f9128a', 'uzb_rx7', 'uzbek_supra').replace('</a>, лицензия', '</a>, шины из <a href="https://sketchfab.com/3d-models/chevrolet-cobalt-ltz-2014-f91cbef731444f939e263041400216ca" target="_blank" rel="noopener">Chevrolet Cobalt LTZ 2014</a>, автор <a href="https://sketchfab.com/qsardor57913" target="_blank" rel="noopener">Q.SARDOR</a>, эмблема из <a href="https://sketchfab.com/3d-models/2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424" target="_blank" rel="noopener">2021 Chevrolet Malibu 2LZ Premier</a>, автор <a href="https://sketchfab.com/twr422" target="_blank" rel="noopener">twr422</a>, лицензия'),
  price: 0,
  zeroToHundred: 12.0,
  mass: 1245,
  comHeight: 0.5,
  comForward: 0.26,
  wheelbase: 2.612,
  axles: 0.106,
  trackHalf: 0.728,
  wheelRadius: 0.306,
  length: 4.515,
  outline: [[2.256, 0.26], [2.186, 0.496], [2.144, 0.605], [2.112, 0.656], [2.062, 0.701], [1.949, 0.766], [1.754, 0.817], [1.347, 0.852], [-1.184, 0.847], [-1.43, 0.838], [-1.924, 0.747], [-2.065, 0.703], [-2.119, 0.667], [-2.139, 0.636], [-2.204, 0.446], [-2.227, 0.275]],
  levels: [0.2, 0.3, 0.76, 0.93],
  roof: { y: 1.122, z: -0.372, half: [0.45, 0.17, 0.86] },
  glass: [1.078, 0.378, -1.088, -1.698],
  springs: { hz: [1.45, 1.6], bump: 0.33, rebound: 0.55, bar: [0.9, 0.45], up: 0.085, down: 0.09, centre: [0.06, 0.11], anti: 0.35, unsprung: [36, 34], tyre: 200000 },
  grip: { front: 0.97, rear: 1.03 },
  steer: { max: 34 * deg, wheelTurns: 1.35, lateralLimit: 8.8 },
  brakes: { max: 11800, handbrake: 6200 },
  drive: 'front',
  engine: { idle: 800, redline: 6300, torque: [[800, 85], [1500, 118], [2500, 133], [3800, 141], [5000, 134], [5800, 127], [6300, 108], [6500, 80]], braking: 34, shake: 0.9 },
  gearbox: { ratios: [4.449, 2.908, 1.893, 1.446, 1, 0.742], reverse: 2.871, final: 3.94, shiftTime: 0.28, share: [0.66, 0.88] },
  drag: 0.4,
});

export const COBALT = car({
  id: 'cobalt',
  tank: 54, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [3.55, 0.84], // fuel door on the right: metres behind the front bumper, height
  name: 'Chevrolet Cobalt',
  about: 'Седан из Асаки на каждый день. Мотор 1.5 на 106 сил, автомат на шесть передач и мягкая подвеска: ямы проходит спокойно.',
  credit: credit('Chevrolet Cobalt LTZ 2014', 'chevrolet-cobalt-ltz-2014-f91cbef731444f939e263041400216ca', 'Q.SARDOR', 'qsardor57913').replace('</a>, лицензия', '</a>, салон и эмблема из <a href="https://sketchfab.com/3d-models/2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424" target="_blank" rel="noopener">2021 Chevrolet Malibu 2LZ Premier</a>, автор <a href="https://sketchfab.com/twr422" target="_blank" rel="noopener">twr422</a>, лицензия'),
  price: 0,
  zeroToHundred: 11.7,
  mass: 1146,
  comHeight: 0.52,
  comForward: 0.24,
  wheelbase: 2.688,
  axles: 0.018,
  trackHalf: 0.743,
  wheelRadius: 0.322,
  length: 4.479,
  outline: [[2.249, 0.26], [2.208, 0.438], [2.148, 0.575], [2.036, 0.716], [1.95, 0.775], [1.764, 0.841], [-1.648, 0.846], [-1.875, 0.825], [-2.034, 0.799], [-2.083, 0.782], [-2.147, 0.736], [-2.182, 0.675], [-2.199, 0.615], [-2.238, 0.26]],
  levels: [0.22, 0.31, 0.76, 0.93],
  roof: { y: 1.155, z: -0.342, half: [0.41, 0.17, 0.963] },
  glass: [1.28, 0.44, -1.18, -1.75],
  springs: { hz: [1.42, 1.58], bump: 0.33, rebound: 0.55, bar: [0.9, 0.45], up: 0.09, down: 0.09, centre: [0.07, 0.12], anti: 0.35, unsprung: [36, 34], tyre: 200000 },
  grip: { front: 0.97, rear: 1.03 },
  steer: { max: 34 * deg, wheelTurns: 1.35, lateralLimit: 8.8 },
  brakes: { max: 10900, handbrake: 5700 },
  drive: 'front',
  engine: { idle: 800, redline: 6300, torque: [[800, 80], [1500, 110], [2500, 123], [4000, 129], [5000, 126], [5800, 122], [6300, 103], [6500, 76]], braking: 33, shake: 0.9 },
  gearbox: { ratios: [4.449, 2.908, 1.893, 1.446, 1, 0.742], reverse: 2.871, final: 3.94, shiftTime: 0.28, share: [0.66, 0.88] },
  drag: 0.41,
});

export const M8 = car({
  id: 'm8',
  tank: 68, // litres
  range: 9, // kilometres with a full tank, scaled to a small town
  flap: [3.8, 0.9], // fuel door on the right: metres behind the front bumper, height
  name: 'BMW M8 Competition',
  about: 'Большое купе с мотором V8 на 625 сил. Полный привод отдаёт больше силы назад, поэтому разгон мощный, а корму можно повести.',
  credit: credit('BMW M8 F92 Coupé Competition', 'bmw-m8-f92-coupe-competition-25d5b4f6d13e4217afa09bbf89f8d993', 'kevin (ケビン)', 'sohyalebret'),
  price: 0,
  zeroToHundred: 3.3,
  mass: 1960,
  comHeight: 0.47,
  comForward: 0.1,
  wheelbase: 2.811,
  axles: 0.078,
  trackHalf: 0.788,
  wheelRadius: 0.348,
  length: 4.867,
  outline: [[2.446, 0.26], [2.204, 0.787], [2.146, 0.835], [1.966, 0.906], [1.887, 0.925], [1.717, 0.94], [-1.39, 0.944], [-1.616, 0.935], [-2.14, 0.841], [-2.165, 0.83], [-2.316, 0.663], [-2.334, 0.629], [-2.38, 0.374], [-2.39, 0.268]],
  levels: [0.22, 0.31, 0.78, 0.94],
  roof: { y: 1.089, z: -0.485, half: [0.52, 0.17, 0.849] },
  glass: [0.814, 0.394, -1.164, -1.824],
  springs: { hz: [1.7, 1.8], bump: 0.4, rebound: 0.62, bar: [1.05, 0.65], up: 0.07, down: 0.075, centre: [0.05, 0.1], anti: 0.4, unsprung: [48, 48], tyre: 310000 },
  grip: { front: 1.12, rear: 1.2 },
  steer: { max: 35 * deg, wheelTurns: 1.15, lateralLimit: 11.7 },
  brakes: { max: 22800, handbrake: 9600 },
  drive: 'all',
  split: 0.4, // of the engine that goes to the front
  engine: { idle: 750, redline: 7000, torque: [[750, 260], [1300, 560], [1800, 750], [5600, 750], [6000, 728], [6600, 640], [7000, 560], [7200, 400]], braking: 70, shake: 0.7 },
  gearbox: { ratios: [5, 3.2, 2.143, 1.72, 1.313, 1, 0.823, 0.64], reverse: 3.478, final: 3.154, shiftTime: 0.1, share: [0.8, 0.95] },
  drag: 0.48,
});

export const HILUX = car({
  id: 'hilux',
  tank: 80, // litres
  range: 11, // kilometres with a full tank, scaled to a small town
  flap: [3.9, 1.05], // fuel door on the right: metres behind the front bumper, height
  name: 'Toyota Hilux',
  about: 'Рамный пикап 2022 года с открывающимся кузовом. Дизель 2.8 на 204 силы и полный привод: бордюры и просёлок ему нипочём.',
  credit: credit('2022 Toyota Hilux', '2022-toyota-hilux-82bd37c5065040098fb0b86e07fcb959', 'BHP3D', 'BHP3D'),
  price: 0,
  zeroToHundred: 10.4,
  mass: 2110,
  comHeight: 0.7,
  comForward: 0.25,
  wheelbase: 3.083,
  axles: 0.134,
  trackHalf: 0.79,
  wheelRadius: 0.382,
  length: 5.325,
  outline: [[2.671, 0.26], [2.638, 0.405], [2.615, 0.458], [2.372, 0.804], [2.119, 0.94], [1.894, 0.959], [-1.74, 0.958], [-2.513, 0.873], [-2.549, 0.858], [-2.578, 0.834], [-2.609, 0.779], [-2.629, 0.696], [-2.668, 0.26]],
  levels: [0.42, 0.52, 1.06, 1.26],
  roof: { y: 1.505, z: 0.028, half: [0.52, 0.17, 0.761] },
  glass: [1.353, 0.703, -0.883, -0.903],
  springs: { hz: [1.45, 1.7], bump: 0.36, rebound: 0.58, bar: [1.2, 0.5], up: 0.11, down: 0.115, centre: [0.09, 0.2], anti: 0.4, unsprung: [58, 66], tyre: 260000 },
  grip: { front: 0.95, rear: 0.99 },
  steer: { max: 36 * deg, wheelTurns: 1.5, lateralLimit: 8 },
  brakes: { max: 18600, handbrake: 12800 },
  drive: 'all',
  split: 0.4, // of the engine that goes to the front
  engine: { idle: 750, redline: 4400, torque: [[750, 190], [1200, 320], [1600, 435], [2800, 438], [3400, 378], [4000, 300], [4400, 240], [4600, 170]], braking: 78, shake: 1.1 },
  gearbox: { ratios: [3.6, 2.09, 1.488, 1, 0.687, 0.58], reverse: 3.732, final: 3.91, shiftTime: 0.25, share: [0.74, 0.9] },
  drag: 0.78,
});

// the garage: the first one is where everybody starts. A new car goes in here
export const CARS = [BMW, COBALT, GENTRA, MALIBU, M8, HILUX, MERCEDES, LANDCRUISER, PORSCHE, AUDI, GT86, CLS, ETRON, GHOST, PHANTOM, INNOVA, R8, MUSTANG, SUPRA, GALLARDO];
// what the others drive in the races: only numbers, they look like the cars in the car park
const RIVALS = [SEDAN, HATCH, SUV];
export const carById = (id) => [...CARS, ...RIVALS].find((c) => c.id === id);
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
  ['blue', 'Синий', 0x0b4fc0],
  ['navy', 'Тёмно-синий', 0x122c5c],
  ['lime', 'Салатовый', 0x9dbb2c],
  ['white', 'Белый', 0xe8e9ea],
  ['silver', 'Серебристый', 0x9aa0a6],
  ['graphite', 'Графитовый', 0x3b4046],
  ['black', 'Чёрный', 0x0d0e10],
].map(([id, name, color]) => ({ id, name, color }));

export const RIMS = [
  ['m4', 'Кованые M', 'bmw'], // comes with one car and fits no other
  ['e', 'Заводские', 'mercedes'],
  ['lc', 'Заводские', 'landcruiser'],
  ['turbo', 'Заводские', 'porsche'],
  ['sline', 'Заводские', 'audi'],
  ['gt', 'Заводские', 'gt86'],
  ['amg', 'Заводские', 'cls'],
  ['gtx', 'Заводские', 'etron'],
  ['comb', 'Заводские', 'ghost'],
  ['disc', 'Заводские', 'phantom'],
  ['zenix', 'Заводские', 'innova'],
  ['six', 'Заводские', 'r8'],
  ['magnum', 'Заводские', 'mustang'],
  ['supra', 'Заводские', 'supra'],
  ['cross', 'Заводские', 'gallardo'],
  ['facet', 'Заводские', 'malibu'],
  ['fan', 'Заводские', 'gentra'],
  ['twelve', 'Заводские', 'cobalt'],
  ['blade', 'Заводские', 'm8'],
  ['duo', 'Заводские', 'hilux'],
  ['twin', 'Двойные спицы'],
  ['star', 'Пять лучей'],
  ['steel', 'Штампованные'],
  ['aero', 'Обтекаемые'],
  ['eight', 'Восемь спиц'],
  ['multi', 'Тонкие спицы'],
  ['turbine', 'Турбина'],
  ['mesh', 'Сетка'],
].map(([id, name, only]) => ({ id, name, only }));
export const rimsOf = (id) => RIMS.filter((r) => !r.only || r.only === id);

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
  bmw: { paint: 'blue', rim: 'm4', rimColor: 'black' },
  mercedes: { paint: 'silver', rim: 'e', rimColor: 'silver' },
  landcruiser: { paint: 'white', rim: 'lc', rimColor: 'silver' },
  porsche: { paint: 'silver', rim: 'turbo', rimColor: 'silver' },
  audi: { paint: 'cherry', rim: 'sline', rimColor: 'silver' },
  gt86: { paint: 'orange', rim: 'gt', rimColor: 'graphite' },
  cls: { paint: 'graphite', rim: 'amg', rimColor: 'silver' },
  etron: { paint: 'white', rim: 'gtx', rimColor: 'silver' },
  ghost: { paint: 'white', rim: 'comb', rimColor: 'silver' },
  phantom: { paint: 'black', rim: 'disc', rimColor: 'silver' },
  innova: { paint: 'cherry', rim: 'zenix', rimColor: 'silver' },
  r8: { paint: 'yellow', rim: 'six', rimColor: 'graphite' },
  mustang: { paint: 'blue', rim: 'magnum', rimColor: 'silver' },
  supra: { paint: 'cherry', rim: 'supra', rimColor: 'silver' },
  gallardo: { paint: 'orange', rim: 'cross', rimColor: 'black' },
  malibu: { paint: 'navy', rim: 'facet', rimColor: 'silver' },
  gentra: { paint: 'white', rim: 'fan', rimColor: 'silver' },
  cobalt: { paint: 'silver', rim: 'twelve', rimColor: 'silver' },
  m8: { paint: 'navy', rim: 'blade', rimColor: 'black' },
  hilux: { paint: 'cherry', rim: 'duo', rimColor: 'silver' },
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
