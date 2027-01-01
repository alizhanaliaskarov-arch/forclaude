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
  landcruiser: cabin({ roof: 0xb9ab98, interior: 0x2b2826, lower: 0x4a3424, carpet: 0x211d1a, seat: 0x7a4f2c, decor: 'wood', decorColor: 0x7a4a26, accent: '#8fd0ff', revs: 7, speed: 240, red: 5.8 }),
  audi: cabin({ roof: 0x6b6966, interior: 0x2b2c30, lower: 0x323338, seat: 0x6a4e37, carpet: 0x17181a, decor: 'metal', decorColor: 0x9ba1a8, ambient: 0xe8f2ff, accent: '#e8edf2', revs: 7, speed: 260, red: 6.5 }),
  porsche: cabin({ roof: 0x2a2a2c, interior: 0x1d1e20, lower: 0x1a1b1d, seat: 0x6d1f1c, carpet: 0x151617, stitch: 0xb9b4a9, decor: 'carbon', decorColor: 0x666b73, ambient: 0xff5a46, accent: '#ff4a3a', revs: 8, speed: 330, red: 7 }),
  gt86: cabin({ roof: 0x3a3a3d, interior: 0x202124, lower: 0x1c1d20, seat: 0x1d1d20, insert: 0x8e1d1f, carpet: 0x151617, stitch: 0xc4262c, decor: 'metal', decorColor: 0x7d838a, fabric: 'cloth', dials: 'trio', ambient: 0xff5a46, accent: '#ff5a46', revs: 9, speed: 260, red: 7.4 }),
  cls: cabin({ roof: 0x77706a, interior: 0x232325, lower: 0x2a2624, seat: 0x8a6a4a, carpet: 0x1a1918, stitch: 0xd8cdb8, decor: 'wood', decorColor: 0x5b3a24, ambient: 0xfff0d8, accent: '#e8edf2', revs: 8, speed: 320, red: 6.5 }),
  etron: cabin({ roof: 0x2c2c2f, interior: 0x222327, lower: 0x2b2c31, seat: 0x3a3b40, insert: 0x25262a, carpet: 0x151617, stitch: 0xc4262c, decor: 'carbon', decorColor: 0x666b73, ambient: 0x7fc4ff, accent: '#ff5a46', revs: 16, speed: 280, red: 14 }),
  ghost: cabin({ roof: 0xb9b2a6, interior: 0x2c2523, lower: 0xcfc6b6, seat: 0xd9d0c0, insert: 0xcfc4b2, carpet: 0x3a3431, stitch: 0x5a2f24, decor: 'wood', decorColor: 0x4a2f1f, ambient: 0xffe6c4, accent: '#e9e2d4', revs: 7, speed: 260, red: 6 }),
  phantom: cabin({ roof: 0xd6cfc2, interior: 0x25272e, lower: 0xcfc7ba, seat: 0xe0d8ca, insert: 0xd6cdbd, carpet: 0x46403a, stitch: 0x2c3550, decor: 'wood', decorColor: 0x3f2518, ambient: 0xfff0dc, accent: '#e9e2d4', revs: 7, speed: 260, red: 6 }),
  innova: cabin({ roof: 0xb5b2ac, interior: 0x202124, lower: 0x1d1e20, seat: 0x6b2a26, insert: 0x5e2420, carpet: 0x17181a, stitch: 0x9a4a42, decor: 'metal', decorColor: 0x8d9298, ambient: 0x8fb8ff, accent: '#58b7ff', revs: 8, speed: 220, red: 6.6 }),
  r8: cabin({ roof: 0x2a2a2c, interior: 0x1d1e20, lower: 0x1a1b1d, seat: 0x232427, insert: 0x232427, carpet: 0x141516, stitch: 0xe0a21a, decor: 'carbon', decorColor: 0x666b73, ambient: 0xffb84a, accent: '#ff4a3a', revs: 10, speed: 340, red: 8.5 }),
  mustang: cabin({ roof: 0xcbb591, interior: 0x1d1c1b, lower: 0x1d1c1b, seat: 0xc9ad84, insert: 0xc9ad84, carpet: 0x1e2430, stitch: 0xe6d3b0, decor: 'wood', decorColor: 0x6b3d22, dials: 'classic', ambient: 0xffd9a0, accent: '#ffb45a', revs: 7, speed: 220, red: 5.8 }),
  supra: cabin({ roof: 0x2a2a2c, interior: 0x1f2022, lower: 0x1a1b1d, seat: 0x232325, insert: 0x232325, carpet: 0x131415, stitch: 0x8e9298, decor: 'metal', decorColor: 0x3c3f44, dials: 'trio', ambient: 0xff9a3c, accent: '#ff9a3c', revs: 8, speed: 280, red: 6.8 }),
  gallardo: cabin({ roof: 0x232325, interior: 0x1c1d1f, lower: 0x18191b, seat: 0x232427, insert: 0x232427, carpet: 0x121314, stitch: 0xe0691a, decor: 'carbon', decorColor: 0x666b73, ambient: 0xff7a2a, accent: '#ff7a2a', revs: 9, speed: 340, red: 8.3 }),
  malibu: cabin({ roof: 0xc9c1b4, interior: 0x232326, lower: 0xcfc6b8, seat: 0xd6cdbf, insert: 0xcbc1b1, carpet: 0x5b554d, stitch: 0x8a7f70, decor: 'wood', decorColor: 0x5b3c26, ambient: 0xbfe0ff, accent: '#58b7ff', revs: 7, speed: 240, red: 6.5 }),
  gentra: cabin({ roof: 0x9a968f, interior: 0x2b2c2f, lower: 0x77746e, seat: 0x4a4b4f, insert: 0x3b3c40, carpet: 0x232427, stitch: 0x8d9298, decor: 'metal', decorColor: 0x8d9298, fabric: 'cloth', dials: 'classic', ambient: 0x9fd0ff, accent: '#58b7ff', revs: 8, speed: 220, red: 6.3 }),
  cobalt: cabin({ roof: 0x9d9a94, interior: 0x2a2b2e, lower: 0x6d6a65, seat: 0x45464a, insert: 0x35363a, carpet: 0x232427, stitch: 0x8d9298, decor: 'metal', decorColor: 0x8d9298, fabric: 'cloth', dials: 'classic', ambient: 0x9fd0ff, accent: '#58b7ff', revs: 8, speed: 220, red: 6.3 }),
  m8: cabin({ roof: 0x1f2023, interior: 0x202124, lower: 0x8f3a22, seat: 0x9a4024, insert: 0x8a3820, carpet: 0x161719, stitch: 0x2a2b2e, decor: 'carbon', decorColor: 0x666b73, ambient: 0x4f9dff, accent: '#ff5a46', revs: 8, speed: 330, red: 7.2 }),
  hilux: cabin({ roof: 0xa5a29c, interior: 0x242528, lower: 0x2f3034, seat: 0x2a2b2e, insert: 0x2a2b2e, carpet: 0x1c1d1f, stitch: 0x8d9298, decor: 'metal', decorColor: 0x8d9298, fabric: 'cloth', dials: 'classic', ambient: 0x9fd0ff, accent: '#58b7ff', revs: 6, speed: 220, red: 4.4 }),
};

export const cabinOf = (id) => CABINS[id] || base;
