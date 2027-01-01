// What the garage can add to a car: spoilers, stickers and words on the
// glass. All of it is free. The first of each list is how the factory made it. Only data; Spoilers.js and Stickers.js make the things you see.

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

export const PLAIN_STYLE = { spoiler: 'none', wrap: 'plain', wrapColor: 'white', banner: 'clear' };

// Measured on the models (tests/styling.test.mjs checks them).
// seat: where a spoiler stands: z, and the height of the bodywork there at x = 0, 0.2, 0.4, 0.5, 0.6
// heights: centimetres by which it can be set lower and higher
// front: windscreen, height of its top edge at x = 0 and 0.55, of its foot, and its length along z
// side: the clear part of the doors between sill or moulding and handles: from, to; and where a low stripe goes
// own: it comes with a spoiler, which gives way to any other
// rear: rear window, height of its top, of its foot at x = 0 and 0.55, and its length along z
export const FITTING = {
  bmw: { brand: 'BMW', number: '82', side: [0.42, 0.78, 0.36], heights: [-7, 3], seat: { z: -2.18, y: [1.028, 1.024, 1.016, 1.011, 0.999] }, front: [1.236, 1.225, 0.994, 0.47], rear: [1.271, 1.093, 1.09, 0.555] },
  landcruiser: { brand: 'Land Cruiser', number: '200', side: [0.55, 1.0, 0.5], heights: [-5, 7], seat: { z: -2.14, y: [1.835, 1.834, 1.83, 1.826, 1.8], rise: 0.022 }, front: [1.72, 1.71, 1.277, 0.69], rear: [1.468, 1.396, 1.35, 0.03] },
  porsche: { brand: 'Porsche', number: '911', side: [0.42, 0.76, 0.34], heights: [-5, 3], seat: { z: -2.02, y: [0.961, 0.959, 0.955, 0.951, 0.948] }, front: [1.244, 1.213, 0.869, 0.75], rear: [1.235, 1.022, 1.041, 0.74] },
  audi: { brand: 'Audi', number: '5', side: [0.4, 0.76, 0.34], heights: [-7, 3], seat: { z: -2.08, y: [1.064, 1.061, 1.047, 1.034, 1.018] }, front: [1.336, 1.313, 0.946, 0.79], rear: [1.303, 1.079, 1.066, 0.69] },
  mercedes: { brand: 'Mercedes', number: '12', side: [0.42, 0.78, 0.36], heights: [-7, 3], seat: { z: -2.2, y: [1.042, 1.037, 1.028, 1.021, 1.012] }, front: [1.273, 1.265, 0.998, 0.46], rear: [1.352, 1.08, 1.071, 0.64] },
  gt86: { brand: 'GT86', number: '86', side: [0.4, 0.66, 0.34], heights: [-6, 3], seat: { z: -1.72, y: [0.967, 0.964, 0.956, 0.949, 0.922] }, front: [1.228, 1.204, 0.852, 0.7], rear: [1.207, 0.989, 0.99, 0.73] },
  cls: { brand: 'AMG', number: '63', side: [0.44, 0.8, 0.36], heights: [-7, 3], seat: { z: -2.18, y: [1.047, 1.04, 1.019, 0.999, 0.974] }, front: [1.341, 1.324, 0.943, 0.75], rear: [1.34, 1.078, 1.064, 0.73] },
  etron: { brand: 'e-tron', number: '1', side: [0.42, 0.78, 0.36], heights: [-6, 3], seat: { z: -2.12, y: [0.99, 0.985, 0.979, 0.971, 0.946] }, front: [1.282, 1.263, 0.946, 0.67], rear: [1.257, 1.066, 1.046, 0.63] },
  ghost: { brand: 'Ghost', number: '12', side: [0.46, 0.84, 0.36], heights: [-5, 4], seat: { z: -2.42, y: [1.12, 1.105, 1.086, 1.077, 1.066] }, front: [1.503, 1.501, 1.089, 0.8], rear: [1.457, 1.199, 1.177, 0.59] },
  phantom: { brand: 'Phantom', number: '1', side: [0.46, 0.84, 0.36], heights: [-5, 4], seat: { z: -2.55, y: [1.1, 1.092, 1.071, 1.057, 1.043] }, front: [1.549, 1.516, 1.148, 0.66], rear: [1.493, 1.193, 1.177, 0.54] },
  innova: { brand: 'Zenix', number: '7', side: [0.46, 0.92, 0.36], heights: [-4, 4], seat: { z: -1.97, y: [1.656, 1.651, 1.644, 1.647, 1.568] }, front: [1.62, 1.611, 1.201, 0.69], rear: [1.443, 1.252, 1.2, 0.14] },
  r8: { brand: 'Audi', number: '10', side: [0.36, 0.58, 0.32], heights: [-3, 3], seat: { z: -1.93, y: [0.901, 0.897, 0.883, 0.875, 0.858] }, front: [1.16, 1.126, 0.828, 0.71], rear: [1.174, 0.943, 0.937, 0.92] },
  mustang: { brand: 'Mustang', number: '69', own: true, side: [0.44, 0.74, 0.4], heights: [-5, 4], seat: { z: -2.1, y: [0.946, 0.946, 0.946, 0.946, 0.946] }, front: [1.227, 1.223, 0.934, 0.36], rear: [1.255, 1.017, 1.018, 0.87] },
  supra: { brand: 'Supra', number: '94', own: true, side: [0.42, 0.7, 0.36], heights: [-7, 3], seat: { z: -1.94, y: [0.975, 0.966, 0.954, 0.954, 0.911] }, front: [1.21, 1.169, 0.883, 0.71], rear: [1.196, 0.985, 0.963, 0.86] },
  gallardo: { brand: 'Gallardo', number: '10', side: [0.36, 0.58, 0.32], heights: [-3, 3], seat: { z: -1.91, y: [0.898, 0.897, 0.89, 0.882, 0.87] }, front: [1.1, 1.079, 0.782, 1.05], rear: [0.905, 0.88, 0.88, 0.64] },
  malibu: { brand: 'Malibu', number: '21', side: [0.42, 0.8, 0.36], heights: [-6, 4], seat: { z: -2.117, y: [1.114, 1.109, 1.094, 1.082, 1.074] }, front: [1.381, 1.366, 0.994, 0.79], rear: [1.37, 1.122, 1.105, 0.73] },
  gentra: { brand: 'Gentra', number: '15', side: [0.38, 0.74, 0.32], heights: [-6, 4], seat: { z: -1.907, y: [1, 0.995, 0.987, 0.982, 0.964] }, front: [1.308, 1.286, 0.944, 0.7], rear: [1.327, 1.027, 1.016, 0.61] },
  cobalt: { brand: 'Cobalt', number: '24', side: [0.38, 0.74, 0.32], heights: [-6, 4], seat: { z: -1.939, y: [1.079, 1.078, 1.075, 1.071, 1.066] }, front: [1.352, 1.33, 0.929, 0.84], rear: [1.366, 1.091, 1.087, 0.57] },
  m8: { brand: 'BMW', number: '8', side: [0.42, 0.7, 0.34], heights: [-5, 4], seat: { z: -2.083, y: [1.037, 1.035, 1.024, 1.01, 0.991] }, front: [1.213, 1.257, 1.012, 0.42], rear: [1.242, 1.066, 1.069, 0.66] },
  hilux: { brand: 'HILUX', number: '4', side: [0.62, 1.0, 0.36], heights: [-5, 7], seat: { z: -2.312, y: [0.799, 0.789, 0.797, 0.792, 0.793] }, front: [1.692, 1.677, 1.288, 0.65], rear: [1.666, 1.533, 1.533, 0.02] },
};
/** What to call it on this car. */
export const nameOn = (id, item) => (item.id === 'none' && FITTING[id].own ? 'Заводской' : item.id === 'own' ? FITTING[id].brand : item.id === 'sport' ? `Надпись «${FITTING[id].brand}»` : item.name);
