// The new city, as data: every road, bridge and interchange, the river and the districts. Plain numbers, no rendering.
// Metres, x east, z south, the big roundabout in the middle. What follows from it (junctions, lanes) is in graph.js.
import { Path } from './path.js';

/**
 * lanes: middle of each lane to the right of the middle line (the other way on the left); edge: end of the asphalt;
 * mid: half of the strip between the directions; walk: width of the pavement; speed: m/s allowed; rank: who goes first
 */
export const KINDS = {
  motorway: { lanes: [4.0, 7.7], edge: 11.4, mid: 1.6, walk: 0, speed: 30.5, rank: 5, radius: 340 },
  avenue: { lanes: [3.4, 6.9, 10.4], edge: 12.4, mid: 1.5, walk: 5, speed: 19.4, rank: 4, radius: 200 },
  street: { lanes: [1.9, 5.4], edge: 7.4, mid: 0, walk: 3.6, speed: 16.7, rank: 3, radius: 70 },
  local: { lanes: [1.9], edge: 3.9, mid: 0, walk: 2.4, speed: 11.1, rank: 2, radius: 26 },
  alley: { lanes: [1.55], edge: 3.1, mid: 0, walk: 0, speed: 8.3, rank: 1, radius: 16 },
  country: { lanes: [1.9], edge: 4.5, mid: 0, walk: 0, speed: 22.2, rank: 3, radius: 150 },
  circle: { lanes: [-1.9, 1.9], edge: 4.3, mid: 0, walk: 0, speed: 9.7, rank: 6, radius: 40, oneway: true },
  ramp: { lanes: [0], edge: 3.6, mid: 0, walk: 0, speed: 15, rank: 2, radius: 90, oneway: true },
};
export const OVER = 6.6; // height of a road that crosses another one
const CLIMB = 150; // metres it takes to get up there

export const ROADS = [];
const road = (id, name, kind, pts, more = {}) => {
  const { heights, ...rest } = more;
  const r = { id, name, kind, ...KINDS[kind], ...rest, path: new Path(pts, { radius: KINDS[kind].radius, ...more }) };
  ROADS.push(r);
  return r;
};
/** Lifts a road over the given places. @param spots [{x, z, half: metres that stay level on each side, y, climb: [before, after]}] */
const lift = (r, spots) => {
  const h = spots.map(({ x, z, half = 26, y = OVER, climb = [CLIMB, CLIMB] }) => ({ s: r.path.near(x, z).s, half, y, a: climb[0], b: climb[1] })).sort((a, b) => a.s - b.s);
  r.path.heights = h.flatMap(({ s, half, y, a, b }) => [[s - half - a, 0], [s - half, y], [s + half, y], [s + half + b, 0]]);
  r.high = h.map(({ s, half, a, b }) => [s - half - a, s + half + b, s - half - a * 0.45, s + half + b * 0.45]); // embankment, and where it stands on pillars
  return r;
};

// ---------------------------------------------------------------- the river
export const RIVER = { path: new Path([[760, -2100], [700, -1300], [600, -800], [680, -300], [600, 150], [660, 560], [560, 1000], [640, 1500], [560, 2100]], { radius: 420 }), half: 42 };
/** @param climb metres there are to the junctions on the banks */
const ford = (r, climb) => { // where a road meets the river
  let best = null;
  for (let s = 0; s < r.path.length; s += 4) {
    const p = r.path.at(s);
    const d = RIVER.path.near(p.x, p.z).d;
    if (!best || d < best.d) best = { x: p.x, z: p.z, d, half: climb ? 54 : 62, ...(climb && { climb, y: 4.4 }) };
  }
  return best;
};

// ---------------------------------------------------------------- the big roads
export const RING = road('ring', 'Кольцевая автодорога', 'motorway', [[-1360, -880], [-560, -1060], [640, -1000], [1420, -940], [1420, 760], [980, 1080], [-240, 1040], [-1360, 1000]], { closed: true });
export const HUB = { x: 0, z: 0, r: 52 };
const circle = (id, name, x, z, r, more) => road(id, name, 'circle', Array.from({ length: 8 }, (_, i) => [x + Math.cos((-i * Math.PI) / 4) * r * 1.0824, z + Math.sin((-i * Math.PI) / 4) * r * 1.0824, r]), { closed: true, centre: { x, z, r }, ...more }); // against the clock
circle('hub', 'Круглая площадь', HUB.x, HUB.z, HUB.r);
const west = road('west', 'Проспект Мира', 'avenue', [[-HUB.r, 0], [-620, 0], [-1100, 60], [-1700, 60]]);
const east = road('east', 'Проспект Мира', 'avenue', [[HUB.r, 0], [520, 0], [1000, -60], [1740, -60]]);
const north = road('north', 'Проспект Космонавтов', 'avenue', [[0, -HUB.r], [0, -520], [40, -800], [40, -1420]]);
const south = road('south', 'Проспект Космонавтов', 'avenue', [[0, HUB.r], [0, 520], [-40, 800], [-40, 1400]]);
const crossing = (a, b) => { // of two roads
  let best = null;
  for (let s = 0; s < a.path.length; s += 2) {
    const p = a.path.at(s);
    const n = b.path.near(p.x, p.z);
    if (!best || n.d < best.d) best = { x: p.x, z: p.z, d: n.d, s, t: n.s };
  }
  return best;
};
const C = { west: crossing(west, RING), east: crossing(east, RING), north: crossing(north, RING), south: crossing(south, RING) };
lift(west, [C.west]);
lift(east, [ford(east, [100, 112]), C.east]);
lift(north, [C.north]);
lift(south, [C.south]);
{ // the ring over the river, in the north and in the south
  const spots = [];
  for (let s = 0, was = null; s < RING.path.length; s += 4) {
    const p = RING.path.at(s);
    const { q } = RIVER.path.near(p.x, p.z);
    if (was !== null && Math.sign(q) !== Math.sign(was) && Math.abs(q) < 40) spots.push({ x: p.x, z: p.z, half: 62 });
    was = q;
  }
  lift(RING, spots);
}

// ---------------------------------------------------------------- interchanges
export const RAMPS = [];
/** Unit vectors at a crossing: along the ring the way it runs, and to its right. */
const frame = (c) => {
  const { yaw } = RING.path.at(c.t);
  return { a: [Math.sin(yaw), Math.cos(yaw)], r: [-Math.cos(yaw), Math.sin(yaw)] };
};
/**
 * Four ramps between the ring and a road that crosses above it. They leave the ring on the right, climb nothing and
 * end at a junction where the road is back on the ground.
 */
const diamond = (name, c, over, far = 224) => {
  const { a, r } = frame(c);
  const o = over.path.at(c.s);
  const up = [Math.sin(o.yaw), Math.cos(o.yaw)];
  for (const side of [1, -1]) { // 1: the right-hand lanes of the ring as it is drawn, -1: those of the other way
    const sign = Math.sign(up[0] * r[0] + up[1] * r[1]) * side; // along `over`, to that side of the ring
    const end = over.path.at(c.s + sign * far);
    const p = (along, out) => [c.x + a[0] * along * side + r[0] * out * side, c.z + a[1] * along * side + r[1] * out * side];
    const edge = RING.lanes.at(-1);
    const off = [[...p(-330, edge)], [...p(-250, edge + 6), 200], [...p(-105, edge + 42), 120], [...p(-70, far), 60], [end.x, end.z]];
    const on = [[end.x, end.z], [...p(70, far), 60], [...p(105, edge + 42), 120], [...p(250, edge + 6), 200], [...p(330, edge)]];
    RAMPS.push(road(`${name}-off${side}`, 'Съезд с кольцевой', 'ramp', off, { from: { road: RING, back: side < 0 }, exit: true }));
    RAMPS.push(road(`${name}-on${side}`, 'Въезд на кольцевую', 'ramp', on, { to: { road: RING, back: side < 0 }, entry: true }));
  }
};
diamond('west', C.west, west);
diamond('east', C.east, east);
diamond('north', C.north, north);
diamond('south', C.south, south);

// ---------------------------------------------------------------- the centre: a boulevard round the towers
road('boulevard', 'Бульварное кольцо', 'street', [[-430, -390, 120], [430, -390, 120], [430, 400, 120], [-430, 400, 120]], { closed: true });
road('c1', 'Башенная улица', 'street', [[-215, -390], [-215, 400]]);
road('c2', 'Банковская улица', 'street', [[215, -390], [215, 400]]);
road('c3', 'Театральная улица', 'street', [[-430, -195], [430, -195]]);
road('c4', 'Музейная улица', 'street', [[-430, 200], [430, 200]]);
road('c5', 'Узкая улица', 'local', [[-430, 100], [-215, 100]]);
road('c6', 'Ювелирный переулок', 'local', [[215, -95], [430, -95]]);
road('c7', 'Часовой переулок', 'local', [[-108, 200], [-108, 400]]);
road('c8', 'Книжная улица', 'local', [[108, -390], [108, -195]]);

// ---------------------------------------------------------------- the north: showrooms and offices
road('n1', 'Выставочная улица', 'street', [[-520, -640], [0, -640], [440, -640]]);
road('n2', 'Салонная улица', 'street', [[-215, -390], [-215, -640], [-205, -735], [40, -735]]);
road('n3', 'Моторная улица', 'street', [[215, -390], [215, -640], [230, -735, 8], [40, -735]]);
road('n4', 'Северная набережная', 'street', [[430, -270], [540, -330, 60], [520, -520, 80], [440, -640, 60], [420, -735, 60], [230, -735]]);

// ---------------------------------------------------------------- the north-west: houses with gardens
road('p0', 'Садовое шоссе', 'street', [[-430, -300], [-620, -300], [-820, -420], [-1180, -420]]);
road('p1', 'Вишнёвая улица', 'local', [[-520, -640], [-620, -760], [-1060, -760], [-1180, -640], [-1180, -180], [-1040, -130], [-620, -130], [-620, -300]]);
road('p2', 'Тихая улица', 'local', [[-520, -640], [-520, -300]]);
road('p3', 'Яблоневая улица', 'local', [[-740, -760], [-740, -130]]);
road('p4', 'Ореховая улица', 'local', [[-900, -760], [-900, -130]]);
road('p5', 'Дачная улица', 'local', [[-1050, -760], [-1050, -130]]);
road('p6', 'Родниковый переулок', 'alley', [[-740, -580], [-1180, -580]]);
road('p7', 'Соловьиный переулок', 'alley', [[-740, -280], [-1180, -280]]);
road('p8', 'Западная улица', 'street', [[-740, -130], [-740, 20]]);

// ---------------------------------------------------------------- the south-west: tall blocks of flats
road('h0', 'Молодёжная улица', 'street', [[-430, 300], [-700, 300], [-1180, 360]]);
road('h1', 'Солнечная улица', 'street', [[-740, 20], [-740, 860, 8], [-480, 880]]);
road('h2', 'Школьная улица', 'street', [[-960, 43], [-960, 860], [-740, 860]]);
road('h3', 'Спортивная улица', 'street', [[-480, 300], [-480, 880]]);
road('h4', 'Парковая улица', 'street', [[-480, 580], [-960, 580]]);
road('h5', 'Новосельская улица', 'local', [[-960, 720], [-1180, 720], [-1180, 180], [-960, 180]]);
road('h6', 'Дворовый проезд', 'local', [[-740, 180], [-960, 180]]);
road('h7', 'Лесной проезд', 'local', [[-850, 580], [-850, 860]]);
road('h8', 'Зелёный проезд', 'local', [[-610, 300], [-610, 580]]);

// ---------------------------------------------------------------- the south: the park and the stadium
road('s1', 'Стадионная улица', 'street', [[-480, 700], [-30, 700], [430, 700]]);
road('s2', 'Южная набережная', 'street', [[430, 300], [520, 340, 60], [540, 560, 80], [430, 700, 60], [390, 765, 60], [-40, 762]]);
road('s3', 'Аллея Героев', 'local', [[-215, 400], [-215, 700]]);
road('s4', 'Прудовая улица', 'local', [[215, 400], [215, 700]]);

// ---------------------------------------------------------------- the east bank: shops
road('e1', 'Торговая улица', 'street', [[840, -45], [840, -420], [1110, -420], [1110, -60]], { radius: 60 });
road('e2', 'Ярмарочная улица', 'street', [[840, -45], [840, 330], [1110, 330, 8], [1110, -60]], { radius: 60 });
road('e3', 'Рыночная улица', 'local', [[840, -240], [1110, -240]]);
road('e4', 'Пассажная улица', 'local', [[840, 150], [1110, 150]]);
road('e5', 'Восточная улица', 'local', [[975, -420], [975, -62]]);
road('e6', 'Базарная улица', 'local', [[975, -62], [975, 330]]);

// ---------------------------------------------------------------- the north-east: the car market
const second = road('m0', 'Мостовая улица', 'street', [[440, -640], [600, -640], [760, -640], [1180, -640]]);
lift(second, [ford(second, [76, 150])]);
road('m1', 'Авторынок, главный проезд', 'street', [[975, -420], [975, -640], [975, -830]]);
road('m2', 'Рынок, северный ряд', 'local', [[1180, -640], [1240, -720], [1180, -830], [880, -830], [840, -740], [860, -640]]);

// ---------------------------------------------------------------- the south-east: works and stores
const third = road('w0', 'Портовая улица', 'street', [[430, 700], [600, 660], [780, 620], [1180, 620]]);
lift(third, [ford(third, [90, 92])]);
road('w1', 'Заводская улица', 'street', [[975, 330], [975, 620], [975, 850]]);
road('w2', 'Складская улица', 'street', [[1110, 330], [1190, 470], [1180, 620], [1130, 800], [1010, 850], [860, 850], [790, 780], [830, 612]], { radius: 60 });

// ---------------------------------------------------------------- out of town
circle('gate-w', 'Западный круг', -1740, 60, 38);
circle('gate-n', 'Северный круг', 40, -1460, 38);
circle('gate-s', 'Южный круг', -40, 1440, 38);
circle('gate-e', 'Восточный круг', 1780, -60, 38);
road('k1', 'Горное шоссе', 'country', [[2, -1460], [-500, -1480], [-900, -1330], [-1300, -1420], [-1700, -1200], [-1860, -700], [-1740, -300], [-1740, 22]]);
road('k2', 'Полевое шоссе', 'country', [[-1740, 98], [-1760, 500], [-1880, 900], [-1700, 1350], [-1100, 1420], [-600, 1330], [-78, 1440]]);
const k3 = road('k3', 'Приморское шоссе', 'country', [[-2, 1440], [400, 1400], [900, 1420], [1500, 1300], [1800, 800], [1720, 400], [1780, -22]]);
lift(k3, [ford(k3)]);
const k4 = road('k4', 'Лесное шоссе', 'country', [[1780, -98], [1850, -600], [1600, -1150], [1150, -1380], [700, -1330], [300, -1440], [78, -1460]]);
lift(k4, [ford(k4)]);
road('v1', 'Сельская улица', 'local', [[-1750, 300], [-1500, 310], [-1480, 620], [-1802, 640]], { radius: 40 });
road('d1', 'Аэродромная дорога', 'local', [[-40, 1478], [-40, 1600]]);

/** What stands where. The buildings follow it. */
export const DISTRICTS = [
  { id: 'centre', name: 'Центр', x: 0, z: 0, tone: '#5a78b8' },
  { id: 'salons', name: 'Автосалоны', x: 0, z: -640, tone: '#8b62ae' },
  { id: 'gardens', name: 'Частный сектор', x: -900, z: -430, tone: '#5f9a4c' },
  { id: 'flats', name: 'Новостройки', x: -800, z: 460, tone: '#c07a3a' },
  { id: 'park', name: 'Парк и стадион', x: 60, z: 600, tone: '#3f8f6a' },
  { id: 'shops', name: 'Торговый район', x: 1010, z: -60, tone: '#c4516a' },
  { id: 'market', name: 'Авторынок', x: 1030, z: -700, tone: '#b39a2c' },
  { id: 'works', name: 'Промзона', x: 1010, z: 620, tone: '#7c7468' },
  { id: 'airfield', name: 'Аэродром: дрифт и тесты', x: -40, z: 1680, tone: '#666a70' },
  { id: 'village', name: 'Посёлок', x: -1600, z: 470, tone: '#7da43f' },
];
/** The old runway: a wide field of asphalt to slide and to try a car. */
export const AIRFIELD = { x0: -640, z0: 1600, x1: 560, z1: 1760 };
