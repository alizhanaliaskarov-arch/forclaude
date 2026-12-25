// One running engine: loops for several engine speeds, with and without load, all playing at once;
// what is heard is a blend of the two nearest speeds, bent to the exact one.
import { ENGINES, RATE, engineLoop, pointsOf } from './engines.js';

const kept = new Map(); // id -> loops that have been worked out
const queue = [];
let busy = false;

/** One loop at a time with a pause in between, so that the picture does not stop. */
function work() {
  const job = queue.shift();
  busy = !!job;
  if (!job) return;
  job();
  setTimeout(work, 12);
}

/** @returns {Promise<{rpm: number, off: AudioBuffer, on: AudioBuffer}[]>} */
function loopsFor(ctx, id, limits, some) {
  const key = id + (some ? '-far' : '');
  if (kept.has(key)) return kept.get(key);
  const profile = ENGINES[id] || ENGINES.other;
  const points = pointsOf(limits).filter((_, i) => !some || i === 1 || i === 3);
  const make = (rpm, load) =>
    new Promise((done) => {
      queue.push(() => {
        const x = engineLoop(profile, rpm, load, id.length + 7);
        const b = ctx.createBuffer(1, x.length, RATE);
        b.getChannelData(0).set(x);
        done(b);
      });
    });
  const all = Promise.all(points.map(async (rpm) => (some ? { rpm, on: await make(rpm, 0.6) } : { rpm, off: await make(rpm, 0), on: await make(rpm, 1) })));
  kept.set(key, all);
  if (!busy) {
    busy = true;
    setTimeout(work, 0);
  }
  return all;
}

export class EngineVoice {
  /** @param far a simple voice for somebody else's car: two speeds, one load */
  constructor(ctx, out, id, limits, far = false) {
    this.ctx = ctx;
    this.id = id;
    this.profile = ENGINES[id] || ENGINES.other;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(out);
    this.points = [];
    loopsFor(ctx, id, limits, far).then((loops) => {
      if (this.stopped) return;
      const at = ctx.currentTime + 0.03;
      const play = (buffer) => {
        if (!buffer) return null;
        const s = ctx.createBufferSource();
        const g = ctx.createGain();
        s.buffer = buffer;
        s.loop = true;
        g.gain.value = 0;
        s.connect(g).connect(this.out);
        s.start(at); // together: the blend needs their pulses in step
        return { s, g };
      };
      this.points = loops.map(({ rpm, off, on }) => ({ rpm, off: play(off), on: play(on) }));
    });
  }

  get ready() {
    return this.points.length > 0;
  }

  /** @param rpm @param load 0..1 @param gain @param bend for the Doppler effect */
  set(rpm, load, gain, bend = 1) {
    const t = this.ctx.currentTime;
    const { points } = this;
    this.out.gain.setTargetAtTime(gain, t, 0.04);
    if (!points.length) return;
    let k = 0;
    while (k < points.length - 2 && rpm > points[k + 1].rpm) k++;
    const [a, b] = [points[k], points[k + 1]];
    const mix = Math.min(1, Math.max(0, Math.log(rpm / a.rpm) / Math.log(b.rpm / a.rpm)));
    points.forEach((p, i) => {
      const w = i === k ? 1 - mix : i === k + 1 ? mix : 0;
      for (const [part, share] of [[p.off, 1 - load], [p.on, p.off ? load : 1]]) {
        if (!part) continue;
        part.g.gain.setTargetAtTime(w * share, t, 0.03);
        part.s.playbackRate.setTargetAtTime(Math.min(8, (rpm / p.rpm) * bend), t, 0.025);
      }
    });
  }

  stop() {
    this.stopped = true;
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.06);
    for (const p of this.points) for (const part of [p.off, p.on]) part?.s.stop(t + 0.4);
    setTimeout(() => this.out.disconnect(), 600);
  }
}
