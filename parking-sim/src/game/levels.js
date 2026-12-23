// The parking tasks: plain data plus the code that turns it into positions on the plan.
// No rendering here, so the tests drive exactly what the player gets.
import { PLAN, LOT } from '../world/layout.js';
import { PAINTS, chooseParked } from '../world/ParkedCars.js';
import { mulberry32 } from '../world/textures.js';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
export const LENGTH = [4.15, 4.6, 4.7]; // hatch, suv, saloon; the tests compare them with the models

const cell = (id) => PLAN.cells.find((c) => c.id === id);
const at = (id) => cell(id).x;
const [A1, A2, A3] = PLAN.aisles.map((a) => a.z);
const LANE = 29.2; // middle of the wide lane at the entrance
const KERB_S = 164.85; // cars parked along the street stand on these lines
const KERB_N = 157.15;

/** Cones in a line, n of them. */
const line = (x0, z0, x1, z1, n) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / Math.max(1, n - 1), z0 + ((z1 - z0) * i) / Math.max(1, n - 1)]);
const fence = (x0, z0, x1, z1) => {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5));
  const rot = Math.atan2(-(z1 - z0), x1 - x0);
  return Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * (i + 0.5)) / n, z0 + ((z1 - z0) * (i + 0.5)) / n, rot]);
};
/** A box marked with cones, closed on the north side, open to the south. */
const coneBox = (x, z) => ({
  target: { x, z, yaw: NORTH, w: 2.9, l: 5.6 },
  cones: [...line(x - 1.65, z - 2.7, x - 1.65, z + 2.7, 4), ...line(x + 1.65, z - 2.7, x + 1.65, z + 2.7, 4), [x - 0.6, z - 3.1], [x + 0.6, z - 3.1]],
});
/** Slalom from west to east: pass the first cone on its south side, the next on its north side... */
const slalom = (xs, z) => ({
  cones: xs.map((x) => [x, z]),
  gates: xs.map((x, i) => ({ x, z: z + (i % 2 ? -1 : 1) * 2.1, yaw: EAST, w: 3.6 })),
});
/** Parallel parking on the street between two cars, `gap` metres from bumper to bumper. */
const kerbside = (x, gap, north, [behind, ahead], more = []) => {
  const z = north ? KERB_N : KERB_S;
  const yaw = north ? WEST : EAST;
  const dir = north ? -1 : 1;
  const car = (type, d) => ({ type, x: x + dir * d, z, yaw });
  return {
    start: { x: x - dir * 13, z: north ? 159.6 : 162.4, yaw },
    target: { x, z, yaw, w: 2.3, l: gap },
    cars: [
      car(behind, -gap / 2 - LENGTH[behind] / 2),
      car(ahead, gap / 2 + LENGTH[ahead] / 2),
      ...more.map(([type, d]) => car(type, d)),
    ],
  };
};

export const CHAPTERS = [
  {
    title: 'Носом вперёд',
    about: 'Стоянка у супермаркета',
    levels: [
      { title: 'Первый заезд', tip: 'Место прямо перед вами. Заезжайте медленно и остановитесь у чёрного упора.', target: 'G20', mode: 'nose', start: { x: at('G20'), z: 31.4, yaw: NORTH }, clear: ['G18', 'G19', 'G21', 'G22'], par: 15 },
      { title: 'Поворот направо', tip: 'Держитесь левее, тогда машине хватит места войти в поворот.', target: 'E14', mode: 'nose', start: { x: 9, z: A3, yaw: WEST }, clear: ['E12', 'E13', 'E15', 'E16'], par: 25 },
      { title: 'Поворот налево', tip: 'Начинайте поворот, когда место окажется почти сбоку от вас.', target: 'C20', mode: 'nose', start: { x: -8, z: A2, yaw: EAST }, cars: ['C18', 'C22'], clear: ['C19', 'C21'], par: 25 },
      { title: 'Между машинами', tip: 'Соседи с обеих сторон. Не вышло с первого раза — сдайте назад и выровняйтесь.', target: 'F10', mode: 'nose', start: { x: 0, z: A3, yaw: WEST }, cars: ['F9', 'F11', 'E9', 'E11'], par: 30 },
      { title: 'От самого въезда', tip: 'Жёлтая стрелка показывает, где ваше место. В проезды заезжают по стрелкам на асфальте.', target: 'E22', mode: 'nose', start: { x: 2.4, z: 50, yaw: NORTH }, cars: ['E21', 'E23', 'F21', 'F22'], par: 85 },
      { title: 'У дверей магазина', tip: 'Напротив тоже стоят машины, проезд между рядами семь метров.', target: 'A14', mode: 'nose', start: { x: 12, z: A1, yaw: WEST }, cars: ['A13', 'A15', 'B12', 'B13', 'B14', 'B15'], par: 35 },
    ],
  },
  {
    title: 'Задним ходом',
    about: 'Стоянка у супермаркета',
    levels: [
      { title: 'Прямо назад', tip: 'Включите заднюю передачу и смотрите, как машина сближается с упором.', target: 'G12', mode: 'tail', start: { x: at('G12'), z: 28.4, yaw: SOUTH }, clear: ['G10', 'G11', 'G13', 'G14'], par: 15 },
      { title: 'Кормой направо', tip: 'Проезжайте чуть дальше места, выверните руль вправо и сдавайте назад.', target: 'D16', mode: 'tail', start: { x: -10, z: A2, yaw: EAST }, clear: ['D14', 'D15', 'D17', 'D18'], par: 30 },
      { title: 'Кормой налево', tip: 'То же самое в другую сторону: проехать дальше, руль влево, назад.', target: 'C18', mode: 'tail', start: { x: -7, z: A2, yaw: EAST }, cars: ['C16', 'C20'], clear: ['C17', 'C19'], par: 30 },
      { title: 'Кормой между машинами', tip: 'Следите за парктроником: чем ярче полоска, тем ближе препятствие.', target: 'F20', mode: 'tail', start: { x: 18, z: A3, yaw: WEST }, cars: ['F19', 'F21', 'E19', 'E20', 'E21'], par: 35 },
      { title: 'Рядом с тележками', tip: 'Слева навес с тележками. Его стойки такие же твёрдые, как машины.', target: 'E25', mode: 'tail', start: { x: 31, z: A3, yaw: WEST }, cars: ['E26', 'F24', 'F25', 'F26'], par: 40 },
      { title: 'Переставить машину', tip: 'Выезжайте со своего места и встаньте в ряд напротив задом.', target: 'C14', mode: 'tail', start: { x: at('D10'), z: cell('D10').z, yaw: SOUTH }, cars: ['D9', 'D11', 'C13', 'C15'], clear: ['D10'], par: 45 },
    ],
  },
  {
    title: 'Площадка с конусами',
    about: 'Упражнения автошколы на свободной полосе',
    levels: [
      { title: 'Змейка', tip: 'Объезжайте конусы по очереди с разных сторон. Жёлтые ворота показывают, куда ехать.', ...slalom([-22, -13, -4, 5], LANE), target: { x: 19, z: LANE, yaw: EAST, w: 3, l: 6 }, moreCones: [[16, LANE - 1.7], [16, LANE + 1.7], [22.2, LANE - 1.7], [22.2, LANE], [22.2, LANE + 1.7]], mode: 'nose', start: { x: -35, z: LANE, yaw: EAST }, clear: ['G'], par: 55 },
      { title: 'Заезд в бокс', tip: 'Классика экзамена: проехать мимо бокса и заехать в него задом.', ...coneBox(0, 25.6), mode: 'tail', start: { x: -12, z: 31.4, yaw: EAST }, clear: ['G'], par: 35 },
      { title: 'Параллельная парковка', tip: 'Встаньте рядом с передним конусом, руль вправо и назад. Потом выверните влево.', target: { x: 0, z: 24.3, yaw: WEST, w: 2.4, l: 7.4 }, cones: [...line(-3.9, 22.8, 3.9, 22.8, 6), [-4, 24.2], [4, 24.2], [-4, 25.4], [4, 25.4]], mode: 'nose', start: { x: 14, z: 27.8, yaw: WEST }, clear: ['G'], par: 40 },
      { title: 'Разворот в тупике', tip: 'Вперёд до упора влево, назад до упора вправо, и снова вперёд.', target: { x: -9, z: 26.9, yaw: WEST, w: 2.8, l: 6 }, barriers: [...fence(-14, 24.8, 10, 24.8), ...fence(-14, 33.4, 10, 33.4), ...fence(10.2, 25.2, 10.2, 33)], mode: 'nose', start: { x: -8, z: 31.4, yaw: EAST }, clear: ['G'], par: 45 },
      { title: 'Узкие ворота', tip: 'От зеркал до конусов меньше ладони с каждой стороны, поэтому ворота проезжайте прямо.', cones: [[-15, 29.75], [-15, 32.25], [-3, 25.85], [-3, 28.35], [9, 29.75], [9, 32.25]], gates: [{ x: -15, z: 31, yaw: EAST, w: 2.5 }, { x: -3, z: 27.1, yaw: EAST, w: 2.5 }, { x: 9, z: 31, yaw: EAST, w: 2.5 }], target: 'G28', mode: 'nose', start: { x: -30, z: 31, yaw: EAST }, cars: ['G27', 'G29'], clear: ['G'], par: 75 },
      { title: 'Экзамен', tip: 'Змейка и бокс подряд. Заденете конус — начнёте сначала.', gates: slalom([-24, -15, -6], LANE).gates, cones: [...slalom([-24, -15, -6], LANE).cones, ...coneBox(14, 25.6).cones], target: coneBox(14, 25.6).target, mode: 'tail', start: { x: -37, z: LANE, yaw: EAST }, clear: ['G'], par: 65 },
    ],
  },
  {
    title: 'Вдоль бордюра',
    about: 'Улица за стоянкой',
    levels: [
      { title: 'Большой карман', tip: 'Места много: можно заехать и передом, и задом. Встаньте вдоль бордюра.', ...kerbside(-52, 10, false, [0, 2]), mode: 'nose', par: 30 },
      { title: 'Обычный карман', tip: 'Поравняйтесь с передней машиной, сдавайте назад с рулём вправо, потом влево.', ...kerbside(-70, 8.2, false, [2, 1], [[0, 13.2]]), mode: 'nose', par: 35 },
      { title: 'Другая сторона улицы', tip: 'Та же парковка, только едете в обратную сторону.', ...kerbside(-60, 7.6, true, [1, 0], [[2, -12.6]]), mode: 'nose', par: 40 },
      { title: 'Плотно к бордюру', tip: 'Для звезды за точность встаньте ровно и близко к бордюру.', ...kerbside(-92, 7.2, false, [0, 0], [[1, 12]]), mode: 'nose', par: 40 },
      { title: 'Дорожные работы', tip: 'Встречная полоса закрыта, места для манёвра меньше.', ...kerbside(-76, 7.2, false, [1, 2]), barriers: fence(-92, 159.6, -62, 159.6), mode: 'nose', par: 45 },
      { title: 'Ювелирная работа', tip: 'Спереди и сзади остаётся меньше метра. Не торопитесь.', ...kerbside(-84, 6.5, false, [2, 1], [[0, 12.4]]), mode: 'nose', par: 60 },
    ],
  },
  {
    title: 'Час пик',
    about: 'Полная стоянка',
    levels: [
      { title: 'Кривой сосед', tip: 'Соседи встали как попало. Найдите середину между ними.', target: 'D22', mode: 'nose', start: { x: 0, z: A2, yaw: EAST }, cars: [{ at: 'D21', type: 1, dx: 0.16, skew: 4 }, { at: 'D23', type: 0, dx: -0.12, skew: -3 }, 'C21', 'C22', 'C23'], par: 35 },
      { title: 'Ремонт проезда', tip: 'Часть проезда огорожена. Сначала протиснитесь, потом паркуйтесь.', target: 'E8', mode: 'nose', start: { x: 14, z: A3, yaw: WEST }, barriers: [...fence(-3, 9.2, 3, 9.2), ...fence(-14, 7.4, -10, 7.4)], cars: ['E7', 'E9', 'E14', 'E15', 'E16', 'E17', 'E18', 'E19', 'F7', 'F8', 'F9'], par: 50 },
      { title: 'Оставленные тележки', tip: 'Конусы стоят прямо на пути. Заезжать нужно задом.', target: 'B20', mode: 'tail', start: { x: 26, z: A1, yaw: WEST }, cones: [[17.4, -24.6], [17.4, -23.6], [1.6, -28], [1.6, -29]], cars: ['B19', 'B21', 'A18', 'A19', 'A20', 'A21', 'A22'], par: 45 },
      { title: 'Глазами водителя', tip: 'Здесь работает только вид из салона. Осмотритесь: проведите по экрану пальцем или мышью.', target: 'E10', mode: 'nose', view: 'cockpit', start: { x: 4, z: A3, yaw: WEST }, cars: ['E9', 'E11', 'F9', 'F10', 'F11'], par: 45 },
      { title: 'Только по зеркалам', tip: 'Задом, из салона. Помогут зеркала и парктроник.', target: 'F16', mode: 'tail', view: 'cockpit', start: { x: 8, z: A3, yaw: WEST }, cars: ['F15', 'F17', 'E15', 'E16', 'E17'], par: 60 },
      { title: 'Мастер парковки', tip: 'От въезда до первого ряда, задом, между двумя внедорожниками.', target: 'A24', mode: 'tail', start: { x: 2.4, z: 50, yaw: NORTH }, cars: [{ at: 'A23', type: 1, dx: 0.1 }, { at: 'A25', type: 1, dx: -0.1 }, 'B23', 'B24', 'B25'], par: 100 },
    ],
  },
];

export const LEVELS = CHAPTERS.flatMap((c, chapter) => c.levels.map((l) => ({ ...l, chapter, chapterTitle: c.title })));
LEVELS.forEach((l, i) => (l.number = i + 1));

export const START = { x: 2.4, z: 62, yaw: NORTH };

/** An endless supply: a stall somewhere on the site, neighbours on both sides, from the entrance. */
export function randomLevel(seed) {
  const rnd = mulberry32(seed);
  const ok = PLAN.stalls.filter((s) => s.kind === 'normal' && s.col > 1 && s.col < PLAN.count - 2);
  const t = ok[Math.floor(rnd() * ok.length)];
  const beside = [t.col, t.col + 2].map((n) => t.id[0] + n).filter((id) => PLAN.stalls.some((s) => s.id === id));
  return {
    random: seed,
    title: `Место ${t.id}`,
    chapterTitle: 'Случайное место',
    tip: 'Найдите своё место по жёлтой стрелке.',
    target: t.id,
    mode: rnd() < 0.5 ? 'nose' : 'tail',
    start: { x: 2.4, z: 50, yaw: NORTH },
    cars: beside,
    par: 5 * Math.ceil((65 + (36 - t.z) * 0.75 + Math.abs(t.x) / 4) / 5),
  };
}

/** The place to park in, with numbers instead of a stall name. */
export function targetOf(level) {
  if (typeof level.target !== 'string') return level.target;
  const c = cell(level.target);
  return { x: c.x, z: c.z, yaw: c.angle, w: LOT.stallWidth, l: LOT.stallDepth };
}

/** Everything that stands around: cars (the named ones first, then up to `count` in all), cones, barriers. */
export function sceneryOf(level, count) {
  const rnd = mulberry32((level.number || level.random || 0) * 97 + 5);
  const look = () => ({ paint: PAINTS[Math.floor(rnd() * PAINTS.length)], plate: Math.floor(rnd() * 255) });
  const taken = new Set([level.target, ...(level.clear || [])]);
  const cars = (level.cars || []).map((c) => {
    if (c.x !== undefined) return { ...c, ...look() };
    const o = typeof c === 'string' ? { at: c } : c;
    const s = cell(o.at);
    taken.add(o.at);
    const type = o.type ?? Math.floor(rnd() * 3);
    const skew = ((o.skew ?? (rnd() - 0.5) * 2) * Math.PI) / 180;
    return { type, x: s.x + (o.dx ?? (rnd() - 0.5) * 0.12), z: s.z - s.nose * rnd() * 0.15, yaw: s.angle + skew + (rnd() < 0.25 ? Math.PI : 0), ...look() };
  });
  const free = PLAN.stalls.filter((s) => !taken.has(s.id) && !taken.has(s.id[0]));
  cars.push(...chooseParked(free, Math.max(0, count - cars.length), 77 + (level.number || 0)));
  const barriers = level.barriers || [];
  return {
    cars,
    cones: [...(level.cones || []), ...(level.moreCones || [])],
    barriers,
    solids: barriers.map(([x, z, rot]) => ({ type: 'box', x, z, w: BARRIER.length, d: BARRIER.width, h: BARRIER.height, rot, kind: 'barrier' })),
  };
}
export const BARRIER = { length: 1.46, width: 0.42, height: 0.8 };
