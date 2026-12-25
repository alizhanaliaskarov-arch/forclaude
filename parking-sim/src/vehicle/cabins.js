// How the cabin of each car is furnished: colours, upholstery, the band across the dashboard and the
// style of the instruments. The shapes come from tools/blender/cabin.py.

/** interior: dashboard and shoulders, lower: below them; roof: its lining and the pillars; trim of the band: 'wood', 'carbon', 'metal', 'lacquer' or 'vinyl' */
const base = {
  interior: 0x232427, lower: 0x2f3034, seat: 0x1b1b1c, insert: 0x35322f, carpet: 0x18191b, stitch: 0xa9a59c, roof: 0x787570,
  decor: 'metal', decorColor: 0x8d9298, ambient: 0x5fb4ff, fabric: 'leather', dials: 'digital', accent: '#ffc928',
};
const cabin = (o) => ({ ...base, ...o });

const CABINS = {
  sedan: cabin({ lower: 0x4a443d, seat: 0x3a332c, insert: 0x4d4339, stitch: 0xc9b99c, decor: 'wood', decorColor: 0x6b4a30 }),
  hatch: cabin({ lower: 0x2b2f36, insert: 0x3c444f, stitch: 0x6fc3d6, decor: 'metal', decorColor: 0x5d7f8c, fabric: 'cloth', ambient: 0x46d6d0, accent: '#5fe0d8' }),
  suv: cabin({ lower: 0x57402f, seat: 0x5a3f2b, insert: 0x6b4c34, stitch: 0xe0cfae, decor: 'wood', decorColor: 0x8a6a48, ambient: 0xffb163 }),
  coupe: cabin({ roof: 0x4c4b4b, lower: 0x1d1d1f, seat: 0x181819, insert: 0x5e1216, stitch: 0xc4262c, decor: 'carbon', decorColor: 0x666b73, ambient: 0xff4a3a, accent: '#ff5a46' }),
  van: cabin({ interior: 0x2c2e31, lower: 0x6e6a62, seat: 0x55524c, insert: 0x67635b, stitch: 0x3b3a37, decor: 'wood', decorColor: 0x9a8466, fabric: 'cloth', ambient: 0xfff0cf }),
  u70: cabin({ lower: 0x3b3d40, seat: 0x26272a, insert: 0x43474d, stitch: 0x8f959c, decor: 'metal', decorColor: 0x777c82, fabric: 'cloth', ambient: 0x7fe08a, accent: '#8be36b' }),
  u01: cabin({ roof: 0x8a8375, interior: 0x1c1b1a, lower: 0x5c3d28, seat: 0x6d452b, insert: 0x7d5234, carpet: 0x2b211a, stitch: 0x3d2718, decor: 'vinyl', decorColor: 0x2a2826, dials: 'classic', fabric: 'vinyl' }),
  u09: cabin({ interior: 0x242628, lower: 0x3c4044, seat: 0x33373b, insert: 0x565c61, stitch: 0x8d9397, decor: 'vinyl', decorColor: 0x3a3d40, dials: 'classic', fabric: 'cloth' }),
  u44: cabin({ interior: 0x26282a, lower: 0x474b45, seat: 0x33362f, insert: 0x5b6050, carpet: 0x1c1d1b, stitch: 0x9fa38f, decor: 'vinyl', decorColor: 0x34372f, dials: 'classic', fabric: 'cloth' }),
  u24: cabin({ interior: 0x201d1b, lower: 0x6b5a45, seat: 0x7c674c, insert: 0x8e7859, carpet: 0x35291f, stitch: 0x4d3f2d, decor: 'wood', decorColor: 0x7a4422, dials: 'classic', fabric: 'cloth' }),
  pickup: cabin({ lower: 0x3a3632, seat: 0x292624, insert: 0x57402c, stitch: 0xd08a45, decor: 'metal', decorColor: 0x6a655e, fabric: 'cloth', ambient: 0xff9a3c, accent: '#ff9f43' }),
  frame: cabin({ roof: 0x3a3634, interior: 0x1e1f21, lower: 0x712f22, seat: 0x7a3223, insert: 0x8b3c2a, stitch: 0xe3cdb0, decor: 'lacquer', decorColor: 0x101113, ambient: 0xffd9a0 }),
  exec: cabin({ roof: 0x9c8f7d, interior: 0x231d1a, lower: 0xa38f75, seat: 0xa9947a, insert: 0xb7a48b, carpet: 0x40372e, stitch: 0x5e4a36, decor: 'wood', decorColor: 0x5a3622, ambient: 0xffc98a, accent: '#f2d6a2' }),
  super: cabin({ roof: 0x47484a, interior: 0x17181a, lower: 0x1a1b1d, seat: 0x151617, insert: 0x26282b, stitch: 0xffc928, decor: 'carbon', decorColor: 0x5a5e66, ambient: 0xffc22e }),
  karvon: cabin({ roof: 0x8d8c88, interior: 0x36383b, lower: 0x55585c, seat: 0x4a4d52, insert: 0x5f646b, carpet: 0x2a2b2e, stitch: 0x83888f, decor: 'vinyl', decorColor: 0x46494d, fabric: 'cloth', ambient: 0x8fd89a, accent: '#9be08a' }),
  gilos: cabin({ interior: 0x2e3136, lower: 0x6b6f75, seat: 0x3d434c, insert: 0x9a4a3c, stitch: 0xd8d2c8, decor: 'metal', decorColor: 0xa9adb2, fabric: 'cloth', ambient: 0xffb070 }),
  non: cabin({ roof: 0x9a978f, interior: 0x34363a, lower: 0x5d5f62, seat: 0x3f4247, insert: 0x5a6470, carpet: 0x26272a, stitch: 0x7d838a, decor: 'vinyl', decorColor: 0x404347, dials: 'classic', fabric: 'vinyl' }),
  osmon: cabin({ lower: 0x4c4841, seat: 0x393631, insert: 0x59544b, stitch: 0x9f978a, decor: 'metal', decorColor: 0x82868b, fabric: 'cloth', ambient: 0x79c8ff, accent: '#7fd0ff' }),
  shamol: cabin({ interior: 0x28282a, lower: 0x857762, seat: 0x7c705d, insert: 0x918470, carpet: 0x37322b, stitch: 0x4f4638, decor: 'wood', decorColor: 0x74492c, fabric: 'cloth', ambient: 0x8fe3a0 }),
  sulton: cabin({ lower: 0x5b3a28, seat: 0x64402b, insert: 0x744c34, stitch: 0xe5d3b4, decor: 'lacquer', decorColor: 0x141517, ambient: 0x74b8ff }),
};

export const cabinOf = (id) => CABINS[id] || base;
