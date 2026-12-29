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
const FIELD = { left: 9, divider: 92, right: 463, blue: 512 }; // where the fields of the plate begin and end
const GLYPH = { width: 44, height: 75 };

// Every symbol is one stroke of the same thickness, drawn in a box of 44 x 75.
const ROUND = 'M17.5 5.5H26.5A12 12 0 0 1 38.5 17.5V57.5A12 12 0 0 1 26.5 69.5H17.5A12 12 0 0 1 5.5 57.5V17.5A12 12 0 0 1 17.5 5.5Z';
const STROKES = {
  0: ROUND,
  1: 'M9 22L25.5 7V75',
  2: 'M5.5 23V17.5A12 12 0 0 1 17.5 5.5H26.5A12 12 0 0 1 38.5 17.5V24Q38.5 30 34 35L7.5 69.5H42',
  3: 'M5.5 21V17.5A12 12 0 0 1 17.5 5.5H25.5A12 12 0 0 1 37.5 17.5V24A12 12 0 0 1 25.5 36H16M25.5 36A13 13 0 0 1 38.5 49V57.5A12 12 0 0 1 26.5 69.5H17.5A12 12 0 0 1 5.5 57.5V53',
  4: 'M25 0L7.5 51H44M31 30V75',
  5: 'M40 5.5H8.5V35.5H25.5A13 13 0 0 1 38.5 48.5V56.5A13 13 0 0 1 25.5 69.5H17.5A12 12 0 0 1 5.5 57.5V54',
  6: 'M37.5 20V17.5A12 12 0 0 0 25.5 5.5H17.5A12 12 0 0 0 5.5 17.5V57.5A12 12 0 0 0 17.5 69.5H26.5A12 12 0 0 0 38.5 57.5V45A12 12 0 0 0 26.5 33H17.5A12 12 0 0 0 5.5 45',
  7: 'M3 5.5H36.5L16 75',
  8: 'M18.5 5.5H25.5A11 11 0 0 1 36.5 16.5V24A11 11 0 0 1 25.5 35H18.5A11 11 0 0 1 7.5 24V16.5A11 11 0 0 1 18.5 5.5ZM17.5 35H26.5A12 12 0 0 1 38.5 47V57.5A12 12 0 0 1 26.5 69.5H17.5A12 12 0 0 1 5.5 57.5V47A12 12 0 0 1 17.5 35Z',
  9: 'M6.5 55V57.5A12 12 0 0 0 18.5 69.5H26.5A12 12 0 0 0 38.5 57.5V17.5A12 12 0 0 0 26.5 5.5H17.5A12 12 0 0 0 5.5 17.5V30A12 12 0 0 0 17.5 42H26.5A12 12 0 0 0 38.5 30',
  A: 'M5.2 75L18 5.5H26L38.8 75M9.5 52H34.5',
  B: 'M6.5 5.5H24A12 12 0 0 1 36 17.5V23.5A12 12 0 0 1 24 35.5H6.5ZM6.5 35.5H25.5A13 13 0 0 1 38.5 48.5V56.5A13 13 0 0 1 25.5 69.5H6.5Z',
  C: 'M38.5 23V17.5A12 12 0 0 0 26.5 5.5H17.5A12 12 0 0 0 5.5 17.5V57.5A12 12 0 0 0 17.5 69.5H26.5A12 12 0 0 0 38.5 57.5V52',
  D: 'M6.5 5.5H23.5A15 15 0 0 1 38.5 20.5V54.5A15 15 0 0 1 23.5 69.5H6.5Z',
  E: 'M41 5.5H6.5V69.5H41M6.5 36.5H36',
  F: 'M41 5.5H6.5V75M6.5 37H35',
  G: 'M38.5 21V17.5A12 12 0 0 0 26.5 5.5H17.5A12 12 0 0 0 5.5 17.5V57.5A12 12 0 0 0 17.5 69.5H26.5A12 12 0 0 0 38.5 57.5V41H22',
  H: 'M6.5 0V75M37.5 0V75M6.5 37H37.5',
  J: 'M37.5 0V57.5A12 12 0 0 1 25.5 69.5H18A12 12 0 0 1 6 57.5V51',
  K: 'M6.5 0V75M39 0L10 43M18 32L40 75',
  L: 'M6.5 0V69.5H41',
  M: 'M5.8 75V0M38.2 75V0M7 3L22 40L37 3',
  N: 'M6 75V0M38 75V0M8 3L36 72',
  O: 'M22 5.5A16.5 16.5 0 0 1 38.5 22V53A16.5 16.5 0 0 1 5.5 53V22A16.5 16.5 0 0 1 22 5.5Z',
  P: 'M6.5 75V5.5H25.5A13 13 0 0 1 38.5 18.5V28A13 13 0 0 1 25.5 41H6.5',
  Q: 'M22 5.5A16.5 16.5 0 0 1 38.5 22V53A16.5 16.5 0 0 1 5.5 53V22A16.5 16.5 0 0 1 22 5.5ZM24 52L42 75',
  R: 'M6.5 75V5.5H25.5A13 13 0 0 1 38.5 18.5V27A13 13 0 0 1 25.5 40H6.5M22 40L38.5 75',
  S: 'M37.5 21V17.5A12 12 0 0 0 25.5 5.5H18.5A12 12 0 0 0 6.5 17.5V22Q6.5 30 14 33L30.5 40.5Q38.5 44 38.5 52V57.5A12 12 0 0 1 26.5 69.5H17.5A12 12 0 0 1 5.5 57.5V53',
  T: 'M2 5.5H42M22 5.5V75',
  U: 'M6 0V54.5A15 15 0 0 0 21 69.5H23A15 15 0 0 0 38 54.5V0',
  V: 'M5 0L18.5 70H25.5L39 0',
  W: 'M4.4 0L11 70H14L22 24L30 70H33L39.6 0',
  X: 'M5.5 0L38.5 75M38.5 0L5.5 75',
  Y: 'M5 0L22 40L39 0M22 38V75',
  Z: 'M3 5.5H37L7 69.5H41',
};
const THICK = { M: 9.4, N: 9.6, W: 8.4, X: 10 };

function symbol(g, s, x, y, scale, paper) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.lineWidth = THICK[s] ?? 10.6;
  g.lineJoin = 'miter';
  g.miterLimit = 3;
  // the ends are cut off level with the line
  g.beginPath();
  g.rect(-2, 0, GLYPH.width + 4, GLYPH.height);
  g.clip();
  g.stroke(new Path2D(STROKES[s]));
  if (s === '0') {
    // the slot that tells a nought from an O
    g.strokeStyle = paper;
    g.lineWidth = 4.4;
    g.stroke(new Path2D('M24 21L42 -1'));
  }
  g.restore();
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
function print(g, number, ink, paper) {
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = 3.4;
  box(g, 3.7, 3.7, PLATE.width - 7.4, PLATE.height - 7.4, 6);
  g.stroke();
  g.fillRect(FIELD.divider - 1.6, 4, 3.2, PLATE.height - 8);
  // the code is smaller than the rest and stands on the same middle line
  const small = 0.76;
  const wide = GLYPH.width * small;
  const gap = 5;
  const from = (FIELD.left + FIELD.divider - 2 - wide * 2 - gap) / 2;
  for (let i = 0; i < 2; i++) symbol(g, number[i], from + i * (wide + gap), (PLATE.height - GLYPH.height * small) / 2, small, paper);
  const { groups } = kindOf(number);
  const [near, far] = [8, 24]; // between two symbols, between two groups
  const total = 6 * GLYPH.width + (6 - groups.length) * near + (groups.length - 1) * far;
  let x = (FIELD.divider + FIELD.right - total) / 2;
  let at = 2;
  for (const n of groups) {
    for (let i = 0; i < n; i++, x += GLYPH.width + near) symbol(g, number[at++], x, (PLATE.height - GLYPH.height) / 2, 1, paper);
    x += far - near;
  }
}

/** Draws a plate into the area x, y, w, h. */
export function drawPlate(g, x, y, w, h, number) {
  g.save();
  g.translate(x, y);
  g.scale(w / PLATE.width, h / PLATE.height);
  g.fillStyle = '#f5f6f4';
  g.fillRect(0, 0, PLATE.width, PLATE.height);
  g.fillStyle = '#1746a8';
  g.fillRect(FIELD.right, 5, FIELD.blue - FIELD.right, PLATE.height - 10);
  const [fw, fh] = [38, 24.4];
  const middle = (FIELD.right + FIELD.blue) / 2;
  g.fillStyle = '#fff';
  g.fillRect(middle - fw / 2 - 1, 25, fw + 2, fh + 2);
  flag(g, middle - fw / 2, 26, fw, fh);
  g.save();
  g.strokeStyle = '#fff';
  for (const [i, s] of ['U', 'Z'].entries()) symbol(g, s, middle - 16.5 + i * 17.6, 59, 0.35, '#1746a8');
  g.restore();
  print(g, number, '#101113', '#f5f6f4');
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
  print(g, number, '#fff', '#000');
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
