// Everything in the cabin that shows something: the instruments, the centre screen (or the telephone in
// older cars), the climate panel or radio, and the letters next to the gear selector. Canvas textures;
// each is only painted again when what it shows has changed.
import * as THREE from 'three';

const W = 640;
const H = 220;
const START = Math.PI * 0.78; // dial angles, clockwise from three o'clock
const SWEEP = Math.PI * 1.44;
const FONT = '"Sofia Sans Condensed", "Arial Narrow", Arial, sans-serif';

function canvas(w, h) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  return c;
}

function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function text(g, s, x, y, font, color, align = 'center') {
  g.font = `${font} ${FONT}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
}

const STYLES = {
  digital: { back: '#04060a', face: ['#121a24', '#070a0f'], ring: '#3c4753', mark: '#e9edf2', digits: '#dfe4ea', needle: '#ffffff', label: '#8b95a1' },
  classic: { back: '#080807', face: ['#171614', '#0c0b0a'], ring: '#b9b6ae', mark: '#e6e2c8', digits: '#e6e2c8', needle: '#ff5a2a', label: '#a6a28c' },
};

function dial(g, s, cx, cy, r, max, step, label, redFrom) {
  g.beginPath();
  g.arc(cx, cy, r, 0, 7);
  const bg = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
  s.face.forEach((c, i) => bg.addColorStop(i, c));
  g.fillStyle = bg;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = s.ring;
  g.stroke();
  for (let v = 0; v <= max + 1e-6; v += step / 4) {
    const a = START + (SWEEP * v) / max;
    const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
    const half = Math.abs((2 * v) / step - Math.round((2 * v) / step)) < 1e-6;
    const red = v >= redFrom;
    g.strokeStyle = red ? '#ff4438' : s.mark;
    g.lineWidth = major ? 4 : 1.6;
    const long = major ? 20 : half ? 14 : 10;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    g.lineTo(cx + Math.cos(a) * (r - long), cy + Math.sin(a) * (r - long));
    g.stroke();
    if (major) text(g, String(Math.round(v)), cx + Math.cos(a) * (r - 33), cy + Math.sin(a) * (r - 33), '700 19px', red ? '#ff6a5e' : s.digits);
  }
  text(g, label, cx, cy + r * 0.62, '600 15px', s.label);
}

/** A small gauge: an arc from one side to the other. */
function little(g, s, cx, cy, r, label, share, low) {
  g.lineCap = 'butt';
  for (const [a, b, c] of [[1.15, 1.85, s.ring], low === 'left' ? [1.15, 1.25, '#ff4438'] : [1.75, 1.85, '#ff4438']]) {
    g.beginPath();
    g.arc(cx, cy, r, Math.PI * a, Math.PI * b);
    g.lineWidth = 4;
    g.strokeStyle = c;
    g.stroke();
  }
  const a = Math.PI * (1.15 + 0.7 * Math.min(1, Math.max(0, share)));
  g.strokeStyle = s.needle;
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
  g.stroke();
  text(g, label, cx, cy + 13, '600 14px', s.label);
}

function needle(g, s, cx, cy, r, share, accent) {
  const a = START + SWEEP * Math.min(1.02, Math.max(0, share));
  if (accent) {
    g.beginPath();
    g.arc(cx, cy, r - 2, START, a);
    g.strokeStyle = accent;
    g.lineWidth = 5;
    g.lineCap = 'butt';
    g.stroke();
  }
  g.strokeStyle = s.needle;
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx - Math.cos(a) * 14, cy - Math.sin(a) * 14);
  g.lineTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
  g.stroke();
  g.fillStyle = '#20262d';
  g.beginPath();
  g.arc(cx, cy, 13, 0, 7);
  g.fill();
}

/** Signs of the lamps: a headlight and a filling pump. */
function beam(g, x, y, color) {
  g.fillStyle = g.strokeStyle = color;
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(x + 3, y, 8, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  for (const d of [-6, 0, 6]) {
    g.beginPath();
    g.moveTo(x - 2, y + d);
    g.lineTo(x - 13, y + d + 3);
    g.stroke();
  }
}

function pump(g, x, y, color) {
  g.fillStyle = g.strokeStyle = color;
  g.fillRect(x - 8, y - 9, 11, 18);
  g.clearRect(x - 6, y - 7, 7, 5);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + 3, y);
  g.lineTo(x + 7, y);
  g.lineTo(x + 7, y + 6);
  g.lineTo(x + 10, y + 6);
  g.lineTo(x + 10, y - 5);
  g.lineTo(x + 6, y - 9);
  g.stroke();
}

/** The arrow of a turn signal. @param side 1 = left */
function arrow(g, x, y, side) {
  g.fillStyle = '#35d07c';
  g.beginPath();
  for (const [i, [a, b]] of [[-15, 0], [0, -13], [0, -6], [14, -6], [14, 6], [0, 6], [0, 13]].entries()) g[i ? 'lineTo' : 'moveTo'](x + a * side, y + b);
  g.fill();
}

/** Three round faces next to each other: petrol and water, speed with a display in it, revs. */
class TrioCluster {
  constructor({ revs = 7, speed = 260, red = 6.3 }) {
    Object.assign(this, { revs, speed });
    this.s = { ...STYLES.digital, face: ['#0b0c0e', '#050607'], ring: '#c9ced3', needle: '#ff6a2a' };
    [this.c, this.face] = [canvas(640, 233), canvas(640, 233)];
    this.g = this.c.getContext('2d');
    const f = this.face.getContext('2d');
    f.fillStyle = '#050607';
    f.fillRect(0, 0, 640, 233);
    dial(f, this.s, ...TRIO.speed, speed, 20, '', Infinity);
    dial(f, this.s, ...TRIO.revs, revs, 1, '×1000', red);
    dial(f, this.s, ...TRIO.fuel, 0, 1, '', Infinity);
    f.fillStyle = '#0a0b0d';
    f.fillRect(TRIO.fuel[0] - 74, TRIO.fuel[1] - 74, 148, 148);
    const [x, y] = TRIO.fuel;
    for (let i = 0; i <= 4; i++) {
      for (const side of [-1, 1]) {
        const a = Math.PI / 2 + side * (0.55 + i * 0.5);
        const at = (r) => [x - Math.cos(a) * r, y + Math.sin(a) * r];
        f.strokeStyle = (side < 0 && i === 0) || (side > 0 && i === 4) ? '#ff4438' : this.s.mark;
        f.lineWidth = i % 2 ? 2 : 4;
        f.beginPath();
        f.moveTo(...at(76));
        f.lineTo(...at(i % 2 ? 68 : 62));
        f.stroke();
        if (i % 2 === 0) text(f, (side < 0 ? ['0', '½', '1'] : ['40', '80', '120'])[i / 2], ...at(47), '700 17px', this.s.digits);
      }
    }
    pump(f, x - 18, y + 34, this.s.label);
    text(f, '°C', x + 18, y + 34, '700 17px', this.s.label);
    this.texture = texture(this.c);
    this.shown = '';
    this.update({ kmh: 0, rpm: 0, gear: 'D1', fuel: 1, lit: false });
  }

  update({ kmh, rpm, gear, fuel, lit, left = false, right = false }) {
    const key = `${kmh.toFixed(0)}|${(rpm / 40).toFixed(0)}|${gear}|${(fuel * 50).toFixed(0)}|${lit}|${left}|${right}`;
    if (key === this.shown) return;
    this.shown = key;
    const { g, s } = this;
    g.drawImage(this.face, 0, 0);
    needle(g, s, ...TRIO.speed, kmh / this.speed);
    needle(g, s, ...TRIO.revs, rpm / 1000 / this.revs);
    const [x, y] = TRIO.fuel;
    for (const [side, share] of [[-1, fuel], [1, 0.5]]) {
      const a = Math.PI / 2 + side * (0.55 + 2 * Math.min(1, Math.max(0, share)));
      g.strokeStyle = s.needle;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + side * -4, y);
      g.lineTo(x - Math.cos(a) * 64, y + Math.sin(a) * 64);
      g.stroke();
    }
    g.fillStyle = '#20262d';
    g.beginPath();
    g.arc(x, y, 11, 0, 7);
    g.fill();
    // the display covers the foot of the big needle, as in the car
    const [cx, cy] = TRIO.speed;
    const bg = g.createLinearGradient(0, cy - 50, 0, cy + 50);
    bg.addColorStop(0, '#1b2026');
    bg.addColorStop(1, '#07090c');
    g.fillStyle = bg;
    g.beginPath();
    g.arc(cx, cy, 54, 0, 7);
    g.fill();
    g.strokeStyle = '#6d747b';
    g.lineWidth = 2;
    g.stroke();
    text(g, String(Math.round(kmh)), cx, cy - 12, '700 42px', '#f2f4f7');
    text(g, 'км/ч', cx, cy + 14, '600 14px', s.label);
    text(g, gear, cx, cy + 34, '700 22px', '#ffc928');
    if (fuel < 0.15) pump(g, TRIO.fuel[0], TRIO.fuel[1] + 58, '#ff9a2a');
    if (lit) beam(g, TRIO.revs[0] + 6, TRIO.revs[1] + 34, '#4fd08a');
    if (left) arrow(g, cx - 30, cy + 82, 1);
    if (right) arrow(g, cx + 30, cy + 82, -1);
    this.texture.needsUpdate = true;
  }
}
// middle and radius of each face; the holes in the dashboard of the model are there
const TRIO = { fuel: [83, 149, 82], speed: [316, 116, 113], revs: [556, 149, 82] };

class GaugeCluster {
  constructor({ dials, accent, revs = 7, speed = 240, red = 6.45 }) {
    Object.assign(this, { revs, speed });
    this.s = STYLES[dials];
    this.accent = dials === 'digital' ? accent : null;
    const c = canvas(W, H);
    this.g = c.getContext('2d');
    this.face = canvas(W, H);
    const f = this.face.getContext('2d');
    f.fillStyle = this.s.back;
    f.fillRect(0, 0, W, H);
    dial(f, this.s, 118, 112, 100, revs, revs > 10 ? 2 : 1, 'об/мин ×1000', red);
    dial(f, this.s, W - 118, 112, 100, speed, speed > 240 ? 50 : 40, 'км/ч', Infinity);
    this.texture = texture(c);
    this.shown = '';
    this.update({ kmh: 0, rpm: 0, gear: 'D1', fuel: 1, lit: false });
  }

  update({ kmh, rpm, gear, fuel, lit, left = false, right = false }) {
    const key = `${kmh.toFixed(0)}|${(rpm / 40).toFixed(0)}|${gear}|${(fuel * 50).toFixed(0)}|${lit}|${left}|${right}`;
    if (key === this.shown) return;
    this.shown = key;
    const { g, s } = this;
    g.drawImage(this.face, 0, 0);
    needle(g, s, 118, 112, 100, rpm / 1000 / this.revs, this.accent);
    needle(g, s, W - 118, 112, 100, kmh / this.speed, this.accent);
    const low = fuel < 0.15;
    if (this.accent) {
      text(g, gear, W / 2, 76, '700 64px', this.accent);
      text(g, String(Math.round(kmh)), W / 2, 136, '700 44px', '#f2f4f7');
      text(g, 'км/ч', W / 2, 164, '600 17px', s.label);
      // petrol as a bar
      g.fillStyle = '#29323c';
      g.fillRect(W / 2 - 46, 192, 92, 7);
      g.fillStyle = low ? '#ff4438' : '#e9edf2';
      g.fillRect(W / 2 - 46, 192, 92 * Math.min(1, fuel), 7);
      pump(g, W / 2 - 66, 194, low ? '#ff4438' : s.label);
    } else {
      little(g, s, W / 2, 76, 48, 'бензин', fuel, 'left');
      little(g, s, W / 2, 158, 48, 'вода', 0.5, 'right');
      text(g, gear, W / 2, 196, '700 30px', '#ffc928');
      if (low) pump(g, W / 2 - 66, 196, '#ff9a2a');
    }
    if (lit) beam(g, W / 2 + (this.accent ? 68 : 66), 194, '#4fd08a');
    if (left) arrow(g, W / 2 - 62, 24, 1);
    if (right) arrow(g, W / 2 + 62, 24, -1);
    this.texture.needsUpdate = true;
  }
}

/** The centre screen: a map with the car on it, live in the city, and the time and the weather next to it. */
class CentreScreen {
  constructor() {
    const c = canvas(384, 200);
    this.g = c.getContext('2d');
    this.texture = texture(c);
    this.wait = 0;
    this.info = { clock: '14:20', degrees: 21 };
    this.draw(null);
  }

  /** @param map canvas of the city map while it is being kept up to date, or null */
  update(dt, map) {
    this.wait -= dt;
    if (this.wait > 0 || (!map && !this.map && this.said === this.info.clock)) return;
    this.wait = 0.2;
    this.draw(map);
  }

  draw(map) {
    this.map = map;
    this.said = this.info.clock;
    const { g } = this;
    g.save();
    g.fillStyle = '#121a24';
    g.fillRect(0, 0, 384, 200);
    if (map?.width) {
      g.beginPath();
      g.rect(0, 0, 268, 200);
      g.clip();
      const k = 268 / map.width;
      g.drawImage(map, 0, 100 - (map.height * k) / 2 - 6, 268, map.height * k);
    } else {
      g.fillStyle = '#1b2735';
      for (const [x, y, w, h] of [[14, 16, 92, 58], [128, 16, 122, 58], [14, 110, 92, 76], [128, 110, 122, 76]]) g.fillRect(x, y, w, h);
      g.fillStyle = '#24402f';
      g.fillRect(150, 124, 78, 46);
      g.strokeStyle = '#3b7cff';
      g.lineWidth = 9;
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(117, 200);
      g.lineTo(117, 92);
      g.lineTo(258, 92);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(117, 142);
      g.lineTo(129, 170);
      g.lineTo(117, 163);
      g.lineTo(105, 170);
      g.fill();
    }
    g.restore();
    g.fillStyle = '#0b1118';
    g.fillRect(268, 0, 116, 200);
    text(g, this.info.clock, 326, 38, '700 42px', '#ffffff');
    text(g, `${this.info.degrees} °C`, 326, 74, '600 22px', '#aeb7c1');
    g.fillStyle = '#263241';
    g.fillRect(284, 96, 84, 2);
    text(g, 'Радио', 326, 118, '600 18px', '#8b95a1');
    text(g, '102,4', 326, 144, '700 30px', '#ffc928');
    g.fillStyle = '#ffc928';
    for (let i = 0; i < 9; i++) {
      const h = 5 + 13 * Math.abs(Math.sin(i * 1.9 + 0.6));
      g.fillRect(288 + i * 9, 184 - h, 5, h);
    }
    this.texture.needsUpdate = true;
  }
}

/** Letters next to the selector; the one in use is lit. */
class Letters {
  constructor(accent) {
    const c = canvas(40, 230);
    this.g = c.getContext('2d');
    this.accent = accent;
    this.texture = texture(c);
    this.update('P');
  }

  update(now) {
    if (now === this.now) return;
    this.now = now;
    this.g.fillStyle = '#0a0b0d';
    this.g.fillRect(0, 0, 40, 230);
    ['P', 'R', 'N', 'D'].forEach((l, i) => text(this.g, l, 20, 32 + i * 56, '700 40px', l === now ? this.accent : '#8b9096'));
    this.texture.needsUpdate = true;
  }
}

function climatePanel(accent) {
  const c = canvas(448, 124);
  const g = c.getContext('2d');
  g.fillStyle = '#07090c';
  g.fillRect(0, 0, 448, 124);
  for (const x of [84, 364]) {
    text(g, '21,0', x, 46, '700 54px', '#f2f4f7');
    text(g, '°C', x + 62, 34, '600 20px', '#8b95a1');
  }
  // a fan and its speed
  g.save();
  g.translate(200, 46);
  g.fillStyle = accent;
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    g.beginPath();
    g.ellipse(0, -11, 6, 10, 0.5, 0, 7);
    g.fill();
  }
  g.restore();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i < 3 ? accent : '#2b333c';
    g.fillRect(228 + i * 11, 58 - i * 6, 7, 8 + i * 6);
  }
  g.fillStyle = '#1d242c';
  g.fillRect(16, 84, 416, 2);
  ['AUTO', 'A/C', 'MAX', 'OFF'].forEach((s, i) => text(g, s, 76 + i * 99, 105, '700 22px', i < 2 ? accent : '#77818c'));
  return texture(c);
}

function radio() {
  const c = canvas(448, 124);
  const g = c.getContext('2d');
  g.fillStyle = '#0b0a09';
  g.fillRect(0, 0, 448, 124);
  const bg = g.createLinearGradient(0, 14, 0, 78);
  bg.addColorStop(0, '#e9d9a6');
  bg.addColorStop(1, '#bfa566');
  g.fillStyle = bg;
  g.fillRect(16, 12, 416, 64);
  g.strokeStyle = '#2b2418';
  g.lineWidth = 2;
  for (let i = 0; i <= 40; i++) {
    g.beginPath();
    g.moveTo(34 + i * 9.5, 44);
    g.lineTo(34 + i * 9.5, i % 5 ? 52 : 60);
    g.stroke();
    if (i % 10 === 0) text(g, String(88 + i / 2), 34 + i * 9.5, 30, '700 20px', '#2b2418');
  }
  g.fillStyle = '#d8301e';
  g.fillRect(308, 16, 4, 56);
  for (let i = 0; i < 5; i++) {
    const k = g.createLinearGradient(0, 86, 0, 116);
    k.addColorStop(0, '#d9dbdd');
    k.addColorStop(1, '#7d8185');
    g.fillStyle = k;
    g.fillRect(20 + i * 83, 86, 76, 30);
    text(g, String(i + 1), 58 + i * 83, 102, '700 18px', '#26282a');
  }
  return texture(c);
}

export class Instruments {
  /** @param style from cabinOf() in cabins.js */
  constructor(style) {
    const old = style.dials === 'classic';
    this.cluster = style.dials === 'trio' ? new TrioCluster(style) : new GaugeCluster(style);
    this.centre = new CentreScreen();
    this.letters = old ? null : new Letters(style.accent);
    this.panel = old ? radio() : climatePanel(style.accent);
  }

  get textures() {
    return { gauges: this.cluster.texture, screen: this.centre.texture, climate: this.panel, shifter: this.letters?.texture ?? null };
  }

  /** @param now {kmh, rpm, gear, fuel 0..1, lit} */
  update(now) {
    this.cluster.update(now);
    this.letters?.update(now.gear[0] === 'R' ? 'R' : now.gear[0] === 'N' ? 'N' : 'D');
  }

  /** @param a from atmosphere() */
  setAir(a) {
    const clock = { day: '14:20', sunset: '20:45', night: '23:10' }[a.time];
    const degrees = { day: 21, sunset: 17, night: 12 }[a.time] - (a.weather === 'rain' ? 6 : a.weather === 'fog' ? 5 : a.weather === 'cloudy' ? 2 : 0);
    this.centre.info = { clock, degrees };
    this.centre.said = null;
  }

  dispose() {
    for (const t of Object.values(this.textures)) t?.dispose();
  }
}
