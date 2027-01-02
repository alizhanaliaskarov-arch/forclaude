// All sounds are made on the spot with Web Audio: engine, tyres, parking sensors, crash, signals.
import { EngineVoice } from './EngineVoice.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// two notes of every horn, in hertz: thin ones in small and old cars, deep ones in big cars
const HORNS = {
  other: [415, 523], sedan: [400, 503], hatch: [440, 554], u70: [430, 512], u01: [466, 470], u09: [494, 499], u44: [452, 458], u24: [349, 440],
  van: [370, 466], suv: [349, 440], pickup: [311, 392], frame: [294, 370], exec: [330, 415], coupe: [392, 494], super: [440, 587],
  karvon: [420, 510], gilos: [523, 531], non: [480, 486], osmon: [415, 494], shamol: [408, 512], sulton: [340, 428],
};

const TRAFFIC = { idle: 800, redline: 5200 };
const NEAR = 55; // metres up to which other engines are heard

export class Sound {
  constructor(on) {
    this.on = on;
    this.beepAt = 0;
    this.others = []; // the nearest other cars: {car, voice, pan}
    this.spool = 0; // of the turbine, 0..1
    this.throttle = 0;
    this.lift = 9; // seconds since the driver let go of the pedal
    this.started = 9; // seconds since the key was turned
    this.rev = 0; // blips in the garage and after the start, 0..1
  }

  /** Browsers allow sound only after a tap or a key press: call this from one. */
  unlock() {
    if (!this.on) return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try {
        this.ctx = new Ctx();
        this.build();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setOn(on) {
    this.on = on;
    if (on) this.unlock();
    else this.ctx?.suspend();
  }

  /** The page went to the background or came back. */
  setHidden(hidden) {
    if (hidden) this.ctx?.suspend();
    else if (this.on) this.ctx?.resume().catch(() => {});
  }

  build() {
    const c = this.ctx;
    this.out = c.createDynamicsCompressor();
    const master = c.createGain();
    master.gain.value = 0.75;
    this.out.connect(master).connect(c.destination);

    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;

    // the player's engine: heard through the bulkhead in the cabin, which booms a little
    this.engineIn = c.createGain();
    this.tone = c.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 9000;
    this.boom = c.createBiquadFilter();
    this.boom.type = 'peaking';
    this.boom.frequency.value = 190;
    this.boom.Q.value = 1.1;
    this.boom.gain.value = 0;
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.engineIn.connect(this.tone).connect(this.boom).connect(this.engineGain).connect(this.out);
    // gears that sing: reverse gear, and the transfer case of an old off-roader
    this.whine = c.createOscillator();
    this.whine.type = 'triangle';
    this.whineGain = c.createGain();
    this.whineGain.gain.value = 0;
    this.whine.connect(this.whineGain).connect(this.out);
    this.whine.start();

    const hiss = (type, freq, q) => {
      const n = c.createBufferSource();
      n.buffer = noise;
      n.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      n.connect(f).connect(g).connect(this.out);
      n.start();
      return { f, g };
    };
    this.road = hiss('lowpass', 420, 0.4);
    this.rain = hiss('highpass', 1700, 0.3);
    this.patter = hiss('bandpass', 620, 0.7); // on the roof
    this.squeal = hiss('bandpass', 1500, 9);
    this.wind = hiss('bandpass', 700, 0.5);
    this.whistle = hiss('bandpass', 5000, 16); // of the turbine
    // the horn: two reeds a third apart, sharp as sawtooth and squeezed through a small trumpet
    this.hornTone = c.createBiquadFilter();
    this.hornTone.type = 'peaking';
    this.hornTone.frequency.value = 1500;
    this.hornTone.gain.value = 9;
    this.hornCut = c.createBiquadFilter();
    this.hornCut.type = 'lowpass';
    this.hornGain = c.createGain();
    this.hornGain.gain.value = 0;
    this.reeds = [0, 1].map(() => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.connect(this.hornTone);
      o.start();
      return o;
    });
    this.hornTone.connect(this.hornCut).connect(this.hornGain).connect(this.out);
    this.flow = hiss('bandpass', 380, 2.5); // petrol in the hose
    this.spray = hiss('highpass', 900, 0.4); // car wash
  }

  /** The key is turned: starter, then the engine catches. */
  ignite(electric = false) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (electric) {
      // no starter: three soft notes say that it is awake
      this.started = 9;
      [392, 523, 784].forEach((hz, i) => this.note(hz, t + i * 0.13, 0.42, 0.06, 'sine'));
      return;
    }
    this.started = 0;
    // the starter labours at every compression
    for (let i = 0; i < 5; i++) {
      this.note(i % 2 ? 205 : 188, t + i * 0.1, 0.11, 0.05, 'sawtooth');
      this.note(96, t + i * 0.1, 0.07, 0.13, 'triangle');
    }
    this.puff(t, 0.55, 1500, 0.05, 2);
    this.puff(t + 0.5, 0.35, 420, 0.3, 0.8);
  }

  /** The engine is revved up in the garage. */
  blip() {
    this.rev = 1.6;
  }

  /** A burst of noise. */
  puff(at, length, hz, volume, q = 1, to = hz) {
    const c = this.ctx;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(hz, at);
    f.frequency.exponentialRampToValueAtTime(to, at + length);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.012, length * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, at + length);
    n.connect(f).connect(g).connect(this.out);
    n.start(at, Math.random() * 1.2);
    n.stop(at + length + 0.02);
  }

  /** @param spec of the car @param s {rpm, load, health: 0..1, shifting, reverse, speed} */
  runEngine(dt, spec, s, inside, volume = 1) {
    const c = this.ctx;
    const t = c.currentTime;
    const to = (param, v, k = 0.05) => param.setTargetAtTime(v, t, k);
    if (this.voice?.id !== spec.id) {
      this.voice?.stop();
      this.voice = new EngineVoice(c, this.engineIn, spec.id, spec.engine);
      this.spool = 0;
    }
    const { profile } = this.voice;
    const { redline, idle } = spec.engine;
    this.started += dt;
    if (this.voice.ready) this.rev = Math.max(0, this.rev - dt * 1.5);
    const catching = this.started < 0.55 ? 0 : 1;
    const flare = this.started < 2 ? Math.max(0, 1 - Math.abs(this.started - 0.85) / 0.6) * 0.22 : 0;
    const kick = Math.max(flare, Math.min(1, this.rev) * 0.72 * Math.min(1, (1.6 - this.rev) * 4 + 0.1));
    let rpm = Math.max(s.rpm, idle + (redline - idle) * kick);
    const load = clamp(Math.max(s.load, kick > flare ? 0.9 : flare * 2), 0, 1);
    const share = clamp((rpm - idle) / (redline - idle), 0, 1);
    // nothing idles like a clock, an old or battered engine least of all
    this.sway = (this.sway || 0) + dt * (7 + Math.random() * 6);
    rpm *= 1 + Math.sin(this.sway) * Math.sin(this.sway * 0.37) * (0.12 * profile.uneven + 0.05 * (1 - s.health)) * (1 - share);

    let gain = (0.3 + 0.36 * share + 0.3 * load) * profile.loud * catching;
    if (profile.electric) gain = (0.015 + 0.42 * share + 0.3 * load * Math.min(1, Math.abs(s.speed) / 2 + kick)) * profile.loud; // silent at the lights
    else if (rpm > redline - 30 && s.load > 0.3) gain *= Math.sin(t * 2 * Math.PI * 17) > -0.1 ? 1 : 0.25; // the limiter cuts in
    if (s.shifting) gain *= 0.45;
    if (s.health < 0.75 && Math.random() < (0.75 - s.health) * 0.35) gain *= 0.2; // a cylinder misses
    this.voice.set(rpm, load, gain);
    to(this.engineGain.gain, (inside ? 0.5 : 0.62) * volume, 0.05);
    to(this.tone.frequency, inside ? 750 + 900 * load + 700 * share : 9000, 0.1);
    to(this.boom.gain, inside ? 7 : 0, 0.1);

    // off the pedal: the turbine lets its pressure go, a sharp engine crackles
    const eager = s.load > 0.5;
    if (this.throttle > 0.5 && !eager) {
      if (this.spool > 0.45 && profile.turbo) this.puff(t, 0.32, 3200, 0.09 * profile.turbo * this.spool * (inside ? 0.5 : 1), 1.4, 1100);
      this.lift = 0;
      this.crackle = profile.pops && share > 0.45 ? share : 0;
    }
    this.throttle = eager ? 1 : 0;
    this.lift += dt;
    if (this.crackle && this.lift < 1.1 && !eager && Math.random() < dt * 13 * (1.1 - this.lift)) {
      this.puff(t, 0.05 + Math.random() * 0.05, 300 + Math.random() * 500, (0.18 + Math.random() * 0.3) * this.crackle * (inside ? 0.5 : 1), 0.9, 160);
    }
    this.spool += ((profile.turbo ? load * (0.25 + 0.75 * share) : 0) - this.spool) * Math.min(1, dt * (load > this.spool ? 1.8 : 3));
    to(this.whistle.g.gain, this.spool ** 2 * (profile.turbo || 0) * (inside ? 0.12 : 0.2) * catching);
    to(this.whistle.f.frequency, 2600 + 4800 * this.spool);
    const v = Math.abs(s.speed);
    const singing = s.reverse ? 1 : (profile.whine || 0) * 0.4;
    to(this.whine.frequency, 90 + v * (s.reverse ? 118 : 46), 0.03);
    to(this.whineGain.gain, singing * clamp(v / 3, 0, 1) * clamp(1.4 - v / 30, 0, 1) * (inside ? 0.035 : 0.022));
  }

  /**
   * The engines of other cars, nearest first.
   * @param cars [{x, z, v, rpm?, load?, spec?, bus?}] @param ear {x, z, right: [x, z], v: [x, z]}
   */
  hear(cars, ear, inside, most = 3) {
    if (!this.ctx || !this.on) return;
    const near = [];
    for (const car of cars) {
      const d = Math.hypot(car.x - ear.x, car.z - ear.z);
      if (d < NEAR) near.push([d, car]);
    }
    near.sort((a, b) => a[0] - b[0]);
    near.length = Math.min(near.length, most);
    this.others = this.others.filter((o) => {
      if (near.some(([, car]) => car === o.car)) return true;
      o.voice.stop();
      setTimeout(() => o.pan.disconnect(), 700);
      return false;
    });
    const t = this.ctx.currentTime;
    for (const [d, car] of near) {
      let o = this.others.find((x) => x.car === car);
      if (!o) {
        const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.ctx.createGain();
        const dull = this.ctx.createBiquadFilter();
        dull.type = 'lowpass';
        pan.connect(this.out);
        dull.connect(pan);
        const id = car.spec?.id ?? (car.bus ? 'bus' : 'other');
        o = { car, pan, dull, voice: new EngineVoice(this.ctx, dull, id, car.spec?.engine ?? TRAFFIC, true), d };
        this.others.push(o);
      }
      const [x, z] = [(car.x - ear.x) / Math.max(d, 1), (car.z - ear.z) / Math.max(d, 1)];
      if (o.pan.pan) o.pan.pan.setTargetAtTime(clamp((x * ear.right[0] + z * ear.right[1]) * 0.8, -1, 1), t, 0.06);
      // coming closer sounds higher, going away lower
      const apart = car.dir ? (car.dir[0] * car.v - ear.v[0]) * x + (car.dir[1] * car.v - ear.v[1]) * z : 0;
      const v = Math.abs(car.v || 0);
      const gear = Math.min(5, 1 + Math.floor(v / 6.5)); // the traffic has no gearbox of its own
      const rpm = car.rpm ?? (car.bus ? 0.55 : 1) * (850 + Math.max(0, v / gear) * 330);
      const load = car.load ?? 0.5;
      const fade = clamp((NEAR - d) / 15, 0, 1) * Math.min(1, 5 / Math.max(3, d));
      o.dull.frequency.setTargetAtTime(inside ? 700 : 7000 - d * 90, t, 0.1);
      o.voice.set(rpm, load, fade * (0.26 + 0.24 * load + v * 0.006) * o.voice.profile.loud * (inside ? 0.5 : 1), clamp(1 - apart / 340, 0.85, 1.18));
    }
  }

  /** Every frame. @param car null while nobody drives @param rain 0..1, how hard it rains @param garage {spec} on show there */
  update(dt, car, inside, rain = 0, garage = null) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const to = (param, v, k = 0.05) => param.setTargetAtTime(v, t, k);
    to(this.rain.g.gain, rain * (inside ? 0.018 : 0.07) * (car ? 1 : 0.5), 0.3);
    to(this.rain.f.frequency, inside ? 900 : 1700, 0.3);
    to(this.patter.g.gain, rain * (inside ? 0.16 : 0.03) * (car ? 1 : 0.4), 0.3);
    if (!car) {
      const showing = garage && this.rev > 0;
      if (showing) this.runEngine(dt, garage, { rpm: garage.engine.idle, load: 0, health: 1, speed: 0 }, false, Math.min(1, this.rev * 3));
      for (const g of [!showing && this.engineGain, this.road.g, this.squeal.g, this.wind.g, !showing && this.whistle.g, this.whineGain]) if (g) to(g.gain, 0, 0.08);
      for (const o of this.others) o.voice.set(900, 0, 0);
      return;
    }
    const { sim } = car;
    const { rpm, shiftTimer, gear } = sim.drivetrain;
    this.runEngine(dt, car.spec, { rpm, load: sim.load || 0, health: car.damage.power, shifting: shiftTimer > 0, reverse: gear < 0, speed: sim.speed }, inside);
    const v = Math.abs(sim.speed);
    to(this.road.g.gain, clamp(v / 40, 0, 1) * 0.35);
    to(this.road.f.frequency, 260 + v * (26 + 60 * rain)); // tyres hiss on a wet road
    to(this.wind.g.gain, clamp((v - 9) / 45, 0, 1) ** 1.5 * (inside ? 0.16 : 0.34));
    to(this.wind.f.frequency, 420 + v * 16);
    to(this.squeal.g.gain, Math.max(clamp(((sim.slip || 0) - 1.2) / 5, 0, 1), sim.tyres.most > 0.3 ? sim.tyres.most * 0.8 : 0) * 0.5 * (1 - rain * 0.7));
  }

  /** The player's horn, for as long as it is held. @param id of the car @param inside heard from the cabin */
  horn(on, id, inside) {
    if (!this.ctx || !this.on || on === !!this.blowing) return;
    this.blowing = on;
    const t = this.ctx.currentTime;
    const [low, high] = HORNS[id] || HORNS.other;
    // the reeds need a moment to come up to pitch
    [low, high].forEach((f, i) => on && (this.reeds[i].frequency.setValueAtTime(f * 0.94, t), this.reeds[i].frequency.setTargetAtTime(f, t, 0.02)));
    this.hornCut.frequency.setValueAtTime(inside ? 1900 : 4200, t);
    this.hornGain.gain.setTargetAtTime(on ? (inside ? 0.11 : 0.15) : 0, t, on ? 0.008 : 0.025);
  }

  /** Machines around the car. @param flow petrol, 0..1 @param spray water and brushes, 0..1 */
  works(flow, spray) {
    if (!this.ctx || !this.on || (!flow && !spray && this.quiet)) return;
    this.quiet = !flow && !spray;
    const t = this.ctx.currentTime;
    this.flow.g.gain.setTargetAtTime(flow * 0.3, t, 0.08);
    this.spray.g.gain.setTargetAtTime(spray * 0.12, t, 0.2);
  }

  /** Air that escapes. @param loud 0..1 */
  hiss(loud, seconds, pitch = 4200) {
    if (!this.ready) return;
    const c = this.ctx;
    const t = c.currentTime;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(pitch, t);
    f.frequency.exponentialRampToValueAtTime(pitch * 0.5, t + seconds);
    f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(loud * 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    n.connect(f).connect(g).connect(this.out);
    n.start(t);
    n.stop(t + seconds);
  }

  /** A tyre that bursts. */
  burst() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.note(64, t, 0.22, 0.6);
    this.note(118, t, 0.1, 0.35, 'triangle');
    this.hiss(1, 0.16, 1500);
    this.hiss(0.6, 1);
  }

  /** A gear goes in. */
  gear() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.note(210, t, 0.05, 0.16, 'triangle');
    this.note(1300, t + 0.03, 0.015, 0.04, 'square');
  }

  /** The click of a lock, and the thump of what falls shut. @param size 1 = a door */
  door(open, size = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (open) [1900, 1250].forEach((f, i) => this.note(f, t + i * 0.045, 0.025, 0.05 * size, 'square'));
    else {
      this.note(78, t, 0.17, 0.5 * size);
      this.note(150, t, 0.07, 0.22 * size, 'triangle');
      this.note(1500, t + 0.01, 0.02, 0.05 * size, 'square');
    }
  }

  /** A wheel runs over an edge. @param hard 0..1 @param old springs that creak */
  thump(hard, inside, old) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.note(62 + 30 * hard, t, 0.13, (inside ? 0.42 : 0.26) * hard);
    this.puff(t, 0.09, 260, 0.3 * hard, 0.8, 120);
    if (old && hard > 0.35) this.puff(t + 0.07, 0.22, 900 + Math.random() * 500, 0.05 * hard, 14, 700);
  }

  /** The relay of the turn signals. @param on the lamps have just come on */
  relay(on, inside) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const v = inside ? 1 : 0.6;
    this.puff(t, 0.022, on ? 2900 : 2100, 0.26 * v, 3);
    this.note(on ? 820 : 610, t, 0.014, 0.05 * v, 'triangle');
  }

  note(freq, at, length, volume, type = 'sine') {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(volume, at + 0.006);
    g.gain.setValueAtTime(volume, at + length * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0008, at + length);
    o.connect(g).connect(this.out);
    o.start(at);
    o.stop(at + length + 0.02);
  }

  get ready() {
    return this.ctx && this.on && this.ctx.state === 'running';
  }

  /** Beeps faster the closer the obstacle is. */
  sensor(distance, range) {
    if (!this.ready || distance >= range * 0.75) return;
    const t = this.ctx.currentTime;
    if (t < this.beepAt) return;
    this.beepAt = t + (distance < 0.25 ? 0.09 : 0.1 + distance * 0.42);
    this.note(1050, t, 0.07, 0.09, 'triangle');
  }

  /** Somebody else's horn. @param distance metres away */
  honk(distance, deep = false) {
    if (!this.ready || distance > 90) return;
    const v = 0.16 * Math.min(1, 9 / Math.max(4, distance));
    const t = this.ctx.currentTime;
    for (const at of [0, 0.3]) for (const f of deep ? [233, 294] : [415, 523]) this.note(f, t + at, at ? 0.42 : 0.17, v, 'sawtooth');
  }

  gate() {
    if (this.ready) [880, 1320].forEach((f, i) => this.note(f, this.ctx.currentTime + i * 0.08, 0.16, 0.14));
  }

  /** The signal before a start: short ones, then a long high one. */
  signal(go) {
    if (this.ready) this.note(go ? 1175 : 587, this.ctx.currentTime, go ? 0.55 : 0.18, 0.2, 'triangle');
  }

  /** A penalty. */
  fault() {
    if (this.ready) [330, 247].forEach((f, i) => this.note(f, this.ctx.currentTime + i * 0.1, 0.16, 0.16, 'square'));
  }

  success(stars) {
    if (this.ready) [523, 659, 784, 1047].slice(0, stars + 1).forEach((f, i) => this.note(f, this.ctx.currentTime + i * 0.13, 0.42, 0.17, 'triangle'));
  }

  /** Broken glass. */
  shatter() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 9; i++) this.note(2600 + Math.random() * 3800, t + 0.03 + Math.random() * 0.35, 0.09 + Math.random() * 0.12, 0.035, 'triangle');
  }

  /** Two strokes of a ratchet and a bell: the car is repaired. */
  repaired() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 10; i++) this.note(1500, t + i * 0.035 + (i > 4 ? 0.12 : 0), 0.02, 0.08, 'square');
    [784, 1175].forEach((f, i) => this.note(f, t + 0.5 + i * 0.1, 0.35, 0.14, 'triangle'));
  }

  /** @param force 0..1 */
  crash(force) {
    if (!this.ready) return;
    const c = this.ctx;
    const t = c.currentTime;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900 + 3200 * force, t);
    f.frequency.exponentialRampToValueAtTime(160, t + 0.45);
    const g = c.createGain();
    g.gain.setValueAtTime(0.25 + 0.6 * force, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3 + 0.4 * force);
    n.connect(f).connect(g).connect(this.out);
    n.start(t, Math.random());
    n.stop(t + 0.8);
    this.note(62, t, 0.28, 0.35 + 0.3 * force);
    for (const k of [410, 633, 987]) this.note(k, t + 0.01, 0.12 + 0.2 * force, 0.05 * force, 'square');
  }
}
