// The kinds of houses of the new city and how much ground they need: w along the street, d away from it.
// Plain numbers; Prefabs.js builds each kind once and Herd.js draws its many copies.
export const STOCK = {};
const add = (name, o) => (STOCK[name] = { h: (o.floors || 1) * 3 + 1.4, reach: 900, ...o });
const each = (name, list, fn) => list.map((v, i) => add(`${name}${i}`, fn(v, i)) && `${name}${i}`);

// closed rows of the centre: shops below, flats above
export const ROWS = each('row', [[18, 5], [24, 6], [15, 4], [21, 5], [18, 7], [24, 5], [15, 6], [21, 6], [27, 7], [18, 4]], ([w, floors]) => ({ kind: 'street', w, d: 13, floors }));
export const OFFICES = each('office', [[24, 9], [30, 12], [21, 7], [27, 14]], ([w, floors]) => ({ kind: 'tower', w, d: 18, floors, reach: 1200 }));
export const TOWERS = each('sky', [
  [36, 36, 88, 'spire', 0], [30, 30, 52, 'steps', 4], [40, 22, 46, 'slab', 5], [30, 30, 58, 'round', 1], [28, 28, 40, 'cut', 3],
  [34, 24, 36, 'slab', 1], [28, 28, 44, 'steps', 3], [26, 26, 34, 'round', 4], [30, 26, 62, 'cut', 2],
], ([w, d, floors, style, glass]) => ({ kind: 'sky', w, d, floors, style, glass, reach: 3600 }));
export const FLATS = each('flats', [[63, 9], [63, 12], [42, 16], [21, 22], [63, 9], [42, 9], [21, 17], [63, 16]], ([w, floors], i) => ({ kind: 'flats', w, d: w === 21 ? 21 : 12, floors, tone: i, reach: 1900 }));
export const OLD_FLATS = each('five', [[63, 5], [42, 5], [63, 5]], ([w, floors], i) => ({ kind: 'flats', w, d: 12, floors, tone: i + 3 }));
export const HOUSES = each('house', [[10, 8.5, 1], [11.5, 9.5, 2], [13, 9.5, 2], [10, 9.5, 2], [11.5, 8.5, 1], [13, 8.5, 1], [11.5, 9.5, 2], [10, 8.5, 2]], ([w, d, floors]) => ({ kind: 'house', w, d, floors, h: floors * 3 + 3.5, wide: 5, reach: 650 }));
export const COTTAGES = each('cottage', [0, 1, 2, 3, 4, 5, 6, 7], (tone) => ({ kind: 'cottage', w: [8.4, 9.6, 10.8][tone % 3], d: [7.2, 8.4][(tone >> 1) % 2], style: (tone * 5) % 4, tone, h: 5.5, reach: 600 }));
export const HUTS = each('hut', [0, 1, 2], (tone) => ({ kind: 'hut', w: 5.4, d: 4, tone, h: 2.6, reach: 300 }));
add('mall', { kind: 'mall', w: 104, d: 60, h: 10, floors: 1, reach: 1500 });
add('mall2', { kind: 'mall', w: 72, d: 44, h: 10, floors: 1, reach: 1500 });
add('store', { kind: 'store', w: 18, d: 10, h: 5 });
add('club', { kind: 'club', w: 26, d: 13, h: 8 });
add('hotel', { kind: 'hotel', w: 42, d: 15, floors: 12, h: 38, reach: 1500 });

const works = (name, type, w, d, h, o = {}) => add(name, { kind: 'works', type, w, d, h, reach: 1300, ...o });
export const SHEDS = [
  works('shed0', 'shed', 48, 18, 7.5, { tone: 0xd8dde0, trim: 0x2a6fb0, gates: 4 }) && 'shed0',
  works('shed1', 'shed', 62, 20, 8.5, { tone: 0xe6e3da, trim: 0xc2571b, gates: 6 }) && 'shed1',
  works('shed2', 'shed', 36, 16, 6.5, { tone: 0xd9d3c4, trim: 0x14532f, gates: 3 }) && 'shed2',
];
works('depot', 'shed', 102, 58, 11.5, { tone: 0xcdd3d6, trim: 0x173a5e, gates: 14, docks: true });
works('depot2', 'shed', 78, 46, 10.5, { tone: 0xd6cfc2, trim: 0x7a2f27, gates: 10, docks: true });
works('service', 'shed', 26, 13, 5.6, { tone: 0xe9ecee, trim: 0x1b57b5, gates: 4 });
works('barn', 'shed', 34, 15, 5.2, { tone: 0xa9573f, trim: 0xe9e2d2, gates: 3 });
works('hangar', 'shed', 58, 40, 12, { tone: 0xb9c0c4, trim: 0x3a4046, gates: 4 });
works('mill', 'sawtooth', 100, 52, 9.5);
works('turbines', 'turbines', 88, 28, 21);
const round = { round: true };
works('cooling', 'cooling', 40, 40, 58, { ...round, reach: 3600 });
works('chimney', 'chimney', 7, 7, 92, { ...round, reach: 3600 });
works('stack', 'chimney', 4, 4, 40, { ...round, reach: 1800 });
works('tank', 'tank', 25, 25, 13.5, round);
works('silo', 'silo', 6.4, 6.4, 19, round);
