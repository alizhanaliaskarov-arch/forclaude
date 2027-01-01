// The parking tasks: plain data plus the code that turns it into positions on the plan.
// No rendering here, so the tests drive exactly what the player gets.
import { LOT, PLACE, PLAN } from '../world/layout.js';
import { ROADS } from '../metro/map.js';
import { Path } from '../metro/path.js';
import { PAINTS, chooseParked } from '../world/ParkedCars.js';
import { mulberry32 } from '../world/textures.js';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
const FIELD = { x: -420, z: 1716 }; // the free part of the airfield
export const LENGTH = [4.794, 4.99, 4.879]; // see TYPES in ParkedCars; the tests compare them with the models

/** The tasks on the car park are written in its own numbers; this is where its places are in the city. */
const CELLS = PLAN.cells.map((c) => ({ ...c, x: c.x + PLACE.x, z: c.z + PLACE.z }));
const STALLS = PLAN.stalls.map((c) => CELLS.find((o) => o.id === c.id));
const cell = (id) => CELLS.find((c) => c.id === id);
const at = (id) => PLAN.cells.find((c) => c.id === id).x;
const deep = (id) => PLAN.cells.find((c) => c.id === id).z;
const [A1, A2, A3] = PLAN.aisles.map((a) => a.z);
const LANE = 29.2; // middle of the wide lane at the entrance
const PARKED = 1.35; // cars by the kerb stand so far outside the edge of the lanes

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
/** A quarter of a circle between cones to go back through, from a start that looks away from it. @param r radius of its middle @param w half its width */
const bow = (r, w) => {
  const at = (deg, q) => [-Math.cos((deg * Math.PI) / 180) * (r + q) + r, -Math.sin((deg * Math.PI) / 180) * (r + q)];
  const cones = [0, 18, 36, 54, 72, 90].flatMap((deg) => [at(deg, -w), at(deg, w)]);
  const end = r + 6.4; // the box lies behind the bend
  return { start: { x: 0, z: 6, yaw: SOUTH }, cones: [...cones, [end - 2.5, -r - 1.65], [end - 2.5, -r + 1.65], [end, -r - 1.65], [end, -r + 1.65], [end + 3, -r - 1.65], [end + 3, -r + 1.65], [end + 3.4, -r]], target: { x: end, z: -r, yaw: EAST, w: 2.9, l: 5.8 } };
};
/**
 * A lane between cones with a box at its end. @param points of its middle, r: radius of the bends, w: half its width
 * @param back one drives through it backwards
 */
const lane = (points, { r = 8, w = 2.4, every = 4, back = false }) => {
  const path = new Path(points, { radius: r });
  const n = Math.round((path.length - 8) / every);
  const cones = Array.from({ length: n + 1 }, (_, i) => [-w, w].map((q) => path.at((i * (path.length - 8)) / n, q))).flat().map((p) => [p.x, p.z]);
  const [a, b, c] = [path.at(0), path.at(path.length - 3), path.at(path.length + 0.4)];
  for (const d of [5.6, 3, 0.4]) for (const q of [-1.65, 1.65]) cones.push([path.at(path.length - d, q).x, path.at(path.length - d, q).z]);
  cones.push([c.x, c.z]);
  return { start: { x: a.x - Math.sin(a.yaw) * 5, z: a.z - Math.cos(a.yaw) * 5, yaw: a.yaw + (back ? Math.PI : 0) }, cones, target: { x: b.x, z: b.z, yaw: b.yaw, w: 2.9, l: 5.8 }, mode: back ? 'tail' : 'nose' };
};
/**
 * Parallel parking between two cars, `gap` metres from bumper to bumper. Which street, which side and which of its
 * pockets: the nearest one to (x, z). `works` closes the other half of the street.
 */
const kerbside = (road, side, x, z, gap, types, more = [], works = false) => ({ kerb: { road, side, x, z, gap, types, more, works } });
/**
 * A place in the city: the nearest one of its kind to (x, z). `full` of its neighbours have a car, `clear` stay empty.
 * `level`: on this floor of a car park.
 * @param from where the car starts: a street with its side and a point on it, or how far back in the street of a pocket
 */
const town = (kind, x, z, { full = 0, clear = 0, level }, from) => ({ spot: { kind, x, z, full, clear, level }, from });
/** In front of the entrance of a car park; its frame: see city/decks.js. */
const FOOT = { a: -17.2, d: -6 };

/** A box at the end of a slalom from west to east, and gates of cones that get narrower. */
const coneLine = { target: { x: 24, z: 0, yaw: EAST, w: 2.9, l: 5.8 }, cones: [[21, -1.65], [21, 1.65], [24, -1.65], [24, 1.65], [27.3, -1.65], [27.3, 0], [27.3, 1.65]] };
const NECKS = [[-14, 0, 3.4], [-3, 1.6, 3.1], [8, -1, 2.9], [19, 0.6, 2.7]];
const necks = {
  gates: NECKS.map(([x, z, w]) => ({ x, z, yaw: EAST, w })),
  cones: NECKS.flatMap(([x, z, w]) => [[x, z - w / 2], [x, z + w / 2], [x, z - w / 2 - 1.2], [x, z + w / 2 + 1.2]]),
  target: { x: 32, z: 0, yaw: EAST, w: 3, l: 6 },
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
      { title: 'Переставить машину', tip: 'Выезжайте со своего места и встаньте в ряд напротив задом.', target: 'C14', mode: 'tail', start: { x: at('D10'), z: deep('D10'), yaw: SOUTH }, cars: ['D9', 'D11', 'C13', 'C15'], clear: ['D10'], par: 45 },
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
    about: 'Салонная и Выставочная улицы',
    levels: [
      { title: 'Большой карман', tip: 'Места много: можно заехать и передом, и задом. Встаньте вдоль бордюра.', ...kerbside('n2', 1, -72, -726, 10, [0, 2]), mode: 'nose', par: 30 },
      { title: 'Обычный карман', tip: 'Поравняйтесь с передней машиной, сдавайте назад с рулём вправо, потом влево.', ...kerbside('n2', 1, -28, -726, 8.2, [2, 1], [[0, 13.2]]), mode: 'nose', par: 35 },
      { title: 'Другая сторона улицы', tip: 'Та же парковка, только едете в обратную сторону.', ...kerbside('n2', -1, -102, -743, 7.6, [1, 0], [[2, -12.6]]), mode: 'nose', par: 40 },
      { title: 'Плотно к бордюру', tip: 'Для звезды за точность встаньте ровно и близко к бордюру.', ...kerbside('n1', 1, -401, -631, 7.2, [0, 0], [[1, 12]]), mode: 'nose', par: 40 },
      { title: 'Дорожные работы', tip: 'Встречная полоса закрыта, места для манёвра меньше.', ...kerbside('n1', 1, -287, -631, 7.2, [1, 2], [], true), mode: 'nose', par: 45 },
      { title: 'Ювелирная работа', tip: 'Спереди и сзади остаётся меньше метра. Не торопитесь.', ...kerbside('n1', -1, -297, -648, 6.5, [2, 1], [[0, 12.4]]), mode: 'nose', par: 60 },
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
      { title: 'Свободный карман', tip: 'Рядом никого нет. Заезжайте с улицы в карман и встаньте вдоль бордюра.', ...town('bay', -951, 627, { clear: 4 }, 32), mode: 'nose', par: 40 },
      { title: 'Между двумя', tip: 'Проедьте мимо места, встаньте рядом с передней машиной и сдавайте назад.', ...town('bay', -206, 285, { full: 2 }, 32), mode: 'nose', par: 45 },
      { title: 'Стоянка у офисов', tip: 'С улицы направо во двор, дальше вдоль ряда. Место справа, у газона.', ...town('stall', -165, -520, { full: 5 }, ['n2', 1, -215, -470]), mode: 'nose', par: 65 },
      { title: 'Торговый центр', tip: 'Въезд справа, потом второй проезд налево. Место справа, встать нужно задом.', ...town('stall', 800, 250, { full: 6 }, ['e2', 1, 840, 138]), mode: 'tail', par: 95 },
      { title: 'К колонке', tip: 'Подъезжайте к дальней колонке. Стойки навеса твёрдые, а бензин подождёт.', ...town('pump', -720, 350, {}, ['h1', 1, -740, 270]), mode: 'any', par: 55 },
      { title: 'В автосервис', tip: 'Заезжайте во двор заправки и остановитесь у ворот мастерской за навесом.', ...town('service', 975, 760, {}, ['w1', 1, 975, 690]), mode: 'nose', par: 65 },
    ],
  },
  {
    title: 'Ночь и непогода',
    about: 'Фары, лужи и туман',
    levels: [
      { title: 'Последний покупатель', tip: 'Магазин закрывается, светят только фонари и ваши фары.', target: 'B12', mode: 'nose', sky: { time: 'night', weather: 'clear' }, start: { x: 14, z: A1, yaw: WEST }, cars: ['B11', 'A11', 'A12'], par: 35 },
      { title: 'Мокрый асфальт', tip: 'В дождь машина останавливается дольше. Тормозите раньше, чем привыкли.', target: 'D24', mode: 'tail', sky: { time: 'day', weather: 'rain' }, start: { x: 0, z: A2, yaw: EAST }, cars: ['D23', 'D25', 'C23', 'C24'], par: 35 },
      { title: 'В тумане', tip: 'Ряды видны, только когда подъедете ближе. Смотрите на жёлтую стрелку.', target: 'E12', mode: 'nose', sky: { time: 'day', weather: 'fog' }, start: { x: 2.4, z: 50, yaw: NORTH }, cars: ['E11', 'E13', 'F11', 'F12'], par: 100 },
      { title: 'Ночной двор', tip: 'Все вернулись с работы, свободен один карман.', ...town('bay', -690, 588, { full: 2 }, 32), mode: 'nose', sky: { time: 'night', weather: 'cloudy' }, par: 50 },
      { title: 'Закат в глаза', tip: 'Солнце низко, машины вдоль бордюра стоят плотно.', ...kerbside('h1', 1, -748, 697, 7.2, [1, 0], [[2, -12.4]]), mode: 'nose', sky: { time: 'sunset', weather: 'clear' }, par: 45 },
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
      { title: 'Карман из салона', tip: 'Как только в правом зеркале покажется задняя машина, крутите руль влево.', ...town('bay', -206, 330, { full: 2 }, 32), mode: 'nose', view: 'cockpit', par: 55 },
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
      { title: 'Через весь квартал', tip: 'От супермаркета на улицу и направо, на перекрёстке налево. Карман сразу за поворотом.', ...town('bay', -165, -631, { full: 2 }, { x: PLACE.x - 2.4, z: PLACE.z + 78, yaw: SOUTH }), mode: 'nose', gates: [['n2', -1, -176, -735], ['n2', -1, -213, -668]], par: 170 },
      { title: 'Впритык', tip: 'Ночь, до машин спереди и сзади меньше метра. Двигайтесь по чуть-чуть.', ...kerbside('c3', 1, 53, -186, 6.5, [0, 1], [[2, 12.2]]), mode: 'nose', sky: { time: 'night', weather: 'clear' }, par: 60 },
      { title: 'Экзамен в тумане', tip: 'Ворота, змейка и бокс задом. Следующий конус видно не сразу.', gates: [{ x: -30, z: 31, yaw: EAST, w: 2.6 }, ...slalom([-20, -10], LANE).gates], cones: [[-30, 29.7], [-30, 32.3], ...slalom([-20, -10], LANE).cones, ...coneBox(12, 25.6).cones], target: coneBox(12, 25.6).target, mode: 'tail', sky: { time: 'sunset', weather: 'fog' }, start: { x: -40, z: 31, yaw: EAST }, clear: ['G'], par: 65 },
      { title: 'Водитель года', tip: 'С улицы, ночью, в дождь, в первый ряд у магазина. Задом, между внедорожниками.', target: 'A12', mode: 'tail', sky: { time: 'night', weather: 'rain' }, start: { x: 2.4, z: 84, yaw: NORTH }, cars: [{ at: 'A11', type: 1, dx: 0.12 }, { at: 'A13', type: 1, dx: -0.12 }, 'B11', 'B12', 'B13'], par: 140 },
    ],
  },
  {
    title: 'Дела в городе',
    about: 'Мойка, рынок и многоэтажная парковка',
    levels: [
      { title: 'На мойку', tip: 'Заезжайте во двор и ровно встаньте в бокс. Ворота шире машины всего на метр.', ...town('wash', -246, -305, {}, ['c1', 1, -215, -335]), mode: 'nose', par: 50 },
      { title: 'У автосалона', tip: 'Новые машины за стеклом, а ваше место сбоку от входа. Заезд с улицы.', ...town('salon', -384, -666, {}, ['n1', -1, -335, -640]), mode: 'nose', par: 65 },
      { title: 'Воскресенье на рынке', tip: 'Покупатели уже приехали. Свободное место в ряду одно.', ...town('stall', 990, -560, { full: 4 }, ['m1', 1, 975, -500]), mode: 'nose', par: 85 },
      { title: 'Сельский магазин', tip: 'Улица узкая, въезд во двор ещё уже. Не спешите.', ...town('stall', -1470, 455, { full: 3 }, ['v1', -1, -1481, 500]), mode: 'nose', par: 50 },
      { title: 'Под крышей', tip: 'Первый этаж паркинга. Между рядами колонны, они не видны, пока смотришь на место.', ...town('deck', 311, -243, { full: 2, level: 0 }, FOOT), mode: 'nose', par: 70 },
      { title: 'На крышу', tip: 'После въезда направо вдоль ряда, потом налево на рампу, и так до самого верха. Стрелка подскажет.', ...town('deck', -785, 532, { full: 2, level: 3 }, FOOT), mode: 'nose', par: 170 },
    ],
  },
  {
    title: 'Мастер города',
    about: 'Незнакомые места, ночь и дождь',
    levels: [
      { title: 'Задом на мойку', tip: 'Проедьте мимо ворот, выровняйтесь и сдавайте назад. Стены с обеих сторон.', ...town('wash', -511, 465, {}, ['h3', 1, -480, 440]), mode: 'tail', sky: { time: 'sunset', weather: 'clear' }, par: 75 },
      { title: 'Задом по дуге', tip: 'Взлётная полоса свободна. Ведите машину назад между конусами, смотрите в зеркала.', place: FIELD, ...bow(13, 2.3), mode: 'tail', par: 45 },
      { title: 'Гостиница «Космос»', tip: 'Ночь, фонари и чужие машины с обеих сторон. Встаньте задом, утром будет проще уехать.', ...town('stall', -32, 340, { full: 4 }, ['south', 1, -8, 285]), mode: 'tail', sky: { time: 'night', weather: 'clear' }, par: 75 },
      { title: 'Дом культуры', tip: 'Туман над посёлком. Сначала найдите въезд, потом место.', ...town('stall', -1620, 320, { full: 5 }, ['v1', 1, -1668, 306]), mode: 'nose', sky: { time: 'day', weather: 'fog' }, par: 60 },
      { title: 'Складская улица', tip: 'Промзона, дождь, двор вдоль бордюра занят. Между машинами меньше полутора метров запаса.', ...kerbside('w2', -1, 1157, 701, 6.5, [1, 0]), mode: 'nose', sky: { time: 'day', weather: 'rain' }, par: 60 },
      { title: 'Последний этаж', tip: 'Ночной дождь, пять этажей вверх и место задом. После этого вам доверят любую машину.', ...town('deck', -311, 248, { full: 2, level: 4 }, FOOT), mode: 'tail', sky: { time: 'night', weather: 'rain' }, par: 230 },
    ],
  },
  {
    title: 'Плотный центр',
    about: 'Вдоль бордюра между чужими машинами',
    levels: [
      { title: 'Банковская улица', tip: 'Центр, обед, свободен один карман. Поравняйтесь с передней машиной и сдавайте назад.', ...kerbside('c2', 1, 215, 49, 7.2, [0, 2]), mode: 'nose', par: 45 },
      { title: 'Ювелирный переулок', tip: 'Улица узкая, нос занесёт на встречную полосу. Это нормально, главное не задеть соседей.', ...kerbside('c6', 1, 359, -95, 7, [2, 0]), mode: 'nose', par: 45 },
      { title: 'Книжная улица', tip: 'Спереди внедорожник, сзади купе. Ориентируйтесь на заднюю машину.', ...kerbside('c8', -1, 108, -239, 6.9, [0, 1]), mode: 'nose', par: 45 },
      { title: 'Набережная на закате', tip: 'Солнце светит в стекло. Не торопитесь, река никуда не денется.', ...kerbside('n4', 1, 350, -735, 6.8, [1, 2], [[0, 12.4]]), mode: 'nose', sky: { time: 'sunset', weather: 'clear' }, par: 50 },
      { title: 'Ремонт в Часовом', tip: 'Половина улицы закрыта блоками, развернуться негде. Считайте каждый поворот руля.', ...kerbside('c7', 1, -108, 242, 7.2, [0, 0], [], true), mode: 'nose', par: 60 },
      { title: 'Бульвар перед концертом', tip: 'Дождь, вечер и сорок сантиметров до соседей. Три коротких движения лучше одного длинного.', ...kerbside('boulevard', 1, 296, 400, 6.4, [1, 1], [[0, -12.2]]), mode: 'nose', sky: { time: 'sunset', weather: 'rain' }, par: 60 },
    ],
  },
  {
    title: 'Дворы и паркинги',
    about: 'Где поставить машину у дома и у магазина',
    levels: [
      { title: 'Зелёный проезд', tip: 'Карман во дворе, по краям две машины соседей.', ...town('bay', -610, 374, { full: 2 }, 32), mode: 'nose', par: 50 },
      { title: 'Универмаг', tip: 'Въезд с Салонной улицы. Ряд почти полный, вам достался край.', ...town('stall', -194, -520, { full: 5 }, ['n2', -1, -215, -590]), mode: 'nose', par: 75 },
      { title: 'Второй этаж', tip: 'Один подъём по рампе. Потом вдоль ряда и задом на место.', ...town('deck', 1032, 167, { full: 2, level: 1 }, FOOT), mode: 'tail', par: 130 },
      { title: 'Суббота в «Меридиане»', tip: 'Заезжайте с Ярмарочной. Дальний ряд, все вокруг уже с покупками.', ...town('stall', 796, 205, { full: 6 }, ['e2', 1, 840, 138]), mode: 'nose', par: 80 },
      { title: 'Гипермаркет «Восток»', tip: 'Широкий двор, но место между машинами. Вставайте задом: так проще грузить багажник.', ...town('stall', 1083, -276, { full: 5 }, ['e1', -1, 1110, -240]), mode: 'tail', par: 90 },
      { title: 'Паркинг у музея', tip: 'Третий этаж. На рампе держитесь правой стороны, колонны стоят у самых мест.', ...town('deck', -328, 248, { full: 2, level: 2 }, FOOT), mode: 'nose', par: 160 },
    ],
  },
  {
    title: 'Рабочий день',
    about: 'Заправки, мойки и сервисы по всему городу',
    levels: [
      { title: 'Заправка на набережной', tip: 'Ближняя к улице колонка занята грузом, вам к дальней.', ...town('pump', 482, -462, {}, ['n4', 1, 530, -405]), mode: 'any', par: 75 },
      { title: 'Сервис на набережной', tip: 'Мастерская за навесом. Остановитесь ровно у ворот.', ...town('service', 489, -451, {}, ['n4', 1, 530, -405]), mode: 'nose', par: 75 },
      { title: 'Сдать машину в салон', tip: 'Место у входа. Поставьте задом, чтобы покупатели видели передок.', ...town('salon', 336, -666, {}, ['n1', -1, 384, -640]), mode: 'tail', par: 75 },
      { title: 'Мойка у промзоны', tip: 'Дождь всё равно смоет, но работа есть работа. Ровно в бокс.', ...town('wash', 943, 445, {}, ['w1', 1, 975, 415]), mode: 'nose', sky: { time: 'day', weather: 'rain' }, par: 60 },
      { title: 'Колонка у посёлка', tip: 'Загородная заправка. С шоссе сворачивайте плавно, колонки стоят под углом к улице.', ...town('pump', -1810, 744, {}, ['k2', 1, -1812, 690]), mode: 'any', par: 70 },
      { title: 'Последний клиент', tip: 'Ночь, сервис в частном секторе. Фары покажут ворота.', ...town('service', -960, -457, {}, ['p0', 1, -915, -420]), mode: 'nose', sky: { time: 'night', weather: 'clear' }, par: 75 },
    ],
  },
  {
    title: 'Автодром',
    about: 'Конусы и блоки на аэродроме',
    levels: [
      { title: 'Длинная змейка', tip: 'Пять конусов и бокс в конце. Ведите машину плавно, без рывков.', place: FIELD, ...slalom([-30, -20, -10, 0, 10], 0), target: coneLine.target, moreCones: coneLine.cones, mode: 'nose', start: { x: -44, z: 0, yaw: EAST }, par: 75 },
      { title: 'Бутылочное горлышко', tip: 'Ворота всё уже и стоят не на одной линии. Смотрите на следующие, а не на ближние.', place: FIELD, ...necks, mode: 'nose', start: { x: -26, z: 0, yaw: EAST }, par: 50 },
      { title: 'Задом по букве S', tip: 'Два поворота в разные стороны, и всё назад. Крутите руль заранее.', place: FIELD, ...lane([[0, 0], [14, 0], [26, 12], [42, 12]], { r: 13, w: 2.5, back: true }), par: 65 },
      { title: 'Разворот в коридоре', tip: 'Вперёд-назад, пока нос не посмотрит в другую сторону. Стены по бокам твёрдые.', place: FIELD, barriers: [...fence(-14, -4.6, 14, -4.6), ...fence(-14, 4.6, 14, 4.6), ...fence(-14.4, -4.2, -14.4, 4.2)], target: { x: 22, z: 0, yaw: EAST, w: 3.2, l: 6 }, mode: 'nose', start: { x: -4, z: 1.6, yaw: WEST }, par: 50 },
      { title: 'Бокс сбоку', tip: 'Проедьте мимо бокса и сдайте в него назад. Напротив блоки, места ровно на один манёвр.', place: FIELD, cones: coneBox(0, -6).cones, target: coneBox(0, -6).target, barriers: fence(-14, 7.4, 14, 7.4), mode: 'tail', start: { x: -13, z: 2, yaw: EAST }, par: 45 },
      { title: 'Улитка', tip: 'Дорожка закручивается внутрь. Чем ближе к середине, тем медленнее.', place: FIELD, ...lane([[0, 0], [38, 0], [38, 34], [10, 34], [10, 14], [26, 14]], { r: 8.5, w: 2.6, every: 5.5 }), par: 80 },
    ],
  },
  {
    title: 'Сотня',
    about: 'Самые трудные места города',
    levels: [
      { title: 'Музейная из салона', tip: 'Только зеркала и боковые стёкла. Запомните, где задняя машина, до того как начнёте.', ...kerbside('c4', 1, 122, 200, 7.2, [0, 2]), mode: 'nose', view: 'cockpit', par: 70 },
      { title: 'Магазин на Яблоневой', tip: 'Туман, маленький двор и задний ход.', ...town('stall', -755, -345, { full: 3 }, ['p3', 1, -740, -385]), mode: 'tail', sky: { time: 'day', weather: 'fog' }, par: 80 },
      { title: 'После матча', tip: 'Ночь, дождь и полный двор у стадиона. Одно место осталось.', ...town('stall', -95, 714, { full: 7 }, ['s1', 1, -165, 700]), mode: 'tail', sky: { time: 'night', weather: 'rain' }, par: 90 },
      { title: 'Паркинг из салона', tip: 'Из-за руля рампа кажется уже. Держитесь правее, и колонны пройдут мимо.', ...town('deck', -781, 558, { full: 2, level: 2 }, FOOT), mode: 'nose', view: 'cockpit', par: 180 },
      { title: 'Складской карман', tip: 'Ночь в промзоне, до соседей по полметра. Двигайтесь по чуть-чуть.', ...kerbside('w2', -1, 927, 850, 6.4, [1, 1]), mode: 'nose', sky: { time: 'night', weather: 'cloudy' }, par: 75 },
      { title: 'Крыша в тумане', tip: 'Последнее задание: четыре этажа вверх, туман и место задом. Справитесь — город ваш.', ...town('deck', 1062, 194, { full: 2, level: 3 }, FOOT), mode: 'tail', sky: { time: 'sunset', weather: 'fog' }, par: 210 },
    ],
  },
];

/** From the numbers of the car park, or of the place the task names, to those of the city. */
function inCity(l) {
  const { x: X, z: Z } = l.place || PLACE;
  const o = (p) => (p?.x === undefined ? p : { ...p, x: p.x + X, z: p.z + Z });
  const list = (all) => all?.map(([x, z, ...rest]) => [x + X, z + Z, ...rest]);
  return { ...l, start: o(l.start), target: o(l.target), gates: l.gates?.map(o), cars: l.cars?.map(o), cones: list(l.cones), moreCones: list(l.moreCones), barriers: list(l.barriers) };
}

export const LEVELS = CHAPTERS.flatMap((c, chapter) => c.levels.map((l) => ({ ...(l.kerb || l.spot ? l : inCity(l)), chapter, chapterTitle: c.title })));
LEVELS.forEach((l, i) => (l.number = i + 1));

/** A point on a street and the way one drives there. @param side 1: along the street as it is drawn, -1: back */
const onStreet = (id, side, x, z, q) => {
  const road = ROADS.find((r) => r.id === id);
  const { s } = road.path.near(x, z);
  const pose = (ds = 0, right = q ?? road.lanes.at(-1)) => {
    const p = road.path.at(s + side * ds, side * right);
    return { x: p.x, z: p.z, yaw: side > 0 ? p.yaw : p.yaw + Math.PI };
  };
  return { road, s, pose };
};

/**
 * Fills in what only the finished city knows: where exactly its pockets, stalls and pumps are.
 * @param site MetroSite
 */
export function settle(level, site) {
  const gates = level.gates?.map((g) => (Array.isArray(g) ? { ...onStreet(...g).pose(), w: 5 } : g));
  if (level.kerb) {
    const { road: id, side, x, z, gap, types: [behind, ahead], more, works } = level.kerb;
    const { road, s } = onStreet(id, side, x, z);
    const list = road.pockets[side];
    const [a, b] = list.reduce((p, q) => (Math.abs(q[0] + q[1] - 2 * s) < Math.abs(p[0] + p[1] - 2 * s) ? q : p));
    const row = [[behind, -gap / 2 - LENGTH[behind] / 2], [ahead, gap / 2 + LENGTH[ahead] / 2], ...more];
    // the whole row in the middle of the pocket
    const [lo, hi] = [Math.min(...row.map(([t, d]) => d - LENGTH[t] / 2)), Math.max(...row.map(([t, d]) => d + LENGTH[t] / 2))];
    const mid = (a + b) / 2 - (side * (lo + hi)) / 2;
    const beside = road.edge + (road.edge < 5 ? 1.15 : PARKED); // the pavement of a narrow street is nearer
    const pose = (d, q = beside) => {
      const p = road.path.at(mid + side * d, side * q);
      return { x: p.x, z: p.z, yaw: side > 0 ? p.yaw : p.yaw + Math.PI };
    };
    const t = pose(0);
    return {
      ...level,
      gates,
      start: pose(-13, beside - 2.45),
      target: { ...t, w: 2.3, l: gap },
      cars: row.map(([type, d]) => ({ type, ...pose(d) })),
      barriers: works ? fence(...[-16, 14].flatMap((d) => [pose(d, road.edge - 4).x, pose(d, road.edge - 4).z])) : level.barriers,
      town: site.spots.filter((o) => o.kind === 'bay' && Math.hypot(o.x - t.x, o.z - t.z) < 22).map((o) => o.id),
    };
  }
  if (level.spot) {
    const { kind, x, z, full, clear, level: floor } = level.spot;
    const near = (p) => site.spots.filter((o) => o.kind === kind && (floor === undefined || o.level === floor)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const [t] = near({ x, z });
    const beside = near(t).slice(1, 1 + full + clear);
    const { from } = level;
    const back = () => {
      const road = ROADS.reduce((p, r) => (r.path.near(t.x, t.z).d < p.path.near(t.x, t.z).d ? r : p));
      const n = road.path.near(t.x, t.z);
      return onStreet(road.id, Math.sign(n.q), t.x, t.z).pose(-from);
    };
    const foot = () => {
      const [a, d] = [t.deck.at(FOOT.a, FOOT.d), t.deck.n];
      return { x: a[0], z: a[1], yaw: Math.atan2(d[0], d[1]) };
    };
    return {
      ...level,
      gates,
      deck: t.deck,
      way: t.deck && ((pose) => t.deck.way(pose, t)), // from floor to floor
      start: from.a ? foot() : typeof from === 'number' ? back() : Array.isArray(from) ? onStreet(...from).pose() : from,
      target: { x: t.x, z: t.z, yaw: kind === 'stall' ? t.yaw + Math.PI : t.yaw, w: t.w, l: t.l, ...(t.deck && { y: t.y }) }, // in the yards the stalls look at the aisle
      cars: beside.slice(0, full).map((o, j) => ({ type: [2, 0, 1][(level.number + j) % 3], x: o.x, z: o.z, y: o.y || 0, yaw: o.yaw })),
      town: [t, ...beside].map((o) => o.id), // places the city must not fill by itself
    };
  }
  return level;
}

/** An endless supply: a stall somewhere on the site, neighbours on both sides, from the entrance. */
export function randomLevel(seed) {
  const rnd = mulberry32(seed);
  const ok = STALLS.filter((s) => s.kind === 'normal' && s.col > 1 && s.col < PLAN.count - 2);
  const t = ok[Math.floor(rnd() * ok.length)];
  const beside = [t.col, t.col + 2].map((n) => t.id[0] + n).filter((id) => STALLS.some((s) => s.id === id));
  return {
    random: seed,
    title: `Место ${t.id}`,
    chapterTitle: 'Случайное место',
    tip: 'Найдите своё место по жёлтой стрелке.',
    target: t.id,
    mode: rnd() < 0.5 ? 'nose' : 'tail',
    start: { x: PLACE.x + 2.4, z: PLACE.z + 50, yaw: NORTH },
    cars: beside,
    par: 5 * Math.ceil((65 + (36 + PLACE.z - t.z) * 0.75 + Math.abs(t.x - PLACE.x) / 4) / 5),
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
  const inStall = CELLS.find((c) => Math.hypot(c.x - level.start.x, c.z - level.start.z) < 0.6);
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
  const back = level.deck ? room / 2 : 0; // there is a wall at the closed end
  return { ...level, start, longer, par, target: { ...t, l: t.l + room, x: t.x - dx * back, z: t.z - dz * back }, cars, cones: list(level.cones), barriers: list(level.barriers) };
}

/**
 * Everything that stands around: cars (the named ones first, then up to `count` in all), cones, barriers.
 * @param city all cars parked in the city; those of the supermarket make room for the ones of the task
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
  const free = STALLS.filter((s) => !taken.has(s.id) && !taken.has(s.id[0]));
  cars.push(...chooseParked(free, Math.max(0, count - cars.length), 77 + (level.number || 0)));
  cars.push(...city.filter((c) => !c.market && !level.town?.includes(c.spot)));
  const barriers = level.barriers || [];
  return {
    cars,
    cones: [...(level.cones || []), ...(level.moreCones || [])],
    barriers,
    solids: barriers.map(([x, z, rot]) => ({ type: 'box', x, z, w: BARRIER.length, d: BARRIER.width, h: BARRIER.height, rot, kind: 'barrier' })),
  };
}
export const BARRIER = { length: 1.46, width: 0.42, height: 0.8 };
