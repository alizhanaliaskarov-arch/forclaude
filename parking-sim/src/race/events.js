// The contests: what they are called, where they are held, what has to be done, what the medals take.
// Plain data and the positions that follow from it; no rendering here.
import { WET_TIME } from '../world/atmosphere.js';
import { RAMPS, RING } from '../metro/map.js';
import { COURSE } from '../metro/course.js';
import { edgeOf, fencesOf, junctionsOf, lineOf, lineThrough, pathOf, turnsOf } from './track.js';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
const [FIELD_X, FIELD_Z] = [-420, 1716]; // the western half of the airfield, where the exercises are

/** A box between cones to stop in: open where the car comes from. */
const box = (x, z, yaw, l = 8, w = 3.4) => {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (along, side) => [x + along * s + side * c, z + along * c - side * s];
  const half = w / 2 + 0.25;
  return {
    target: { x, z, yaw, w, l },
    cones: [...[-l / 2, 0, l / 2].flatMap((a) => [at(a, half), at(a, -half)]), at(l / 2 + 0.5, 0.75), at(l / 2 + 0.5, -0.75)],
  };
};
/** Cones in a row along the street; every gate leads past one of them, on alternating sides. */
const slalom = (xs, yaw, reach, w, first = 1) => ({
  cones: xs.map((x) => [x, FIELD_Z]),
  gates: xs.map((x, i) => ({ x, z: FIELD_Z + (i % 2 ? -1 : 1) * first * reach, yaw, w })),
});
const row = (from, step, n) => Array.from({ length: n }, (_, i) => from + i * step);
const ring = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r]);
const shifted = (list) => list.map((x) => x + FIELD_X);

const snake = slalom(shifted(row(-88, 18, 9)), EAST, 2.35, 4.3);
const back = slalom(shifted(row(60, -14, 6)), WEST, 2.3, 4.2);
const [out, home] = [slalom(shifted([-84, -99, -114]), WEST, 2.35, 4.3), slalom(shifted([-114, -99, -84]), EAST, 2.35, 4.3, -1)];
const [stop, park, end] = [box(FIELD_X + 62, FIELD_Z, EAST), box(FIELD_X - 40, FIELD_Z, EAST), box(FIELD_X - 38, FIELD_Z, EAST)];
const J = { x: FIELD_X - 150, z: FIELD_Z }; // for turning round

// The courses: points of the middle of the streets, see pathOf() in track.js. A third number is the radius of a bend
// that the street makes by itself.
const loop = (id, points) => ({ id, points, round: true });
const BEND = 70;
const WIDE = 120; // the corners of the boulevard
/** Round the theatre. */
export const PARK = loop('park', [[-300, -195], [-430, -195], [-430, -390, WIDE], [-215, -390], [-215, -195]]);
const CORE = loop('core', [[-57, -195], [215, -195], [215, 200], [-215, 200], [-215, -195]]);
const BANK = loop('bank', [[300, 200], [430, 200], [430, 400, WIDE], [215, 400], [215, 200]]);
const FLATS = loop('flats', [[-573, 300], [-700, 300, BEND], [-740, 305], [-740, 580], [-480, 580], [-480, 300]]);
const FLATS_BACK = loop('flatsback', [[-650, 580], [-740, 580], [-740, 305], [-700, 300, BEND], [-480, 300], [-480, 580]]);
const SCHOOL = loop('school', [[-820, 580], [-960, 580], [-960, 860, BEND], [-740, 860], [-740, 580]]);
const SHOPS = loop('shops', [[1110, -200], [1110, -60, 60], [1110, 330], [840, 330, 60], [840, -45, 60], [840, -420, 60], [1110, -420, 60]]);
const BOULEVARD = loop('boulevard', [[-90, -390], [430, -390, WIDE], [430, 400, WIDE], [-430, 400, WIDE], [-430, -390, WIDE]]);
const ACROSS = { id: 'across', points: [[-300, -390], [-430, -390, WIDE], [-430, -195], [-215, -195], [-215, 200], [215, 200], [215, 400], [430, 400, WIDE], [430, 96]] };
const ZIGZAG = { id: 'zigzag', points: [[-330, -640], [-215, -640], [-205, -735, 53], [230, -735], [215, -640, BEND], [215, -390], [430, -390, WIDE], [430, -195], [215, -195], [215, 200], [60, 200]] };
const NIGHT = { id: 'night', points: [[-960, 415], [-960, 580], [-740, 580], [-740, 305], [-700, 300, BEND], [-480, 300], [-480, 700], [330, 700]] };
const RUSH = { id: 'rush', points: [[-438, -640], [215, -640], [215, -390], [215, 200], [-215, 200], [-215, 400], [-285, 400]] };
const STRAIGHT = { id: 'straight', points: [[-560, 1701], [-158, 1701]], edge: 9, runoff: 420 };
/** The track on the airfield; whoever leaves it is still on the runway. */
const DRIFT = { id: 'drift', round: true, radius: 0.5, edge: COURSE.half + 0.6, points: Array.from({ length: 180 }, (_, i) => COURSE.at(((i + 4) / 180) * COURSE.length)).map(({ x, z }) => [x, z]), open: true };
/** Through the village and along the fields. */
// The western half of the motorway: one carriageway without bridges, from behind the southern interchange to the northern one.
const [FROM, TILL, MID] = [6530, 1740, 6.5]; // metres along it, and from its middle to the middle of the carriageway
const MOTORWAY = {
  id: 'motorway', edge: 4.8, runoff: 160, radius: 0.5, every: 240, wide: 15, apart: 9, lead: 60,
  points: Array.from({ length: 300 }, (_, i) => RING.path.at((FROM + (i * (RING.path.length - FROM + TILL)) / 299) % RING.path.length, MID)).map((p) => [p.x, p.z]),
  // barriers on the ramps, where they have left the motorway
  closed: RAMPS.flatMap((r) => {
    const [n, sgn] = [r.path.length, r.exit ? 1 : -1];
    let s = r.exit ? 0 : n;
    while (RING.path.near(r.path.at(s).x, r.path.at(s).z).q < RING.edge + r.edge + 1.5) {
      s += sgn * 2;
      if (s < 0 || s > n || RING.path.near(r.path.at(s).x, r.path.at(s).z).q < 0) return []; // of the other carriageway
    }
    return [-2.2, -0.73, 0.73, 2.2].map((q) => r.path.at(s, q)).map((p) => [p.x, p.z, p.yaw]);
  }),
};
const COUNTRY = { id: 'country', edge: 4.1, points: [[-1744, 170], [-1750, 300, 10.5], [-1500, 310, 40], [-1480, 620, 40], [-1802, 640, 10.5], [-1880, 900, 150], [-1700, 1350, 150], [-1400, 1385]] };

/**
 * kind: 'trial' against the clock, 'drift' for points, 'race' against others, 'rush' through the traffic.
 * 'clock' as many gates as possible before the time is up, 'knockout' the last one of every lap is out,
 * 'cup' several races with points.
 * medals: [gold, silver, bronze] in seconds, or points or gates; in a race the first three places count,
 * with `gaps` it is the seconds behind the only rival.
 * lead: the player starts in front. chase: the only rival tries harder while it is behind. gas: how far the rivals press the pedal.
 * match: the rivals get engines and tyres like those of the player's car. sky: its own hour and weather.
 * prize: roubles for gold.
 */
export const EVENTS = [
  {
    id: 'snake', kind: 'trial', title: 'Змейка', where: 'Аэродром', prize: 3000, medals: [20, 23, 29],
    tip: 'Девять конусов подряд, объезжайте их с разных сторон. Сбитый конус — две секунды штрафа.',
    start: { x: FIELD_X - 118, z: FIELD_Z, yaw: EAST }, ...snake, finish: { x: FIELD_X + 78, z: FIELD_Z, yaw: EAST, w: 9.6 },
  },
  {
    id: 'stop', kind: 'trial', title: 'Стоп-линия', where: 'Аэродром', prize: 3000, medals: [14.5, 16.5, 21],
    tip: 'Разгонитесь как следует и остановитесь точно между конусами. Время идёт, пока машина не замрёт.',
    start: { x: FIELD_X - 118, z: FIELD_Z, yaw: EAST }, gates: [], ...stop,
  },
  {
    id: 'reverse', kind: 'trial', title: 'Задний ход', where: 'Аэродром', prize: 4000, medals: [24, 31, 42], back: true,
    tip: 'Та же змейка, но задним ходом. В конце остановитесь между конусами.',
    start: { x: FIELD_X + 82, z: FIELD_Z, yaw: EAST }, gates: back.gates, cones: [...back.cones, ...box(FIELD_X - 40, FIELD_Z, WEST).cones], target: park.target,
  },
  {
    id: 'loop', kind: 'trial', title: 'Восьмёрка', where: 'Аэродром', prize: 4000, medals: [32, 38, 48],
    tip: 'Змейка, полный круг вокруг конусов, обратно и точная остановка.',
    start: { x: FIELD_X - 62, z: FIELD_Z, yaw: WEST },
    cones: [...out.cones, ...ring(J.x, J.z, 2.6, 8), ...end.cones],
    gates: [...out.gates, { x: J.x, z: J.z - 6.1, yaw: WEST, w: 6.4 }, { x: J.x - 6.1, z: J.z, yaw: SOUTH, w: 6.4 }, { x: J.x, z: J.z + 6.1, yaw: EAST, w: 6.4 }, ...home.gates], target: end.target,
  },
  {
    id: 'drift', kind: 'drift', title: 'Дрифт', where: 'Трасса на аэродроме', prize: 5000, medals: [4500, 3000, 1500], limit: 75, route: DRIFT,
    tip: 'Очки дают за занос: чем боком и быстрее, тем больше. Заденете что-нибудь — занос не засчитают.',
  },
  {
    id: 'straight', kind: 'race', title: 'Четверть мили', where: 'Аэродром', prize: 4000, route: STRAIGHT, laps: 1, side: true, match: true, gaps: [0.6, 2],
    tip: 'Прямая, 402 метра, один соперник рядом. Газ в пол по сигналу и держите свою половину полосы.',
    gas: 0.92, rivals: [['mercedes', 1]],
  },
  {
    id: 'duel', kind: 'race', title: 'Дуэль', where: 'Банковская, Музейная и Бульварное кольцо', prize: 6000, route: BANK, laps: 2, match: true, gaps: [2, 6],
    tip: 'Два круга один на один. Обгоняйте на прямых, в поворотах места на двоих нет.',
    gas: 1, pull: 0.75, chase: true, rivals: [['bmw', 0.86]], // a little less power: otherwise nobody gets past on the short straights
  },
  {
    id: 'knockout', kind: 'knockout', title: 'На вылет', where: 'Круг у театра', prize: 8000, route: PARK, laps: 5, match: true, lead: true,
    tip: 'Вы стартуете первым. Первый круг спокойный. Потом последний на каждом круге выбывает, и так, пока не останется один.',
    rivals: [['mercedes', 0.9], ['bmw', 0.87], ['landcruiser', 0.84], ['bmw', 0.8]],
  },
  {
    id: 'clock', kind: 'clock', title: 'Успеть до нуля', where: 'Вокруг Круглой площади', prize: 7000, route: CORE, medals: [34, 24, 12], clock: { start: 12, first: 5.5, less: 0.12, least: 1 },
    tip: 'Каждые ворота добавляют секунды, и с каждым разом всё меньше. Касания тормозят сильнее, чем кажется.',
  },
  {
    id: 'park', kind: 'race', title: 'Круг у театра', where: 'Бульварное кольцо, Башенная и Театральная улицы', prize: 5000, route: PARK, laps: 2,
    tip: 'Два коротких круга и четыре правых поворота. Соперники едут аккуратно.',
    rivals: [['bmw', 0.7, {}], ['landcruiser', 0.74, {}], ['mercedes', 0.77, {}]],
  },
  {
    id: 'rush', kind: 'rush', title: 'Час пик', where: 'От Выставочной улицы до бульвара', prize: 6000, medals: [150, 185, 250], route: RUSH,
    tip: 'Улицы открыты, на светофоры можно не смотреть. Каждая задетая машина — пять секунд штрафа.',
  },
  {
    id: 'quarters', kind: 'race', title: 'Два квартала', where: 'Новостройки: Молодёжная, Солнечная, Парковая', prize: 7000, route: FLATS, laps: 2,
    tip: 'Длинные прямые и четыре левых поворота. Здесь важны разгон и тормоза.',
    rivals: [['landcruiser', 0.77, {}], ['bmw', 0.8, {}], ['mercedes', 0.82, {}]],
  },
  {
    id: 'storm', kind: 'race', title: 'Ливень', where: 'Школьная и Солнечная улицы', prize: 8000, route: SCHOOL, laps: 2, sky: { time: 'sunset', weather: 'rain' },
    tip: 'Мокрый асфальт и сумерки. Тормозите раньше, чем привыкли, соперники тоже осторожничают.',
    rivals: [['bmw', 0.84, { engine: 1 }], ['mercedes', 0.87, { engine: 1 }], ['landcruiser', 0.89, { engine: 1, chassis: 1 }]],
  },
  {
    id: 'across', kind: 'race', title: 'Через центр', where: 'Бульвар, Театральная, Башенная, Музейная', prize: 9000, route: ACROSS, laps: 1,
    tip: 'Два километра без кругов: повороты в обе стороны и пара быстрых дуг на бульваре.',
    rivals: [['bmw', 0.83, { engine: 2, chassis: 1 }], ['landcruiser', 0.86, { engine: 2, chassis: 1 }], ['mercedes', 0.88, { engine: 1 }]],
  },
  {
    id: 'ring', kind: 'race', title: 'Большое кольцо', where: 'Бульварное кольцо', prize: 12000, route: BOULEVARD, laps: 1,
    tip: 'Больше трёх километров вокруг центра, почти без торможений. Соперники на доработанных машинах, стандартной будет тяжело.',
    rivals: [['landcruiser', 0.9, { engine: 3, chassis: 2 }], ['bmw', 0.93, { engine: 3, chassis: 2 }], ['mercedes', 0.95, { engine: 3, chassis: 2, brakes: 2 }]],
  },
  {
    id: 'night', kind: 'race', title: 'Ночной заезд', where: 'Новостройки и Стадионная улица', prize: 15000, route: NIGHT, laps: 1, sky: { time: 'night', weather: 'clear' },
    tip: 'Два километра ночью: дворы новостроек, потом длинная прямая вдоль парка. Пять соперников. Вы стартуете последним.',
    rivals: [['bmw', 0.8, {}], ['landcruiser', 0.82, { engine: 1 }], ['mercedes', 0.84, { engine: 1, chassis: 1 }], ['bmw', 0.86, { engine: 1, chassis: 1 }], ['mercedes', 0.88, { engine: 2, chassis: 1 }]],
  },
  {
    id: 'country', kind: 'race', title: 'По загороду', where: 'Полевое шоссе и посёлок', prize: 16000, route: COUNTRY, laps: 1, sky: { time: 'sunset', weather: 'clear' },
    tip: 'Узкая улица посёлка, потом быстрое шоссе через поля. Отбойников нет: улетите на траву — потеряете скорость.',
    rivals: [['bmw', 0.88, { engine: 2, chassis: 2 }], ['mercedes', 0.85, { engine: 2, chassis: 1 }], ['bmw', 0.81, { engine: 1, chassis: 1 }], ['landcruiser', 0.78, { engine: 1, chassis: 1 }]], // the quickest in front: there is little room for a queue
  },
  {
    id: 'motorway', kind: 'race', title: 'По кольцевой', where: 'Кольцевая автодорога', prize: 18000, route: MOTORWAY, laps: 1, match: true, pull: 0.77, top: 70,
    tip: 'Четыре километра скоростной дороги, съезды закрыты. Две длинные дуги: чуть сбросьте газ до поворота, а не в нём.',
    rivals: [['mercedes', 0.88], ['bmw', 0.85], ['landcruiser', 0.81], ['bmw', 0.77], ['mercedes', 0.73]],
  },
  {
    id: 'cup', kind: 'cup', title: 'Кубок города', where: 'Три гонки подряд', prize: 20000,
    tip: 'За места дают 5, 3, 2 и 1 очко. У кого после трёх этапов больше, тот забирает кубок.',
    stages: [
      { title: 'Торговый район', where: 'Торговая и Ярмарочная улицы', route: SHOPS, laps: 1, sky: { time: 'day', weather: 'clear' }, tip: 'Один большой круг, проспект пересекаете дважды.', rivals: [['landcruiser', 0.8, {}], ['bmw', 0.88, { engine: 1 }], ['mercedes', 0.84, { engine: 1 }]] },
      { title: 'Два квартала наоборот', where: 'Новостройки', route: FLATS_BACK, laps: 2, sky: { time: 'sunset', weather: 'clear' }, tip: 'Знакомая трасса, но повороты теперь правые, а солнце садится.', rivals: [['landcruiser', 0.74, {}], ['bmw', 0.77, {}], ['mercedes', 0.82, {}]] },
      { title: 'Зигзаг', where: 'От автосалонов к центру', route: ZIGZAG, laps: 1, sky: { time: 'night', weather: 'clear' }, tip: 'Финал ночью: два километра от автосалонов к небоскрёбам, повороты в обе стороны.', rivals: [['landcruiser', 0.86, { engine: 1, chassis: 1 }], ['bmw', 0.83, { engine: 1, chassis: 1 }], ['mercedes', 0.86, { engine: 1, chassis: 1 }]] },
    ],
  },
];
export const eventById = (id) => EVENTS.find((e) => e.id === id);
export const RIVAL_NAMES = ['Марат', 'Лена', 'Тимур', 'Аня', 'Глеб'];
/** What is counted instead of seconds: more is better. */
export const counts = (e) => ['drift', 'clock', 'cup'].includes(e.kind);

export const CUP_POINTS = [5, 3, 2, 1];
/** One race of a cup, as an event of its own. */
export const stageOf = (cup, i) => ({ id: cup.id, kind: 'race', prize: cup.prize, ...cup.stages[i], stage: i, cup });
/**
 * Adds the points of a stage. @param table [{id: 'me' or number of the rival, points, last}]
 * @param order ids as they arrived @returns the new table, best first; with equal points the last stage decides
 */
export const score = (table, order) =>
  order.map((id, i) => ({ id, points: (table.find((r) => r.id === id)?.points || 0) + CUP_POINTS[i], won: CUP_POINTS[i], last: i })).sort((a, b) => b.points - a.points || a.last - b.last);

/** Gates across the streets of a route, about every 90 m (or as the route says) and never on a junction; the last is the finish. */
function gatesOf(route, graph) {
  const path = pathOf(route);
  const w = route.wide || 2 * edgeOf(route) + 1;
  const busy = route.open ? [] : junctionsOf(route, graph);
  const gates = [];
  const gate = (s, more) => {
    const { x, z, yaw } = path.at(s);
    gates.push({ x, z, yaw, w, ...more });
  };
  for (let s = route.from + 60; s < route.to - 40;) {
    const j = busy.find((o) => Math.abs(o.s - s) < o.reach + 5);
    if (j) {
      s = j.s + j.reach + 6;
      if (s >= route.to - 40) break;
    }
    gate(s);
    s += route.every || 90;
  }
  gate(route.to, { finish: true });
  return gates;
}

export const LANES = 2.3; // metres from the middle, for a start side by side
/** Starting places behind the line, two by two or side by side; the player starts last. */
function gridOf(route, count, side) {
  const path = pathOf(route);
  const wide = Math.min(2.6, edgeOf(route) - 2.1);
  return Array.from({ length: count }, (_, i) => {
    const [back, q] = side ? [3.4, i ? LANES : -LANES] : [3.4 + i * (route.apart || 4.6), i % 2 ? wide : -wide];
    const { x, z, yaw } = path.at(route.from - back, q);
    return { x, z, yaw };
  });
}

/** Everything about an event that has a place on the map. @param graph of the city: its junctions */
export function layoutOf(event, graph) {
  if (event.route) {
    const { route } = event;
    const path = pathOf(route);
    const free = event.kind === 'rush'; // the streets stay open
    const grid = gridOf(route, 1 + (event.rivals?.length || 0), event.side);
    if (event.lead) grid.push(grid.shift()); // the player's place is the last in the list
    const gates = gatesOf(route, graph);
    const at = path.at(route.from);
    const half = edgeOf(route) + 1.2;
    const lane = path.at(route.from - 3.4, 1.9); // with the streets open nobody starts in front of the oncoming traffic
    return {
      line: lineOf(route), grid, start: free ? { x: lane.x, z: lane.z, yaw: lane.yaw } : grid.at(-1), gates, laps: event.laps || (event.kind === 'drift' || event.kind === 'clock' ? Infinity : 1),
      cones: [], barriers: free || route.open ? [] : fencesOf(route, graph), turns: free || route.open ? [] : turnsOf(route),
      arch: { x: at.x, z: at.z, yaw: at.yaw, half }, goal: route.round ? null : { ...gates.at(-1), half },
    };
  }
  const { start, target, finish } = event;
  const gates = [...event.gates];
  if (finish) gates.push({ ...finish, finish: true });
  const travel = event.back ? start.yaw + Math.PI : start.yaw;
  const [s, c] = [Math.sin(travel), Math.cos(travel)];
  const stopAt = target && [target.x, target.z];
  const lead = [start.x + s * 6, start.z + c * 6];
  const before = target && [target.x - Math.sin(event.back ? travel : target.yaw) * 7, target.z - Math.cos(event.back ? travel : target.yaw) * 7];
  const line = () => lineThrough([[start.x, start.z], lead, ...gates.map((g) => [g.x, g.z]), ...(target ? [before, stopAt] : [[finish.x + s * 45, finish.z]])]);
  return { get line() { return line(); }, start, gates, target, laps: 1, cones: event.cones, barriers: [], turns: [], arch: null, goal: finish ? { ...finish, half: 6.15 } : null };
}

const CLOSE = 3.7; // metres from the driven line to the middle of a parked car

/**
 * The parked cars that may stay: none where the arches over the start and the finish have their legs,
 * and none at the kerb where the fast line leads close past them.
 */
export function besideArches({ arch, goal, line }, cars) {
  const legs = [arch, goal].filter(Boolean).flatMap((a) => [-1, 1].map((k) => [a.x + Math.cos(a.yaw) * k * a.half, a.z - Math.sin(a.yaw) * k * a.half]));
  const way = new Map(); // points of the line, in squares of 10 m
  for (const [x, z] of (line?.bend && line.points) || []) {
    const key = `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
    if (!way.has(key)) way.set(key, []);
    way.get(key).push([x, z]);
  }
  const inTheWay = (c) => {
    const [i, j] = [Math.floor(c.x / 10), Math.floor(c.z / 10)];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) if (way.get(`${a},${b}`)?.some(([x, z]) => Math.hypot(c.x - x, c.z - z) < CLOSE)) return true;
    return false;
  };
  return cars.filter((c) => !legs.some(([x, z]) => Math.hypot(c.x - x, c.z - z) < 3.6) && !inTheWay(c));
}

/** 3 = gold, 0 = nothing. @param r {time} or {points} or {place, gap: seconds behind the winner} */
export function medalOf(event, r) {
  if (event.gaps && r.place > 1) return r.gap <= event.gaps[0] ? 2 : r.gap <= event.gaps[1] ? 1 : 0;
  if (!event.medals) return Math.max(0, 4 - r.place);
  const i = event.medals.findIndex((m) => (counts(event) ? r.points >= m : r.time <= m + 0.005));
  return i < 0 ? 0 : 3 - i;
}

/** The car as it starts: for drifting it gets the tyres for that and more steering lock. */
export const setup = (spec, event) => (event.kind === 'drift' ? { ...spec, steer: { ...spec.steer, max: Math.max(spec.steer.max, 0.75) } } : spec);

/** On a wet road everybody is slower: the medals of contests against the clock, and the seconds that gates bring, allow for it. */
export const inRain = (event) => (event.clock ? { ...event, clock: Object.fromEntries(Object.entries(event.clock).map(([k, s]) => [k, s * WET_TIME])) } : event.medals && !counts(event) ? { ...event, medals: event.medals.map((s) => Math.round(s * WET_TIME * 2) / 2) } : event);
