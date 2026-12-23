// Numbers that make a car drive like itself. Units: metres, kilograms, newtons, radians.
export const SEDAN = {
  name: 'Седан 2.0',
  model: './models/sedan.glb',
  paint: 0xb01822,
  mass: 1480,
  comHeight: 0.5, // centre of mass above the ground
  comForward: 0.06,
  inertia: { x: 2450, y: 2700, z: 620 }, // pitch, yaw, roll

  wheelbase: 2.8,
  trackHalf: 0.79,
  wheelRadius: 0.335,
  length: 4.7,
  // plan view of the bodywork without the door mirrors: [z, half-width]
  outline: [[2.36, 0.73], [2.3, 0.83], [2.2, 0.885], [2, 0.91], [1, 0.925], [-1, 0.925], [-2, 0.895], [-2.2, 0.862], [-2.3, 0.813], [-2.35, 0.747]],

  suspension: {
    rest: 0.3, // free length of the spring
    travel: 0.16,
    stiffness: 30, // per kg of car mass and wheel: about 1.7 Hz body bounce
    compression: 1.9,
    relaxation: 2.9,
  },
  grip: { front: 1.02, rear: 1.06, handbrakeRear: 0.62 },
  drive: 'rear',

  steer: { max: (36 * Math.PI) / 180, wheelTurns: 1.25, lateralLimit: 10.5 },
  brakes: { max: 14500, frontShare: 0.62, handbrake: 7000 }, // newtons at the road

  engine: {
    idle: 850,
    redline: 6500,
    // rpm, N·m
    torque: [[800, 140], [1500, 200], [2500, 240], [4000, 250], [5200, 235], [6000, 205], [6600, 150]],
    braking: 45,
  },
  gearbox: { ratios: [3.6, 2.15, 1.45, 1.08, 0.86, 0.7], reverse: 3.4, final: 3.6, efficiency: 0.88, shiftTime: 0.22 },
  drag: 0.5, // N per (m/s)^2
  rolling: 0.013,
};
