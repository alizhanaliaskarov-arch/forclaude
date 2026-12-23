// What the garage can add to a car: how high they sit, spoilers, stickers and words on the
// glass. Only data; Spoilers.js and Stickers.js make the things you see.

// drop: metres the body comes down (a lift is a drop below zero)
export const STANCES = [
  { id: 'factory', name: 'Заводская', price: 0, drop: 0 },
  { id: 'low', name: 'Занижена', price: 1500, drop: 0.04 },
  { id: 'floor', name: 'В пол', price: 3000, drop: 0.07 },
  { id: 'lift', name: 'Лифт', price: 2000, drop: -0.05 },
];
export const SPOILERS = [
  ['none', 'Без спойлера', 0],
  ['lip', 'Накладка', 1000],
  ['wing', 'Антикрыло', 2500],
  ['bigwing', 'Двойное крыло', 4500],
].map(([id, name, price]) => ({ id, name, price }));
export const WRAPS = [
  ['plain', 'Без рисунка', 0],
  ['stripes', 'Две полосы', 1000],
  ['sport', 'Марка на дверях', 1000],
  ['checker', 'Шашки', 1500],
  ['rally', 'Номер в круге', 1500],
  ['flames', 'Пламя', 3000],
].map(([id, name, price]) => ({ id, name, price }));
export const BRAND = '@'; // stands for the make of the car
export const BANNERS = [
  ['clear', 'Без надписи', 0],
  ['own', 'Название марки', 500],
  ['lower', 'Ниже некуда', 500],
  ['mine', 'Своя в доску', 500],
  ['parker', 'Паркуюсь как умею', 500],
].map(([id, name, price]) => ({ id, name, price, text: price ? (id === 'own' ? BRAND : name) : '' }));
export const WRAP_COLORS = [
  ['white', 'Белый', 0xf0f0ec],
  ['black', 'Чёрный', 0x0c0d0f],
  ['red', 'Красный', 0xc01a1c],
  ['orange', 'Оранжевый', 0xf06a12],
  ['yellow', 'Жёлтый', 0xf2c21a],
  ['blue', 'Синий', 0x1f55b8],
].map(([id, name, color]) => ({ id, name, color }));

export const PLAIN_STYLE = { stance: 'factory', spoiler: 'none', wrap: 'plain', wrapColor: 'white', banner: 'clear' };

const saloon = ['factory', 'low', 'floor'];
const crossover = ['factory', 'low', 'lift'];
// Measured on the models (tests/styling.test.mjs checks them).
// seat: where a spoiler stands: z, and the height of the bodywork there at x = 0, 0.2, 0.4, 0.5, 0.6
// front: windscreen, height of its top edge at x = 0 and 0.55, of its foot, and its length along z
// side: the clear part of the doors between sill or moulding and handles: from, to; and where a low stripe goes
// rear: rear window, height of its top, of its foot at x = 0 and 0.55, and its length along z
export const FITTING = {
  sedan: { brand: 'Korva', number: '17', side: [0.5, 0.86, 0.38], stances: saloon, seat: { z: -2.16, y: [1.087, 1.086, 1.081, 1.073, 1.061] }, front: [1.384, 1.336, 1.136, 0.56], rear: [1.387, 1.172, 1.146, 0.55] },
  coupe: { brand: 'Korva', number: '77', side: [0.46, 0.8, 0.34], stances: saloon, seat: { z: -2.03, y: [1.057, 1.056, 1.051, 1.043, 1.029] }, front: [1.227, 1.174, 1.036, 0.54], rear: [1.218, 1.107, 1.079, 0.47] },
  u70: { brand: 'Угра', number: '70', side: [0.55, 0.8, 0.33], stances: saloon, seat: { z: -2.02, y: [1.052, 1.051, 1.044, 1.033, 1.019] }, front: [1.333, 1.273, 1.109, 0.47], rear: [1.35, 1.156, 1.123, 0.45] },
  u01: { brand: 'Угра', number: '01', side: [0.43, 0.78, 0.31], stances: saloon, seat: { z: -1.86, y: [0.924, 0.924, 0.92, 0.915, 0.907] }, front: [1.292, 1.256, 1.059, 0.26], rear: [1.291, 1.069, 1.045, 0.19] },
  // on the hatches it hangs at the top of the tailgate; rise: how much higher its front edge is
  hatch: { brand: 'Korva', number: '33', side: [0.5, 0.86, 0.36], stances: saloon, seat: { z: -1.54, y: [1.423, 1.42, 1.401, 1.374, 1.334], rise: 0.022 }, front: [1.41, 1.363, 1.165, 0.49], rear: [1.356, 1.178, 1.15, 0.23] },
  suv: { brand: 'Korva', number: '50', side: [0.56, 0.92, 0.45], stances: crossover, seat: { z: -1.83, y: [1.614, 1.61, 1.594, 1.574, 1.541], rise: 0.022 }, front: [1.572, 1.532, 1.319, 0.48], rear: [1.488, 1.322, 1.299, 0.13] },
  van: { brand: 'Korva', number: '24', side: [0.52, 0.9, 0.38], stances: saloon, seat: { z: -2.03, y: [1.733, 1.73, 1.718, 1.701, 1.676], rise: 0.022 }, front: [1.669, 1.634, 1.346, 0.6], rear: [1.605, 1.335, 1.315, 0.14] },
  u09: { brand: 'Угра', number: '09', side: [0.55, 0.79, 0.33], stances: saloon, seat: { z: -1.42, y: [1.298, 1.296, 1.282, 1.264, 1.239], rise: 0.03 }, front: [1.249, 1.211, 1.028, 0.36], rear: [1.263, 1.029, 1.008, 0.3] },
  u44: { brand: 'Угра', number: '44', side: [0.55, 0.82, 0.46], stances: crossover, seat: { z: -1.4, y: [1.537, 1.535, 1.525, 1.511, 1.491], rise: 0.045 }, front: [1.466, 1.435, 1.193, 0.27], rear: [1.445, 1.202, 1.168, 0.14] },
};
export const stancesOf = (id) => STANCES.filter((s) => FITTING[id].stances.includes(s.id));

/** What to call it on this car. */
export const nameOn = (id, item) => (item.id === 'own' ? FITTING[id].brand : item.id === 'sport' ? `Надпись «${FITTING[id].brand}»` : item.name);
