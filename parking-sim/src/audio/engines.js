// How the engines sound. One loop of a few whole engine cycles is worked out sample by sample: every
// cylinder sends a pressure pulse down its exhaust pipe, the pipe rings, the silencer takes the edge off,
// and the valves tick. No Web Audio in here, so that the tests can look at the result.
import { mulberry32 } from '../world/random.js';

export const RATE = 24000;
const LENGTH = 0.85; // seconds, roughly: long enough not to be heard as a loop

const even = (n) => Array.from({ length: n }, (_, i) => i / n);
/**
 * at: when the cylinders fire, as shares of a cycle (two turns); pipe: which exhaust pipe each one uses
 * length: of the pipes in ms, there and back; ring: how much of a pulse comes back
 * body: [Hz, sharpness, strength] of what resonates; cut: Hz, where the silencer begins to swallow
 * uneven: from cycle to cycle; tick: valve gear; knock: diesel; breath: air rushing in; pops: on the overrun
 * turbo: whistle and blow-off; whine: straight-cut gears; loud: 1 = a family car
 */
const FOUR = { at: even(4), length: [6.1], ring: 0.45, body: [[118, 3, 0.9], [265, 4, 0.55], [620, 5, 0.22]], cut: 1500, uneven: 0.08, tick: 0.07, knock: 0, breath: 0.25, loud: 1 };
const V8 = { at: even(8), pipe: [0, 1, 0, 0, 1, 0, 1, 1], length: [8.3, 9.9], ring: 0.5, body: [[74, 3, 1.1], [168, 3.5, 0.7], [410, 4, 0.3]], cut: 1700, uneven: 0.07, tick: 0.03, knock: 0, breath: 0.28, loud: 1.15 };
const DIESEL = { ...FOUR, length: [7.4], body: [[92, 3, 1], [215, 4, 0.6], [900, 3, 0.25]], cut: 1300, uneven: 0.1, tick: 0.05, knock: 0.5, breath: 0.2, turbo: 0.35 };
const OLD = { ...FOUR, length: [5.2], ring: 0.52, body: [[134, 3.5, 0.9], [330, 4, 0.7], [890, 5, 0.3]], cut: 2000, uneven: 0.2, tick: 0.17, breath: 0.35 };

export const ENGINES = {
  sedan: FOUR,
  hatch: { ...FOUR, length: [5.3], body: [[136, 3, 0.9], [310, 4, 0.6], [740, 5, 0.28]], cut: 1700 },
  suv: { ...FOUR, at: even(6), pipe: [0, 1, 0, 1, 0, 1], length: [7, 7.9], body: [[104, 3, 1], [236, 4, 0.6], [560, 5, 0.25]], cut: 1500, uneven: 0.06 },
  coupe: { ...FOUR, at: even(6), length: [6.6], ring: 0.55, body: [[112, 3, 0.9], [290, 4, 0.8], [830, 4, 0.4]], cut: 2600, uneven: 0.05, breath: 0.4, turbo: 0.8, pops: 1, loud: 1.15 },
  van: DIESEL,
  pickup: { ...DIESEL, length: [8.4], body: [[80, 3, 1.1], [190, 4, 0.6], [780, 3, 0.28]], knock: 0.62, turbo: 0.45, loud: 1.1 },
  u70: { ...FOUR, length: [5.6], ring: 0.5, body: [[126, 3, 1], [288, 4, 0.7], [700, 5, 0.3]], cut: 1800, uneven: 0.12, tick: 0.1 },
  u01: OLD,
  u09: { ...OLD, length: [4.9], body: [[142, 3.5, 0.9], [355, 4, 0.7], [960, 5, 0.32]], uneven: 0.16, tick: 0.14 },
  u24: { ...OLD, length: [7], body: [[100, 3.5, 1], [240, 4, 0.6], [640, 5, 0.25]], cut: 1500, uneven: 0.17, tick: 0.12 },
  u44: { ...OLD, length: [5.6], whine: 1, uneven: 0.2, tick: 0.15 },
  frame: { ...V8, pops: 1, loud: 1.3 },
  exec: { ...V8, length: [7.2, 8], ring: 0.4, cut: 1400, loud: 0.95, turbo: 0.25 },
  super: { ...V8, at: even(8), pipe: [0, 1, 0, 1, 0, 1, 0, 1], length: [4.1, 4.4], ring: 0.58, body: [[150, 3, 0.7], [420, 4, 0.9], [1150, 4, 0.6]], cut: 4200, uneven: 0.03, breath: 0.45, pops: 1, loud: 1.3 },
  karvon: { ...FOUR, length: [5.9], ring: 0.5, body: [[122, 3.5, 1], [300, 4, 0.75], [780, 5, 0.3]], cut: 1900, uneven: 0.14, tick: 0.13 },
  gilos: { ...FOUR, at: even(3), length: [4.6], ring: 0.5, body: [[150, 3, 0.9], [380, 4, 0.7], [980, 5, 0.3]], cut: 2000, uneven: 0.17, tick: 0.12, breath: 0.3 },
  non: { ...FOUR, at: even(3), length: [6.8], ring: 0.42, body: [[108, 4, 1.1], [255, 4, 0.8], [600, 4, 0.4]], cut: 1600, uneven: 0.2, tick: 0.2, whine: 0.5, loud: 1.1 },
  osmon: { ...FOUR, length: [5.7], body: [[116, 3, 0.9], [250, 4, 0.6], [690, 5, 0.24]], cut: 1600, uneven: 0.09, tick: 0.08 },
  shamol: { ...FOUR, length: [6.5], ring: 0.4, body: [[106, 3, 0.95], [282, 4, 0.5], [560, 5, 0.2]], cut: 1400, uneven: 0.07, tick: 0.06 },
  sulton: { ...FOUR, length: [6.9], body: [[98, 3, 1.1], [225, 4, 0.7], [520, 4, 0.35]], cut: 1700, uneven: 0.05, tick: 0.03, turbo: 0.6, breath: 0.35, loud: 1.05 },
  // for the traffic
  other: FOUR,
  bus: { ...DIESEL, at: even(6), length: [10.5], body: [[62, 3, 1.2], [150, 4, 0.6], [640, 3, 0.25]], cut: 1000, knock: 0.45, loud: 1.4 },
};

/** Engine speeds at which loops are made; in between they are played faster or slower and blended. */
export function pointsOf({ idle, redline }) {
  const steps = 5;
  return Array.from({ length: steps }, (_, i) => Math.round(idle * (redline / idle) ** (i / (steps - 1))));
}

/** Two rounds through the loop, so that the second one begins with what the first has left ringing. */
function rounds(n, step) {
  const out = new Float32Array(n);
  for (let lap = 0; lap < 2; lap++) for (let i = 0; i < n; i++) out[i] = step(i);
  return out;
}

function resonator(x, hz, q) {
  const w = (2 * Math.PI * Math.min(hz, RATE * 0.45)) / RATE;
  const a = Math.sin(w) / (2 * q);
  const [b0, a1, a2] = [a / (1 + a), (-2 * Math.cos(w)) / (1 + a), (1 - a) / (1 + a)];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return rounds(x.length, (i) => {
    const y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x[i], y1, y];
    return y;
  });
}

function lowpass(x, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let [a, b] = [0, 0];
  return rounds(x.length, (i) => (b += k * ((a += k * (x[i] - a)) - b)));
}

/** @returns {Float32Array} a seamless loop of whole cycles @param load 0 = rolling in gear, 1 = full throttle */
export function engineLoop(p, rpm, load, seed = 1) {
  const rnd = mulberry32(seed + Math.round(rpm));
  const cycle = (120 / rpm) * RATE; // samples
  const cycles = Math.max(3, Math.round((LENGTH * RATE) / cycle));
  const n = Math.round(cycles * cycle);
  const each = n / cycles;
  const white = Float32Array.from({ length: n }, () => rnd() * 2 - 1);
  const pipes = p.length.map(() => new Float32Array(n));
  const beat = new Float32Array(n); // where the cylinders are at work, for everything that follows them
  const metal = new Float32Array(n);
  const own = p.at.map(() => 1 + (rnd() - 0.5) * 1.2 * p.uneven); // no two cylinders are the same
  const width = Math.max(RATE * 0.0007, Math.min(RATE * 0.0042, each * (0.075 - 0.02 * load)));
  const strength = 0.4 + 0.6 * load;
  for (let c = 0; c < cycles; c++) {
    p.at.forEach((at, k) => {
      const rough = p.uneven * (1.5 - load);
      const start = (c + at + (rnd() - 0.5) * 0.012 * p.uneven * 8) * each;
      const hit = strength * own[k] * (1 + (rnd() - 0.5) * 2 * rough);
      const pipe = pipes[p.pipe?.[k] ?? 0];
      const tail = width * 5;
      for (let i = 0; i < tail; i++) {
        const j = (Math.floor(start + i) + n) % n;
        const x = i / width;
        // up fast, down slower, then a short suction
        const v = x < 0.4 ? Math.sin((x / 0.4) * Math.PI * 0.5) : x < 1.4 ? Math.cos((x - 0.4) * Math.PI * 0.5) : -0.32 * Math.sin(((x - 1.4) / 3.6) * Math.PI);
        const env = Math.exp(-x * 1.1);
        pipe[j] += hit * (v + white[j] * env * (0.12 + 0.3 * load));
        beat[j] += hit * env;
      }
      if (p.knock) {
        // the blow of a diesel: hard, and never twice the same
        const blow = p.knock * (0.5 + 0.8 * rnd()) * (1.15 - 0.45 * load);
        for (let i = 0; i < RATE * 0.006; i++) metal[(Math.floor(start + i) + n) % n] += blow * Math.exp(-i / (RATE * 0.0012)) * (Math.sin(i * 0.52) + 0.6 * Math.sin(i * 0.83) + 0.5 * white[i]);
      }
      if (p.tick) {
        const at2 = start + each * 0.5 * (0.45 + 0.1 * rnd());
        for (let i = 0; i < RATE * 0.003; i++) metal[(Math.floor(at2 + i) + n) % n] += p.tick * (0.7 + 0.6 * rnd()) * Math.exp(-i / (RATE * 0.0006)) * Math.sin(i * 0.92);
      }
    });
  }
  // the pipes: a pulse runs to the open end and comes back upside down, duller each time
  const exhaust = new Float32Array(n);
  pipes.forEach((x, k) => {
    const back = Math.round((p.length[k] / 1000) * RATE);
    const line = new Float32Array(back);
    let [at, dull] = [0, 0];
    const y = rounds(n, (i) => {
      dull += 0.55 * (line[at] - dull);
      const v = x[i] - p.ring * dull;
      line[at] = v;
      at = (at + 1) % back;
      return v;
    });
    for (let i = 0; i < n; i++) exhaust[i] += y[i];
  });
  const out = lowpass(exhaust, p.cut * (1.1 + 1.6 * load) * (0.8 + 0.6 * (rpm / 6000)));
  for (const [hz, q, k] of p.body) resonator(exhaust, hz, q).forEach((v, i) => (out[i] += v * k * 1.6));
  const rush = resonator(white.map((v, i) => v * (0.3 + Math.min(1.5, beat[i]))), 340 + rpm * 0.09, 0.8);
  const breath = p.breath * (0.25 + 0.75 * load) * (0.4 + rpm / 5000);
  for (let i = 0; i < n; i++) out[i] += rush[i] * breath + metal[i] * 0.55;
  // no direct current, the same loudness everywhere, and soft edges
  let mean = 0;
  for (const v of out) mean += v / n;
  let power = 0;
  for (let i = 0; i < n; i++) power += (out[i] -= mean) ** 2 / n;
  // under load it is driven harder: that is the rasp. Then the deep end is taken back, or a phone would
  // hear nothing but a hum and play nothing at all: its speaker begins at some 250 Hz.
  const drive = (0.8 + 1.0 * load) / Math.sqrt(power);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * drive + 0.12 * load) - 0.12 * load;
  const deep = lowpass(out, 900);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += (out[i] = out[i] - deep[i] * 0.86) ** 2 / n;
  const level = 0.24 / Math.sqrt(sum);
  mean = 0;
  for (let i = 0; i < n; i++) mean += (out[i] = Math.max(-1, Math.min(1, out[i] * level))) / n;
  for (let i = 0; i < n; i++) out[i] -= mean;
  return out;
}
