// Stars, money, cars and settings, kept in this browser. Works without storage too, until the page closes.
import { CARS, PAINTS, RIM_COLORS, TINTS, firstLook, rimsOf } from '../vehicle/specs.js';
import { BANNERS, SPOILERS, WRAPS, WRAP_COLORS } from '../vehicle/styling.js';
import { COMPOUNDS } from '../vehicle/compounds.js';
import { DEGREE, DRIFT, DRIFTS, FIRST_MODE, MODES, TAIL } from '../vehicle/modes.js';
import { isPlate, randomPlate } from '../vehicle/plates.js';
import { mulberry32 } from '../world/random.js';
import { FACTORY, SETUP, STEPS, UPGRADES, rangeOf, stock, tune } from '../vehicle/tuning.js';
import { EVENTS, counts } from '../race/events.js';
import { FIRST_SKY, TIMES, WEATHERS, hardship } from '../world/atmosphere.js';
import { NEW_STAR, prizePay, taskPay, tripPay } from './money.js';
import { NEAT, clean as isClean } from './upkeep.js';

const KEY = 'parking-sim';
const CHOICE = { paint: PAINTS, rimColor: RIM_COLORS, tint: TINTS, spoiler: SPOILERS, wrap: WRAPS, wrapColor: WRAP_COLORS, banner: BANNERS };
// before there was money, stars opened these: whoever had them keeps them
const ONCE_FOR_STARS = { suv: 12, van: 25, coupe: 45 };
const OLD_TRIP = 700;
const OLD_STANCE = { low: -4, floor: -7, lift: 5 }; // when the height was a part of the looks
const whole = (n) => Number.isSafeInteger(n) && n >= 0;

export class Progress {
  constructor(count) {
    this.count = count;
    this.levels = {}; // number -> {stars, time}
    this.car = CARS[0].id;
    this.looks = Object.fromEntries(CARS.map((c) => [c.id, firstLook(c.id)]));
    this.events = {}; // id -> {medal: 0..3, best: seconds or points}
    this.trips = { done: 0, clean: 0, best: 0 }; // drives in the city; clean = without a fault, in a row
    this.money = 0;
    this.owned = new Set(); // ids of what was bought
    this.tuning = Object.fromEntries(CARS.map((c) => [c.id, stock()]));
    this.setup = Object.fromEntries(CARS.map((c) => [c.id, { ...FACTORY, tyres: COMPOUNDS[0].id, tail: 0, mode: FIRST_MODE, lock: 0, hand: 0, gas: 0, swing: 0 }])); // of the springs, the kind of tyres, how easily the tail lets go, the mode of driving and what is set for DRIFT
    this.plates = Object.fromEntries(CARS.map((c, i) => [c.id, randomPlate(mulberry32(77 + i), { code: '01' })])); // id -> 01A123BC
    this.state = Object.fromEntries(CARS.map((c) => [c.id, { fuel: c.tank * 0.6, dirt: 0 }])); // litres, 0..1
    const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.settings = { sound: true, sensors: true, fps: false, manual: false, head: !calm, dice: true, effects: true, counter: true };
    this.sky = { ...FIRST_SKY }; // the hour and the weather
    try {
      const saved = JSON.parse(localStorage.getItem(KEY)) || {};
      for (const [n, r] of Object.entries(saved.levels || {})) {
        if (n >= 1 && n <= count && r.stars >= 1 && r.stars <= 3 && r.time > 0) this.levels[n] = { stars: r.stars, time: r.time };
      }
      for (const k of Object.keys(this.settings)) if (typeof saved.settings?.[k] === 'boolean') this.settings[k] = saved.settings[k];
      const { time, weather, vary } = saved.sky || {};
      if (TIMES.some((t) => t.id === time)) this.sky.time = time;
      if (WEATHERS.some((w) => w.id === weather)) this.sky.weather = weather;
      this.sky.vary = vary === true;
      for (const k of Object.keys(this.trips)) if (Number.isInteger(saved.trips?.[k]) && saved.trips[k] >= 0) this.trips[k] = saved.trips[k];
      for (const { id } of EVENTS) {
        const r = saved.events?.[id];
        if (r && whole(r.medal) && r.medal <= 3 && r.best > 0) this.events[id] = { medal: r.medal, best: r.best };
      }
      if (whole(saved.money)) {
        this.money = saved.money;
        if (Array.isArray(saved.owned)) for (const id of saved.owned) if (typeof id === 'string') this.owned.add(id); // cars that are not in the garage now stay bought
      } else {
        this.money = this.stars * NEW_STAR + this.trips.done * OLD_TRIP;
        for (const [id, stars] of Object.entries(ONCE_FOR_STARS)) if (this.stars >= stars) this.owned.add(id);
      }
      for (const { id, tank } of CARS) {
        const { fuel, dirt } = saved.state?.[id] || {};
        if (fuel >= 0 && fuel <= tank) this.state[id].fuel = fuel;
        if (dirt >= 0 && dirt <= 1) this.state[id].dirt = dirt;
        if (saved.state?.[id]?.tyres) this.state[id].tyres = saved.state[id].tyres; // looked through by Rubber.load()
        for (const u of UPGRADES) {
          const step = saved.tuning?.[id]?.[u.id];
          if (whole(step) && step <= STEPS) this.tuning[id][u.id] = step;
        }
        if (isPlate(saved.plates?.[id])) this.plates[id] = saved.plates[id];
        const set = saved.setup?.[id] || { height: OLD_STANCE[saved.looks?.[id]?.stance] };
        if (COMPOUNDS.some((c) => c.id === set.tyres)) this.setup[id].tyres = set.tyres;
        if (MODES.some((m) => m.id === set.mode)) this.setup[id].mode = set.mode;
        if (Number.isInteger(set.tail) && Math.abs(set.tail) <= TAIL) this.setup[id].tail = set.tail;
        for (const { id: key } of DRIFT) if (Number.isInteger(set[key]) && Math.abs(set[key]) <= DEGREE) this.setup[id][key] = set[key];
        for (const { id: key } of SETUP) {
          const [low, high] = rangeOf(id, key);
          if (Number.isInteger(set[key])) this.setup[id][key] = Math.min(high, Math.max(low, set[key]));
        }
        for (const [key, list] of Object.entries({ ...CHOICE, rim: rimsOf(id) })) {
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
      localStorage.setItem(KEY, JSON.stringify({ levels: this.levels, events: this.events, trips: this.trips, settings: this.settings, sky: this.sky, car: this.car, looks: this.looks, plates: this.plates, money: this.money, owned: [...this.owned], tuning: this.tuning, setup: this.setup, state: this.state }));
    } catch {
      // see above
    }
  }

  /** Keeps the best result and pays for it. Returns the pay and the cars that there is now enough money for. */
  record(number, { stars, time }) {
    const old = this.levels[number];
    this.levels[number] = { stars: Math.max(stars, old?.stars || 0), time: Math.min(time, old?.time || Infinity) };
    return this.earn(taskPay(stars, old?.stars));
  }

  /** A contest: keeps the medal and the best time (or points). @returns {pay, within, record} */
  compete(event, { medal, time, points }) {
    const old = this.events[event.id];
    const mark = counts(event) ? points : time;
    const better = !old || (counts(event) ? mark > old.best : mark < old.best);
    if (mark > 0) this.events[event.id] = { medal: Math.max(medal, old?.medal || 0), best: better ? mark : old.best };
    return { ...this.earn(prizePay(event.prize, medal, old?.medal)), record: !!old && better };
  }

  get medals() {
    return Object.values(this.events).filter((r) => r.medal).length;
  }

  /** A random place: nothing to remember but the pay. */
  practise({ stars }) {
    return this.earn(taskPay(stars, 3));
  }

  earn(pay) {
    const before = this.money;
    this.money += pay;
    this.save();
    return { pay, within: CARS.filter((c) => !this.has(c) && c.price > before && c.price <= this.money) };
  }

  /** Bills never leave anybody stranded: what is missing is let off. Returns what was paid. */
  pay(bill) {
    const paid = Math.min(bill, this.money);
    this.money -= paid;
    this.save();
    return paid;
  }

  /** Petrol and dirt of the chosen car. */
  get now() {
    return this.state[this.car];
  }

  /** What a drive would bring now: the hour, the weather and a clean car count. */
  tripPay(metres, clean) {
    return tripPay(metres, clean, this.trips.clean, hardship(this.sky) + (isClean(this.now.dirt) ? NEAT : 0));
  }

  /** A finished drive in the city. @param metres along the streets */
  arrive(clean, metres) {
    const t = this.trips;
    const { pay } = this.earn(this.tripPay(metres, clean));
    t.done++;
    t.clean = clean ? t.clean + 1 : 0;
    t.best = Math.max(t.best, t.clean);
    this.save();
    return pay;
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

  /** Ids of the cars one may drive, as they stand in the garage. */
  get mine() {
    return CARS.filter((c) => this.has(c)).map((c) => c.id);
  }

  /** Does this car belong to the player? */
  has(item) {
    return !item.price || this.owned.has(item.id);
  }

  buy(item) {
    if (this.has(item) || this.money < item.price) return false;
    this.money -= item.price;
    this.owned.add(item.id);
    this.save();
    return true;
  }

  /** One step up, or back to how the factory made it. Free. */
  upgrade(car, kind, step = this.tuning[car][kind] + 1) {
    if (step > STEPS || step === this.tuning[car][kind]) return false;
    this.tuning[car][kind] = step;
    this.save();
    return true;
  }

  /** The numbers of a car with everything that was done to it. */
  specOf(id) {
    return tune(CARS.find((c) => c.id === id), this.tuning[id], this.setup[id]);
  }

  /** Sets the springs and tyres of a car. @param change some of {height, springs, dampers, tyres} @returns false when nothing changes */
  adjust(id, change) {
    const old = this.setup[id];
    const now = { ...old, ...change };
    for (const { id: key } of SETUP) now[key] = Math.min(rangeOf(id, key)[1], Math.max(rangeOf(id, key)[0], now[key]));
    if (Object.keys(now).every((k) => now[k] === old[k])) return false;
    this.setup[id] = now;
    this.save();
    return true;
  }

  /** @param step 1 the tail of this car lets go more easily, -1 it holds longer */
  loosen(id, step) {
    this.setup[id].tail = Math.min(TAIL, Math.max(-TAIL, this.setup[id].tail + step));
    this.save();
  }

  /** One step of a setting for DRIFT. @param key from DRIFT */
  drift(id, key, step) {
    this.setup[id][key] = Math.min(DEGREE, Math.max(-DEGREE, this.setup[id][key] + step));
    this.save();
  }

  /** @param preset id from DRIFTS */
  driftLike(id, preset) {
    Object.assign(this.setup[id], DRIFTS.find((d) => d.id === preset).set);
    this.save();
  }

  /** @param number as in 01A123BC @returns false when there is no such plate */
  setPlate(id, number) {
    if (!isPlate(number)) return false;
    this.plates[id] = number;
    this.save();
    return true;
  }

  /** Every car keeps its own mode. @param mode id from MODES */
  setMode(id, mode) {
    this.setup[id].mode = mode;
    this.save();
  }

  choose(id) {
    this.car = id;
    this.save();
  }

  /** @param key a key of the look: 'paint', 'rim', 'spoiler'… */
  dress(id, key, value) {
    this.looks[id][key] = value;
    this.save();
  }

  setSky(change) {
    Object.assign(this.sky, change);
    this.save();
  }

  set(key, value) {
    this.settings[key] = value;
    this.save();
  }
}
