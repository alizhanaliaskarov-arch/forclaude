// How much the car helps its driver in a slide. All of it is what real cars do: wheels that turn into the slide
// by themselves, a traction control that takes gas away, and the brake of one front wheel.
// castor: of a slide that the front wheels follow; inward: lock that is taken away towards the bend in a slide;
// gas: the pedal from which the driven wheels may spin; spin: how much; turn: the slide, in radians, between
// which the gas is taken away; catch: the slide between which the outer front wheel is braked.
export const SLIDES = [
  { id: 'off', name: 'Без заносов', about: 'Стабилизация не даёт корме уйти', castor: 0.75, inward: 0.65, gas: [0.45, 0.95], spin: 1.1, turn: [0.45, 0.72], catch: [0.06, 0.16] },
  { id: 'easy', name: 'Лёгкий', about: 'Корма срывается от газа, а машина сама держит угол и не разворачивается', castor: 0.95, inward: 0.8, gas: [0.3, 0.7], spin: 1.1, turn: [0.42, 0.66], catch: [0.6, 0.85] },
  { id: 'normal', name: 'Обычный', about: 'Угол держите газом и рулём, от разворота немного страхует газ', castor: 0.75, inward: 0.65, gas: [0.45, 0.95], spin: 1.1, turn: [0.45, 0.72], catch: null },
  { id: 'real', name: 'Без помощи', about: 'Газ и руль целиком на вас, машину легко развернуть', castor: 0.6, inward: 0.3, gas: [0.35, 0.9], spin: 1.6, turn: null, catch: null },
];
/** Where a new driver starts. */
export const FIRST_SLIDE = 'easy';
export const slideById = (id) => SLIDES.find((s) => s.id === id) || SLIDES[2];

/** How easily the tail lets go, set for each car: steps from -TAIL to TAIL. */
export const TAIL = 3;
/** Grip of the rear tyres to the side, of what they have. */
export const tailGrip = (n) => 1 - 0.035 * n;
/** Share of the engine that all-wheel drive leaves to the front. */
export const tailSplit = (n) => 1 - 0.2 * Math.max(0, n);
