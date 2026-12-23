// Stars, best times and settings, kept in this browser. Works without storage too, until the page closes.
import { CARS, PAINTS, RIMS, RIM_COLORS, firstLook } from '../vehicle/specs.js';

const KEY = 'parking-sim';
const CHOICE = { paint: PAINTS, rim: RIMS, rimColor: RIM_COLORS };

export class Progress {
  constructor(count) {
    this.count = count;
    this.levels = {}; // number -> {stars, time}
    this.car = CARS[0].id;
    this.looks = Object.fromEntries(CARS.map((c) => [c.id, firstLook(c.id)]));
    this.trips = { done: 0, clean: 0, best: 0 }; // drives in the city; clean = without a fault, in a row
    this.settings = { sound: true, sensors: true, fps: false };
    try {
      const saved = JSON.parse(localStorage.getItem(KEY)) || {};
      for (const [n, r] of Object.entries(saved.levels || {})) {
        if (n >= 1 && n <= count && r.stars >= 1 && r.stars <= 3 && r.time > 0) this.levels[n] = { stars: r.stars, time: r.time };
      }
      for (const k of Object.keys(this.settings)) if (typeof saved.settings?.[k] === 'boolean') this.settings[k] = saved.settings[k];
      for (const k of Object.keys(this.trips)) if (Number.isInteger(saved.trips?.[k]) && saved.trips[k] >= 0) this.trips[k] = saved.trips[k];
      for (const { id } of CARS) {
        for (const [key, list] of Object.entries(CHOICE)) {
          const item = list.find((x) => x.id === saved.looks?.[id]?.[key]);
          if (item && this.has(item)) this.looks[id][key] = item.id;
        }
      }
      const car = CARS.find((c) => c.id === saved.car);
      if (car && this.has(car)) this.car = car.id;
    } catch {
      // private mode or a sandbox without storage
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ levels: this.levels, trips: this.trips, settings: this.settings, car: this.car, looks: this.looks }));
    } catch {
      // see above
    }
  }

  /** Keeps the best result. Returns the cars and rims that it opened. */
  record(number, { stars, time }) {
    const before = this.stars;
    const old = this.levels[number];
    this.levels[number] = { stars: Math.max(stars, old?.stars || 0), time: Math.min(time, old?.time || Infinity) };
    this.save();
    return [...CARS, ...RIMS].filter((x) => x.stars > before && this.has(x));
  }

  /** A finished drive in the city. */
  arrive(clean) {
    const t = this.trips;
    t.done++;
    t.clean = clean ? t.clean + 1 : 0;
    t.best = Math.max(t.best, t.clean);
    this.save();
    return t;
  }

  /** The first level that is not finished yet; everything up to it is open. */
  get next() {
    for (let n = 1; n <= this.count; n++) if (!this.levels[n]) return n;
    return this.count;
  }

  isOpen(number) {
    return number <= this.next || !!this.levels[number];
  }

  get stars() {
    return Object.values(this.levels).reduce((a, r) => a + r.stars, 0);
  }

  /** Is this car or rim open? */
  has(item) {
    return this.stars >= (item.stars || 0);
  }

  choose(id) {
    this.car = id;
    this.save();
  }

  /** @param key 'paint', 'rim' or 'rimColor' */
  dress(id, key, value) {
    this.looks[id][key] = value;
    this.save();
  }

  set(key, value) {
    this.settings[key] = value;
    this.save();
  }
}
