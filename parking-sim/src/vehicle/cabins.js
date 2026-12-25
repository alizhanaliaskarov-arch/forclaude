// How the cabin of each car is furnished: colours, upholstery, the band across the dashboard and the
// style of the instruments. The shapes come from tools/blender/cabin.py.

/** interior: dashboard and shoulders, lower: below them; roof: its lining and the pillars; trim of the band: 'wood', 'carbon', 'metal', 'lacquer' or 'vinyl' */
const base = {
  interior: 0x232427, lower: 0x2f3034, seat: 0x1b1b1c, insert: 0x35322f, carpet: 0x18191b, stitch: 0xa9a59c, roof: 0x787570,
  decor: 'metal', decorColor: 0x8d9298, ambient: 0x5fb4ff, fabric: 'leather', dials: 'digital', accent: '#ffc928',
};
const cabin = (o) => ({ ...base, ...o });

const CABINS = {
  bmw: cabin({ roof: 0x2a2a2c, interior: 0x202123, lower: 0x1b1c1e, seat: 0xcfcbc3, insert: 0x1c1d20, stitch: 0xc4262c, decor: 'carbon', decorColor: 0x666b73, ambient: 0x4f9dff, accent: '#ff5a46', revs: 8, speed: 300, red: 7.2 }),
  mercedes: cabin({ roof: 0x77706a, interior: 0x2a2725, lower: 0x2f2b28, carpet: 0x1c1a19, dials: 'trio', accent: '#e8edf2', revs: 7, speed: 260, red: 6.3 }),
};

export const cabinOf = (id) => CABINS[id] || base;
