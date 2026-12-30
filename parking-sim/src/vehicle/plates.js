// Number plates of Uzbekistan: what may stand on them and how they are drawn.
// Two kinds of the one-row car plate (520 x 110 mm), never mixed:
//   a private car     01 | A 123 BC     letter, three digits, two letters
//   an organisation   01 | 123 ABC      three digits, three letters
// The code of the region stands in a field of its own on the left, the flag and UZ on the right.

export const REGIONS = [
  { id: 'tashkent', name: 'Ташкент', codes: [1, 9] },
  { id: 'tashkent-region', name: 'Ташкентская область', codes: [10, 19] },
  { id: 'syrdarya', name: 'Сырдарьинская область', codes: [20, 24] },
  { id: 'jizzakh', name: 'Джизакская область', codes: [25, 29] },
  { id: 'samarkand', name: 'Самаркандская область', codes: [30, 39] },
  { id: 'fergana', name: 'Ферганская область', codes: [40, 49] },
  { id: 'namangan', name: 'Наманганская область', codes: [50, 59] },
  { id: 'andijan', name: 'Андижанская область', codes: [60, 69] },
  { id: 'kashkadarya', name: 'Кашкадарьинская область', codes: [70, 74] },
  { id: 'surkhandarya', name: 'Сурхандарьинская область', codes: [75, 79] },
  { id: 'bukhara', name: 'Бухарская область', codes: [80, 84] },
  { id: 'navoi', name: 'Навоийская область', codes: [85, 89] },
  { id: 'khorezm', name: 'Хорезмская область', codes: [90, 94] },
  { id: 'karakalpakstan', name: 'Республика Каракалпакстан', codes: [95, 99] },
];

export const KINDS = [
  { id: 'private', name: 'Частная машина', sample: '01 A 123 BC', slots: 'LDDDLL', groups: [1, 3, 2] },
  { id: 'company', name: 'Организация', sample: '01 123 ABC', slots: 'DDDLLL', groups: [3, 3] },
];

export const LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ'; // all but I, which reads as 1
export const DIGITS = '1234567890';

export const two = (n) => String(n).padStart(2, '0');
export const kindOf = (number) => KINDS[/\d/.test(number[2]) ? 1 : 0];
export const regionOf = (number) => REGIONS.find((r) => +number.slice(0, 2) >= r.codes[0] && +number.slice(0, 2) <= r.codes[1]);
export const codesOf = (region) => Array.from({ length: region.codes[1] - region.codes[0] + 1 }, (_, i) => two(region.codes[0] + i));

/** Is this a whole number of one of the two kinds? @param number without blanks, as in 01A123BC */
export function isPlate(number) {
  if (typeof number !== 'string' || number.length !== 8 || !/^\d\d/.test(number) || !regionOf(number)) return false;
  const { slots } = kindOf(number);
  const fits = [...slots].every((s, i) => (s === 'L' ? LETTERS : DIGITS).includes(number[i + 2]));
  return fits && number.replace(/\D/g, '').slice(2) !== '000';
}

/** 01A123BC -> 01 A 123 BC */
export function spaced(number) {
  let at = 2;
  return [number.slice(0, 2), ...kindOf(number).groups.map((n) => number.slice(at, (at += n)))].join(' ');
}

/** The same code, letters and digits in the order of the other kind. */
export function recast(number, kind) {
  const rest = number.slice(2);
  const letters = [...rest.replace(/\d/g, '')];
  const digits = [...rest.replace(/\D/g, '')];
  return number.slice(0, 2) + [...KINDS.find((k) => k.id === kind).slots].map((s) => (s === 'L' ? letters : digits).shift()).join('');
}

export function randomPlate(rnd, { kind = 'private', code } = {}) {
  const any = (list) => list[Math.floor(rnd() * list.length)];
  const region = any(REGIONS);
  const make = () => (code ?? any(codesOf(region))) + [...KINDS.find((k) => k.id === kind).slots].map((s) => any(s === 'L' ? LETTERS : DIGITS)).join('');
  let number = make();
  while (!isPlate(number)) number = make();
  return number;
}

// ---------------------------------------------------------------- the picture

export const PLATE = { width: 520, height: 110, corner: 7 }; // millimetres
const DIVIDER = 106.2; // behind the code of the region
const FLAG = { x: 467.5, y: 19, w: 38, h: 24.4 };
// The middles of the symbols, in millimetres from the left edge, as on the plates that are issued.
const CODE = [41.2, 78.7];
const PLACES = { private: [143, 209, 260.5, 312, 379, 434], company: [138, 188.5, 239, 318.3, 376.2, 434.1] };
const TALL = 75;
const SMALL = 56 / TALL; // the code of the region
const THICK = 11.6; // of the lying lines; the upright ones are heavier by
const HEAVY = 13.6 / 11.6;

// The heavy type of plates, hard to tamper with: every symbol is a line drawn in a box 75 high,
// 44.5 wide for a digit and 47.5 for a letter.
const STROKES = {
  0: 'M15 4.75H29.5A9 9 0 0 1 38.5 13.75V61.25A9 9 0 0 1 29.5 70.25H15A9 9 0 0 1 6 61.25V13.75A9 9 0 0 1 15 4.75Z',
  1: 'M0 20.2H7Q10 20.2 12 18L26.5 3V70M0 70.25H44.5',
  2: 'M9 21.5V17A12.5 12.25 0 0 1 21.5 4.75H26A12.5 12.25 0 0 1 38.5 17C38.5 41 6.3 49 6.3 66V70.25H44.5',
  3: 'M3 4.75H37.5L20.5 30V35.7H26A12.5 12.5 0 0 1 38.5 48.2V57.75A12.5 12.5 0 0 1 26 70.25H18.5A12.5 12.5 0 0 1 6 57.75V52.5',
  4: 'M31 -2L6.6 46V55.75H44.5M33 35V79',
  5: 'M44.5 4.75H6V34.25H13Q16 30.2 23 30.2C34 30.2 38.5 38 38.5 50C38.5 62 32 70.25 21 70.25C11 70.25 6 64.5 6 55.5',
  6: 'M29.5 -2C16 17 6 34 6 50A16.25 20.25 0 0 0 38.5 50C38.5 38 33 31.6 24 31.6Q13.5 31.6 9 39',
  7: 'M6 21V4.75H38V12L18.5 50Q15.5 56 15.5 62V79',
  8: 'M22.25 4.75C32 4.75 35.5 9 35.5 18.5C35.5 28 31 32.9 22.25 32.9C13.5 32.9 9 28 9 18.5C9 9 13 4.75 22.25 4.75ZM22.25 32.9C33 32.9 38.5 39 38.5 50.5C38.5 64 33 70.25 22.25 70.25C11.5 70.25 6 64 6 50.5C6 39 11.5 32.9 22.25 32.9Z',
  9: 'M15 77C28.5 58 38.5 41 38.5 25A16.25 20.25 0 0 0 6 25C6 37 11.5 43.4 20.5 43.4Q31 43.4 35.5 36',
  A: 'M5.8 79L19.6 4.75H27.9L41.7 79M11 55H36.5',
  B: 'M6 4.75H25C34 4.75 38 9.5 38 18C38 28 33 35.5 25 35.5H6ZM6 35.5H27C36.5 35.5 41.5 42 41.5 52.5C41.5 64 36 70.25 26 70.25H6Z',
  C: 'M38.5 22.5V4.75H17A11 11 0 0 0 6 15.75V52C6 64 12 70.25 23.75 70.25C35.5 70.25 41.5 63.5 41.5 49',
  D: 'M0 4.75H30A11.5 11.5 0 0 1 41.5 16.25V56.25A14 14 0 0 1 27.5 70.25H0M11 4.75V70.25',
  E: 'M47.5 4.75H6V70.25H47.5M6 31.25H35.5',
  F: 'M47.5 4.75H17A11 11 0 0 0 6 15.75V79M6 42.5H35.5',
  G: 'M38.5 17.5V15A10.25 10.25 0 0 0 28.3 4.75H17A11 11 0 0 0 6 15.75V58C6 66.5 12 70.25 20 70.25C29 70.25 36 66 41.5 59M41.5 79V39.25H21',
  H: 'M6 -4V79M41.5 -4V79M6 34H41.5',
  J: 'M16 4.75H41.5V56.25A14 14 0 0 1 27.5 70.25H18A12 12 0 0 1 6 58.25V49',
  K: 'M6 -4V79M43 -2L14 39M19 32L43 77',
  L: 'M6 -4V70.25H41.5V51.5',
  M: 'M5.5 79V-4M42 79V-4M8 -1L23.75 41L39.5 -1',
  N: 'M5.5 79V-4M42 79V-4M8.5 -4L39 79',
  O: 'M23.75 4.75C36 4.75 41.5 18 41.5 41C41.5 61.5 36 70.25 23.75 70.25C11.5 70.25 6 61.5 6 41C6 18 11.5 4.75 23.75 4.75Z',
  P: 'M0 4.75H27A14.5 14.5 0 0 1 41.5 19.25V26C41.5 38 36 44.25 26 44.25H10M10 4.75V79',
  Q: 'M23.75 4.75C36 4.75 41.5 10 41.5 18V44C41.5 59 36 70.25 23.75 70.25C12 70.25 6 62 6 50V18C6 10 12 4.75 23.75 4.75ZM22 49.5H27L46 77',
  R: 'M6 79V4.75H27A11.5 11.5 0 0 1 38.5 16.25V24.5C38.5 31.5 34 35.5 22 35.5H6M22 35.5L42.5 77',
  S: 'M38.5 18C38.5 9 33 4.75 23.75 4.75C14.5 4.75 9 9 9 18C9 40 41.5 36 41.5 56C41.5 66 35 70.25 24 70.25C12 70.25 6 65 6 54',
  T: 'M0 5.5H47.5M23.75 5V79',
  U: 'M6 -4V54C6 65 11 70.25 20 70.25C29 70.25 36 65 41.5 57M41.5 -4V79',
  V: 'M5.8 -4L19.6 70.25H27.9L41.7 -4',
  W: 'M5 -4L11.5 71H14L23.75 28L33.5 71H36L42.5 -4',
  X: 'M6 -1L41.5 76M41.5 -1L6 76',
  Y: 'M5.5 -1L23.75 41L42 -1M23.75 40V79',
  Z: 'M1 4.75H38.5L8 70.25H47.5',
};
const UZ = { U: 'M6 -4V52C6 64 12 70.25 23.75 70.25C35.5 70.25 41.5 64 41.5 52V-4', Z: STROKES.Z }; // plain and bold beside the flag
const THIN = { M: 9.4, N: 10, W: 9.4, X: 10.8, K: 10.8 };
const LINE = { x: 12, y: 9.5 }; // the weight the lines above are drawn for
const wide = (s) => (s >= '0' && s <= '9' ? 44.5 : 47.5);

const FINE = 4; // dots per millimetre of a finished symbol
const EDGE = 2; // millimetres of air around it
const ROUND = 1.1; // how far the corners are worn round, millimetres
const done = new Map();

/** A finished symbol on a canvas of its own, 75 mm high: the lines are drawn once and kept. */
function glyph(s, color, shape, pen) {
  const key = `${s}${color}${pen}`;
  if (done.has(key)) return done.get(key);
  const c = document.createElement('canvas');
  const w = (c.width = Math.round((wide(s) + 2 * EDGE) * FINE));
  const h = (c.height = (TALL + 2 * EDGE) * FINE);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(FINE, FINE);
  g.translate(EDGE, EDGE);
  // the ends are cut off level with the line
  g.beginPath();
  g.rect(-0.5, 0, wide(s) + 1, TALL);
  g.clip();
  // a heavier pen: the middles of the lines move inwards, the outside stays where it is
  const [thick, broad] = [pen, pen * HEAVY];
  const [kx, ky] = [(wide(s) - broad) / (wide(s) - LINE.x), (TALL - thick) / (TALL - LINE.y)];
  const line = (d) => {
    // the pen is broader than it is high
    const p = new Path2D();
    p.addPath(new Path2D(d), new DOMMatrix([kx / HEAVY, 0, 0, ky, (wide(s) * (1 - kx)) / 2 / HEAVY, (TALL * (1 - ky)) / 2]));
    return p;
  };
  g.scale(HEAVY, 1);
  g.strokeStyle = color;
  g.lineWidth = pen;
  g.lineJoin = 'miter';
  g.miterLimit = 3;
  g.stroke(line(shape));
  if (s === '0') {
    // the slot that tells a nought from an O
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 4.6;
    g.stroke(line('M27 24L47 8'));
  }
  // no corner of pressed metal is sharp: blurred, and the edge drawn anew
  const img = g.getImageData(0, 0, w, h);
  let a = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = img.data[i * 4 + 3];
  const reach = Math.round(ROUND * FINE);
  for (const [step, size, count] of [[1, w, h], [w, h, w], [1, w, h], [w, h, w]]) {
    const b = new Float32Array(a.length);
    const jump = step === 1 ? w : 1;
    for (let row = 0; row < count; row++) {
      let sum = 0;
      for (let i = -reach; i < size + reach; i++) {
        if (i + reach < size) sum += a[row * jump + (i + reach) * step];
        if (i - reach - 1 >= 0) sum -= a[row * jump + (i - reach - 1) * step];
        if (i >= 0 && i < size) b[row * jump + i * step] = sum / (2 * reach + 1);
      }
    }
    a = b;
  }
  g.globalCompositeOperation = 'source-over';
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  const flat = g.getImageData(w >> 1, h >> 1, 1, 1).data; // the edge is still cut off;
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < 3; k++) img.data[i * 4 + k] = flat[k];
    img.data[i * 4 + 3] = Math.max(0, Math.min(255, (a[i] - 127) * 4 + 127));
  }
  g.putImageData(img, 0, 0);
  done.set(key, c);
  return c;
}

/** One symbol, `x` is its middle and `y` its upper edge. */
function symbol(g, s, x, y, scale, color, shape = STROKES[s], pen = THIN[s] ?? THICK) {
  const c = glyph(s, color, shape, pen);
  const k = scale / FINE;
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, x - (c.width / 2) * k, y - EDGE * scale, c.width * k, c.height * k);
}

function flag(g, x, y, w, h) {
  const k = h / 100;
  const band = (from, to, color) => {
    g.fillStyle = color;
    g.fillRect(x, y + from * k, w, (to - from) * k);
  };
  band(0, 32, '#0099b5');
  band(32, 68, '#fff');
  band(68, 100, '#1eb53a');
  band(32, 34.5, '#ce1126');
  band(65.5, 68, '#ce1126');
  const disc = (cx, cy, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x + cx * k, y + cy * k, r * k, 0, 7);
    g.fill();
  };
  disc(22, 16, 11.5, '#fff');
  disc(26.5, 16, 11.5, '#0099b5');
  for (const [row, n] of [3, 4, 5].entries()) for (let i = 0; i < n; i++) disc(74 - (n - 1 - i) * 9.4, 7 + row * 9.2, 2.6, '#fff');
}

/** Rounded box as a path. */
function box(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The black symbols and lines that are pressed out of the metal. */
function print(g, number, ink) {
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = 3;
  box(g, 5.1, 5.1, PLATE.width - 10.2, PLATE.height - 10.2, 3);
  g.stroke();
  g.fillRect(DIVIDER - 1.35, 5, 2.7, PLATE.height - 10);
  for (const i of [0, 1]) symbol(g, number[i], CODE[i], (PLATE.height - TALL * SMALL) / 2, SMALL, ink);
  PLACES[kindOf(number).id].forEach((x, i) => symbol(g, number[i + 2], x, (PLATE.height - TALL) / 2, 1, ink));
}

/** Draws a plate into the area x, y, w, h. */
export function drawPlate(g, x, y, w, h, number) {
  g.save();
  g.translate(x, y);
  g.scale(w / PLATE.width, h / PLATE.height);
  g.fillStyle = '#f5f6f4';
  g.fillRect(0, 0, PLATE.width, PLATE.height);
  flag(g, FLAG.x, FLAG.y, FLAG.w, FLAG.h);
  for (const [i, c] of ['U', 'Z'].entries()) symbol(g, c, FLAG.x + FLAG.w / 2 + (i ? 10.9 : -10.9), 66.6, 0.34, '#1254ad', UZ[c], 13);
  print(g, number, '#101113');
  g.restore();
}

/** How far each point of the plate is pressed out, 0..1, with soft edges. The canvas is `w` x `h`. */
function heights(number, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.scale(w / PLATE.width, h / PLATE.height);
  print(g, number, '#fff');
  const { data } = g.getImageData(0, 0, w, h);
  let a = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = data[i * 4] / 255;
  // two passes of a small blur give the slope of pressed metal
  const reach = Math.max(1, Math.round(w / 700));
  for (let pass = 0; pass < 2; pass++) {
    for (const [dx, dy] of [[1, 0], [0, w]]) {
      const b = new Float32Array(a.length);
      const d = dx + dy;
      for (let i = 0; i < a.length; i++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k++) sum += a[Math.min(a.length - 1, Math.max(0, i + k * d))];
        b[i] = sum / (2 * reach + 1);
      }
      a = b;
    }
  }
  return a;
}

/** The pressed symbols as a normal map, drawn at the top of `g`. */
export function drawRelief(g, w, h, number, depth = 2.2) {
  const a = heights(number, w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = (a[y * w + Math.min(w - 1, x + 1)] - a[y * w + Math.max(0, x - 1)]) * depth;
      const dy = (a[Math.min(h - 1, y + 1) * w + x] - a[Math.max(0, y - 1) * w + x]) * depth;
      const l = Math.hypot(dx, dy, 1);
      img.data.set([(-dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
}

/** The picture in the garage: the plate as it looks in daylight, light from the upper left. */
export function paintPreview(canvas, number) {
  const { width: w, height: h } = canvas;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  drawPlate(g, 0, 0, w, h, number);
  const a = heights(number, w, h);
  const img = g.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const slope = a[Math.min(h - 1, y + 1) * w + x] - a[Math.max(0, y - 1) * w + x] + a[y * w + Math.min(w - 1, x + 1)] - a[y * w + Math.max(0, x - 1)];
      // the sheet itself is a little brighter where it catches the sky
      const sky = 1.02 - 0.1 * (y / h) + 0.05 * Math.exp(-(((x / w - 0.3 - (y / h) * 0.08) / 0.09) ** 2));
      const shine = slope * 0.62;
      for (let k = 0; k < 3; k++) {
        const v = img.data[i * 4 + k] * sky;
        img.data[i * 4 + k] = v + (shine > 0 ? (255 - v) * Math.min(0.6, shine) : v * Math.max(-0.5, shine));
      }
    }
  }
  g.putImageData(img, 0, 0);
}
