// The contests: what they are called, where they are held, what has to be done, what the medals take.
// Plain data and the positions that follow from it; no rendering here.
import { WET_TIME } from '../world/atmosphere.js';
import { FIELD_ROAD, FOREST_ROAD } from '../city/highway.js';
import { chainOf, closings, fenceAcross, lineOf, lineThrough, turnsOf } from './track.js';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
const STREET_Z = 161; // Магазинная улица, between two junctions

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
  cones: xs.map((x) => [x, STREET_Z]),
  gates: xs.map((x, i) => ({ x, z: STREET_Z + (i % 2 ? -1 : 1) * first * reach, yaw, w })),
});
const row = (from, step, n) => Array.from({ length: n }, (_, i) => from + i * step);
const ring = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r]);
const SHUT = { id: 'street', start: [-150, STREET_Z], corners: [], finish: [150, STREET_Z] }; // the street that is closed for exercises
const exits = (list) => list.map(([x, z, leg]) => ({ node: { x, z }, leg }));

const snake = slalom(row(-88, 18, 9), EAST, 2.35, 4.3);
const back = slalom(row(60, -14, 6), WEST, 2.3, 4.2);
const [out, home] = [slalom([-84, -99, -114], WEST, 2.35, 4.3), slalom([-114, -99, -84], EAST, 2.35, 4.3, -1)];
const [stop, park, end] = [box(62, STREET_Z, EAST), box(-40, STREET_Z, EAST), box(-38, STREET_Z, EAST)];
const J = { x: -150, z: STREET_Z }; // the junction for turning round

export const PARK = { id: 'park', start: [112, 430], corners: [[0, 430], [0, 300], [150, 300], [150, 430]] };
const EIGHT = { id: 'quarters', start: [-30, 300], corners: [[-150, 300], [-150, 430], [150, 430], [150, 300]] };
const ACROSS = { id: 'across', start: [-300, -110], corners: [[-300, -10], [-150, -10], [-150, 161], [150, 161], [150, 300], [0, 300], [0, 430], [300, 430]], finish: [300, 335] };
const RING = { id: 'ring', start: [40, -180], corners: [[300, -180], [300, 430], [-300, 430], [-300, -180]] };
const NORTHERN = { id: 'northern', start: [-60, -180], corners: [[150, -180], [150, 161], [-150, 161], [-150, -180]] };
const BACK = { id: 'back', start: [92, 300], corners: [[150, 300], [150, 430], [-150, 430], [-150, 300]] };
const EASTERN = { id: 'eastern', start: [205, -10], corners: [[300, -10], [300, 161], [150, 161], [150, -10]] };
const WESTERN = { id: 'western', start: [-245, -180], corners: [[-150, -180], [-150, -10], [-300, -10], [-300, -180]] };
const SUBURB = { id: 'suburb', start: [-300, 372], corners: [[-300, 161], [-150, 161], [-150, 430], [-300, 430]] };
const STRAIGHT = { id: 'straight', start: [-270, -180], corners: [], finish: [132, -180] };
const ZIGZAG = { id: 'zigzag', start: [300, -110], corners: [[300, -10], [150, -10], [150, 161], [300, 161], [300, 300], [0, 300], [0, 430], [-150, 430], [-150, 300], [-300, 300]], finish: [-300, 200] };
const NIGHT = { id: 'night', start: [-300, 60], corners: [[-300, 161], [-150, 161], [-150, 300], [0, 300], [0, 430], [300, 430], [300, 161], [150, 161], [150, -180]], finish: [-60, -180] };
const RUSH = { id: 'rush', start: [-60, -180], corners: [[-150, -180], [-150, 161], [150, 161], [150, 430], [-150, 430], [-150, 300]], finish: [-35, 300] };

/** A stretch of a road that winds, as points of a chain. */
const stretch = (road, from, to) => {
  const n = Math.round(Math.abs(to - from) / 14);
  return Array.from({ length: n + 1 }, (_, i) => road.at(from + ((to - from) * i) / n)).map(({ x, z }) => [x, z]);
};
/** Out of the city through the fields, three corners in the village, and through the wood to the works. */
const COUNTRY = (() => {
  const corners = [[-90, -500], [-30, -500], [-30, -560]];
  const chain = [...stretch(FIELD_ROAD, FIELD_ROAD.length - 42, 0).slice(0, -1), ...corners, ...stretch(FOREST_ROAD, 0, FOREST_ROAD.length - 60).slice(1)];
  // the road goes on in front of the start and behind the finish
  const road = [...stretch(FIELD_ROAD, FIELD_ROAD.length, FIELD_ROAD.length - 42).slice(0, -1), ...chain, ...stretch(FOREST_ROAD, FOREST_ROAD.length - 60, FOREST_ROAD.length).slice(1)];
  return { id: 'country', chain, road, corners, start: chain[0], finish: chain.at(-1) };
})();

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
    id: 'snake', kind: 'trial', title: 'Змейка', where: 'Магазинная улица', prize: 3000, medals: [20, 23, 29],
    tip: 'Девять конусов подряд, объезжайте их с разных сторон. Сбитый конус — две секунды штрафа.',
    start: { x: -118, z: STREET_Z, yaw: EAST }, ...snake, finish: { x: 78, z: STREET_Z, yaw: EAST, w: 9.6 }, shut: SHUT,
  },
  {
    id: 'stop', kind: 'trial', title: 'Стоп-линия', where: 'Магазинная улица', prize: 3000, medals: [14.5, 16.5, 21],
    tip: 'Разгонитесь как следует и остановитесь точно между конусами. Время идёт, пока машина не замрёт.',
    start: { x: -118, z: STREET_Z, yaw: EAST }, gates: [], ...stop, shut: SHUT,
  },
  {
    id: 'reverse', kind: 'trial', title: 'Задний ход', where: 'Магазинная улица', prize: 4000, medals: [24, 31, 42], back: true,
    tip: 'Та же змейка, но задним ходом. В конце остановитесь между конусами.',
    start: { x: 82, z: STREET_Z, yaw: EAST }, gates: back.gates, cones: [...back.cones, ...box(-40, STREET_Z, WEST).cones], target: park.target, shut: SHUT,
  },
  {
    id: 'loop', kind: 'trial', title: 'Восьмёрка', where: 'Перекрёсток Парковой и Магазинной', prize: 4000, medals: [32, 38, 48],
    tip: 'Змейка до перекрёстка, полный круг вокруг конусов, обратно и точная остановка.',
    start: { x: -62, z: STREET_Z, yaw: WEST }, shut: SHUT,
    cones: [...out.cones, ...ring(J.x, J.z, 2.6, 8), ...end.cones],
    gates: [...out.gates, { x: J.x, z: J.z - 6.1, yaw: WEST, w: 6.4 }, { x: J.x - 6.1, z: J.z, yaw: SOUTH, w: 6.4 }, { x: J.x, z: J.z + 6.1, yaw: EAST, w: 6.4 }, ...home.gates], target: end.target,
  },
  {
    id: 'drift', kind: 'drift', title: 'Дрифт', where: 'Круг у парка', prize: 5000, medals: [4500, 3000, 1500], limit: 75, route: PARK,
    tip: 'Очки дают за занос: чем боком и быстрее, тем больше. Заденете что-нибудь — занос не засчитают.',
  },
  {
    id: 'straight', kind: 'race', title: 'Четверть мили', where: 'Северная улица', prize: 4000, route: STRAIGHT, laps: 1, side: true, match: true, gaps: [0.6, 2],
    tip: 'Прямая, 402 метра, один соперник рядом. Газ в пол по сигналу и держите свою половину дороги.',
    gas: 0.92, rivals: [['mercedes', 1]],
  },
  {
    id: 'duel', kind: 'race', title: 'Дуэль', where: 'Квартал у Новой улицы', prize: 6000, route: WESTERN, laps: 2, match: true, gaps: [2, 6],
    tip: 'Два круга один на один. Обгоняйте на прямых, в поворотах места на двоих нет.',
    gas: 1, pull: 0.75, chase: true, rivals: [['bmw', 0.9]], // a little less power: otherwise nobody gets past on the short straights
  },
  {
    id: 'knockout', kind: 'knockout', title: 'На вылет', where: 'Круг у парка', prize: 8000, route: PARK, laps: 5, match: true, lead: true,
    tip: 'Вы стартуете первым. Первый круг спокойный. Потом последний на каждом круге выбывает, и так, пока не останется один.',
    rivals: [['mercedes', 0.95], ['bmw', 0.91], ['landcruiser', 0.88], ['bmw', 0.84]],
  },
  {
    id: 'clock', kind: 'clock', title: 'Успеть до нуля', where: 'Кольцо у супермаркета', prize: 7000, route: NORTHERN, medals: [28, 20, 10], clock: { start: 12, first: 5.5, less: 0.12, least: 1 },
    tip: 'Каждые ворота добавляют секунды, и с каждым разом всё меньше. Касания тормозят сильнее, чем кажется.',
  },
  {
    id: 'park', kind: 'race', title: 'Круг у парка', where: 'Центральная, Садовая, Южная и Короткая улицы', prize: 5000, route: PARK, laps: 2,
    tip: 'Два коротких круга и четыре правых поворота. Соперники едут аккуратно.',
    rivals: [['bmw', 0.7, {}], ['landcruiser', 0.74, {}], ['mercedes', 0.77, {}]],
  },
  {
    id: 'rush', kind: 'rush', title: 'Час пик', where: 'Через весь город', prize: 6000, medals: [135, 165, 210], route: RUSH,
    tip: 'Улицы открыты, на светофоры можно не смотреть. Каждая задетая машина — пять секунд штрафа.',
  },
  {
    id: 'quarters', kind: 'race', title: 'Два квартала', where: 'Парк и торговая улица', prize: 7000, route: EIGHT, laps: 2,
    tip: 'Длинные прямые и четыре левых поворота. Здесь важны разгон и тормоза.',
    rivals: [['landcruiser', 0.77, {}], ['bmw', 0.8, {}], ['mercedes', 0.82, {}]],
  },
  {
    id: 'storm', kind: 'race', title: 'Ливень', where: 'Западная и Парковая улицы', prize: 8000, route: SUBURB, laps: 2, sky: { time: 'sunset', weather: 'rain' },
    tip: 'Мокрый асфальт и сумерки. Тормозите раньше, чем привыкли, соперники тоже осторожничают.',
    rivals: [['bmw', 0.88, { engine: 1, chassis: 1 }], ['mercedes', 0.92, { engine: 1, chassis: 1 }], ['landcruiser', 0.95, { engine: 1, chassis: 1 }]],
  },
  {
    id: 'across', kind: 'race', title: 'Через весь город', where: 'От Западной улицы до Восточной', prize: 9000, route: ACROSS, laps: 1,
    tip: 'Полтора километра без кругов: восемь поворотов в обе стороны.',
    rivals: [['bmw', 0.83, { engine: 2, chassis: 1 }], ['landcruiser', 0.86, { engine: 2, chassis: 1 }], ['mercedes', 0.88, { engine: 1 }]],
  },
  {
    id: 'ring', kind: 'race', title: 'Большое кольцо', where: 'Вокруг города', prize: 12000, route: RING, laps: 1,
    tip: 'Почти два с половиной километра по внешнему кольцу. Соперники на доработанных машинах, стандартной будет тяжело.',
    rivals: [['landcruiser', 0.9, { engine: 3, chassis: 2 }], ['bmw', 0.93, { engine: 3, chassis: 2 }], ['mercedes', 0.95, { engine: 3, chassis: 2, brakes: 2 }]],
  },
  {
    id: 'night', kind: 'race', title: 'Ночной заезд', where: 'От Западной улицы до Северной', prize: 15000, route: NIGHT, laps: 1, sky: { time: 'night', weather: 'clear' },
    tip: 'Два километра ночью, девять поворотов и пять соперников. Вы стартуете последним.',
    rivals: [['bmw', 0.84, { engine: 1, chassis: 1 }], ['landcruiser', 0.88, { engine: 2, chassis: 1 }], ['mercedes', 0.9, { engine: 2, chassis: 2 }], ['bmw', 0.9, { engine: 3, chassis: 2 }], ['mercedes', 0.92, { engine: 3, chassis: 3, brakes: 2 }]],
  },
  {
    id: 'country', kind: 'race', title: 'По загороду', where: 'Из Громова через Сосновку к промзоне', prize: 16000, route: COUNTRY, laps: 1, sky: { time: 'sunset', weather: 'clear' },
    tip: 'Поля, три поворота в деревне и быстрая лесная дорога. Отбойников нет: улетите на траву — потеряете скорость.',
    rivals: [['bmw', 0.88, { engine: 2, chassis: 2 }], ['mercedes', 0.85, { engine: 2, chassis: 1 }], ['bmw', 0.81, { engine: 1, chassis: 1 }], ['landcruiser', 0.78, { engine: 1, chassis: 1 }]], // the quickest in front: there is little room for a queue
  },
  {
    id: 'cup', kind: 'cup', title: 'Кубок города', where: 'Три гонки подряд', prize: 20000,
    tip: 'За места дают 5, 3, 2 и 1 очко. У кого после трёх этапов больше, тот забирает кубок.',
    stages: [
      { title: 'Восточный квартал', where: 'Новая, Восточная, Магазинная и Садовая улицы', route: EASTERN, laps: 2, sky: { time: 'day', weather: 'clear' }, tip: 'Два круга и четыре правых поворота.', rivals: [['landcruiser', 0.8, {}], ['bmw', 0.88, { engine: 1 }], ['mercedes', 0.84, { engine: 1 }]] },
      { title: 'Два квартала наоборот', where: 'Парк и торговая улица', route: BACK, laps: 2, sky: { time: 'sunset', weather: 'clear' }, tip: 'Знакомая трасса, но повороты теперь правые, а солнце садится.', rivals: [['landcruiser', 0.74, {}], ['bmw', 0.77, {}], ['mercedes', 0.82, {}]] },
      { title: 'Зигзаг', where: 'От Восточной улицы до Западной', route: ZIGZAG, laps: 1, sky: { time: 'night', weather: 'clear' }, tip: 'Финал ночью: полтора километра и десять поворотов в обе стороны.', rivals: [['landcruiser', 0.86, { engine: 1, chassis: 1 }], ['bmw', 0.83, { engine: 1, chassis: 1 }], ['mercedes', 0.86, { engine: 1, chassis: 1 }]] },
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

const legFree = (c) => ({ x: c.node.x, z: c.node.z });
const direction = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

/** Gates across the streets of a route, about every 70 m and never on a junction; the last is the finish. */
function gatesOf(route) {
  if (route.chain) return countryGates(route);
  const chain = chainOf(route);
  const gates = [];
  for (let i = 1; i < chain.length; i++) {
    const [a, b] = [chain[i - 1], chain[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const yaw = direction(a, b);
    const n = Math.max(1, Math.round((l - 40) / 90));
    for (let k = 0; k < n; k++) {
      let d = l < 60 ? l / 2 : 24 + ((l - 48) * (k + (n === 1 ? 0.5 : 0))) / Math.max(1, n - 1);
      // not across the middle of a side street: a gate stands between two kerbs
      for (const j of closings(route)) {
        const { x, z } = legFree(j);
        const t = (x - a[0]) * Math.sin(yaw) + (z - a[1]) * Math.cos(yaw);
        if (Math.abs((x - a[0]) * Math.cos(yaw) - (z - a[1]) * Math.sin(yaw)) < 1 && t > 1 && t < l - 1 && Math.abs(d - t) < 17) d = t + 17;
      }
      if (d < 12 && i === 1) continue;
      if (d > l - 6) continue;
      gates.push({ x: a[0] + Math.sin(yaw) * d, z: a[1] + Math.cos(yaw) * d, yaw, w: 11 });
    }
  }
  const [a, b] = chain.slice(-2);
  gates.push({ x: b[0], z: b[1], yaw: direction(a, b), w: 11, finish: true });
  // two gates too close to each other are one
  return gates.filter((g, i) => g.finish || Math.hypot(gates[i + 1].x - g.x, gates[i + 1].z - g.z) > 18);
}

/** The same along a winding road, away from the corners. */
function countryGates({ chain, corners }) {
  const gates = [];
  let since = 0;
  for (let i = 1; i < chain.length; i++) {
    const [a, b] = [chain[i - 1], chain[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    since += l;
    const last = i === chain.length - 1;
    if (last) gates.push({ x: b[0], z: b[1], yaw: direction(a, b), w: 11, finish: true });
    else if (since > 78 && chain.length - i > 4 && corners.every((c) => Math.hypot(c[0] - x, c[1] - z) > 22)) {
      gates.push({ x, z, yaw: direction(a, b), w: 12 });
      since = 0;
    }
  }
  return gates;
}

export const LANES = 2.3; // metres from the middle, for a start side by side
/** Starting places behind the line, two by two or side by side; the player starts last. */
function gridOf(route, count, side) {
  const [a, b] = chainOf(route);
  const yaw = direction(a, b);
  return Array.from({ length: count }, (_, i) => {
    const [back, off] = side ? [3.4, i ? -LANES : LANES] : [3.4 + i * 4.6, i % 2 ? -2 : 2];
    return { x: a[0] - Math.sin(yaw) * back + Math.cos(yaw) * off, z: a[1] - Math.cos(yaw) * back - Math.sin(yaw) * off, yaw };
  });
}

/** Everything about an event that has a place on the map. */
export function layoutOf(event) {
  if (event.route) {
    const { route } = event;
    const open = event.kind === 'rush';
    const grid = gridOf(route, 1 + (event.rivals?.length || 0), event.side);
    if (event.lead) grid.push(grid.shift()); // the player's place is the last in the list
    return {
      line: lineOf(route), grid, start: open ? inRightLane(route, grid.at(-1)) : grid.at(-1), gates: gatesOf(route), laps: event.laps || (event.kind === 'drift' || event.kind === 'clock' ? Infinity : 1),
      cones: [], barriers: open ? [] : closings(route).flatMap(fenceAcross), turns: open ? [] : turnsOf(route),
      arch: { x: route.start[0], z: route.start[1], yaw: grid[0].yaw }, goal: route.finish ? gatesOf(route).at(-1) : null,
    };
  }
  const { start, target, finish } = event;
  const gates = [...event.gates];
  if (finish) gates.push({ ...finish, finish: true });
  const access = exits([[0, STREET_Z, 'n']]).map((c) => ({ ...c, node: { x: 0, z: STREET_Z - 6 } })); // the road to the supermarket
  const travel = event.back ? start.yaw + Math.PI : start.yaw;
  const [s, c] = [Math.sin(travel), Math.cos(travel)];
  const stopAt = target && [target.x, target.z];
  const lead = [start.x + s * 6, start.z + c * 6];
  const before = target && [target.x - Math.sin(event.back ? travel : target.yaw) * 7, target.z - Math.cos(event.back ? travel : target.yaw) * 7];
  const line = () => lineThrough([[start.x, start.z], lead, ...gates.map((g) => [g.x, g.z]), ...(target ? [before, stopAt] : [[finish.x + s * 45, finish.z]])]);
  return { get line() { return line(); }, start, gates, target, laps: 1, cones: event.cones, barriers: [...closings(event.shut), ...access].flatMap(fenceAcross), turns: [], arch: null, goal: finish || null };
}

/** With the streets open nobody starts in front of the oncoming traffic. */
function inRightLane({ start: [x, z] }, at) {
  const [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)];
  const back = (at.x - x) * s + (at.z - z) * c;
  return { ...at, x: x + s * back - c * 2.5, z: z + c * back + s * 2.5 };
}

/** 3 = gold, 0 = nothing. @param r {time} or {points} or {place, gap: seconds behind the winner} */
export function medalOf(event, r) {
  if (event.gaps && r.place > 1) return r.gap <= event.gaps[0] ? 2 : r.gap <= event.gaps[1] ? 1 : 0;
  if (!event.medals) return Math.max(0, 4 - r.place);
  const i = event.medals.findIndex((m) => (counts(event) ? r.points >= m : r.time <= m + 0.005));
  return i < 0 ? 0 : 3 - i;
}

/** The car as it starts: for drifting it gets the tyres for that and more steering lock. */
export const setup = (spec, event) => (event.kind === 'drift' ? { ...spec, tyres: 'drift', free: true, steer: { ...spec.steer, max: Math.max(spec.steer.max, 0.75) } } : spec);

/** On a wet road everybody is slower: the medals of contests against the clock, and the seconds that gates bring, allow for it. */
export const inRain = (event) => (event.clock ? { ...event, clock: Object.fromEntries(Object.entries(event.clock).map(([k, s]) => [k, s * WET_TIME])) } : event.medals && !counts(event) ? { ...event, medals: event.medals.map((s) => Math.round(s * WET_TIME * 2) / 2) } : event);
