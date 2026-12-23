// Stars, money, cars and settings, kept in this browser. Works without storage too, until the page closes.
import { CARS, PAINTS, RIMS, RIM_COLORS, TINTS, firstLook } from '../vehicle/specs.js';
import { BANNERS, SPOILERS, STANCES, WRAPS, WRAP_COLORS, canStyle, stancesOf } from '../vehicle/styling.js';
import { STEPS, UPGRADES, stock, tune } from '../vehicle/tuning.js';
import { EVENTS } from '../race/events.js';
import { FIRST_SKY, TIMES, WEATHERS, hardship } from '../world/atmosphere.js';
import { NEW_STAR, prizePay, taskPay, tripPay } from './money.js';
import { NEAT, clean as isClean } from './upkeep.js';

const KEY = 'parking-sim';
const CHOICE = { paint: PAINTS, rim: RIMS, rimColor: RIM_COLORS, tint: TINTS };
const STYLE = { spoiler: SPOILERS, wrap: WRAPS, wrapColor: WRAP_COLORS, banner: BANNERS }; // for the domestic cars
const GOODS = [...CARS, ...RIMS, ...TINTS, ...STANCES, ...SPOILERS, ...WRAPS, ...BANNERS].filter((x) => x.price);
// before there was money, stars opened these: whoever had them keeps them
const ONCE_FOR_STARS = { aero: 6, suv: 12, multi: 18, van: 25, turbine: 32, coupe: 45, mesh: 55 };
const OLD_TRIP = 700;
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
    this.state = Object.fromEntries(CARS.map((c) => [c.id, { fuel: c.tank * 0.6, dirt: 0 }])); // litres, 0..1
    const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.settings = { sound: true, sensors: true, fps: false, manual: false, head: !calm, dice: true };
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
        for (const { id } of GOODS) if (saved.owned?.includes(id)) this.owned.add(id);
      } else {
        this.money = this.stars * NEW_STAR + this.trips.done * OLD_TRIP;
        for (const [id, stars] of Object.entries(ONCE_FOR_STARS)) if (this.stars >= stars) this.owned.add(id);
      }
      for (const { id, tank } of CARS) {
        const { fuel, dirt } = saved.state?.[id] || {};
        if (fuel >= 0 && fuel <= tank) this.state[id].fuel = fuel;
        if (dirt >= 0 && dirt <= 1) this.state[id].dirt = dirt;
        for (const u of UPGRADES) {
          const step = saved.tuning?.[id]?.[u.id];
          if (whole(step) && step <= STEPS) this.tuning[id][u.id] = step;
        }
        for (const [key, list] of Object.entries(canStyle(id) ? { ...CHOICE, ...STYLE, stance: stancesOf(id) } : CHOICE)) {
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
      localStorage.setItem(KEY, JSON.stringify({ levels: this.levels, events: this.events, trips: this.trips, settings: this.settings, sky: this.sky, car: this.car, looks: this.looks, money: this.money, owned: [...this.owned], tuning: this.tuning, state: this.state }));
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
    const mark = event.kind === 'drift' ? points : time;
    const better = !old || (event.kind === 'drift' ? mark > old.best : mark < old.best);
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

  /** Does this car, rim, tint or spoiler belong to the player? */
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

  /** The next step of an upgrade. */
  upgrade(car, kind) {
    const levels = this.tuning[car];
    const price = UPGRADES.find((u) => u.id === kind).prices[levels[kind]];
    if (!price || this.money < price) return false;
    this.money -= price;
    levels[kind]++;
    this.save();
    return true;
  }

  /** The numbers of a car with everything that was done to it. @param look when another one is being tried on */
  specOf(id, look = this.looks[id]) {
    return tune(CARS.find((c) => c.id === id), this.tuning[id], STANCES.find((s) => s.id === look.stance).drop);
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
