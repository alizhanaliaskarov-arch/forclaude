// What the garage can add to a car: how high they sit, spoilers, stickers and words on the
// glass. All of it is free. The first of each list is how the factory made it. Only data; Spoilers.js and Stickers.js make the things you see.

// drop: metres the body comes down (a lift is a drop below zero)
export const STANCES = [
  { id: 'factory', name: 'Заводская', drop: 0 },
  { id: 'low', name: 'Занижена', drop: 0.04 },
  { id: 'floor', name: 'В пол', drop: 0.07 },
  { id: 'lift', name: 'Лифт', drop: -0.05 },
];
export const SPOILERS = [
  ['none', 'Без спойлера'],
  ['lip', 'Накладка'],
  ['wing', 'Антикрыло'],
  ['bigwing', 'Двойное крыло'],
].map(([id, name]) => ({ id, name }));
export const WRAPS = [
  ['plain', 'Без рисунка'],
  ['stripes', 'Две полосы'],
  ['sport', 'Марка на дверях'],
  ['checker', 'Шашки'],
  ['rally', 'Номер в круге'],
  ['flames', 'Пламя'],
].map(([id, name]) => ({ id, name }));
export const BRAND = '@'; // stands for the make of the car
export const BANNERS = [
  ['clear', 'Без надписи'],
  ['own', 'Название марки'],
  ['lower', 'Ниже некуда'],
  ['mine', 'Своя в доску'],
  ['parker', 'Паркуюсь как умею'],
].map(([id, name]) => ({ id, name, text: id === 'clear' ? '' : id === 'own' ? BRAND : name }));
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
// Measured on the models (tests/styling.test.mjs checks them).
// seat: where a spoiler stands: z, and the height of the bodywork there at x = 0, 0.2, 0.4, 0.5, 0.6
// front: windscreen, height of its top edge at x = 0 and 0.55, of its foot, and its length along z
// side: the clear part of the doors between sill or moulding and handles: from, to; and where a low stripe goes
// rear: rear window, height of its top, of its foot at x = 0 and 0.55, and its length along z
export const FITTING = {
  bmw: { brand: 'BMW', number: '82', side: [0.42, 0.78, 0.36], stances: saloon, seat: { z: -2.18, y: [1.028, 1.024, 1.016, 1.011, 0.999] }, front: [1.236, 1.225, 0.994, 0.47], rear: [1.271, 1.093, 1.09, 0.555] },
  landcruiser: { brand: 'Land Cruiser', number: '200', side: [0.55, 1.0, 0.5], stances: ['factory', 'low', 'lift'], seat: { z: -2.14, y: [1.835, 1.834, 1.83, 1.826, 1.8], rise: 0.022 }, front: [1.72, 1.71, 1.277, 0.69], rear: [1.468, 1.396, 1.35, 0.03] },
  mercedes: { brand: 'Mercedes', number: '12', side: [0.42, 0.78, 0.36], stances: saloon, seat: { z: -2.2, y: [1.042, 1.037, 1.028, 1.021, 1.012] }, front: [1.273, 1.265, 0.998, 0.46], rear: [1.352, 1.08, 1.071, 0.64] },
};
export const stancesOf = (id) => STANCES.filter((s) => FITTING[id].stances.includes(s.id));

/** What to call it on this car. */
export const nameOn = (id, item) => (item.id === 'own' ? FITTING[id].brand : item.id === 'sport' ? `Надпись «${FITTING[id].brand}»` : item.name);
