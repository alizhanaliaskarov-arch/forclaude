// All sounds are made on the spot with Web Audio: engine, tyres, parking sensors, crash, signals.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// two notes of every horn, in hertz: thin ones in small and old cars, deep ones in big cars
const HORNS = {
  other: [415, 523], sedan: [400, 503], hatch: [440, 554], u70: [430, 512], u01: [466, 470], u09: [494, 499], u44: [452, 458], u24: [349, 440],
  van: [370, 466], suv: [349, 440], pickup: [311, 392], frame: [294, 370], exec: [330, 415], coupe: [392, 494], super: [440, 587],
};

export class Sound {
  constructor(on) {
    this.on = on;
    this.beepAt = 0;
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

    // engine: a four-cylinder fires twice per turn; the other orders give it its growl
    const amp = [0, 0.34, 1, 0.3, 0.62, 0.16, 0.34, 0.1, 0.2, 0.06, 0.12, 0.04, 0.08];
    const wave = c.createPeriodicWave(new Float32Array(amp.length), new Float32Array(amp));
    this.tone = c.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.engine = [0, 7].map((detune) => {
      const o = c.createOscillator();
      o.setPeriodicWave(wave);
      o.detune.value = detune;
      o.connect(this.tone);
      o.start();
      return o;
    });
    this.tone.connect(this.engineGain).connect(this.out);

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

  /** Every frame. @param car null while nobody drives @param rain 0..1, how hard it rains */
  update(car, inside, rain = 0) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const to = (param, v, k = 0.05) => param.setTargetAtTime(v, t, k);
    to(this.rain.g.gain, rain * (inside ? 0.018 : 0.07) * (car ? 1 : 0.5), 0.3);
    to(this.rain.f.frequency, inside ? 900 : 1700, 0.3);
    to(this.patter.g.gain, rain * (inside ? 0.16 : 0.03) * (car ? 1 : 0.4), 0.3);
    if (!car) {
      for (const g of [this.engineGain, this.road.g, this.squeal.g]) to(g.gain, 0, 0.08);
      return;
    }
    const { sim } = car;
    const { rpm } = sim.drivetrain;
    const load = sim.load || 0;
    for (const o of this.engine) to(o.frequency, (rpm / 60) * car.spec.engine.voice, 0.03);
    to(this.tone.frequency, (inside ? 160 : 260) + rpm * (inside ? 0.1 : 0.2) + load * 500);
    to(this.engineGain.gain, (0.05 + (rpm / car.spec.engine.redline) * 0.09 + load * 0.07) * (inside ? 0.8 : 1));
    const v = Math.abs(sim.speed);
    to(this.road.g.gain, clamp(v / 40, 0, 1) * 0.35);
    to(this.road.f.frequency, 260 + v * (26 + 60 * rain)); // tyres hiss on a wet road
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
