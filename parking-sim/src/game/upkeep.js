// What a car needs besides repairs: petrol and a wash. Distances in this town are short, so a tank
// lasts for a dozen kilometres instead of hundreds, and the dirt comes faster, too.
export const PETROL = 55; // roubles per litre
export const CAN = 10; // litres: the small purchase at the pump, and what a delivery brings
export const DELIVERY = 500;
export const WASH = 300;
export const NEAT = 0.1; // share on top of a trip's pay for a clean car
export const LOW = 0.15; // of the tank: the lamp comes on
const FLOW = 4; // litres per second
export const clean = (dirt) => dirt < 0.25;

/** Litres used. @param load 0..1, how far the throttle is open */
export function burn({ tank, range }, metres, load, dt) {
  return (tank / (range * 1000)) * metres * (0.7 + 0.7 * load) + (tank * dt) / 9000;
}

/** The dirt after some metres, 0..1. */
export function soiled(dirt, metres, { rain = 0, grass = false } = {}) {
  const rate = 1 / 6000 + rain / 3500 + (grass ? 1 / 350 : 0);
  return Math.min(1, dirt + metres * rate * (1 - 0.6 * dirt));
}

/** A visit to a pump: petrol flows until the goal is reached or somebody stops it. */
export class Filling {
  /** @param spec of the car @param fuel litres in the tank @param want litres, Infinity for a full tank @param money in the wallet */
  constructor(spec, fuel, want, money) {
    this.start = fuel;
    const free = spec.tank - fuel;
    // whoever is broke still gets a can on credit, and nobody gets more than that for nothing
    this.goal = Math.min(free, want, Math.max(CAN, money / PETROL));
    this.litres = 0;
  }

  get cost() {
    return Math.round(this.litres * PETROL);
  }

  get done() {
    return this.litres >= this.goal;
  }

  update(dt) {
    this.litres = Math.min(this.goal, this.litres + FLOW * dt);
    return this.start + this.litres;
  }
}

/** The three passes of the washing gantry; places are metres along the car, + = towards its nose. */
export class Washing {
  /** @param reach half of the way of the gantry */
  constructor(dirt, reach) {
    this.dirt = dirt;
    this.reach = reach;
    this.time = 0;
  }

  static TIMES = [3.6, 5.4, 3.6]; // foam, brushes, rinsing
  static get LENGTH() {
    return Washing.TIMES.reduce((a, b) => a + b);
  }

  get pass() {
    let t = this.time;
    for (let i = 0; i < 3; i++) {
      if (t < Washing.TIMES[i]) return { i, k: t / Washing.TIMES[i] };
      t -= Washing.TIMES[i];
    }
    return { i: 3, k: 1 };
  }

  get done() {
    return this.pass.i === 3;
  }

  get progress() {
    return Math.min(1, this.time / Washing.LENGTH);
  }

  /** Where the gantry is. */
  get line() {
    const { i, k } = this.pass;
    return this.reach * (i === 1 ? 2 * k - 1 : 1 - 2 * k);
  }

  /** Dirt and foam in front of the gantry and behind it, for CarModel.setDirt(). */
  look() {
    const { line, dirt } = this;
    return [
      [{ line, ahead: dirt, behind: dirt }, { ahead: 1, behind: 0 }],
      [{ line, ahead: dirt, behind: 0 }, { ahead: 1, behind: 0.45 }],
      [{ line, ahead: 0, behind: 0 }, { ahead: 0, behind: 0.45 }],
      [0, null],
    ][this.pass.i];
  }

  update(dt) {
    this.time += dt;
  }
}

/** What the energy of a car is called: petrol by the litre, or charge by the kilowatt-hour. */
export const wordsOf = (spec) => (spec.electric
  ? { unit: 'кВт·ч', name: 'Заряд', at: 'Зарядка', holds: 'В батарее', full: 'Полная батарея', poured: 'Зарядили', brought: 'Подзарядили на', what: '', empty: 'Батарея села', left: 'Заряда' }
  : { unit: 'л', name: 'Бензин', at: 'Заправка', holds: 'В баке', full: 'Полный бак', poured: 'Залили', brought: 'Привезли', what: ' бензина', empty: 'Бензин кончился', left: 'Бензина' });
