// What stands where in the new city, as numbers: houses along the streets, services, car parks, parking
// pockets, trees, lamps and fences. The picture, the collision world, the trips and the map all read this list.
import { mulberry32 } from '../world/random.js';
import { LOT, PLACE, PLAN, ROAD, SHOP, greens } from '../world/layout.js';
import { Deck } from '../city/decks.js';
import { HILL, HILL_GROUND, hillAt } from './hill.js';
import { legPoint } from './shape.js';
import { COURSE } from './course.js';
import { AIRFIELD, HUB, RAMPS, RING, RIVER, ROADS } from './map.js';
import { COTTAGES, FLATS, HOUSES, HUTS, OFFICES, OLD_FLATS, ROWS, SHEDS, STOCK, TOWERS } from './stock.js';

export const POCKET = 2.5; // depth of the places by the kerb
export const WALK_Y = 0.13; // paved ground between the houses
const BAY = 6.3; // length of one of them
const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const road = (id) => ROADS.find((r) => r.id === id);

// ---------------------------------------------------------------- free ground
/** Metres from any place to the nearest street with its pavement, kept on a grid. */
class Room {
  constructor(cell = 4, half = 2400) {
    Object.assign(this, { cell, half, n: Math.ceil((2 * half) / cell) + 1 });
    this.d = new Float32Array(this.n * this.n).fill(60);
    const reach = 44;
    for (const r of ROADS) {
      const wide = r.edge + r.walk;
      for (let i = 0; i <= r.path.n; i++) this.stamp(r.path.x[i], r.path.z[i], wide, wide + reach);
    }
    for (let i = 0; i <= RIVER.path.n; i += 2) this.stamp(RIVER.path.x[i], RIVER.path.z[i], RIVER.half + 5, RIVER.half + 50);
  }

  stamp(x, z, wide, reach) {
    const { cell, half, n, d } = this;
    const [i0, i1, j0, j1] = [x - reach, x + reach, z - reach, z + reach].map((v, k) => Math.max(0, Math.min(n - 1, (k % 2 ? Math.floor : Math.ceil)((v + half) / cell))));
    for (let j = j0; j <= j1; j++) {
      const dz = j * cell - half - z;
      for (let i = i0, k = j * n + i0; i <= i1; i++, k++) {
        const dx = i * cell - half - x;
        const least = d[k] + wide;
        const far = dx * dx + dz * dz;
        if (least > 0 && far < least * least) d[k] = Math.sqrt(far) - wide;
      }
    }
  }

  at(x, z) {
    const { cell, half, n, d } = this;
    const [u, v] = [(x + half) / cell, (z + half) / cell];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -1;
    const [a, b] = [u - i, v - j];
    const k = j * n + i;
    return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + n] * (1 - a) + d[k + n + 1] * a) * b;
  }
}

/** Rectangles with any heading that must not touch. */
export class Taken {
  constructor(cell = 60) {
    this.cell = cell;
    this.grid = new Map();
  }

  each(r, fn) {
    const m = Math.hypot(r.w, r.d) / 2;
    const c = (v) => Math.floor(v / this.cell);
    for (let u = c(r.x - m); u <= c(r.x + m); u++) for (let v = c(r.z - m); v <= c(r.z + m); v++) if (fn(`${u},${v}`)) return true;
    return false;
  }

  add(r) {
    this.each(r, (key) => void (this.grid.get(key) || this.grid.set(key, []).get(key)).push(r));
  }

  hits(r, m = 0) {
    return this.each(r, (key) => (this.grid.get(key) || []).some((o) => overlap(r, o, m)));
  }
}

/** Do two rectangles {x, z, yaw, w: across, d: along the heading} come closer than m? */
export function overlap(a, b, m = 0) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  if (Math.hypot(dx, dz) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 + m) return false;
  for (const o of [a, b]) for (const turn of [0, Math.PI / 2]) {
    const [ux, uz] = [Math.sin(o.yaw + turn), Math.cos(o.yaw + turn)];
    const reach = (r) => (r.d / 2) * Math.abs(Math.sin(r.yaw) * ux + Math.cos(r.yaw) * uz) + (r.w / 2) * Math.abs(Math.cos(r.yaw) * ux - Math.sin(r.yaw) * uz);
    if (Math.abs(dx * ux + dz * uz) > reach(a) + reach(b) + m) return false;
  }
  return true;
}

/** From the frame of something that stands at `o` and looks along its yaw: a to its left (its +x), b forward. */
export const from = (o, a, b) => ({ x: o.x + Math.cos(o.yaw) * a + Math.sin(o.yaw) * b, z: o.z - Math.sin(o.yaw) * a + Math.cos(o.yaw) * b });

// ---------------------------------------------------------------- which part of the city a place belongs to
const inside = (x, z, x0, z0, x1, z1) => x > x0 && x < x1 && z > z0 && z < z1;
export function zoneAt(x, z) {
  if (inside(x, z, -455, -415, 455, 425)) return Math.abs(x) < 205 && Math.abs(z) < 190 ? 'core' : 'centre';
  if (inside(x, z, -540, -800, 560, -414)) return 'salons';
  if (inside(x, z, -1290, -860, -454, -60)) return 'gardens';
  if (inside(x, z, -1290, 90, -430, 930)) return 'flats';
  if (inside(x, z, -431, 424, 580, 930)) return 'park';
  if (inside(x, z, 740, -470, 1300, 380)) return 'shops';
  if (inside(x, z, 740, -900, 1330, -470)) return 'market';
  if (inside(x, z, 700, 379, 1330, 940)) return 'works';
  if (inside(x, z, -1900, 240, -1420, 740)) return 'village';
  return 'open';
}

/** What is built along a street there: names, how close together, how far back; pocket = places by the kerb. */
const BUILT = {
  core: (r) => (r.kind === 'avenue' ? { names: TOWERS, gap: 16, back: 13, paved: true } : { names: [...OFFICES, ...ROWS], gap: 2, back: 0.4, paved: true }),
  centre: (r) => (r.kind === 'avenue' ? { names: [...OFFICES, ...ROWS], gap: 1, back: 3, paved: true } : { names: ROWS, gap: 0.05, back: 0.4, paved: true }),
  salons: () => ({ names: [...OFFICES, ...ROWS, ...OFFICES], gap: 9, back: 5, paved: true }),
  gardens: (r) => (r.kind === 'avenue' ? { names: OLD_FLATS, gap: 14, back: 12 } : { names: HOUSES, gap: 9.5, back: 7, fenced: true }),
  flats: (r) => ({ names: r.kind === 'local' ? [...OLD_FLATS, ...FLATS] : FLATS, gap: 16, back: 11 }),
  park: (r) => (r.id === 's1' ? { names: OLD_FLATS, gap: 40, back: 14 } : null),
  shops: () => ({ names: ROWS, gap: 0.05, back: 0.6, paved: true }),
  market: () => ({ names: SHEDS, gap: 12, back: 9 }),
  works: () => ({ names: SHEDS, gap: 12, back: 10 }),
  village: () => ({ names: COTTAGES, gap: 12, back: 7, fenced: true }),
  open: (r, x) => (r.kind === 'avenue' && Math.abs(x) < 1250 ? { names: OLD_FLATS, gap: 18, back: 14 } : null),
};
const PARKING = { centre: 0.9, core: 0.8, salons: 0.8, flats: 0.8, shops: 0.8, park: 0.7, gardens: 0.16, village: 0, market: 0.4, works: 0.3, open: 0 };

export function layLots({ nodes, edges }) {
  const rnd = mulberry32(2027);
  const room = new Room();
  const taken = new Taken();
  const out = { room, houses: [], pads: [], aprons: [], spots: [], trees: [], lamps: [], fences: [], signs: [], signals: [], humps: [], yards: [], stations: [], washes: [], decks: [], salons: [], sale: [], things: [], hedges: [], guards: [], posts: [], gantries: [], bills: [], missing: [] };
  const { houses, pads, spots, trees, lamps, fences } = out;
  for (const r of ROADS) Object.assign(r, { pockets: { 1: [], [-1]: [] }, gaps: { 1: [], [-1]: [] } });

  taken.add(HILL_GROUND);

  /** Is the ground free under a rectangle? @param back metres to the pavements */
  const free = (r, back = 1, m = 1) => {
    if (r.z > AIRFIELD.z0 - 30 && r.z < AIRFIELD.z1 + 10 && r.x > AIRFIELD.x0 - 20 && r.x < AIRFIELD.x1 + 20) return false;
    const [nw, nd] = [Math.ceil(r.w / 7), Math.ceil(r.d / 7)];
    for (let i = 0; i <= nw; i++) for (let j = 0; j <= nd; j++) {
      if (i && j && i < nw && j < nd && (i + j) % 2) continue;
      const p = from(r, (i / nw - 0.5) * r.w, (j / nd - 0.5) * r.d);
      if (room.at(p.x, p.z) < back) return false;
    }
    return !taken.hits(r, m);
  };
  const house = (name, x, z, yaw, more = {}) => {
    const o = STOCK[name];
    const h = { name, x, z, yaw, y: 0, w: o.w, d: o.d, h: o.h, round: !!o.round, ...more };
    houses.push(h);
    taken.add({ x, z, yaw, w: o.w + (o.wide || 0), d: o.d });
    return h;
  };
  /** A rectangle beside a street, its front to it. @param k side: 1 = right of the drawn direction @param back from the pavement */
  const beside = (r, s, k, w, d, back) => {
    const p = r.path.at(s, k * (r.edge + r.walk + back + d / 2));
    return { x: p.x, z: p.z, yaw: r.path.at(s).yaw + (k * Math.PI) / 2, w, d };
  };
  /** Looks for room along a street, starting near (x, z). @returns the rectangle with its road, or null */
  const along = (id, x, z, k, w, d, back = 0.2) => {
    const r = road(id);
    const s0 = r.path.near(x, z).s;
    for (let i = 0; i < 120; i++) {
      const s = s0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5;
      if (s < w / 2 + 14 || s > r.path.length - w / 2 - 14) continue;
      const lot = beside(r, s, k, w, d, back);
      if (free(lot, Math.min(back, 0.2) - 0.8) && Math.abs(turnOf(r, s, w)) < 0.12 && !r.path.y(s)) return { ...lot, road: r, s, k };
    }
    out.missing.push(id);
    return null;
  };
  const turnOf = (r, s, w) => {
    const t = r.path.at(s + w / 2).yaw - r.path.at(s - w / 2).yaw;
    return Math.atan2(Math.sin(t), Math.cos(t));
  };
  const open = (lot, a0, a1) => { // the kerb is low there
    const [p, q] = [lot.s + a0, lot.s + a1].sort((x, y) => x - y);
    lot.road.gaps[lot.k].push([p, q]);
    if (!out.yards.includes(lot)) {
      lot.gates = [];
      out.yards.push(lot);
    }
    lot.gates.push((p + q) / 2);
  };
  /** Asphalt in the frame of a lot: a across, b forward (to the street). */
  const pad = (o, a0, a1, b0, b1, kind = 'asphalt') => {
    const p = from(o, (a0 + a1) / 2, (b0 + b1) / 2);
    pads.push({ ...p, yaw: o.yaw, w: a1 - a0, d: b1 - b0, kind });
  };
  const spot = (o, a, b, turn, kind, more = {}) => {
    const s = { ...from(o, a, b), yaw: o.yaw + turn, w: 2.6, l: 5.3, kind, ...more };
    spots.push(s);
    return s;
  };
  /** Rows of places on a pad: b = middle of the row, noses to `turn`. */
  const row = (o, a0, a1, b, turn, more) => {
    const n = Math.floor((a1 - a0) / 2.6);
    const a = (a0 + a1) / 2;
    for (let i = 0; i < n; i++) spot(o, a + (i - (n - 1) / 2) * 2.6, b, turn, 'stall', more);
  };

  // ---------------------------------------------------------------- the square in the middle
  out.things.push({ kind: 'monument', x: HUB.x, z: HUB.z, yaw: 0 });
  taken.add({ x: 0, z: 0, yaw: 0, w: 80, d: 80 });
  for (const r of ROADS) if (r.kind === 'circle' && r.id !== 'hub') {
    const { x, z, r: R } = r.centre;
    out.things.push({ kind: 'stele', x, z, yaw: 0 });
    taken.add({ x, z, yaw: 0, w: 58, d: 58 });
    for (const [q, n] of [[11, 34], [13, 40], [22, 60]]) for (let i = 0; i < n; i++) { // beds of flowers
      const a = ((i + (q % 2) / 2) / n) * Math.PI * 2;
      if (q < 20 || i % 10 < 7) out.things.push({ kind: 'bush', x: x + Math.cos(a) * q, z: z + Math.sin(a) * q, y: -0.06 });
    }
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9) * Math.PI * 2;
      trees.push({ x: x + Math.cos(a) * (R - 11), z: z + Math.sin(a) * (R - 11), y: -0.06, h: 2.4, crown: 1.2, tall: true });
    }
  }

  // ---------------------------------------------------------------- the supermarket with the car park of the tasks
  {
    const r = road(PLACE.road);
    const back = SHOP.front - SHOP.depth - 4;
    const mid = (back + ROAD.end) / 2;
    const lot = { x: PLACE.x, z: PLACE.z + mid, yaw: SOUTH, w: LOT.width + 12, d: ROAD.end - back, road: r, s: r.path.near(PLACE.x, PLACE.z + ROAD.end).s, k: -1 };
    if (!free(lot, -0.3)) out.missing.push('market');
    taken.add(lot);
    const at = (x0, z0, x1, z1) => pads.push({ x: PLACE.x + (x0 + x1) / 2, z: PLACE.z + (z0 + z1) / 2, yaw: 0, w: x1 - x0, d: z1 - z0, kind: 'market' });
    at(-LOT.width / 2 - 3.3, -LOT.depth / 2 - 3.3, LOT.width / 2 + 3.3, LOT.depth / 2 + 3.3);
    at(-SHOP.width / 2 - 5, SHOP.front, SHOP.width / 2 + 5, -LOT.depth / 2);
    at(-ROAD.half - 3.3, LOT.depth / 2, ROAD.half + 3.3, ROAD.end + 0.6);
    open(lot, -ROAD.half - 0.5, ROAD.half + 0.5);
    for (const c of PLAN.stalls) spots.push({ x: PLACE.x + c.x, z: PLACE.z + c.z, yaw: c.angle, w: LOT.stallWidth, l: LOT.stallDepth, kind: 'stall', name: 'Супермаркет', market: true });
    const { trees: t, bushes } = greens();
    for (const o of t) trees.push({ ...o, x: PLACE.x + o.x, z: PLACE.z + o.z, y: 0.12 });
    for (const o of bushes) out.things.push({ kind: 'bush', ...o, x: PLACE.x + o.x, z: PLACE.z + o.z });
  }

  // ---------------------------------------------------------------- services
  const station = (id, x, z, k, name) => {
    const lot = along(id, x, z, k, 60, 46);
    if (!lot) return;
    taken.add(lot);
    const o = { ...from(lot, 8, 8), yaw: lot.yaw - Math.PI / 2 }; // the frame of the old drawing: the street in the east
    out.stations.push({ ...o, name, lot });
    pad(lot, -28, 28, -7.5, 23.6);
    pad(lot, -28, 28, -23, -7.5, 'slab');
    open(lot, -27, -8);
    open(lot, 8, 27);
    for (const px of [-4.5, 4.5]) for (const pz of [-9, 9]) for (const s of [-1, 1]) spot(o, px + s * 2.15, pz, s > 0 ? SOUTH : NORTH, 'pump', { l: 6, name, pump: from(o, px, pz) });
    spot(o, -11.6, 28.5, WEST, 'service', { w: 3, l: 6, name });
  };
  station('west', -560, 0, 1, 'на проспекте Мира');
  station('e2', 840, 200, -1, 'в Торговом районе');
  station('n4', 520, -480, -1, 'на Северной набережной');
  station('h1', -740, 350, 1, 'в Новостройках');
  station('w1', 975, 760, 1, 'в Промзоне');
  station('p0', -900, -420, 1, 'в Частном секторе');
  station('k2', -1760, 760, -1, 'у посёлка');
  station('k3', 300, 1405, 1, 'на Приморском шоссе');
  station('k4', 1500, -1200, 1, 'на Лесном шоссе');

  const wash = (id, x, z) => { // open at both ends, along x; the street lies in the east
    const r = road(id);
    const k = Math.cos(r.path.at(r.path.near(x, z).s).yaw) > 0 ? 1 : -1;
    const lot = along(id, x, z, k, 26, 44);
    if (!lot) return;
    taken.add(lot);
    const p = from(lot, 5, 2);
    out.washes.push({ x: p.x, z: p.z, l: 13, w: 5.6, h: 4.3, lot });
    pad(lot, -12.5, 12.5, -21.5, 22.6);
    open(lot, -12, 12);
    spot(lot, 5, 2, Math.PI, 'wash', { w: 3.4, l: 7 });
  };
  wash('h3', -480, 470);
  wash('m1', 975, -520);
  wash('c1', -215, -300);
  wash('w1', 975, 450);

  const salon = (id, x, z, k) => {
    const lot = along(id, x, z, k, 62, 66);
    if (!lot) return;
    taken.add(lot);
    const o = { ...from(lot, 6, -13), yaw: lot.yaw - Math.PI / 2 };
    out.salons.push({ ...o, lot });
    pad(lot, -30.5, 30.5, 7.6, 33.6);
    pad(lot, -30.5, 30.5, -33, 7.6, 'slab');
    open(lot, -29, -14);
    open(lot, 14, 29);
    row(lot, -13, 13, 28.6, 0, { name: 'Автосалон' }); // between the two ways in
    spot(o, 30.9, 0, SOUTH, 'salon', { w: 3.2, l: 7 });
  };
  salon('n1', -390, -640, -1);
  salon('n1', -110, -640, 1);
  salon('n1', 330, -640, -1);
  salon('m0', 1080, -640, -1);

  const deck = (id, x, z, k, levels, name) => {
    const lot = along(id, x, z, k, 54, 42);
    if (!lot) return;
    taken.add(lot);
    const p = from(lot, -2.5, 21);
    const n = [-Math.round(Math.sin(lot.yaw)), -Math.round(Math.cos(lot.yaw))];
    const d = new Deck({ x: p.x, z: p.z, n, levels, name, side: null, town: 0, block: null });
    out.decks.push(d);
    spots.push(...d.spots);
    pad(lot, -26.5, 26.5, 13, 21.8);
    open(lot, -25, -14);
    open(lot, 9, 20);
  };
  deck('c3', 322, -195, -1, 4, 'Театральный');
  deck('c4', -322, 200, 1, 4, 'Музейный');
  deck('e4', 1040, 150, 1, 3, 'Торговый');
  deck('h4', -795, 580, 1, 3, 'Парковый');

  /** A shop or a hall behind its own car park. */
  const market = (label, name, id, x, z, k, rows = 2, extra = 0) => {
    const o = STOCK[name];
    const deep = 7 + rows * 17.4;
    const w = o.w + 8 + extra;
    const lot = along(id, x, z, k, w, o.d + deep);
    if (!lot) return null;
    taken.add(lot);
    const half = w / 2;
    const front = (o.d + deep) / 2;
    house(name, ...Object.values(from(lot, 0, -front + o.d / 2 + 0.5)), lot.yaw);
    pad(lot, -half + 0.5, half - 0.5, -front + o.d, front + 0.6);
    for (let i = 0; i < rows; i++) {
      const b = front - 3.4 - i * 17.4;
      row(lot, -half + 9, half - 9, b, Math.PI, { name: label });
      row(lot, -half + 9, half - 9, b - 11.6, 0, { name: label });
      if (i < rows - 1) for (let a = -half + 14; a < half - 10; a += 26) lamps.push({ ...from(lot, a, b - 14.6), yaw: lot.yaw, two: true, y: 0 });
    }
    open(lot, -half + 1, -half + 8.4);
    open(lot, half - 8.4, half - 1);
    return lot;
  };
  market('Торговый центр «Меридиан»', 'mall', 'e2', 840, 240, 1, 3);
  market('Гипермаркет «Восток»', 'mall2', 'e1', 1110, -260, 1, 2);
  market('Универмаг на Салонной', 'mall2', 'n2', -215, -520, 1, 1);
  market('Спорттовары у стадиона', 'mall2', 's1', 200, 700, 1, 1);
  market('Гостиница «Космос»', 'hotel', 'south', 0, 340, 1, 1);
  market('Сельский магазин', 'store', 'v1', -1490, 460, -1, 1, 8);
  market('Дом культуры', 'club', 'v1', -1620, 305, 1, 1, 8);
  market('Магазин на Яблоневой', 'store', 'p3', -740, -350, 1, 1);

  // ---------------------------------------------------------------- the car market: rows and rows of cars for sale
  {
    const lot = along('m1', 975, -735, 1, 128, 140);
    if (lot) {
      taken.add(lot);
      out.market = lot;
      pad(lot, -63, 63, -69, 70.6);
      open(lot, -8, 8);
      for (let i = 0; i < 6; i++) {
        const b = 52 - i * 20.5;
        for (const [dx, turn] of [[0, Math.PI], [6, 0]]) for (const s of [-1, 1]) for (let j = 0; j < 15; j++) {
          const a = s * (9 + j * 3.3);
          out.sale.push({ ...from(lot, a, b - dx), yaw: lot.yaw + turn });
        }
        for (const s of [-1, 1]) lamps.push({ ...from(lot, s * 58.5, b - 3), yaw: lot.yaw, two: true, y: 0 });
      }
      row(lot, -60, -14, 66, Math.PI, { name: 'Авторынок' });
      row(lot, 14, 60, 66, Math.PI, { name: 'Авторынок' });
      out.things.push({ kind: 'arch', ...from(lot, 0, 69), yaw: lot.yaw });
      for (const s of [-1, 1]) for (const b of [40, 0, -40]) out.things.push({ kind: 'kiosk', ...from(lot, s * 60.4, b - 9), yaw: lot.yaw - (s * Math.PI) / 2 });
    }
  }

  // ---------------------------------------------------------------- the airfield
  {
    const { x0, z0, x1, z1 } = AIRFIELD;
    for (const x of [-420, -340, -260]) house('hangar', x, z0 - 34, SOUTH);
    pads.push({ x: -340, z: z0 - 7, yaw: 0, w: 230, d: 15, kind: 'asphalt' });
    out.things.push({ kind: 'control', x: -170, z: z0 - 24, yaw: 0 });
    for (let i = 0; i < 26; i++) spots.push({ x: 40 + i * 2.9, z: z0 + 5, yaw: NORTH, w: 2.6, l: 5.3, kind: 'stall', name: 'Аэродром' });
    for (const x of [-440, -360, -280]) out.things.push({ kind: 'plane', x, z: z0 + 11, yaw: 0.25 });
    out.things.push({ kind: 'liner', x: x0 + 62, z: z0 + 22, yaw: Math.PI / 2 }, { kind: 'windsock', x: -148, z: z0 - 6, yaw: 0.9 }, { kind: 'course', ...COURSE.middle, yaw: 0 });
    for (let s = 0; s < COURSE.length; s += 2.4) { // tyres where one flies out
      const [p, a, b] = [COURSE.at(s), COURSE.at(s - 9), COURSE.at(s + 9)];
      const bend = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      if (Math.abs(bend) < 0.42) continue;
      const t = COURSE.at(s, Math.sign(bend) * (COURSE.half + 5.5));
      if (t.z > z0 + 14 && t.z < z1 - 3 && [...Array(60)].every((_, i) => { const o = COURSE.at((i / 60) * COURSE.length); return Math.hypot(o.x - t.x, o.z - t.z) > COURSE.half + 3.5; })) out.things.push({ kind: 'tyres', x: t.x, z: t.z, yaw: p.yaw + Math.PI / 2 });
    }
    out.drift = { x: x1 - 150, z: (z0 + z1) / 2, r: 24 };
    out.slalom = Array.from({ length: 12 }, (_, i) => ({ x: x0 + 90 + i * 18, z: z1 - 26 }));
    for (let x = x0 + 40; x < x1; x += 60) lamps.push({ x, z: z1 + 3, yaw: NORTH, y: -0.06, h: 11 });
    // stacks of tyres along the edge
    for (let x = x0 + 4; x < x1; x += 2.4) if (((x - x0) % 60) < 34) out.things.push({ kind: 'tyres', x, z: z1 + 1.2, yaw: 0 });
  }

  // ---------------------------------------------------------------- the works, by hand
  const works = (list) => {
    for (const [name, x, z, yaw = SOUTH] of list) {
      const o = STOCK[name];
      const lot = { x, z, yaw, w: o.w, d: o.d };
      if (free(lot, 2, 2)) house(name, x, z, yaw);
      else out.missing.push(name);
    }
  };
  works([
    ['mill', 890, 440, EAST], ['depot', 1070, 700, WEST], ['turbines', 890, 735, NORTH], ['cooling', 845, 685], ['cooling', 895, 685], ['chimney', 935, 690],
    ['depot2', 1070, 545, WEST], ['tank', 1235, 700], ['tank', 1235, 735], ['tank', 1270, 700], ['tank', 1270, 735], ['tank', 1235, 770],
    ['stack', 925, 400], ['stack', 925, 410], ['silo', 1075, 410], ['silo', 1083, 410], ['silo', 1091, 410], ['silo', 1099, 410], ['depot2', 1250, 540, WEST],
    ['barn', -1580, 420, SOUTH], ['barn', -1580, 520, NORTH], ['silo', -1545, 425], ['silo', -1545, 435],
  ]);

  // ---------------------------------------------------------------- the park: a stadium, a pond, a big wheel
  for (const [kind, x, z, w, d, yaw = 0] of [['stadium', 110, 558, 150, 190], ['wheel', 330, 500, 60, 24, 0.3], ['pond', 325, 610, 100, 66], ['play', -320, 480, 24, 18], ['play', -320, 620, 24, 18], ['fountain', -90, 480, 30, 30], ['fountain', -110, 640, 30, 30]]) {
    const lot = { x, z, yaw, w, d };
    if (!free(lot, 1, 1)) {
      out.missing.push(kind);
      continue;
    }
    taken.add(lot);
    out.things.push({ kind, x, z, yaw });
  }

  // ---------------------------------------------------------------- places by the kerb
  const pocketDeep = (r) => (r.parked ? POCKET : 0);
  for (const r of ROADS) r.parked = ['street', 'local'].includes(r.kind) && !['p6', 'p7', 'v1', 'd1', 'k1'].includes(r.id);
  for (const e of edges) {
    const { road: r } = e;
    if (!r.parked) continue;
    for (const k of [1, -1]) {
      const [a, b] = [e.from + 15, e.to - 15];
      for (let s = a; s + 3 * BAY < b;) {
        const n = 3 + Math.floor(rnd() * 3);
        const len = Math.min(n, Math.floor((b - s) / BAY)) * BAY;
        const p = r.path.at(s + len / 2, k * (r.edge + 1));
        const clash = r.gaps[k].some(([g0, g1]) => s < g1 + 4 && s + len > g0 - 4) || r.path.y(s) > 0 || r.path.y(s + len) > 0 || Math.abs(turnOf(r, s + len / 2, len)) > 0.05;
        if (!clash && rnd() < PARKING[zoneAt(p.x, p.z)]) {
          r.pockets[k].push([s, s + len]);
          for (let q = s + BAY / 2; q < s + len; q += BAY) {
            const v = r.path.at(q, k * (r.edge + 1.15));
            spots.push({ x: v.x, z: v.z, yaw: v.yaw + (k > 0 ? 0 : Math.PI), w: 2.4, l: 6, kind: 'bay' });
          }
        }
        s += clash ? 9 : len + 13;
      }
    }
  }

  // ---------------------------------------------------------------- speed bumps where people live
  for (const e of edges) {
    const { road: r } = e;
    if (r.kind !== 'local' || e.to - e.from < 130 || !['gardens', 'flats', 'village'].includes(zoneAt(...Object.values(r.path.at((e.from + e.to) / 2)).filter((_, i) => i % 2 === 0).slice(0, 2)))) continue;
    for (const by of [0, 9, -9, 18, -18, 27, -27, 36, -36]) {
      const s = (e.from + e.to) / 2 + by;
      if (Math.abs(turnOf(r, s, 30)) > 0.03 || [1, -1].some((k) => [...r.pockets[k], ...r.gaps[k]].some(([a, b]) => s > a - 5 && s < b + 5))) continue;
      const p = r.path.at(s);
      out.humps.push({ x: p.x, z: p.z, yaw: p.yaw, half: r.edge, edge: e, s });
      break;
    }
  }

  // ---------------------------------------------------------------- houses along the streets
  const turnList = new Map(); // one after the other, so that neighbours differ
  const next = (names) => {
    const i = (turnList.get(names[0] + names.length) ?? Math.floor(rnd() * names.length)) + 1;
    turnList.set(names[0] + names.length, i);
    return Array.from({ length: names.length }, (_, j) => names[(i * (names.length % 3 ? 3 : 1) + j) % names.length]);
  };
  const busy = [...edges].filter((e) => !['ramp', 'motorway', 'circle', 'country'].includes(e.road.kind)).sort((a, b) => b.road.rank - a.road.rank);
  for (const e of busy) {
    const { road: r } = e;
    for (const k of [1, -1]) {
      const p0 = pocketDeep(r) + 0.2;
      for (let s = e.from + 1.5; s < e.to - 6;) {
        const m = r.path.at(s, k * (r.edge + r.walk + 12));
        const plan = r.path.y(s) > 0.5 ? null : BUILT[zoneAt(m.x, m.z)](r, m.x, m.z);
        if (!plan) {
          s += 10;
          continue;
        }
        let done = false;
        for (const name of next(plan.names)) {
          const o = STOCK[name];
          const w = o.w + (o.wide || 0);
          if (s + w > e.to - 1.5) continue;
          const lot = beside(r, s + w / 2, k, o.w, o.d, plan.back + p0);
          if (!free({ ...lot, w }, Math.min(plan.back + p0, plan.back + 0.2) * 0.8, Math.min(plan.gap, 7) * 0.9)) continue;
          house(name, lot.x, lot.z, lot.yaw);
          if (plan.paved) out.aprons.push({ ...beside(r, s + w / 2, k, w + plan.gap + 0.3, plan.back + p0 + 0.8, -0.3) });
          if (plan.fenced) garden(r, s, k, w, plan, lot, o);
          s += w + plan.gap;
          done = true;
          break;
        }
        if (!done) s += 4;
      }
    }
  }

  /** Fence, shed and fruit trees of a house with a garden. */
  function garden(r, s, k, w, plan, lot, o) {
    const half = (w + plan.gap) / 2 - 0.4;
    const deep = o.d + plan.back + 17;
    const g = beside(r, s + w / 2, k, 2 * half, deep, 0.5);
    const style = Math.floor(rnd() * 3);
    const gate = half - 3.4;
    const at = (a, b) => from(g, a, deep / 2 - b);
    for (const [p, q] of [[at(-half, 0), at(gate - 2, 0)], [at(half, 0), at(half, deep)], [at(-half, 0), at(-half, deep)], [at(-half, deep), at(half, deep)]]) {
      const [mx, mz] = [(p.x + q.x) / 2, (p.z + q.z) / 2];
      if (room.at(p.x, p.z) < 0.2 || room.at(q.x, q.z) < 0.2 || room.at(mx, mz) < 0.2) continue;
      const run = { x: mx, z: mz, yaw: Math.atan2(q.x - p.x, q.z - p.z), w: 0.2, d: Math.hypot(q.x - p.x, q.z - p.z) };
      if (taken.hits(run, 0.1)) continue;
      fences.push({ ...run, style });
    }
    pads.push({ ...at(gate, (plan.back + o.d * 0.6) / 2 - 0.4), yaw: g.yaw, w: 3.2, d: plan.back + o.d * 0.6, kind: 'drive' });
    const shed = { ...at(-half + 4.5, deep - 4), yaw: g.yaw, w: 5.4, d: 4 };
    if (free(shed, 2, 1)) house(HUTS[style], shed.x, shed.z, shed.yaw);
    for (let i = 0; i < 3; i++) {
      const p = at((rnd() - 0.5) * 2 * (half - 2), deep - 3 - rnd() * 10);
      if (!taken.hits({ ...p, yaw: 0, w: 2, d: 2 }, 0.5) && room.at(p.x, p.z) > 2) trees.push({ ...p, y: -0.06, h: 1.6 + rnd() * 0.9, crown: 1.3 + rnd() * 0.6 });
    }
  }

  // ---------------------------------------------------------------- behind them: blocks of flats round yards
  for (let z = 120; z < 900; z += 11) for (let x = -1230; x < -450; x += 13) {
    if (rnd() < 0.35) continue;
    const name = FLATS[Math.floor(rnd() * FLATS.length)];
    const o = STOCK[name];
    const lot = { x, z, yaw: Math.floor(rnd() * 4) * (Math.PI / 2), w: o.w, d: o.d };
    if (free(lot, 13, 24)) house(name, x, z, lot.yaw);
  }
  let squares = 0;
  // inside the blocks of the centre: squares with trees and benches, the biggest with a fountain
  for (const [w, d] of [[58, 58], [44, 44], [32, 32], [40, 20], [20, 40], [20, 20]]) for (const [x0, z0, x1, z1] of [[-420, -385, 420, 390], [-520, -790, 420, -420], [845, -415, 1105, 325]]) {
    for (let z = z0 + d / 2; z < z1 - d / 2; z += 7) for (let x = x0 + w / 2; x < x1 - w / 2; x += 7) {
      const lot = { x, z, yaw: 0, w, d };
      if (!free(lot, 1.5, 2.2)) continue;
      taken.add(lot);
      pads.push({ ...lot, kind: 'path' });
      const big = w > 40 && d > 40;
      if (big && squares++ % 3 === 0) out.things.push({ kind: 'fountain', x, z, yaw: 0 });
      else if (big) for (const [q, n] of [[4, 12], [6.5, 20], [11, 26]]) for (let i = 0; i < n; i++) if (q < 11 || i % 13 < 9) out.things.push({ kind: 'bush', x: x + Math.cos((i / n) * 6.283) * q, z: z + Math.sin((i / n) * 6.283) * q, y: 0 });
      for (let a = -w / 2 + 3; a <= w / 2 - 2.9; a += (w - 6) / Math.max(1, Math.round((w - 6) / 8))) for (let b = -d / 2 + 3; b <= d / 2 - 2.9; b += (d - 6) / Math.max(1, Math.round((d - 6) / 8))) {
        const edge = Math.min(w / 2 - Math.abs(a), d / 2 - Math.abs(b));
        if (big ? edge > 4 : edge > 4 && rnd() < 0.5) continue;
        if (rnd() < 0.12) continue;
        trees.push({ x: x + a, z: z + b, y: 0, h: 2.9 + rnd() * 0.8, crown: 1.8 + rnd() * 0.6 });
      }
      for (const k of [-1, 1]) {
        out.things.push({ kind: 'bench', x: x + k * (w / 2 - 5.4), z, yaw: (-k * Math.PI) / 2, y: 0 });
        if (d > 24) for (let a = -d / 2 + 6; a < d / 2 - 5; a += 3.1) if (Math.abs(a) > 3) out.hedges.push({ x: x + k * (w / 2 - 0.8), z: z + a, y: 0, yaw: 0 });
        lamps.push({ x: x + k * (w / 2 - 4.4), z: z + k * (d / 4), y: 0, yaw: (-k * Math.PI) / 2, h: 5 });
      }
    }
  }
  // courts for basketball between the flats
  for (let z = 130; z < 900; z += 23) for (let x = -1230; x < -450; x += 21) {
    const lot = { x, z, yaw: 0, w: 32, d: 20 };
    if (rnd() < 0.7 || !free(lot, 5, 5)) continue;
    taken.add(lot);
    out.things.push({ kind: 'court', x, z, yaw: 0 });
  }
  for (let z = 130; z < 900; z += 17) for (let x = -1230; x < -450; x += 19) {
    const lot = { x, z, yaw: 0, w: 22, d: 17 };
    if (free(lot, 6, 7) && rnd() < 0.5) {
      taken.add(lot);
      out.things.push({ kind: 'play', x, z, yaw: 0 });
    }
  }

  // ---------------------------------------------------------------- lamps and trees along the streets
  const clearOf = (list, x, z, d) => !list.some((p) => Math.abs(p.x - x) < d && Math.abs(p.z - z) < d);
  const LAMP = { avenue: 34, street: 32, local: 34, country: 0, motorway: 46, circle: 30, ramp: 52, alley: 0 };
  const under = (x, z, y) => ROADS.some((o) => o.high && o.path.close(x, z, o.edge + o.walk + 2) && o.path.y(o.path.near(x, z).s) > y + 2);
  for (const e of edges) {
    const { road: r } = e;
    const every = LAMP[r.kind];
    if (!every) continue;
    const middle = r.kind === 'avenue' || r.kind === 'motorway';
    let side = 1;
    for (let s = e.from + (middle ? 12 : 9); s < e.to - 6; s += middle ? every : every / 2, side = -side) {
      if (middle) {
        const p = r.path.at(s, 0);
        if (!under(p.x, p.z, p.y)) lamps.push({ x: p.x, z: p.z, y: p.y + (r.kind === 'avenue' ? 0.13 : 0.75), yaw: p.yaw + Math.PI / 2, two: true, h: r.kind === 'motorway' ? 11 : 9.5, high: p.y > 0.3 });
        continue;
      }
      const k = r.kind === 'circle' ? 1 : r.kind === 'ramp' ? 1 : side;
      const inPocket = r.pockets[k].some(([a, b]) => s > a - 3 && s < b + 3);
      const q = r.edge + (inPocket ? POCKET : 0) + 0.7;
      if (r.gaps[k].some(([a, b]) => s > a - 1.5 && s < b + 1.5)) continue;
      const p = r.path.at(s, k * q);
      if (r.kind === 'ramp' && room.at(p.x, p.z) < -r.edge) continue;
      if (roadUnder(p.x, p.z, r)) continue;
      lamps.push({ x: p.x, z: p.z, y: p.y + (r.walk ? 0.13 : -0.05), yaw: r.path.at(s).yaw - (k * Math.PI) / 2 + Math.PI, h: 8, high: p.y > 0.3 });
    }
  }
  /** Does a place lie on the asphalt of another street? */
  function roadUnder(x, z, own) {
    return ROADS.some((o) => o !== own && Math.abs(o.path.x[0] - x) < 4000 && room.at(x, z) < -0.5 && o.path.close(x, z, o.edge + 0.4));
  }
  for (const e of edges) {
    const { road: r } = e;
    if (!r.walk || r.kind === 'alley') continue;
    for (const k of [1, -1]) for (let s = e.from + 8 + rnd() * 4; s < e.to - 9; s += 10.5 + rnd() * 3) {
      if (r.path.y(s) > 0.3 || r.pockets[k].some(([a, b]) => s > a - 3.4 && s < b + 3.4) || r.gaps[k].some(([a, b]) => s > a - 2 && s < b + 2)) continue;
      const p = r.path.at(s, k * (r.edge + (r.walk > 3 ? 1.1 : r.walk + 1.2)));
      const zone = zoneAt(p.x, p.z);
      if (zone === 'works' && rnd() < 0.5) continue;
      if (r.walk <= 3 && taken.hits({ x: p.x, z: p.z, yaw: 0, w: 1, d: 1 }, 1.6)) continue;
      if (!clearOf(lamps, p.x, p.z, 3)) continue;
      trees.push({ x: p.x, z: p.z, y: r.walk > 3 ? 0.1 : -0.06, h: 3.3 + rnd() * 1.1, crown: 2 + rnd() * 0.7 });
    }
    if (r.kind === 'avenue') for (let s = e.from + 17; s < e.to - 12; s += 8.5) if (r.path.y(s) < 0.3) out.things.push({ kind: 'bush', ...r.path.at(s, 0), y: 0.1 });
  }

  // ---------------------------------------------------------------- signs and traffic lights
  const { signs, signals } = out;
  for (const n of nodes) {
    if (n.legs.length < 3) continue;
    for (const leg of n.legs) {
      const { road: r } = leg.edge;
      if (r.oneway && leg.out) continue; // nobody arrives here
      const at = (d, q) => legPoint(leg, d, -q); // q to the right of the arriving driver
      const side = r.edge + (r.walk ? 0.8 : 1.1);
      const y = r.walk ? WALK_Y : -0.06;
      if (n.lights) {
        const p = at(leg.cut + 0.4, side);
        signals.push({ node: n, leg, x: p.x, z: p.z, y, yaw: p.yaw, arm: side - r.lanes.at(-1) * 0.55, walk: r.walk > 0 });
      } else if (r.kind !== 'circle') {
        const p = at(leg.cut + 1, side);
        signs.push({ name: n.round ? ['giveway', 'roundabout'] : leg.minor ? 'giveway' : 'mainroad', x: p.x, z: p.z, y, yaw: p.yaw });
      }
      if (leg.zebra) {
        const p = at(leg.cut + 6.2, side);
        signs.push({ name: 'crosswalk', x: p.x, z: p.z, y, yaw: p.yaw });
      }
    }
  }
  for (const r of ROADS) {
    for (const k of [1, -1]) for (const [a, b] of r.pockets[k]) {
      const p = r.path.at(k > 0 ? a - 3.2 : b + 3.2, k * (r.edge + 0.9));
      signs.push({ name: 'parking', x: p.x, z: p.z, y: WALK_Y, yaw: p.yaw + (k > 0 ? Math.PI : 0) });
    }
    const limit = { motorway: ['speed90', 900], country: ['speed60', 700] }[r.kind];
    if (limit) for (let s = 120; s < r.path.length - 60; s += limit[1]) for (const k of [1, -1]) {
      const p = r.path.at(s, k * (r.edge + 1));
      if (room.at(p.x, p.z) > 0.2 && !r.path.y(s) && !overlap({ ...p, w: 1, d: 1 }, HILL_GROUND)) signs.push({ name: limit[0], x: p.x, z: p.z, y: -0.06, yaw: p.yaw + (k > 0 ? Math.PI : 0) });
    }
  }
  // boards in the bends out of town
  for (const r of ROADS) if (r.kind === 'country') for (let s = 40; s < r.path.length - 40; s += 14) {
    const t = turnOf(r, s, 30); // + : it bends to the left
    if (Math.abs(t) < 0.17 || r.path.y(s) > 0.2) continue;
    const p = r.path.at(s, Math.sign(t) * (r.edge + 1.6));
    if (room.at(p.x, p.z) < 0.6 || overlap({ ...p, w: 1, d: 1 }, HILL_GROUND)) continue;
    for (const k of [1, -1]) signs.push({ name: t * k > 0 ? 'bendLeft' : 'bendRight', x: p.x, z: p.z, y: -0.06, yaw: p.yaw + (k > 0 ? Math.PI : 0) });
  }
  // the motorway: rails of steel on its sides, and what leaves it next
  {
    const { path, edge } = RING;
    for (const k of [1, -1]) for (let s = 0; s < path.length - 4; s += 4) {
      if (s % 300 > 216 || path.y(s) > 0.5 || path.y(s + 4) > 0.5) continue;
      const p = path.at(s + 2, k * (edge + 0.7));
      const clear = [-6, 0, 6].every((d) => {
        const v = path.at(s + 2 + d, k * (edge + 3.4));
        return room.at(v.x, v.z) > 2.2 && !ROADS.some((o) => o !== RING && o.path.close(v.x, v.z, o.edge + 3));
      });
      if (clear) out.guards.push({ x: p.x, z: p.z, y: 0, yaw: p.yaw + (k > 0 ? Math.PI : 0) });
    }
    for (const r of RAMPS) if (r.exit) {
      const p = r.path.at(0);
      const { back } = r.from;
      const s = (path.near(p.x, p.z).s + (back ? 170 : -170) + path.length) % path.length;
      const at = path.at(s, (back ? -1 : 1) * (edge + 1.6));
      if (path.y(s) > 0.5) continue;
      const name = Math.abs(p.x - 0) > 900 ? (p.x < 0 ? 'toWest' : 'toEast') : p.z < 0 ? 'toNorth' : 'toSouth';
      out.gantries.push({ x: at.x, z: at.z, y: 0, yaw: at.yaw + (back ? Math.PI : 0), name });
    }
  }
  for (const h of out.humps) for (const k of [1, -1]) {
    const p = h.edge.road.path.at(h.s - k * 0.9, k * (h.half + 0.8));
    signs.push({ name: ['hump', 'speed20'], x: p.x, z: p.z, y: WALK_Y, yaw: p.yaw + (k > 0 ? Math.PI : 0) });
  }
  for (const s of [...signs, ...signals]) for (let i = trees.length - 1; i >= 0; i--) if (Math.abs(trees[i].x - s.x) < 2.2 && Math.abs(trees[i].z - s.z) < 2.2) trees.splice(i, 1);

  // which way in leads to a place that does not lie by the kerb
  for (const s of spots) if (s.kind !== 'bay') s.yard = out.yards.find((l) => overlap({ ...s, w: 0.5, d: 0.5 }, l)) || null;

  // ---------------------------------------------------------------- the river: a walk along both banks, a bridge with arches
  const bridges = ROADS.filter((r) => r.high || r.path.near(RIVER.path.at(RIVER.path.length / 2).x, 0).d < 900);
  for (const k of [-1, 1]) {
    const { path, half } = RIVER;
    for (let s = 0; s < path.length; s += 8) {
      const p = path.at(s, k * (half + 4.6));
      if (p.z < -760 || p.z > 780) continue;
      const near = (x, z, d) => bridges.some((r) => r.path.close(x, z, r.edge + r.walk + d));
      if (near(p.x, p.z, 5)) continue;
      const lot = { x: p.x, z: p.z, yaw: p.yaw, w: 5.6, d: 8.3 };
      if (taken.hits({ ...lot, d: 7 }, 0)) continue;
      pads.push({ ...lot, kind: 'path' });
      const n = Math.round(s / 8);
      if (n % 3 === 0) lamps.push({ ...path.at(s, k * (half + 7)), y: 0, yaw: p.yaw + (k > 0 ? Math.PI / 2 : -Math.PI / 2), h: 5 });
      if (n % 3 === 1) out.things.push({ kind: 'bench', ...path.at(s, k * (half + 6.6)), yaw: p.yaw + (k > 0 ? Math.PI / 2 : -Math.PI / 2), y: 0 });
      const o = path.at(s + 3, k * (half + 10 + rnd()));
      if (!near(o.x, o.z, 3) && !taken.hits({ x: o.x, z: o.z, yaw: 0, w: 1, d: 1 }, 2)) trees.push({ x: o.x, z: o.z, y: -0.06, h: 3 + rnd(), crown: 1.9 + rnd() * 0.7 });
      taken.add(lot);
    }
  }
  {
    const { path } = road('east');
    let best = null;
    for (let s = 200; s < 1000; s += 2) {
      const p = path.at(s);
      const d = Math.abs(RIVER.path.near(p.x, p.z).q);
      if (!best || d < best.d) best = { d, s };
    }
    const p = path.at(best.s);
    out.things.push({ kind: 'archBridge', x: p.x, z: p.z, y: p.y, yaw: p.yaw });
  }

  // ---------------------------------------------------------------- stores: asphalt to the street, yards with containers
  for (const h of houses) {
    if (!/^(shed|depot|mill)/.test(h.name)) continue;
    let b = h.d / 2;
    const clear = (d) => [-0.48, 0, 0.48].every((a) => {
      const p = from(h, a * h.w, d);
      return room.at(p.x, p.z) > 0.15;
    });
    while (b < h.d / 2 + 16 && clear(b + 0.4)) b += 0.4;
    const yard = { ...from(h, 0, (h.d / 2 + b) / 2), yaw: h.yaw, w: h.w, d: b - h.d / 2 + 0.3 };
    if (yard.d < 3 || yard.d > 15.5 || taken.hits({ ...yard, w: yard.w - 1, d: yard.d - 1.6 }, 0)) continue;
    pads.push({ ...yard, kind: 'asphalt' });
    taken.add({ ...yard, d: yard.d - 1 });
  }
  for (const [w, d] of [[60, 40], [44, 30], [30, 22], [22, 30], [18, 18]]) for (const [x0, z0, x1, z1] of [[720, 385, 1330, 935], [770, -895, 1320, -478]]) {
    for (let z = z0 + d / 2; z < z1 - d / 2; z += 8) for (let x = x0 + w / 2; x < x1 - w / 2; x += 8) {
      const lot = { x, z, yaw: 0, w, d };
      if (!free(lot, 2.5, 1.5)) continue;
      taken.add(lot);
      pads.push({ ...lot, kind: 'asphalt' });
      for (let b = -d / 2 + 9; b < d / 2 - 7; b += 16) for (let a = -w / 2 + 6; a < w / 2 - 5; a += 10.5) {
        const pick = rnd();
        if (pick > 0.75) continue;
        out.things.push({ kind: pick < 0.3 ? 'stackA' : pick < 0.55 ? 'stackB' : 'trailer', x: x + a, z: z + b, yaw: rnd() < 0.5 ? 0 : Math.PI, y: 0 });
      }
    }
  }

  // ---------------------------------------------------------------- advertisements
  {
    let n = 0;
    for (const r of ROADS) {
      if (!['avenue', 'motorway'].includes(r.kind) && !['k1', 'k2', 'k3', 'k4', 'p0', 'h1', 'w1', 'm1'].includes(r.id)) continue;
      const step = r.kind === 'motorway' ? 640 : 330;
      for (let s = 150; s < r.path.length - 60; s += step) for (const by of [0, 14, -14, 28, -28]) {
        const k = n % 2 ? 1 : -1;
        const p = r.path.at(s + by, k * (r.edge + r.walk + 6.5));
        const lot = { x: p.x, z: p.z, yaw: p.yaw + k * 0.12, w: 7.8, d: 1.5 };
        if (r.path.y(s + by) > 0.2 || room.at(p.x, p.z) < 2.4 || taken.hits(lot, 1.2) || overlap(lot, HILL_GROUND) || ['core', 'centre'].includes(zoneAt(p.x, p.z))) continue;
        out.bills.push({ ...lot, y: -0.06, style: n++ % 4 });
        taken.add(lot);
        for (let i = trees.length - 1; i >= 0; i--) if (Math.hypot(trees[i].x - p.x, trees[i].z - p.z) < 6) trees.splice(i, 1);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- out of town: wind turbines, the power line
  for (const [x, z] of [[-1960, 1480], [-1900, 1690], [-1640, 1740], [1960, 1240], [1880, 1500], [1650, 1720], [-1980, -1500], [-1700, -1720]]) {
    if (room.at(x, z) > 12 && !taken.hits({ x, z, yaw: 0, w: 8, d: 8 }, 3)) {
      out.things.push({ kind: 'windmill', x, z, yaw: 0.6 + rnd() * 0.3 });
      taken.add({ x, z, yaw: 0, w: 9, d: 9 });
    }
  }
  {
    const line = [[1290, 905], [1600, 1030], [1960, 420], [1960, -1000], [1420, -1620], [-500, -1730], [-1500, -1690]];
    const at = [];
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 125));
      for (let j = i > 1 ? 1 : 0; j <= n; j++) at.push([[0, 0], [0, 18], [0, -18], [18, 0], [-18, 0], [30, 30], [-30, -30]].map(([dx, dz]) => [a[0] + ((b[0] - a[0]) * j) / n + dx, a[1] + ((b[1] - a[1]) * j) / n + dz]).find(([x, z]) => room.at(x, z) > 5 && !taken.hits({ x, z, yaw: 0, w: 7, d: 7 }, 1)));
    }
    const posts = at.filter(Boolean);
    posts.forEach(([x, z], i) => {
      const [p, q] = [posts[Math.max(0, i - 1)], posts[Math.min(posts.length - 1, i + 1)]];
      out.things.push({ kind: 'pylon', x, z, yaw: Math.atan2(q[0] - p[0], q[1] - p[1]), y: -0.06 });
      taken.add({ x, z, yaw: 0, w: 7, d: 7 });
    });
  }

  // ---------------------------------------------------------------- vegetables behind the houses
  for (let z = -840; z < -70; z += 13) for (let x = -1270; x < -460; x += 15) {
    const lot = { x: x + rnd() * 4, z: z + rnd() * 3, yaw: 0, w: 8.6, d: 8.4 };
    if (rnd() < 0.5 || !free(lot, 14, 1)) continue;
    taken.add(lot);
    out.things.push({ kind: 'beds', x: lot.x, z: lot.z, yaw: 0, y: -0.06 });
  }

  // ---------------------------------------------------------------- yards: paths to the doors, benches, hedges
  for (const h of houses) {
    if (!/^(flats|five)/.test(h.name)) continue;
    const front = { ...from(h, 0, h.d / 2 + 2.1), yaw: h.yaw, w: h.w - 2, d: 1.9 };
    if (room.at(front.x, front.z) < 2.5 || taken.hits(front, 0)) continue;
    pads.push({ ...front, kind: 'path' });
    taken.add(front);
    for (const a of h.w > 30 ? [-h.w * 0.3, h.w * 0.3] : [0]) {
      let b = h.d / 2 + 3;
      const p = () => from(h, a, b);
      while (b < h.d / 2 + 24 && room.at(p().x, p().z) > 0.1) b += 0.5;
      const run = { ...from(h, a, (h.d / 2 + 3 + b) / 2), yaw: h.yaw, w: 1.8, d: b - h.d / 2 - 2.8 };
      if (b < h.d / 2 + 24 && run.d > 2 && !taken.hits({ ...run, d: run.d - 1.4 }, 0)) {
        pads.push({ ...run, kind: 'path' });
        taken.add(run);
      }
      out.things.push({ kind: 'bench', ...from(h, a + 3, h.d / 2 + 3.9), yaw: h.yaw + Math.PI, y: -0.06 });
    }
    for (let a = -h.w / 2 + 2; a < h.w / 2 - 1; a += 3.1) if (rnd() < 0.55) out.hedges.push({ ...from(h, a, h.d / 2 + 0.75), y: -0.06, yaw: h.yaw + Math.PI / 2 });
  }
  for (const e of edges) {
    const { road: r } = e;
    if (!r.walk || !['avenue', 'street', 'local'].includes(r.kind)) continue;
    for (const k of [1, -1]) for (let s = e.from + 5; s < e.to - 5; s += 3.1) {
      if (r.path.y(s) > 0.2 || r.gaps[k].some(([a, b]) => s > a - 4 && s < b + 4) || Math.sin(s / 41 + r.path.length + k) < -0.55) continue;
      const wide = r.edge + r.walk + 0.85;
      const pocket = r.pockets[k].some(([a, b]) => s > a - 4.2 && s < b + 4.2);
      const p = r.path.at(s, k * (wide + (pocket ? POCKET : 0)));
      if (!['flats', 'park', 'open'].includes(zoneAt(p.x, p.z)) || room.at(p.x, p.z) < 0.4 || taken.hits({ x: p.x, z: p.z, yaw: p.yaw, w: 1.1, d: 3 }, 0.1)) continue;
      out.hedges.push({ x: p.x, z: p.z, y: -0.06, yaw: p.yaw });
    }
  }

  const wild = (x, z, tall = rnd() < 0.24) => trees.push(tall ? { x, z, y: -0.06, h: 2.2 + rnd(), crown: 1.1 + rnd() * 0.4, tall } : { x, z, y: -0.06, h: 3.4 + rnd() * 3.2, crown: 2.2 + rnd() * 1.7 });
  // ---------------------------------------------------------------- the park: walks, benches, summer houses
  for (const [x, z] of [[-345, 550], [-262, 445], [-150, 560], [-60, 585], [262, 452], [425, 548], [-395, 655]]) {
    const lot = { x, z, yaw: 0, w: 9, d: 9 };
    if (!free(lot, 1.5, 0.5)) continue;
    taken.add({ ...lot, w: 7.4, d: 7.4 });
    out.things.push({ kind: 'gazebo', x, z, yaw: rnd() * 6 });
  }
  for (const [x0, z0, x1, z1] of [
    [-290, 412, -290, 690], [-400, 412, -400, 690], [-470, 535, -222, 535], [-470, 455, -222, 455], [-470, 645, -222, 645], [-235, 412, -235, 690],
    [-170, 412, -170, 690], [-205, 520, -30, 520], [-205, 600, -30, 600], [-90, 498, -90, 600], [-45, 412, -45, 690], [-110, 600, -110, 622], [-205, 445, -30, 445],
    [275, 412, 275, 690], [225, 548, 520, 548], [395, 412, 395, 690], [225, 470, 430, 470], [440, 430, 440, 690],
  ]) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let s = 4, i = 0; s < long; s += 8, i++) {
      const p = { x: x0 + Math.sin(yaw) * s, z: z0 + Math.cos(yaw) * s };
      const lot = { ...p, yaw, w: 3.6, d: 8.2 };
      if (room.at(p.x, p.z) < 0.4 || taken.hits({ ...lot, d: 7.6 }, 0.2)) continue;
      pads.push({ ...lot, kind: 'path' });
      const k = i % 2 ? 1 : -1;
      const side = from(lot, k * 2.6, 0);
      const inward = yaw - (k * Math.PI) / 2;
      if (i % 4 === 0) {
        const t = from(lot, k * 4.4, 0);
        if (room.at(t.x, t.z) > 2 && !taken.hits({ ...t, yaw, w: 2, d: 2 }, 0.5)) wild(t.x, t.z, false);
      }
      if (i % 4 === 1) lamps.push({ ...from(lot, k * 2.3, 3), y: -0.06, yaw: inward, h: 5 });
      if (i % 4 === 2) out.things.push({ kind: 'bench', ...side, yaw: inward, y: -0.06 });
      if (i % 4 === 3) for (const b of [-2.4, -0.8, 0.8, 2.4]) out.things.push({ kind: 'bush', ...from(lot, k * 2.9, b), y: -0.06 });
      for (let j = trees.length - 1; j >= 0; j--) if (Math.hypot(trees[j].x - p.x, trees[j].z - p.z) < 5 && overlap({ ...trees[j], yaw: 0, w: 1, d: 1 }, lot)) trees.splice(j, 1);
    }
  }
  for (const p of pads) if (p.kind === 'path' && zoneAt(p.x, p.z) === 'park') taken.add(p);

  // ---------------------------------------------------------------- posts along the country roads, farms beside them
  for (const r of ROADS) if (r.kind === 'country') for (let s = 12; s < r.path.length - 12; s += 26) for (const k of [-1, 1]) {
    const p = r.path.at(s, k * (r.edge + 1.1));
    if (r.path.y(s) < 0.2 && room.at(p.x, p.z) > 0.5 && !overlap({ ...p, w: 1, d: 1 }, HILL_GROUND) && !signs.some((q) => Math.abs(q.x - p.x) < 2 && Math.abs(q.z - p.z) < 2)) out.posts.push({ x: p.x, z: p.z, yaw: p.yaw + (k > 0 ? 0 : Math.PI) });
  }
  let farms = 0;
  for (const id of ['k1', 'k2', 'k3', 'k4']) {
    const r = road(id);
    for (let s = 260, k = 1; s < r.path.length - 200; s += 40) {
      const lot = beside(r, s, k, 62, 46, 9);
      if (farms >= 14 || r.path.y(s) || Math.abs(lot.x) > 2000 || Math.abs(lot.z) > 1800 || Math.abs(turnOf(r, s, 70)) > 0.2 || !free(lot, 5, 4)) continue;
      const put = (name, a, b, turn = 0) => {
        const p = from(lot, a, b);
        return house(name, p.x, p.z, lot.yaw + turn);
      };
      put(COTTAGES[farms % 8], -20, 12);
      put('barn', 9, -12);
      if (farms % 2) for (const a of [-14, -21]) put('silo', a, -14);
      pads.push({ ...from(lot, 9, 10), yaw: lot.yaw, w: 26, d: 28, kind: 'asphalt' }, { ...from(lot, 9, 28), yaw: lot.yaw, w: 5, d: 10, kind: 'asphalt' });
      out.things.push({ kind: 'tractor', ...from(lot, 17, 4), yaw: lot.yaw + 0.7 });
      for (let i = 0; i < 6; i++) out.things.push({ kind: 'hay', ...from(lot, 25 + (i % 2) * 1.5, -3 + (i >> 1) * 2), yaw: lot.yaw, y: -0.06 });
      out.things.push({ kind: 'beds', ...from(lot, -20, -2), yaw: lot.yaw, y: -0.06 });
      taken.add(lot);
      farms++;
      k = -k;
      s += 420;
    }
  }

  // ---------------------------------------------------------------- lawns and woods
  const plant = (n, x0, z0, x1, z1, back, m, only) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = [x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0)];
      if (only && zoneAt(x, z) !== only) continue;
      if (room.at(x, z) > back && !taken.hits({ x, z, yaw: 0, w: 1, d: 1 }, m) && !(x > AIRFIELD.x0 - 8 && x < AIRFIELD.x1 + 8 && z > AIRFIELD.z0 - 8 && z < AIRFIELD.z1 + 8)) wild(x, z);
    }
  };
  plant(900, -430, 424, 580, 930, 3, 3, 'park');
  plant(620, -1290, 90, -430, 930, 4, 5, 'flats');
  plant(260, -430, -390, 430, 400, 5, 4);
  plant(420, -1290, -860, -454, -60, 7, 2.5, 'gardens');
  plant(230, 450, -790, 640, 760, 5, 5);
  plant(130, 640, -800, 860, 800, 5, 5);
  plant(120, 740, -470, 1300, 940, 5, 5);
  // fields along the country roads
  out.fields = [];
  const KINDS = ['wheat', 'clover', 'sunflowers', 'plough'];
  for (const id of ['k1', 'k2', 'k3', 'k4']) {
    const { path, edge } = ROADS.find((r) => r.id === id);
    for (const k of [-1, 1]) for (let s = 130; s < path.length - 130; s += 150) {
      if (rnd() < 0.3) continue;
      const [w, d] = [110 + rnd() * 70, 132]; // away from the road, along it
      const p = path.at(s, k * (edge + 16 + w / 2));
      const f = { x: p.x, z: p.z, yaw: p.yaw, w, d, crop: KINDS[Math.floor(rnd() * 4)] };
      let clear = Math.abs(f.x) < 2010 && Math.abs(f.z) < 1810 && !taken.hits(f, 8);
      for (let a = -w / 2; clear && a <= w / 2; a += w / 6) for (let b = -d / 2; b <= d / 2; b += d / 6) {
        const q = from(f, a, b);
        if (room.at(q.x, q.z) < 9) clear = false;
      }
      if (!clear) continue;
      taken.add(f);
      out.fields.push(f);
      if (f.crop === 'wheat' || f.crop === 'plough') for (let i = 0; i < 9; i++) out.things.push({ kind: 'hay', ...from(f, (rnd() - 0.5) * (w - 14), (rnd() - 0.5) * (d - 14)), yaw: rnd() * 6, y: -0.06 });
    }
    // poplars in a row on one side, stretch by stretch
    for (let s = 70; s < path.length - 70; s += 13) {
      const k = Math.sin(s / 190 + id.charCodeAt(1)) > 0 ? 1 : -1;
      if (Math.sin(s / 77 + id.charCodeAt(1) * 3) < -0.35) continue;
      const p = path.at(s, k * (edge + 6.5));
      if (room.at(p.x, p.z) > 4.5 && !taken.hits({ x: p.x, z: p.z, yaw: 0, w: 1, d: 1 }, 2)) wild(p.x, p.z, rnd() < 0.8);
    }
  }
  { // small woods on both sides of the ring road, and rows of trees nearer to it
    const { path, edge } = ROADS.find((r) => r.id === 'ring');
    for (const k of [-1, 1]) for (let s = 0; s < path.length; s += 11) {
      if (Math.sin(s / 130 + k * 2) < -0.2) continue;
      const p = path.at(s + rnd() * 5, k * (edge + 13 + rnd() * 5));
      if (room.at(p.x, p.z) > 8 && !taken.hits({ x: p.x, z: p.z, yaw: 0, w: 1, d: 1 }, 3)) wild(p.x, p.z);
    }
    for (let s = 0; s < path.length; s += 62) for (const k of [-1, 1]) {
      if (rnd() < 0.35) continue;
      const p = path.at(s, k * (edge + 34 + rnd() * 30));
      plant(7 + Math.floor(rnd() * 9), p.x - 24, p.z - 24, p.x + 24, p.z + 24, 9, 4);
    }
  }
  { // the wood on the hill
    const { path } = ROADS.find((r) => r.id === 'k1');
    for (let i = 0; i < 260; i++) {
      const [s, q] = [HILL.s0 + 8 + rnd() * (HILL.s1 - HILL.s0 - 16), (rnd() * 2 - 1) * (HILL.wide - 8)];
      const inside = s > HILL.t0 + 4 && s < HILL.t1 - 4;
      if (!inside && Math.abs(q) < 23) continue;
      const p = path.at(s, q);
      wild(p.x, p.z);
      trees.at(-1).y = hillAt(s, q) - 0.3;
    }
  }
  // woods outside the ring: clusters
  for (let i = 0; i < 210; i++) {
    const a = rnd() * Math.PI * 2;
    const [cx, cz] = [Math.cos(a) * (1450 + rnd() * 650), Math.sin(a) * (1180 + rnd() * 620)];
    const wide = 25 + rnd() * 55;
    plant(12 + Math.floor(rnd() * 14), cx - wide, cz - wide, cx + wide, cz + wide, 5, 4);
  }
  // forests: thick, with bushes under the edge, out of town and between the town and the ring road
  for (let i = 0, n = 0; i < 900 && n < 84; i++) {
    const near = i % 3 === 0;
    const [x, z] = near ? [(rnd() * 2 - 1) * 1340, (rnd() * 2 - 1) * 1040] : [(rnd() * 2 - 1) * 1980, (rnd() * 2 - 1) * 1780];
    const r = 34 + rnd() * 34;
    if (zoneAt(x, z) !== 'open' || room.at(x, z) < 18 || taken.hits({ x, z, yaw: 0, w: r, d: r }, 0)) continue;
    n++;
    const firs = rnd() < 0.4;
    for (let j = 0; j < r * 2; j++) {
      const [a, q] = [rnd() * 6.283, Math.sqrt(rnd()) * r];
      const p = { x: x + Math.cos(a) * q, z: z + Math.sin(a) * q };
      if (zoneAt(p.x, p.z) !== 'open' || room.at(p.x, p.z) < 6 || taken.hits({ ...p, yaw: 0, w: 1, d: 1 }, 4)) continue;
      if (j % 4) wild(p.x, p.z, firs ? rnd() < 0.8 : rnd() < 0.12);
      else out.things.push({ kind: 'bush', ...p, y: -0.06 });
    }
  }
  return out;
}

/** What cannot be driven through, for each kind of thing, in its own frame. */
const oval = (a) => [73 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72, 91 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.72];
const SOLID = {
  monument: [{ r: 24.2, h: 1.2 }],
  fountain: [{ r: 6.6, h: 1 }],
  stadium: [...Array.from({ length: 24 }, (_, i) => {
    const [p, q] = [oval((i / 24) * Math.PI * 2), oval(((i + 1) / 24) * Math.PI * 2)];
    return { x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, w: 1.4, d: Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.6, h: 14, rot: Math.atan2(q[0] - p[0], q[1] - p[1]), wall: true };
  }), ...[[-60, -84], [60, -84], [-60, 84], [60, 84]].map(([x, z]) => ({ x, z, r: 0.75, h: 20 }))],
  wheel: [{ w: 34, d: 14, h: 5 }],
  play: [{ x: -4.4, w: 5, d: 2, h: 2 }, { x: 5, w: 4.4, d: 2, h: 2.6 }],
  court: [{ x: -13.6, r: 0.12, h: 3 }, { x: 13.6, r: 0.12, h: 3 }, { z: -9, w: 30, d: 0.1, h: 3 }, { z: 9, w: 30, d: 0.1, h: 3 }],
  arch: [{ x: -10.6, w: 1.7, d: 1.7, h: 7.4 }, { x: 10.6, w: 1.7, d: 1.7, h: 7.4 }],
  kiosk: [{ w: 5.4, d: 3.4, h: 3.2, wall: true }],
  control: [{ w: 11, d: 9, h: 15, wall: true }],
  tyres: [{ w: 2, d: 0.75, h: 0.9 }],
  stele: [{ r: 9, h: 1 }],
  stackA: [{ w: 8.2, d: 12.9, h: 2.7 }],
  stackB: [{ w: 8.2, d: 12.9, h: 2.7 }],
  trailer: [{ w: 2.5, d: 13.3, h: 3.9 }],
  archBridge: [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: a * 18.1, z: b * 50, w: 1.9, d: 3.4, y: 0, h: 4 }))),
  windmill: [{ r: 2.1, h: 20 }],
  pylon: [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: a * 3.1, z: b * 3.1, r: 0.22, h: 6 }))),
  plane: [{ z: -0.5, w: 2.4, d: 14, h: 3 }, { z: -1.6, w: 19, d: 2.4, h: 3 }],
  liner: [{ w: 3.6, d: 34, h: 5 }, { x: 5.6, z: 2, w: 1.7, d: 4, h: 3 }, { x: -5.6, z: 2, w: 1.7, d: 4, h: 3 }],
  windsock: [{ r: 0.1, h: 7 }],
  gazebo: [{ r: 3.4, h: 3 }],
  hay: [{ w: 1.25, d: 1.45, h: 1.45 }],
  tractor: [{ w: 2, d: 3.6, h: 2.5 }],
  bench: [{ w: 1.8, d: 0.5, h: 0.8 }],
  pond: Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 8) * Math.PI) * 38, z: Math.sin((i / 8) * Math.PI) * 24, r: 6.5, h: 0.7 })),
  sign: [{ r: 0.05, h: 2.5 }],
  signal: [{ r: 0.13, h: 5.8 }],
};
const put = (o, s) => {
  const p = from(o, s.x || 0, s.z || 0);
  return s.r ? { type: 'pole', x: p.x, z: p.z, r: s.r, h: s.h, y: o.y || 0 } : { type: 'box', x: p.x, z: p.z, w: s.w, d: s.d, h: s.h, y: s.y || 0, rot: o.yaw + (s.rot || 0), ...(s.wall && { wall: true }) };
};

/** Everything of the lots that stops a car or carries its wheels. */
export function lotSolids(l) {
  const out = [];
  for (const h of l.houses) out.push(h.round ? { type: 'pole', x: h.x, z: h.z, r: h.w * 0.46, h: Math.min(h.h, 30), wall: true } : put(h, { w: h.w, d: h.d, h: h.h, wall: true }));
  for (const p of l.pads) out.push({ type: 'box', x: p.x, z: p.z, w: p.w, d: p.d, h: 1, y: -1, rot: p.yaw });
  for (const p of l.aprons) out.push({ type: 'box', x: p.x, z: p.z, w: p.w, d: p.d, h: 1, y: WALK_Y - 1, rot: p.yaw });
  for (const t of l.trees) if (t.y < 1) out.push({ type: 'pole', x: t.x, z: t.z, r: 0.17 * (0.75 + t.crown * 0.22), h: t.h });
  for (const t of l.lamps) out.push({ type: 'pole', x: t.x, z: t.z, r: 0.14, h: 6, y: t.y });
  for (const f of l.fences) out.push(put(f, { w: 0.16, d: f.d, h: 1.5 }));
  for (const t of l.things) for (const s of SOLID[t.kind] || []) out.push(put(t, s));
  for (const s of l.stations) {
    for (const x of [-4.5, 4.5]) for (const z of [-9, 9]) out.push(put(s, { x, z, w: 0.7, d: 4.6, h: 1.9 }), put(s, { x, z, w: 1.1, d: 5, h: 0.16 }));
    out.push(put(s, { x: -23, z: 0, w: 11, d: 26, h: 4.4, wall: true }), put(s, { x: -23, z: 28.5, w: 11, d: 14, h: 4.4, wall: true }));
  }
  for (const s of l.signs) out.push(put(s, SOLID.sign[0]));
  for (const s of l.signals) out.push(put(s, SOLID.signal[0]));
  for (const g of l.guards) out.push({ ...put(g, { w: 0.3, d: 4, h: 0.85 }), kind: 'rail' });
  for (const b of l.bills) for (const x of [-1.9, 1.9]) out.push(put(b, { x, r: 0.15, h: 5 }));
  for (const g of l.gantries) out.push(put(g, { r: 0.22, h: 6 }));
  for (const s of l.salons) out.push(put(s, { w: 38, d: 40, h: 8.4, wall: true }), put(s, { x: 42.4, z: 35.7, w: 0.5, d: 2.4, h: 6.2 }));
  return out;
}
