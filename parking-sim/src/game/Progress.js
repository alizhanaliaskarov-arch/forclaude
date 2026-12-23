// Stars, best times and settings, kept in this browser. Works without storage too, until the page closes.
const KEY = 'parking-sim';

export class Progress {
  constructor(count) {
    this.count = count;
    this.levels = {}; // number -> {stars, time}
    this.settings = { sound: true, sensors: true, fps: false };
    try {
      const saved = JSON.parse(localStorage.getItem(KEY)) || {};
      for (const [n, r] of Object.entries(saved.levels || {})) {
        if (n >= 1 && n <= count && r.stars >= 1 && r.stars <= 3 && r.time > 0) this.levels[n] = { stars: r.stars, time: r.time };
      }
      for (const k of Object.keys(this.settings)) if (typeof saved.settings?.[k] === 'boolean') this.settings[k] = saved.settings[k];
    } catch {
      // private mode or a sandbox without storage
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ levels: this.levels, settings: this.settings }));
    } catch {
      // see above
    }
  }

  record(number, { stars, time }) {
    const old = this.levels[number];
    this.levels[number] = { stars: Math.max(stars, old?.stars || 0), time: Math.min(time, old?.time || Infinity) };
    this.save();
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

  set(key, value) {
    this.settings[key] = value;
    this.save();
  }
}
