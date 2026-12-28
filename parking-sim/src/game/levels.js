// The parking tasks: plain data plus the code that turns it into positions on the plan.
// No rendering here, so the tests drive exactly what the player gets.
import { PLAN, LOT } from '../world/layout.js';
import { SERVICE, SPOTS } from '../city/plan.js';
import { PAINTS, chooseParked } from '../world/ParkedCars.js';
import { mulberry32 } from '../world/textures.js';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
export const LENGTH = [4.794, 4.99, 4.879]; // see TYPES in ParkedCars; the tests compare them with the models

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

/**
 * A place in the city. `side` is a block and one of its sides, `n` counts the places there;
 * `clear` ones beside it stay empty, `full` ones always have a car.
 */
const town = (side, n, clear = [], full = []) => {
  const list = SPOTS.flatMap((s, i) => (s.block + s.side === side ? [{ ...s, i }] : []));
  const { x, z, yaw, w, l, i } = list[n];
  return {
    target: { x, z, yaw, w, l },
    town: [n, ...clear, ...full].map((k) => list[k].i), // places the city must not fill by itself
    cars: full.map((k, j) => ({ type: [2, 0, 1][(n + j) % 3], x: list[k].x, z: list[k].z, yaw: list[k].yaw })),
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
      { title: 'Мастер парковки', tip: 'От въезда до первого ряда, задом, между двумя внедорожниками.', target: 'A24', mode: 'tail', start: { x: 2.4, z: 50, yaw: NORTH }, cars: [{ at: 'A23', type: 1, dx: 0.1 }, { at: 'A25', type: 1, dx: -0.1 }, 'B23', 'B24', 'B25'], par: 110 },
    ],
  },
  {
    title: 'По городу',
    about: 'Улицы, дворы и заправка',
    levels: [
      { title: 'Свободный карман', tip: 'Рядом никого нет. Заезжайте с улицы в карман и встаньте вдоль бордюра.', ...town('W4n', 1, [0, 2]), mode: 'nose', start: { x: -268, z: 302.5, yaw: EAST }, par: 40 },
      { title: 'Между двумя', tip: 'Проедьте мимо места, встаньте рядом с передней машиной и сдавайте назад.', ...town('S2n', 3, [], [2, 4]), mode: 'nose', start: { x: -108, z: 302.5, yaw: EAST }, par: 45 },
      { title: 'Стоянка у офисов', tip: 'С улицы направо во двор, дальше вдоль ряда. Место справа, у газона.', ...town('E2w', 27, [], [26, 28, 8, 9, 10]), mode: 'nose', start: { x: 152.5, z: 122, yaw: NORTH }, par: 65 },
      { title: 'Торговый центр', tip: 'Въезд сразу справа. Ищите место в дальнем ряду, встать нужно задом.', ...town('E4n', 36, [], [35, 37, 6, 7, 8, 9]), mode: 'tail', start: { x: 166, z: 302.5, yaw: EAST }, par: 55 },
      { title: 'К колонке', tip: 'Подъезжайте к дальней колонке. Стойки навеса твёрдые, а бензин подождёт.', ...town('W2e', 1), mode: 'any', start: { x: -152.5, z: 26, yaw: SOUTH }, par: 50 },
      { title: 'В автосервис', tip: 'Заезжайте во двор заправки и остановитесь у ворот мастерской за навесом.', target: { x: SERVICE.x, z: SERVICE.z, yaw: SERVICE.yaw, w: SERVICE.w, l: SERVICE.l }, town: [], mode: 'nose', start: { x: -147.5, z: 128, yaw: NORTH }, par: 50 },
    ],
  },
  {
    title: 'Ночь и непогода',
    about: 'Фары, лужи и туман',
    levels: [
      { title: 'Последний покупатель', tip: 'Магазин закрывается, светят только фонари и ваши фары.', target: 'B12', mode: 'nose', sky: { time: 'night', weather: 'clear' }, start: { x: 14, z: A1, yaw: WEST }, cars: ['B11', 'A11', 'A12'], par: 35 },
      { title: 'Мокрый асфальт', tip: 'В дождь машина останавливается дольше. Тормозите раньше, чем привыкли.', target: 'D24', mode: 'tail', sky: { time: 'day', weather: 'rain' }, start: { x: 0, z: A2, yaw: EAST }, cars: ['D23', 'D25', 'C23', 'C24'], par: 35 },
      { title: 'В тумане', tip: 'Ряды видны, только когда подъедете ближе. Смотрите на жёлтую стрелку.', target: 'E12', mode: 'nose', sky: { time: 'day', weather: 'fog' }, start: { x: 2.4, z: 50, yaw: NORTH }, cars: ['E11', 'E13', 'F11', 'F12'], par: 100 },
      { title: 'Ночной двор', tip: 'Все вернулись с работы, свободен один карман.', ...town('E3w', 1, [], [0, 2]), mode: 'nose', sky: { time: 'night', weather: 'cloudy' }, start: { x: 152.5, z: 267, yaw: NORTH }, par: 50 },
      { title: 'Закат в глаза', tip: 'Солнце низко, машины вдоль бордюра стоят плотно.', ...kerbside(-66, 7.2, true, [1, 0], [[2, -12.4]]), mode: 'nose', sky: { time: 'sunset', weather: 'clear' }, par: 45 },
      { title: 'Ливень', tip: 'Ночь, дождь и задний ход. Поглядывайте на парктроник.', target: 'F14', mode: 'tail', sky: { time: 'night', weather: 'rain' }, start: { x: 14, z: A3, yaw: WEST }, cars: ['F13', 'F15', 'E13', 'E14', 'E15'], par: 40 },
    ],
  },
  {
    title: 'Тесные дворы',
    about: 'Бетонные блоки со всех сторон',
    levels: [
      { title: 'Коридор', tip: 'Два поворота между блоками. Держитесь середины и не спешите крутить руль.', target: { x: 20, z: 24, yaw: EAST, w: 3.2, l: 6 }, barriers: [...fence(-24, 34.4, -3, 34.4), ...fence(-24, 28.6, -9, 28.6), ...fence(-9, 28.2, -9, 21.4), ...fence(-9, 21, 24, 21), ...fence(-2.4, 34, -2.4, 27.4), ...fence(-2, 27, 24, 27)], mode: 'nose', start: { x: -20, z: 31.5, yaw: EAST }, clear: ['G'], par: 40 },
      { title: 'Гараж', tip: 'Проедьте мимо ворот и сдайте назад. Внутри по полметра с каждой стороны.', target: { x: 0, z: 23.6, yaw: NORTH, w: 2.9, l: 5.8 }, barriers: [...fence(-1.75, 20.4, -1.75, 26.4), ...fence(1.75, 20.4, 1.75, 26.4), ...fence(-1.5, 20, 1.5, 20), ...fence(-12, 34.8, 12, 34.8)], mode: 'tail', start: { x: -11, z: 31, yaw: EAST }, clear: ['G'], par: 40 },
      { title: 'Двор-колодец', tip: 'Вы стоите носом к стене. Развернитесь внутри двора и выезжайте.', target: { x: 18, z: 29.5, yaw: EAST, w: 3.2, l: 6 }, barriers: [...fence(-14, 24, 2, 24), ...fence(-14, 35, 2, 35), ...fence(-14.4, 24.4, -14.4, 34.6), ...fence(2.4, 24.2, 2.4, 27.4), ...fence(2.4, 31.6, 2.4, 34.8)], mode: 'nose', start: { x: -10, z: 32, yaw: WEST }, clear: ['G'], par: 40 },
      { title: 'Задом в переулок', tip: 'Переулок с поворотом, и ехать по нему нужно задом.', target: { x: -16, z: 24, yaw: WEST, w: 3.2, l: 6 }, barriers: [...fence(-20, 21, 3.4, 21), ...fence(-20, 27, -3.4, 27), ...fence(-3.2, 27.4, -3.2, 34.6), ...fence(3.6, 21.4, 3.6, 34.6)], mode: 'tail', start: { x: 0.2, z: 31.6, yaw: SOUTH }, clear: ['G'], par: 40 },
      { title: 'Лабиринт', tip: 'Ворота ведут от стены к стене. Каждый поворот начинайте заранее.', target: { x: 30, z: 28, yaw: EAST, w: 3.2, l: 6 }, barriers: [...fence(-20, 19.4, 25, 19.4), ...fence(-20, 35.2, 25, 35.2), ...fence(-10, 19.8, -10, 28.2), ...fence(1.5, 34.8, 1.5, 26.6), ...fence(13, 19.8, 13, 28.2)], gates: [{ x: -10, z: 31.7, yaw: EAST, w: 5.6 }, { x: 1.5, z: 23, yaw: EAST, w: 5.6 }, { x: 13, z: 31.7, yaw: EAST, w: 5.6 }], mode: 'nose', start: { x: -20, z: 28, yaw: EAST }, clear: ['G'], par: 75 },
      { title: 'Вдоль стены', tip: 'Сзади и спереди блоки, справа стена. Встаньте к ней вплотную, но не касайтесь.', target: { x: 0, z: 24.2, yaw: WEST, w: 2.5, l: 7.4 }, barriers: [...fence(-7.4, 22.5, 7.4, 22.5), ...fence(-4.2, 23, -4.2, 25.4), ...fence(4.2, 23, 4.2, 25.4), ...fence(-12, 32.4, 16, 32.4)], mode: 'nose', start: { x: 13, z: 28.6, yaw: WEST }, clear: ['G'], par: 40 },
    ],
  },
  {
    title: 'Из-за руля',
    about: 'Только вид из салона',
    levels: [
      { title: 'Привыкаем к салону', tip: 'Капот длиннее, чем кажется. Осмотреться можно пальцем или мышью.', target: 'G16', mode: 'nose', view: 'cockpit', start: { x: 8, z: 29, yaw: WEST }, cars: ['G14', 'G18'], clear: ['G15', 'G17'], par: 35 },
      { title: 'Змейка из салона', tip: 'Конус пропадает за стойкой раньше, чем вы его проедете. Досчитайте до двух и поворачивайте.', ...slalom([-22, -12, -2], LANE), target: { x: 13, z: LANE, yaw: EAST, w: 3, l: 6 }, mode: 'nose', view: 'cockpit', start: { x: -34, z: LANE, yaw: EAST }, clear: ['G'], par: 55 },
      { title: 'Левая сторона', tip: 'Поворот налево из салона видно лучше: смотрите в боковое окно.', target: 'C12', mode: 'nose', view: 'cockpit', start: { x: 12, z: A2, yaw: EAST }, cars: ['C11', 'C13', 'D11', 'D12', 'D13'], par: 60 },
      { title: 'Карман из салона', tip: 'Как только в правом зеркале покажется задняя машина, крутите руль влево.', ...town('S1s', 2, [], [1, 3]), mode: 'nose', view: 'cockpit', start: { x: -58, z: 297.5, yaw: WEST }, par: 55 },
      { title: 'Дворники включены', tip: 'Капли, фонари и мокрое стекло. Ряд плотный, место одно.', target: 'E18', mode: 'nose', view: 'cockpit', sky: { time: 'night', weather: 'rain' }, start: { x: 20, z: A3, yaw: WEST }, cars: ['E17', 'E19', 'F17', 'F18', 'F19'], par: 50 },
      { title: 'Задом в гараж', tip: 'Стены видно только в зеркалах. Выровняйте машину до ворот, внутри уже поздно.', target: { x: 0, z: 23.6, yaw: NORTH, w: 2.9, l: 5.8 }, barriers: [...fence(-1.85, 20.4, -1.85, 26.4), ...fence(1.85, 20.4, 1.85, 26.4), ...fence(-1.5, 20, 1.5, 20)], mode: 'tail', view: 'cockpit', start: { x: 11, z: 31, yaw: WEST }, clear: ['G'], par: 60 },
    ],
  },
  {
    title: 'Выпускной',
    about: 'Всё, чему вы научились',
    levels: [
      { title: 'Две змейки', tip: 'Сначала широко, потом узко. Между змейками есть место перевести дух.', ...slalom([-26, -17, -8, 3, 10.5], LANE), target: { x: 24, z: LANE, yaw: EAST, w: 2.9, l: 6 }, moreCones: [[21, LANE - 1.65], [21, LANE + 1.65], [27.2, LANE - 1.65], [27.2, LANE], [27.2, LANE + 1.65]], mode: 'nose', start: { x: -38, z: LANE, yaw: EAST }, clear: ['G'], par: 75 },
      { title: 'Кривые внедорожники', tip: 'Соседи заняли часть вашего места. Середина не там, где разметка подсказывает.', target: 'C22', mode: 'tail', sky: { time: 'day', weather: 'rain' }, start: { x: 0, z: A2, yaw: EAST }, cars: [{ at: 'C21', type: 1, dx: 0.14, skew: -3 }, { at: 'C23', type: 1, dx: -0.12, skew: 3 }, 'D21', 'D22', 'D23'], par: 40 },
      { title: 'Через весь квартал', tip: 'От супермаркета на улицу и направо, на перекрёстке налево. Карман сразу за поворотом.', ...town('W3e', 2, [], [1, 3]), mode: 'nose', start: { x: -2.4, z: 118, yaw: SOUTH }, gates: [{ x: -60, z: 158.5, yaw: WEST, w: 5 }, { x: -152.5, z: 190, yaw: SOUTH, w: 5 }], par: 170 },
      { title: 'Впритык', tip: 'Ночь, до машин спереди и сзади меньше метра. Двигайтесь по чуть-чуть.', ...kerbside(-80, 6.5, false, [0, 1], [[2, 12.2]]), mode: 'nose', sky: { time: 'night', weather: 'clear' }, par: 60 },
      { title: 'Экзамен в тумане', tip: 'Ворота, змейка и бокс задом. Следующий конус видно не сразу.', gates: [{ x: -30, z: 31, yaw: EAST, w: 2.6 }, ...slalom([-20, -10], LANE).gates], cones: [[-30, 29.7], [-30, 32.3], ...slalom([-20, -10], LANE).cones, ...coneBox(12, 25.6).cones], target: coneBox(12, 25.6).target, mode: 'tail', sky: { time: 'sunset', weather: 'fog' }, start: { x: -40, z: 31, yaw: EAST }, clear: ['G'], par: 65 },
      { title: 'Водитель года', tip: 'С улицы, ночью, в дождь, в первый ряд у магазина. Задом, между внедорожниками.', target: 'A12', mode: 'tail', sky: { time: 'night', weather: 'rain' }, start: { x: 2.4, z: 92, yaw: NORTH }, cars: [{ at: 'A11', type: 1, dx: 0.12 }, { at: 'A13', type: 1, dx: -0.12 }, 'B11', 'B12', 'B13'], par: 140 },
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
  const more = level.longer || 0; // a long car may stick out into the aisle
  return { x: c.x, z: c.z - (c.nose * more) / 2, yaw: c.angle, w: LOT.stallWidth, l: LOT.stallDepth + more };
}

const USUAL = 4.99; // metres; places are made for cars up to this length

/**
 * The same task for a car that is longer than usual: the place grows with it, and what stands
 * in front of and behind the place moves away.
 * @param length of the car
 */
export function forCar(level, length) {
  const longer = Math.round((length - USUAL) * 100) / 100;
  if (longer <= 0) return level;
  const inStall = PLAN.cells.find((c) => Math.hypot(c.x - level.start.x, c.z - level.start.z) < 0.6);
  const start = inStall ? { ...level.start, z: level.start.z - (inStall.nose * longer) / 2 } : level.start;
  const par = Math.ceil(level.par * (1 + 0.25 * longer)); // it also takes longer to turn
  if (typeof level.target === 'string') return { ...level, start, longer, par };
  const t = level.target;
  const room = t.w < 2.5 ? longer * 1.6 : longer; // it also turns in a wider arc, which counts beside the kerb
  const [dx, dz] = [Math.sin(t.yaw), Math.cos(t.yaw)];
  const push = (x, z) => {
    const along = (x - t.x) * dx + (z - t.z) * dz;
    const across = Math.abs((x - t.x) * dz - (z - t.z) * dx);
    if (across > t.w / 2 + 0.2 || Math.abs(along) < t.l / 2 - 0.3) return [x, z];
    const k = (Math.sign(along) * room) / 2;
    return [x + dx * k, z + dz * k];
  };
  const cars = (level.cars || []).map((c) => {
    if (c.x === undefined) return c;
    const [x, z] = push(c.x, c.z);
    return { ...c, x, z };
  });
  const list = (all) => all?.map(([x, z, ...rest]) => [...push(x, z), ...rest]);
  return { ...level, start, longer, par, target: { ...t, l: t.l + room }, cars, cones: list(level.cones), barriers: list(level.barriers) };
}

/**
 * Everything that stands around: cars (the named ones first, then up to `count` in all), cones, barriers.
 * @param city cars parked in the streets; they are there in the tasks that lead to the city
 */
export function sceneryOf(level, count, city = []) {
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
  if (level.town) cars.push(...city.filter((c) => !level.town.includes(c.spot)));
  const barriers = level.barriers || [];
  return {
    cars,
    cones: [...(level.cones || []), ...(level.moreCones || [])],
    barriers,
    solids: barriers.map(([x, z, rot]) => ({ type: 'box', x, z, w: BARRIER.length, d: BARRIER.width, h: BARRIER.height, rot, kind: 'barrier' })),
  };
}
export const BARRIER = { length: 1.46, width: 0.42, height: 0.8 };
