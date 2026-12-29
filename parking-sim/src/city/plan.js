// The plan of the city around the car park: junctions, streets, blocks, kerbs with parking bays,
// buildings, trees and lamps. Plain numbers without rendering, shared by the scenery, the traffic,
// the map and the tests. Metres; x = east, z = south. All streets have one lane each way.
import { mulberry32 } from '../world/random.js';
import { inCountry } from './country.js';
import { APRON, DECKS, D as DECK_DEPTH, Deck } from './decks.js';
import { CROSS, HIGHWAY, HILL_ROAD, LAKE_ROAD, LINKS, SLIPS, FIELD_ROAD, FOREST_ROAD, TRACKS, linkAt, nearHighway, onHill, onLake, roadAt } from './highway.js';

export const HALF = 5; // from the middle of a street to the kerb
export const LANE = 2.5; // from the middle of a street to the middle of a lane
export const CORNER = 8; // radius of the kerb at a junction
export const BOX = HALF + CORNER; // half-size of the square that belongs to a junction
export const PAVEMENT = 3.3; // kerb and sidewalk
export const BAY = { depth: 2.5, length: 6.5 }; // parking pocket along the kerb, per car
export const ZEBRA = BOX + 2; // middle of the crossing, from the middle of the junction
export const STOP_LINE = BOX + 4.6;
export const LAWN_Y = 0.1; // ground inside the blocks

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const NORTH = Math.PI;
const SOUTH = 0;
/** Heading of the lane that runs beside each side of a block. */
const BESIDE = { n: EAST, e: SOUTH, s: WEST, w: NORTH };

// ---------------------------------------------------------------- streets
export const STREETS = [
  { name: 'Северная улица', z: -180 },
  { name: 'Новая улица', z: -10 },
  { name: 'Магазинная улица', z: 161 },
  { name: 'Центральная улица', z: 300 },
  { name: 'Южная улица', z: 430 },
  { name: 'Западная улица', x: -300 },
  { name: 'Парковая улица', x: -150 },
  { name: 'Короткая улица', x: 0 },
  { name: 'Садовая улица', x: 150 },
  { name: 'Восточная улица', x: 300 },
];
export const TOWN = { x0: -300, x1: 300, z0: -180, z1: 430 };
/** The second city, by the sea. */
export const TOWN2 = { x0: 1400, x1: 1790, z0: -130, z1: 290 };
/** The business district between the two, with its skyscrapers. */
export const TOWN3 = { x0: 640, x1: 1030, z0: 250, z1: 640 };
/** The works north of the highway. */
export const TOWN4 = { x0: 640, x1: 1030, z0: -515, z1: -245 };
/** The village north of the first city: streets without kerbs, houses with gardens. */
export const TOWN5 = { x0: -270, x1: -30, z0: -620, z1: -500 };
/** gates = where other roads meet the ring road (z or x says where on that side; half = their width); `where` = how one says that something is there */
export const TOWNS = [
  { name: 'Громов', where: 'в городе Громов', ...TOWN, gates: [{ side: 'e', z: HIGHWAY.from[1] }, { side: 'e', z: LAKE_ROAD.from[1] }, { side: 'n', x: FIELD_ROAD.to[0], half: HALF }] },
  { name: 'Белая Бухта', where: 'в городе Белая Бухта', ...TOWN2, gates: [{ side: 'w', z: HIGHWAY.to[1] }, { side: 'w', z: HILL_ROAD.to[1] }] },
  { name: 'Сити', where: 'в районе Сити', ...TOWN3, gates: [{ side: 'w', z: LAKE_ROAD.to[1] }, { side: 'e', z: HILL_ROAD.from[1] }, { side: 'n', x: CROSS.x, half: HALF }] },
  { name: 'Промзона', where: 'в промзоне', ...TOWN4, gates: [{ side: 's', x: CROSS.x, half: HALF }, { side: 'w', z: FOREST_ROAD.to[1], half: HALF }] },
  { name: 'Сосновка', where: 'в деревне Сосновка', rural: true, ...TOWN5, gates: [{ side: 's', x: FIELD_ROAD.from[0], half: HALF }, { side: 'e', z: FOREST_ROAD.from[1], half: HALF }] },
];
const count1 = STREETS.length;
STREETS.push(
  { name: 'Лимонная улица', z: -130 },
  { name: 'Маячная улица', z: 10 },
  { name: 'Рыбацкая улица', z: 150 },
  { name: 'Пляжная улица', z: 290 },
  { name: 'Привокзальная улица', x: 1400 },
  { name: 'Каштановая улица', x: 1530 },
  { name: 'Морская улица', x: 1660 },
  { name: 'Набережная улица', x: 1790 },
);
const count2 = STREETS.length;
STREETS.push(
  { name: 'Университетская улица', z: 250 },
  { name: 'Звёздный проспект', z: 380 },
  { name: 'Банковская улица', z: 510 },
  { name: 'Тополиный бульвар', z: 640 },
  { name: 'Озёрная улица', x: 640 },
  { name: 'Театральная улица', x: 770 },
  { name: 'Высотная улица', x: 900 },
  { name: 'Горная улица', x: 1030 },
);
const count3 = STREETS.length;
STREETS.push(
  { name: 'Складская улица', z: -515 },
  { name: 'Литейная улица', z: -380 },
  { name: 'Подъездная улица', z: -245 },
  { name: 'Топливная улица', x: 640 },
  { name: 'Турбинная улица', x: 770 },
  { name: 'Заводская улица', x: 900 },
  { name: 'Контейнерная улица', x: 1030 },
);
const count4 = STREETS.length;
STREETS.push(
  { name: 'Луговая улица', z: -500 },
  { name: 'Берёзовая улица', z: -620 },
  { name: 'Яблоневая улица', x: -270 },
  { name: 'Колодезная улица', x: -190 },
  { name: 'Мельничная улица', x: -30 },
);
STREETS.forEach((s, i) => (s.town = [count1, count2, count3, count4, Infinity].findIndex((n) => i < n)));
/** The coast east of the second city. */
export const COAST = { walk: 1809.5, sand: 1812, water: 1834, end: 1826 };
/** Which city is it, or which one is nearer: number in TOWNS. */
export const townOf = (x, z = 0) => (x < 470 ? (z < -340 ? 4 : 0) : x < 1215 ? (z < -90 ? 3 : 2) : 1);

const LIGHTS = new Set(['-150,-180', '640,-380', '-150,161', '150,161', '-150,300', '150,300', '0,300', '300,161', '1400,10', '1530,10', '1660,10', '1530,150', '1660,150', '300,300', '640,380', '770,380', '900,380', '1030,380', '770,510', '900,510', '1400,150', '900,250', `${CROSS.x},${CROSS.south}`, `${CROSS.x},${CROSS.north}`, '900,-245', '900,-380']);
export const NODES = [];
export const EDGES = [];
{
  const key = (x, z) => `${x},${z}`;
  const byKey = {};
  const node = (x, z) => (byKey[key(x, z)] ??= NODES[NODES.push({ id: NODES.length, x, z, legs: {}, lights: LIGHTS.has(key(x, z)) }) - 1]);
  const link = (a, b, more = {}) => {
    const alongX = a.z === b.z;
    const id = EDGES.length;
    EDGES.push({ id, a: a.id, b: b.id, alongX, length: Math.hypot(b.x - a.x, b.z - a.z), ...more });
    const [la, lb] = (more.highway ? !more.road.turned : alongX) ? ['e', 'w'] : ['s', 'n']; // the highways all leave to the east
    a.legs[la] = id;
    b.legs[lb] = id;
  };
  const row = (z, xs) => xs.slice(1).forEach((x, i) => link(node(xs[i], z), node(x, z)));
  const col = (x, zs) => zs.slice(1).forEach((z, i) => link(node(x, zs[i]), node(x, z)));
  row(-180, [-300, -150, 150, 300]);
  row(-10, [-300, -150]);
  row(-10, [150, 300]);
  row(161, [-300, -150, 150, 300]);
  row(300, [-300, -150, 0, 150, 300]);
  row(430, [-300, -150, 0, 150, 300]);
  for (const x of [-300, -150, 150, 300]) col(x, [-180, -10, 161, 300, 430]);
  col(0, [300, 430]);
  // the second city, and the highway between the two
  for (const z of [-130, 10, 150, 290]) row(z, [1400, 1530, 1660, 1790]);
  for (const x of [1400, 1530, 1660, 1790]) col(x, [-130, 10, 150, 290]);
  const highway = (road) => link(node(...road.from), node(...road.to), { highway: true, road, length: road.length });
  highway(HIGHWAY);
  // the business district and its two roads
  for (const z of [250, 380, 510, 640]) row(z, [640, 770, 900, 1030]);
  for (const x of [640, 770, 900, 1030]) col(x, [250, 380, 510, 640]);
  highway(LAKE_ROAD);
  highway(HILL_ROAD);
  // the works, and the road over the highway that leads there
  for (const z of [-515, -380, -245]) row(z, [640, 770, 900, 1030]);
  for (const x of [640, 770, 900, 1030]) col(x, [-515, -380, -245]);
  for (const road of LINKS) link(node(...road.to), node(...road.from), { road, link: true });
  // the village and its two roads
  for (const [z, xs] of [[-500, [-270, -190, -90, -30]], [-620, [-270, -190, -30]]]) row(z, xs);
  for (const [x, zs] of [[-270, [-620, -500]], [-190, [-620, -500]], [-30, [-620, -560, -500]]]) col(x, zs);
  TRACKS.forEach(highway);
  // slip roads: one end is a junction, the other one lies somewhere on the highway
  for (const road of SLIPS) {
    const n = node(CROSS.x, road.k > 0 ? CROSS.south : CROSS.north);
    const id = EDGES.length;
    EDGES.push({ id, a: road.side < 0 ? null : n.id, b: road.side < 0 ? n.id : null, highway: true, slip: true, road, length: road.length });
    n.legs[road.side < 0 ? 'w' : 'e'] = id;
  }
  for (const n of NODES) {
    n.town = n.x === CROSS.x && (n.z === CROSS.south || n.z === CROSS.north) ? -1 : townOf(n.x, n.z); // -1: at the interchange
    n.count = Object.keys(n.legs).length;
    // at a T without lights the street that ends there gives way
    if (n.count === 3 && !n.lights) n.minor = ['n', 'e', 's', 'w'].find((k) => n.legs[k] !== undefined && n.legs[{ n: 's', s: 'n', e: 'w', w: 'e' }[k]] === undefined);
  }
}
export const DIR = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** Half the width of the road that leaves a junction that way. */
export const halfOf = (node, leg) => (EDGES[node.legs?.[leg]]?.highway ? EDGES[node.legs[leg]].road.half : HALF);
/** Does anybody arrive from there? Slip roads are one-way. */
export const arrives = (node, leg) => !EDGES[node.legs[leg]].slip || EDGES[node.legs[leg]].road.off;
/** Entry of STREETS an edge belongs to. */
export const streetOf = (e) => {
  const a = NODES[e.a];
  return e.road || STREETS.find((s) => s.town === a.town && (e.alongX ? s.z === a.z : s.x === a.x));
};
/** Point on an edge, `t` metres from its start. */
export const onEdge = (e, t) => (e.highway ? e.road.at(t) : { x: NODES[e.a].x + (e.alongX ? t : 0), z: NODES[e.a].z + (e.alongX ? 0 : t) });

/** The street somebody stands on, or null. */
export function streetAt(x, z) {
  const out = roadAt(x, z);
  if (out && out.s > BOX && out.s < out.road.length - BOX) return out.road.name;
  if (z < 243 && z > -238) {
    const side = linkAt(x, z);
    if (side) return side.name;
  }
  if (!TOWNS.some((t) => x > t.x0 - 7 && x < t.x1 + 7 && z > t.z0 - 7 && z < t.z1 + 7)) return null;
  for (const e of EDGES) {
    if (e.road) continue;
    const [a, b] = [NODES[e.a], NODES[e.b]];
    const across = e.alongX ? Math.abs(z - a.z) : Math.abs(x - a.x);
    const along = e.alongX ? [x, a.x, b.x] : [z, a.z, b.z];
    if (across < 7.5 && along[0] > along[1] + 7 && along[0] < along[2] - 7) return streetOf(e).name;
  }
  return null;
}

// ---------------------------------------------------------------- blocks between the streets
/** `count` cars in a pocket along the kerb, its middle at `at` (x or z along that side). */
const bay = (side, at, count) => {
  const half = (count * BAY.length) / 2 + 1.5;
  return { side, from: at - half, to: at + half, depth: BAY.depth, chamfer: 1.5, count, at };
};
/** A yard open to the street, with a planted strip between its two entrances. */
const yard = (side, from, to, depth, kind) => ({ side, from, to, depth, chamfer: 0, kind });

export const BLOCK = {
  W1: { x0: -295, z0: -175, x1: -155, z1: -15, kind: 'houses', notches: [bay('e', -95, 3), bay('s', -225, 3)] },
  E1: { x0: 155, z0: -175, x1: 295, z1: -15, kind: 'houses', notches: [bay('w', -95, 3), bay('s', 225, 3)] },
  W2: { x0: -295, z0: -5, x1: -155, z1: 156, kind: 'fuel', notches: [yard('e', 42, 98, 30, 'fuel'), yard('e', 106, 134, 45, 'wash'), bay('n', -225, 4), bay('s', -225, 4)] },
  E2: { x0: 155, z0: -5, x1: 295, z1: 156, kind: 'offices', notches: [yard('w', 34, 102, 23.4, 'stalls'), yard('e', 52.5, 97.5, APRON + DECK_DEPTH, 'deck'), bay('s', 225, 4)] },
  S1: { x0: -145, z0: 166, x1: 145, z1: 295, kind: 'court', notches: [bay('s', -80, 5), bay('s', 75, 5), bay('w', 230, 4), bay('e', 230, 4)] },
  W3: { x0: -295, z0: 166, x1: -155, z1: 295, kind: 'flats', notches: [bay('n', -225, 4), bay('e', 230, 4), bay('s', -225, 5)] },
  E3: { x0: 155, z0: 166, x1: 295, z1: 295, kind: 'flats', notches: [bay('n', 225, 4), bay('w', 230, 4), bay('s', 225, 5)] },
  W4: { x0: -295, z0: 305, x1: -155, z1: 425, kind: 'centre', notches: [bay('n', -225, 6), bay('e', 365, 5), bay('s', -225, 4)] },
  S2: { x0: -145, z0: 305, x1: -5, z1: 425, kind: 'centre', notches: [bay('n', -75, 6), bay('w', 365, 5), bay('e', 365, 5), bay('s', -75, 4)] },
  S3: { x0: 5, z0: 305, x1: 145, z1: 425, kind: 'park', notches: [bay('n', 75, 6), bay('w', 365, 4), bay('e', 365, 5), bay('s', 75, 5)] },
  E4: { x0: 155, z0: 305, x1: 295, z1: 425, kind: 'mall', notches: [yard('n', 178, 272, 23.4, 'stalls'), bay('w', 365, 4), bay('s', 225, 4)] },
  // the city by the sea
  A1: { x0: 1405, z0: -125, x1: 1525, z1: 5, kind: 'houses', sea: true, notches: [bay('e', -60, 3), bay('s', 1465, 4)] },
  B1: { x0: 1535, z0: -125, x1: 1655, z1: 5, kind: 'centre', sea: true, notches: [bay('n', 1595, 5), bay('w', -60, 4), bay('s', 1595, 5)] },
  C1: { x0: 1665, z0: -125, x1: 1785, z1: 5, kind: 'hotels', sea: true, notches: [yard('w', -104, -14, 23.4, 'stalls'), bay('e', -60, 6), bay('s', 1725, 4)] },
  A2: { x0: 1405, z0: 15, x1: 1525, z1: 145, kind: 'fuel', sea: true, notches: [yard('e', 42, 98, 30, 'fuel'), yard('e', 106, 134, 45, 'wash'), bay('n', 1465, 4), bay('s', 1465, 4)] },
  B2: { x0: 1535, z0: 15, x1: 1655, z1: 145, kind: 'centre', sea: true, notches: [bay('n', 1595, 5), bay('w', 80, 5), bay('e', 80, 5), bay('s', 1595, 5)] },
  C2: { x0: 1665, z0: 15, x1: 1785, z1: 145, kind: 'park', sea: true, notches: [bay('n', 1725, 5), bay('w', 80, 5), bay('e', 80, 6), bay('s', 1725, 4)] },
  A3: { x0: 1405, z0: 155, x1: 1525, z1: 285, kind: 'flats', sea: true, notches: [bay('n', 1465, 4), bay('e', 220, 4), bay('s', 1465, 4)] },
  B3: { x0: 1535, z0: 155, x1: 1655, z1: 285, kind: 'centre', sea: true, notches: [bay('n', 1595, 4), bay('w', 220, 4), bay('e', 220, 5)] },
  C3: { x0: 1665, z0: 155, x1: 1785, z1: 285, kind: 'hotels', sea: true, notches: [yard('w', 176, 266, 23.4, 'stalls'), bay('n', 1725, 4), bay('e', 220, 6)] },
  // the business district: K, L, M from west to east
  K1: { x0: 645, z0: 255, x1: 765, z1: 375, kind: 'offices', high: true, notches: [yard('e', 270, 360, 23.4, 'stalls'), bay('n', 705, 5), bay('w', 315, 5)] },
  L1: { x0: 775, z0: 255, x1: 895, z1: 375, kind: 'offices', high: true, notches: [bay('n', 835, 6), bay('w', 315, 5), bay('e', 315, 5), bay('s', 835, 5)] },
  M1: { x0: 905, z0: 255, x1: 1025, z1: 375, kind: 'mall', high: true, notches: [bay('n', 965, 5), yard('w', 292.5, 337.5, APRON + DECK_DEPTH, 'deck'), bay('e', 315, 5)] },
  K2: { x0: 645, z0: 385, x1: 765, z1: 505, kind: 'park', high: true, notches: [bay('n', 705, 4), bay('e', 445, 6), bay('s', 705, 5)] },
  L2: { x0: 775, z0: 385, x1: 895, z1: 505, kind: 'square', high: true, notches: [bay('n', 835, 6), bay('w', 445, 6), bay('e', 445, 6), bay('s', 835, 6)] },
  M2: { x0: 905, z0: 385, x1: 1025, z1: 505, kind: 'offices', high: true, notches: [yard('w', 400, 490, 23.4, 'stalls'), bay('n', 965, 4), bay('s', 965, 5)] },
  K3: { x0: 645, z0: 515, x1: 765, z1: 635, kind: 'flats', high: true, notches: [bay('n', 705, 5), bay('e', 575, 5), bay('s', 705, 5)] },
  L3: { x0: 775, z0: 515, x1: 895, z1: 635, kind: 'centre', high: true, notches: [bay('n', 835, 6), bay('w', 575, 5), bay('e', 575, 5), bay('s', 835, 5)] },
  M3: { x0: 905, z0: 515, x1: 1025, z1: 635, kind: 'fuel', high: true, notches: [yard('e', 547, 603, 30, 'fuel'), bay('n', 965, 5), bay('w', 575, 4)] },
  // the works: P, Q, R from west to east
  P1: { x0: 645, z0: -510, x1: 765, z1: -385, kind: 'works', works: true, notches: [bay('e', -447, 5), bay('s', 705, 4)] },
  Q1: { x0: 775, z0: -510, x1: 895, z1: -385, kind: 'works', works: true, notches: [bay('w', -447, 5), bay('e', -447, 5)] },
  R1: { x0: 905, z0: -510, x1: 1025, z1: -385, kind: 'works', works: true, notches: [bay('w', -447, 4), bay('s', 985, 5)] },
  P2: { x0: 645, z0: -375, x1: 765, z1: -250, kind: 'works', works: true, notches: [yard('e', -362, -272, 23.4, 'stalls'), bay('n', 705, 5), bay('s', 690, 4)] },
  Q2: { x0: 775, z0: -375, x1: 895, z1: -250, kind: 'works', works: true, notches: [yard('s', 790, 880, 23.4, 'stalls'), bay('w', -330, 5), bay('n', 835, 5)] },
  R2: { x0: 905, z0: -375, x1: 1025, z1: -250, kind: 'fuel', works: true, notches: [yard('e', -340, -284, 30, 'fuel'), bay('n', 965, 5), bay('s', 960, 4)] },
  // the village: inside its ring of streets, then around it
  V1: { x0: -265, z0: -615, x1: -195, z1: -505, kind: 'cottages', rural: true, notches: [bay('w', -560, 4)] },
  V2: { x0: -185, z0: -615, x1: -35, z1: -505, kind: 'cottages', rural: true, notches: [yard('s', -176, -106, 23.4, 'stalls'), bay('w', -585, 3), bay('n', -123, 4), bay('e', -590, 3)] },
  V3: { x0: -265, z0: -680, x1: -35, z1: -625, kind: 'cottages', rural: true, notches: [bay('s', -190, 5)] },
  V4: { x0: -265, z0: -495, x1: -103, z1: -442, kind: 'cottages', rural: true, notches: [bay('n', -190, 5)] },
  V5: { x0: -77, z0: -495, x1: -35, z1: -442, kind: 'garden', rural: true, notches: [bay('n', -56, 3)] },
  V6: { x0: -25, z0: -547, x1: 62, z1: -446, kind: 'farm', rural: true, notches: [yard('w', -542, -508, 23.4, 'stalls')] },
  V7: { x0: -25, z0: -620, x1: 28, z1: -576, kind: 'cottages', rural: true, notches: [] },
  V8: { x0: -330, z0: -620, x1: -275, z1: -500, kind: 'cottages', rural: true, notches: [yard('e', -570, -514, 30, 'fuel')] },
};
Object.entries(BLOCK).forEach(([id, b]) => Object.assign(b, { id, town: b.sea ? 1 : b.high ? 2 : b.works ? 3 : b.rural ? 4 : 0 }));
export const blocksOf = (town) => Object.values(BLOCK).filter((b) => b.town === town);

const arc = (cx, cz, r, from, to, n = 8) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
});

/** Turns (along the side, inwards) of a block into a point on the map; `along` is x or z itself. */
export const onSide = (b, side, along, inward) => ({
  n: [along, b.z0 + inward], s: [along, b.z1 - inward], w: [b.x0 + inward, along], e: [b.x1 - inward, along],
})[side];

/** The block with the car park; what is on it comes from world/layout.js. */
export const SITE = { id: 'SITE', x0: -145, z0: -175, x1: 145, z1: 156, notches: [] };

/** The kerb around a block, clockwise on the map: [[x, z], ...]. */
export function blockOutline(b) {
  const r = CORNER;
  const pts = [];
  const side = (name, forwards) => {
    const list = b.notches.filter((n) => n.side === name).sort((p, q) => (forwards ? p.from - q.from : q.from - p.from));
    for (const n of list) {
      const c = n.chamfer;
      const row = [[n.from, 0], [n.from + c, n.depth], [n.to - c, n.depth], [n.to, 0]];
      if (!forwards) row.reverse();
      pts.push(...row.map(([a, d]) => onSide(b, name, a, d)));
    }
  };
  pts.push(...arc(b.x0 + r, b.z0 + r, r, 180, 270));
  side('n', true);
  pts.push(...arc(b.x1 - r, b.z0 + r, r, 270, 360));
  side('e', true);
  pts.push(...arc(b.x1 - r, b.z1 - r, r, 0, 90));
  side('s', false);
  pts.push(...arc(b.x0 + r, b.z1 - r, r, 90, 180));
  side('w', false);
  return pts;
}

/** The rounded corners of a block as convex outlines, for the physics. */
export function cornerPlates(b) {
  const r = CORNER;
  return [[b.x0 + r, b.z0 + r, 180], [b.x1 - r, b.z0 + r, 270], [b.x1 - r, b.z1 - r, 0], [b.x0 + r, b.z1 - r, 90]].map(([x, z, from]) => [[x, z], ...arc(x, z, r, from, from + 90)]);
}

/**
 * The ring road's outer kerb as open lines, walked so that the sidewalk lies outside. There is a gap
 * wherever a highway comes in: every line starts and ends beside such a road.
 */
export function outerKerb(t) {
  const r = HALF + BOX;
  const [x0, x1, z0, z1] = [t.x0 - HALF, t.x1 + HALF, t.z0 - HALF, t.z1 + HALF];
  // from the highway to the ring road, north and south of it
  const beside = (gate) => gateCorners(t, gate).map((pts) => pts.slice(1));
  const west = t.gates.filter((g) => g.side === 'w').sort((a, b) => a.z - b.z);
  const east = t.gates.filter((g) => g.side === 'e').sort((a, b) => b.z - a.z);
  const north = t.gates.filter((g) => g.side === 'n').sort((a, b) => b.x - a.x);
  const south = t.gates.filter((g) => g.side === 's').sort((a, b) => a.x - b.x);
  const lines = [[]];
  const go = (...pts) => lines.at(-1).push(...pts);
  go(...arc(x0 + r, z0 + r, r, 270, 180, 12));
  for (const g of west) {
    const [first, second] = beside(g);
    go(...first.reverse());
    lines.push([...second]);
  }
  go(...arc(x0 + r, z1 - r, r, 180, 90, 12));
  for (const g of south) {
    const [first, second] = beside(g);
    go(...first.reverse());
    lines.push([...second]);
  }
  go(...arc(x1 - r, z1 - r, r, 90, 0, 12));
  for (const g of east) {
    const [first, second] = beside(g);
    go(...second.reverse());
    lines.push([...first]);
  }
  go(...arc(x1 - r, z0 + r, r, 360, 270, 12));
  for (const g of north) {
    const [first, second] = beside(g);
    go(...second.reverse());
    lines.push([...first]);
  }
  // the first and the last piece belong together
  const [first, ...rest] = lines;
  rest.at(-1).push(...first);
  return rest;
}

/** The two rounded corners where a highway leaves the ring road: [[centre], ...arc from the highway to the ring]. */
export function gateCorners({ x0, x1, z0, z1 }, gate) {
  const k = gate.side === 'e' || gate.side === 's' ? 1 : -1;
  if (gate.x !== undefined) {
    const ring = k > 0 ? z1 + HALF : z0 - HALF;
    return [-1, 1].map((s) => roundCorner(gate.x + s * BOX, ring + k * CORNER, -s * (BOX - gate.half), -k * CORNER, true));
  }
  const ring = k > 0 ? x1 + HALF : x0 - HALF;
  return [-1, 1].map((s) => {
    const [cx, cz] = [ring + k * CORNER, gate.z + s * BOX];
    const [a, b] = [CORNER, BOX - (gate.half ?? HIGHWAY.half)];
    return [[cx, cz], ...Array.from({ length: 9 }, (_, i) => {
      const t = (i / 8) * (Math.PI / 2);
      return [cx - k * a * Math.sin(t), cz - s * b * Math.cos(t)];
    })];
  });
}

/**
 * A corner between two roads, [[centre], ...arc]: a quarter of an ellipse around (cx, cz) that reaches `a`
 * to the side and `b` up or down. @param upright begin at the side, that is, at the road that runs from north to south
 */
export function roundCorner(cx, cz, a, b, upright = false) {
  return [[cx, cz], ...Array.from({ length: 9 }, (_, i) => {
    const t = ((upright ? 8 - i : i) / 8) * (Math.PI / 2);
    return [cx + a * Math.sin(t), cz + b * Math.cos(t)];
  })];
}
/** The piece of asphalt between the ring road and the road that comes in at a gate: [x0, z0, x1, z1]. */
export const gateBox = (t, g) => ({
  e: [t.x1 + HALF, g.z - BOX, t.x1 + BOX, g.z + BOX], w: [t.x0 - BOX, g.z - BOX, t.x0 - HALF, g.z + BOX],
  n: [g.x - BOX, t.z0 - BOX, g.x + BOX, t.z0 - HALF], s: [g.x - BOX, t.z1 + HALF, g.x + BOX, t.z1 + BOX],
})[g.side];

/** Rectangle of a notch: [x0, z0, x1, z1]. */
export function notchRect(b, n) {
  const [p, q] = [onSide(b, n.side, n.from, 0), onSide(b, n.side, n.to, n.depth)];
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
}

/** Splits a rectangle with rectangular holes into rectangles. */
export function cutRect([x0, z0, x1, z1], holes) {
  const zs = [...new Set([z0, z1, ...holes.flatMap((h) => [h[1], h[3]])])].filter((z) => z >= z0 && z <= z1).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < zs.length - 1; i++) {
    const [a, b] = [zs[i], zs[i + 1]];
    const mid = (a + b) / 2;
    const cuts = holes.filter((h) => h[1] < mid && h[3] > mid).sort((p, q) => p[0] - q[0]);
    let x = x0;
    for (const h of cuts) {
      if (h[0] > x) out.push([x, a, h[0], b]);
      x = Math.max(x, h[2]);
    }
    if (x < x1) out.push([x, a, x1, b]);
  }
  return out;
}

/** Islands between the street and a yard: {x, z, halfW, halfL}. */
export const ISLANDS = [];
/** Places to park: {x, z, yaw, w, l, block, side, kind: 'bay' | 'stall' | 'pump', nose?}. */
export const SPOTS = [];
const ENTRANCE = 9;
/** The multi-storey car parks: how many floors above the ground, and their names. */
const DECK_OF = { E2: { levels: 3, name: 'Восточный' }, M1: { levels: 4, name: 'Меридиан' } };
for (const b of Object.values(BLOCK)) {
  for (const n of b.notches) {
    const yaw = BESIDE[n.side];
    if (n.count) {
      for (let i = 0; i < n.count; i++) {
        const [x, z] = onSide(b, n.side, n.at + (i - (n.count - 1) / 2) * BAY.length, BAY.depth / 2);
        SPOTS.push({ x, z, yaw, w: 2.4, l: BAY.length, block: b.id, side: n.side, kind: 'bay', index: i, of: n.count });
      }
      continue;
    }
    const mid = (n.from + n.to) / 2;
    const [ix, iz] = onSide(b, n.side, mid, 2.5);
    const half = (n.to - n.from) / 2 - ENTRANCE;
    ISLANDS.push({ x: ix, z: iz, halfW: b.notches && (n.side === 'n' || n.side === 's') ? half : 2.1, halfL: n.side === 'n' || n.side === 's' ? 2.1 : half, kind: n.kind, town: b.town });
    if (n.kind === 'deck') {
      const [x, z] = onSide(b, n.side, mid, 0);
      const [ox, oz] = DIR[n.side];
      const deck = new Deck({ x, z, n: [-ox || 0, -oz || 0], ...DECK_OF[b.id], block: b.id, side: n.side, town: b.town });
      DECKS.push(deck);
      SPOTS.push(...deck.spots);
    }
    if (n.kind !== 'stalls') continue;
    const out = { n: NORTH, e: EAST, s: SOUTH, w: WEST }[n.side]; // towards the street
    for (const [deep, nose, len] of [[5 + 2.6, out, 2 * half - 2], [n.depth - 2.7, out + Math.PI, n.to - n.from - 3]]) {
      const count = Math.floor(len / 2.6);
      for (let i = 0; i < count; i++) {
        const [x, z] = onSide(b, n.side, mid + (i - (count - 1) / 2) * 2.6, deep);
        SPOTS.push({ x, z, yaw: Math.atan2(Math.sin(nose), Math.cos(nose)), w: 2.6, l: 5.2, block: b.id, side: n.side, kind: 'stall', index: i, of: count, row: deep < 10 ? 0 : 1 });
      }
    }
  }
}
/** Pumps of the filling station; cars stand beside them with the fuel door towards the pump. */
export const FUEL = { x: -170, z: 70, pumps: [], canopy: [16, 34], shop: { x: -193, z: 70, w: 11, d: 26 }, wash: { x: -193, z: 98.5, w: 11, d: 14 } };
for (const x of [-174.5, -165.5]) for (const z of [61, 79]) FUEL.pumps.push({ x, z });
FUEL.pumps.forEach((p) => {
  for (const s of [-1, 1]) SPOTS.push({ x: p.x + s * 2.15, z: p.z, yaw: s > 0 ? SOUTH : NORTH, w: 2.6, l: 6, block: 'W2', side: 'e', kind: 'pump', pump: p });
});
/** The same station once more in the second city. */
const [SX, SZ] = [BLOCK.A2.x1 - BLOCK.W2.x1, 0];
const moved = (p) => ({ ...p, x: p.x + SX, z: p.z + SZ });
export const FUEL2 = { ...moved(FUEL), pumps: FUEL.pumps.map(moved), shop: moved(FUEL.shop), wash: moved(FUEL.wash) };
FUEL2.pumps.forEach((p) => {
  for (const s of [-1, 1]) SPOTS.push({ x: p.x + s * 2.15, z: p.z, yaw: s > 0 ? SOUTH : NORTH, w: 2.6, l: 6, block: 'A2', side: 'e', kind: 'pump', pump: p });
});
const [CX, CZ] = [BLOCK.M3.x1 - BLOCK.W2.x1, 505];
const moved3 = (p) => ({ ...p, x: p.x + CX, z: p.z + CZ });
export const FUEL3 = { ...moved3(FUEL), pumps: FUEL.pumps.map(moved3), shop: moved3(FUEL.shop), wash: moved3(FUEL.wash) };
FUEL3.pumps.forEach((p) => {
  for (const s of [-1, 1]) SPOTS.push({ x: p.x + s * 2.15, z: p.z, yaw: s > 0 ? SOUTH : NORTH, w: 2.6, l: 6, block: 'M3', side: 'e', kind: 'pump', pump: p });
});
const FZ = -382;
const moved4 = (p) => ({ ...p, x: p.x + CX, z: p.z + FZ });
export const FUEL4 = { ...moved4(FUEL), pumps: FUEL.pumps.map(moved4), shop: moved4(FUEL.shop), wash: moved4(FUEL.wash) };
FUEL4.pumps.forEach((p) => {
  for (const s of [-1, 1]) SPOTS.push({ x: p.x + s * 2.15, z: p.z, yaw: s > 0 ? SOUTH : NORTH, w: 2.6, l: 6, block: 'R2', side: 'e', kind: 'pump', pump: p });
});
const [VX, VZ] = [BLOCK.V8.x1 - BLOCK.W2.x1, -612];
const moved5 = (p) => ({ ...p, x: p.x + VX, z: p.z + VZ });
export const FUEL5 = { ...moved5(FUEL), pumps: FUEL.pumps.map(moved5), shop: moved5(FUEL.shop), wash: moved5(FUEL.wash) };
FUEL5.pumps.forEach((p) => {
  for (const s of [-1, 1]) SPOTS.push({ x: p.x + s * 2.15, z: p.z, yaw: s > 0 ? SOUTH : NORTH, w: 2.6, l: 6, block: 'V8', side: 'e', kind: 'pump', pump: p });
});
export const STATIONS = { W2: FUEL, A2: FUEL2, M3: FUEL3, R2: FUEL4, V8: FUEL5 };
/** In front of the workshop next to the pumps: cars that stop here are repaired. */
export const SERVICE = { x: -181.6, z: 94.3, yaw: WEST, w: 3, l: 6, block: 'W2', side: 'e', kind: 'service', town: 0 };
export const SERVICES = [SERVICE, { ...moved(SERVICE), block: 'A2', town: 1 }, { ...moved3(SERVICE), block: 'M3', town: 2 }, { ...moved4(SERVICE), block: 'R2', town: 3 }, { ...moved5(SERVICE), block: 'V8', town: 4 }];
for (const s of SPOTS) s.town = BLOCK[s.block].town;
/** The nearest of several places. */
export const nearestOf = (list, { x, z }) => list.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));

/** The car wash: a bay open at both ends, along x; one drives in from the street and out at the back. */
const WASHING = { x: -179, z: 112, l: 12, w: 5.2, h: 3.3 };
export const WASHES = [WASHING, moved(WASHING)];
export const WASH_SPOTS = WASHES.map(({ x, z }, i) => ({ x, z, yaw: WEST, w: 3.4, l: 7, block: ['W2', 'A2'][i], side: 'e', kind: 'wash', town: i }));

/** The car showroom: a glass hall; at its entrance one can change into another car of one's own. */
export const SALON = { x: 720, z: 341, w: 40, d: 38, h: 7.6, side: 'e', block: 'K1' };
/** Stands for the cars in the hall. */
export const SHOW_STANDS = [[12.5, -13], [12.5, 13], [3, -13.5], [3, 0], [3, 13.5], [-7.5, 0]].map(([x, z], i) => ({ x: SALON.x + x, z: SALON.z + z, yaw: [2.3, 0.9, 2.6, 1.9, 0.5, 1.57][i] }));
export const SALON_SPOT = { x: 750.9, z: 341, yaw: SOUTH, w: 3.2, l: 7, block: 'K1', side: 'e', kind: 'salon', town: 2 };

// ---------------------------------------------------------------- buildings
/**
 * {kind: 'flats' | 'street' | 'tower' | 'house' | 'mall' | 'shop', x, z, w, d, floors, side, block, ...};
 * w runs along the front, d away from it, `side` says where the front looks.
 */
export const BUILDINGS = [];
export const TREES = []; // {x, z, h, crown, tall?}
export const LAMPS = []; // {x, z, dir}
export const YARDS = {}; // the same for asphalt inside the blocks of the works
export const LAWNS = {}; // block id -> [[x0, z0, x1, z1], ...]
export const FENCES = []; // {x, z, w, d, h, hedge?}
export const PALMS = []; // {x, z, h, lean, turn}
export const PLAY = []; // playgrounds {x, z}
/** Walks of the park by the sea; they meet at a round place. */
export const SEA_PATHS = [[1670.8, 78, 1779.2, 82], [1723, 20.8, 1727, 139.2]];
export const PLAZA = { x: 1725, z: 80, r: 10 };
export const POND = { x: 88, z: 372, a: 19, b: 12 };
{
  const rnd = mulberry32(4711);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const turned = (side) => side === 'e' || side === 'w';
  /** Ground plan of a building as [x0, z0, x1, z1]. */
  const add = (o) => {
    const [w, d] = turned(o.side) ? [o.d, o.w] : [o.w, o.d];
    BUILDINGS.push({ ...o, rect: [o.x - w / 2, o.z - d / 2, o.x + w / 2, o.z + d / 2] });
  };
  /** Houses shoulder to shoulder along one side of a block, from `from` to `to`. */
  const row = (b, side, from, to, depth, [low, high], inset = 6.2) => {
    let at = from;
    while (to - at > 11.9) {
      let w = 3 * (4 + Math.floor(rnd() * 5));
      if (to - at - w < 12) w = 3 * Math.floor((to - at) / 3);
      if (w > 27) w = 3 * Math.floor(w / 6);
      const [x, z] = onSide(b, side, at + w / 2, inset + depth / 2);
      add({ kind: 'street', x, z, w, d: depth, floors: low + Math.floor(rnd() * (high - low + 1)), side, block: b.id });
      at += w;
    }
  };
  const flats = (b, side, at, inset, floors, w = 42) => {
    const [x, z] = onSide(b, side, at, inset);
    add({ kind: 'flats', x, z, w, d: 13, floors, side, block: b.id });
  };
  const B = BLOCK;

  const villas = (b, long, wide) => {
    const house = (side, at) => {
      const [x, z] = onSide(b, side, at, 17 + rnd() * 2);
      add({ kind: 'house', x, z, w: pick([10, 11.5, 13]), d: pick([8.5, 9.5]), floors: rnd() < 0.55 ? 1 : 2, side, block: b.id });
      const f = (a0, a1, i0, i1, hedge) => {
        const [p, q] = [onSide(b, side, a0, i0), onSide(b, side, a1, i1)];
        FENCES.push({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, w: Math.max(0.12, Math.abs(p[0] - q[0])), d: Math.max(0.12, Math.abs(p[1] - q[1])), h: hedge ? 1.1 : 1.25, hedge });
      };
      const hedge = rnd() < 0.4;
      f(at - 10.8, at - 1.6, 6.6, 6.6, hedge); // a gap for the garden gate
      f(at + 1.6, at + 5, 6.6, 6.6, hedge);
      f(at + 9, at + 10.8, 6.6, 6.6, hedge);
      f(at - 10.8, at - 10.8, 6.6, 29, false);
      f(at + 10.8, at + 10.8, 6.6, 29, false);
      for (let i = 0; i < 2; i++) {
        const [tx, tz] = onSide(b, side, at + (i ? 8 : -8) + rnd(), i ? 25 + rnd() * 3 : 10 + rnd() * 1.5);
        TREES.push({ x: tx, z: tz, h: 1.6 + rnd(), crown: 1.2 + rnd() * 0.5 });
      }
    };
    for (let i = 0; i < long; i++) for (const s of ['n', 's']) house(s, b.x0 + 14.5 + i * 22.2);
    for (let i = 0; i < wide; i++) for (const s of ['w', 'e']) house(s, b.z0 + 47 + i * 22);
    const [dx, dz] = [b.x1 - b.x0 - 84, b.z1 - b.z0 - 84];
    for (let i = 0; i < 26 * (dx / 56) * (dz / 76); i++) TREES.push({ x: b.x0 + 42 + rnd() * dx, z: b.z0 + 42 + rnd() * dz, h: 2.5 + rnd() * 2, crown: 1.7 + rnd() });
  };
  villas(B.W1, 6, 4);
  villas(B.E1, 6, 4);

  // blocks of flats around a green yard
  flats(B.W3, 'w', 230, 16, 9);
  flats(B.W3, 'w', 278 - 95, 16, 5, 24);
  flats(B.W3, 'n', -238, 16, 5);
  flats(B.W3, 'n', -185, 16, 9);
  flats(B.W3, 's', -250, 16, 5);
  flats(B.W3, 's', -190, 16, 9);
  flats(B.E3, 'e', 230, 16, 9);
  flats(B.E3, 'n', 200, 16, 5);
  flats(B.E3, 'n', 256, 16, 9);
  flats(B.E3, 's', 194, 16, 9);
  flats(B.E3, 's', 250, 16, 5);
  PLAY.push({ x: -222, z: 230 }, { x: 218, z: 230 }, { x: -30, z: 236 }, { x: 40, z: 384 });

  // behind the flats on the shopping street: shops along Centralnaya
  row(B.S1, 's', -131, -28, 14, [3, 6]);
  row(B.S1, 's', -10, 131, 14, [3, 6]);

  // the centre: closed fronts on all four sides
  for (const [b, tall] of [[B.W4, [3, 6]], [B.S2, [4, 8]]]) {
    row(b, 'n', b.x0 + 9, b.x1 - 9, 15, tall);
    row(b, 's', b.x0 + 9, b.x1 - 9, 15, [3, 6]);
    row(b, 'w', b.z0 + 27, b.z1 - 27, 14, tall);
    row(b, 'e', b.z0 + 27, b.z1 - 27, 14, tall);
  }

  // filling station, its neighbours
  row(B.W2, 'n', -286, -164, 14, [3, 5]);
  row(B.W2, 's', -286, -164, 14, [3, 5]);
  flats(B.W2, 'w', 50, 16, 9);
  flats(B.W2, 'w', 104, 16, 5);

  // offices
  add({ kind: 'tower', x: 205, z: 45, w: 24, d: 24, floors: 14, side: 'w', block: 'E2' });
  add({ kind: 'tower', x: 205, z: 91, w: 30, d: 21, floors: 9, side: 'w', block: 'E2' });
  add({ kind: 'tower', x: 241, z: 68, w: 36, d: 21, floors: 18, side: 'w', block: 'E2' });
  for (const { rect, levels, block, side } of DECKS) BUILDINGS.push({ kind: 'deck', block, side, floors: levels + 1, x: (rect[0] + rect[2]) / 2, z: (rect[1] + rect[3]) / 2, w: 0, d: 0, rect });
  row(B.E2, 'n', 164, 286, 14, [3, 6]);
  row(B.E2, 's', 164, 286, 14, [3, 6]);

  add({ kind: 'mall', x: 225, z: 382, w: 104, d: 60, floors: 1, side: 'n', block: 'E4' });

  // ---- trees along the sidewalks, wherever nothing else stands
  const spotsNear = (x, z, r) => SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < r);
  const built = (x, z, m) => BUILDINGS.some(({ rect: r }) => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m);
  const alongStreets = (blocks) => blocks.forEach((b) => {
    for (const side of ['n', 'e', 's', 'w']) {
      const [lo, hi] = side === 'n' || side === 's' ? [b.x0, b.x1] : [b.z0, b.z1];
      const cut = b.notches.filter((n) => n.side === side);
      const clear = (a, m) => cut.every((n) => a < n.from - m || a > n.to + m);
      const street = b.id === 'S1' && side === 'n';
      if (!street) { // the lamps on the shopping street are part of the car park's surroundings
        for (let a = lo + 27; a < hi - 20; a += 34) {
          const inward = clear(a, 0.8) ? 0.9 : cut.find((n) => a > n.from - 0.8 && a < n.to + 0.8).depth === BAY.depth ? BAY.depth + 0.9 : 0;
          if (!inward) continue;
          const [x, z] = onSide(b, side, a, inward);
          const [px, pz] = onSide(b, side, a, inward - 1);
          LAMPS.push({ x, z, dir: [px - x, pz - z] });
        }
      }
      for (let a = lo + 22; a < hi - 18; a += 11.3) {
        const bayHere = !clear(a, 1.6);
        const deep = bayHere && cut.some((n) => n.depth > BAY.depth && a > n.from - 1.6 && a < n.to + 1.6);
        if (deep) continue;
        const inward = b.kind === 'houses' || b.kind === 'flats' || b.kind === 'park' || street ? 4.9 + (bayHere ? 1.6 : 0) : bayHere ? 0 : 1.7;
        if (!inward) continue;
        const [x, z] = onSide(b, side, a, inward);
        if (built(x, z, 1.7) || LAMPS.some((l) => Math.hypot(l.x - x, l.z - z) < 2.2)) continue;
        if (b.kind === 'houses') continue;
        if (b.sea && b.kind !== 'flats') {
          PALMS.push({ x, z, h: 5.4 + rnd() * 2.2, lean: rnd() * 0.12, turn: rnd() * 6.28 });
          continue;
        }
        TREES.push({ x, z, h: 2.7 + rnd() * 0.8, crown: 1.5 + rnd() * 0.5, tall: false });
      }
    }
  });
  alongStreets(blocksOf(0));
  const scatter = (b, count, m, ok = () => true) => {
    for (let i = 0, tries = 0; i < count && tries < count * 20; tries++) {
      const [x, z] = [b.x0 + 9 + rnd() * (b.x1 - b.x0 - 18), b.z0 + 9 + rnd() * (b.z1 - b.z0 - 18)];
      if (built(x, z, m) || spotsNear(x, z, 6) || !ok(x, z)) continue;
      if (b.notches.some((n) => { const r = notchRect(b, n); return x > r[0] - 2.5 && x < r[2] + 2.5 && z > r[1] - 2.5 && z < r[3] + 2.5; })) continue;
      if (PLAY.some((p) => Math.abs(p.x - x) < 11 && Math.abs(p.z - z) < 9)) continue;
      if (TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
      const tall = rnd() < 0.2;
      TREES.push(tall ? { x, z, h: 2 + rnd(), crown: 1.1 + rnd() * 0.3, tall } : { x, z, h: 2.8 + rnd() * 2, crown: 1.8 + rnd() * 1.2 });
      i++;
    }
  };
  const onPath = (x, z) => PARK_PATHS().some((p) => x > p[0] - 1.6 && x < p[2] + 1.6 && z > p[1] - 1.6 && z < p[3] + 1.6);
  scatter(B.S3, 95, 1, (x, z) => !onPath(x, z) && ((x - POND.x) / (POND.a + 4)) ** 2 + ((z - POND.z) / (POND.b + 4)) ** 2 > 1);
  scatter(B.W3, 34, 5);
  scatter(B.E3, 34, 5);
  scatter(B.S1, 46, 6, (x, z) => z > 206 && z < 270);
  scatter(B.W2, 22, 5);
  scatter(B.E2, 16, 5);
  scatter(B.E4, 6, 3);
  scatter(B.W4, 10, 5);
  scatter(B.S2, 10, 5);

  // ---- where grass grows inside the blocks; everything else is paved
  const inner = (b, d) => [b.x0 + d, b.z0 + d, b.x1 - d, b.z1 - d];
  for (const id of ['W1', 'E1', 'W3', 'E3', 'S1', 'S3']) LAWNS[id] = [inner(B[id], BAY.depth + PAVEMENT)];
  LAWNS.S1 = [[-139.2, 171.8, 139.2, 268]];
  LAWNS.W4 = [inner(B.W4, 29)];
  LAWNS.S2 = [inner(B.S2, 29)];
  LAWNS.W2 = [[-289.2, 26, -204, 126]];
  LAWNS.E2 = [[182, 27, 252, 126], [253, 27, 289.2, 48], [253, 108, 289.2, 126]];
  LAWNS.E4 = [];

  // ---------------------------------------------------------------- the city by the sea
  villas(B.A1, 5, 2);
  for (const b of [B.B1, B.B2, B.B3]) {
    row(b, 'n', b.x0 + 9, b.x1 - 9, 14, [3, 5]);
    row(b, 's', b.x0 + 9, b.x1 - 9, 14, [3, 5]);
    row(b, 'w', b.z0 + 26, b.z1 - 26, 13, [2, 4]);
    row(b, 'e', b.z0 + 26, b.z1 - 26, 13, [2, 4]);
  }
  row(B.A2, 'n', 1414, 1516, 14, [2, 4]);
  row(B.A2, 's', 1414, 1474, 14, [2, 4]);
  flats(B.A2, 'w', 80, 16, 5);
  flats(B.A3, 'n', 1441, 16, 5);
  flats(B.A3, 'n', 1489, 16, 5);
  flats(B.A3, 'w', 224, 16, 9);
  flats(B.A3, 's', 1441, 16, 5);
  flats(B.A3, 's', 1489, 16, 9);
  // hotels look at the sea
  const hotel = (block, z, w, floors) => add({ kind: 'hotel', x: 1762, z, w, d: 15, floors, side: 'e', block });
  hotel('C1', -86, 48, 8);
  hotel('C1', -24, 36, 13);
  hotel('C3', 188, 36, 11);
  hotel('C3', 250, 48, 7);
  PLAY.push({ x: 1470, z: 222 }, { x: 1700, z: 118 });
  alongStreets(blocksOf(1));
  // palms by the promenade, lamps between them
  for (let z = TOWN2.z0 + 12; z < TOWN2.z1 - 6; z += 14) if (Math.abs(z - 10) > 9) PALMS.push({ x: 1800.6, z, h: 6.2 + rnd() * 2, lean: 0.05 + rnd() * 0.1, turn: rnd() * 6.28 });
  for (let z = TOWN2.z0 + 5; z < TOWN2.z1; z += 28) LAMPS.push({ x: 1796.2, z, dir: [-1, 0], shore: true });
  const seaPath = (x, z) => SEA_PATHS.some((p) => x > p[0] - 1.6 && x < p[2] + 1.6 && z > p[1] - 1.6 && z < p[3] + 1.6);
  for (let i = 0, k = 0; i < 26 && k < 400; k++) { // palms in the park
    const [x, z] = [B.C2.x0 + 9 + rnd() * 102, B.C2.z0 + 9 + rnd() * 112];
    if (seaPath(x, z) || Math.hypot(x - 1725, z - 80) < 13 || PLAY.some((p) => Math.abs(p.x - x) < 11 && Math.abs(p.z - z) < 9)) continue;
    if (B.C2.notches.some((n) => { const q = notchRect(B.C2, n); return x > q[0] - 2.5 && x < q[2] + 2.5 && z > q[1] - 2.5 && z < q[3] + 2.5; })) continue;
    if (PALMS.some((t) => Math.hypot(t.x - x, t.z - z) < 6)) continue;
    PALMS.push({ x, z, h: 5 + rnd() * 3, lean: rnd() * 0.14, turn: rnd() * 6.28 });
    i++;
  }
  scatter(B.C2, 16, 2, (x, z) => !seaPath(x, z) && Math.hypot(x - 1725, z - 80) > 13 && !PALMS.some((t) => Math.hypot(t.x - x, t.z - z) < 5));
  scatter(B.A3, 24, 5);
  scatter(B.A2, 12, 5);
  for (const b of [B.B1, B.B2, B.B3]) scatter(b, 9, 4);
  for (const id of ['A1', 'A3', 'C2']) LAWNS[id] = [inner(B[id], BAY.depth + PAVEMENT)];
  for (const id of ['B1', 'B2', 'B3']) LAWNS[id] = [inner(B[id], 28)];
  LAWNS.A2 = [[1410.8, 38, 1476, 122]];
  LAWNS.C1 = [[1692, -119, 1750, -1]];
  LAWNS.C3 = [[1692, 161, 1750, 279]];

  // ---------------------------------------------------------------- the business district
  /** A skyscraper; `style` = its shape, see Skyscrapers.js; `glass` = its colour. */
  const sky = (block, x, z, w, d, floors, style, glass, side = 's') => add({ kind: 'sky', x, z, w, d, floors, style, glass, side, block });
  sky('K1', 690, 288, 34, 28, 38, 'steps', 0, 'e');
  sky('K1', 673, 341, 36, 22, 25, 'slab', 1, 'e');
  add({ kind: 'salon', ...SALON, floors: 2 });
  sky('L1', 811, 317, 32, 32, 44, 'cut', 2);
  sky('L1', 861, 311, 28, 34, 31, 'round', 0);
  add({ kind: 'mall', x: 977, z: 315, w: 98, d: 58, floors: 4, side: 'e', block: 'M1', named: true });
  sky('K2', 683, 424, 27, 27, 33, 'round', 3, 'w');
  sky('K2', 683, 467, 27, 27, 28, 'round', 3, 'w');
  sky('L2', 835, 445, 42, 42, 58, 'spire', 0);
  sky('M2', 975, 420, 34, 28, 35, 'cut', 1, 'w');
  sky('M2', 975, 471, 30, 30, 27, 'steps', 2, 'w');
  flats(B.K3, 'w', 575, 17, 16);
  flats(B.K3, 'n', 705, 17, 12);
  flats(B.K3, 's', 705, 17, 14);
  row(B.L3, 'n', 784, 886, 15, [6, 10]);
  row(B.L3, 's', 784, 886, 15, [4, 8]);
  row(B.L3, 'w', 542, 608, 14, [5, 9]);
  row(B.L3, 'e', 542, 608, 14, [5, 9]);
  row(B.M3, 'n', 914, 1016, 14, [5, 8]);
  row(B.M3, 's', 914, 1016, 14, [4, 7]);
  sky('M3', 937, 575, 28, 26, 23, 'slab', 0, 'w');
  PLAY.push({ x: 715, z: 575 });
  alongStreets(blocksOf(2));
  LAWNS.K1 = [];
  LAWNS.M1 = [[912, 262, 943, 287], [912, 343, 943, 368.5]];
  LAWNS.L1 = [[783, 341, 887, 366]];
  LAWNS.M2 = [[994, 392, 1019, 498]];
  LAWNS.L2 = [[784, 394, 808, 418], [862, 394, 886, 418], [784, 472, 808, 496], [862, 472, 886, 496]];
  LAWNS.L3 = [inner(B.L3, 29)];
  LAWNS.M3 = [];
  for (const id of ['K2', 'K3']) LAWNS[id] = [inner(B[id], BAY.depth + PAVEMENT)];
  // ---------------------------------------------------------------- the works
  /** Something big of the industry, drawn by Industry.js; h = its height, round = a cylinder. */
  const works = (block, type, x, z, w, d, h, side = 's', more = {}) => add({ kind: 'works', type, x, z, w, d, h, floors: h / 3, side, block, ...more });
  for (const [x, z] of [[671, -486], [705, -486], [739, -486], [671, -444], [705, -444]]) works('P1', 'tank', x, z, 25, 25, 13.5, 's', { round: true });
  works('P1', 'shed', 712, -405, 48, 14, 7, 's', { tone: 0xd8dde0, trim: 0x2a6fb0, gates: 3 });
  for (const x of [803, 849]) works('Q1', 'cooling', x, -484, 40, 40, 58, 's', { round: true });
  works('Q1', 'chimney', 884, -484, 7, 7, 92, 's', { round: true });
  works('Q1', 'turbines', 835, -424, 88, 28, 21);
  works('R1', 'shed', 950, -404, 62, 18, 8.5, 's', { tone: 0xe6e3da, trim: 0xc2571b, gates: 6 });
  works('P2', 'shed', 690, -312, 102, 58, 11.5, 'e', { tone: 0xcdd3d6, trim: 0x173a5e, gates: 14, docks: true });
  works('Q2', 'sawtooth', 835, -326, 100, 52, 9.5);
  add({ kind: 'tower', x: 812, z: -287, w: 42, d: 13, floors: 4, side: 's', block: 'Q2' });
  for (const x of [866, 876]) works('Q2', 'chimney', x, -290, 4, 4, 40, 's', { round: true });
  works('R2', 'shed', 937, -270, 46, 16, 7.5, 'n', { tone: 0xd9d3c4, trim: 0x14532f, gates: 5 });
  for (const x of [921, 929, 937, 945]) works('R2', 'silo', x, -352, 6.4, 6.4, 19, 's', { round: true });
  alongStreets(blocksOf(3));
  for (const b of blocksOf(3)) {
    LAWNS[b.id] = [];
    YARDS[b.id] = inner(b, 6.2);
  }
  YARDS.P2[2] = 738.5;
  YARDS.Q2[3] = -276.5;
  YARDS.R2[2] = 973;
  const onLawn = (id) => (x, z) => LAWNS[id].some((q) => x > q[0] + 1.5 && x < q[2] - 1.5 && z > q[1] + 1.5 && z < q[3] - 1.5);
  for (const [id, count] of [['M1', 9], ['K2', 34], ['K3', 22], ['L1', 12], ['L2', 20], ['M2', 9], ['L3', 8]]) scatter(B[id], count, 4, onLawn(id));
}

// ---------------------------------------------------------------- the village
export const DRIVES = []; // gravel in the gardens: [x0, z0, x1, z1]
{
  const rnd = mulberry32(3636);
  const B = BLOCK;
  const add = (o) => {
    const [w, d] = o.side === 'e' || o.side === 'w' ? [o.d, o.w] : [o.w, o.d];
    BUILDINGS.push({ ...o, rect: [o.x - w / 2, o.z - d / 2, o.x + w / 2, o.z + d / 2] });
  };
  const span = (b, side, a0, a1, i0, i1) => {
    const [p, q] = [onSide(b, side, a0, i0), onSide(b, side, a1, i1)];
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  };
  const fence = (r, h, hedge = false) => FENCES.push({ x: (r[0] + r[2]) / 2, z: (r[1] + r[3]) / 2, w: Math.max(0.12, r[2] - r[0]), d: Math.max(0.12, r[3] - r[1]), h, hedge });
  let n = 0;
  /** A lot 21 m wide and `deep` m deep: house, shed, vegetable beds, fruit trees, a drive for the car. */
  const lot = (id, side, at, deep = 46) => {
    const b = B[id];
    const i = n++;
    const flip = i % 2 ? -1 : 1;
    const [w, d] = [[8.4, 9.6, 10.8][i % 3], [7.2, 8.4][(i >> 1) % 2]];
    const back = 11.5 + d / 2 + (i % 4) * 0.7;
    const [x, z] = onSide(b, side, at - flip * 2.4, back);
    add({ kind: 'cottage', x, z, w, d, floors: 1.2, side, block: id, style: (i * 5) % 4, tone: i });
    const drive = span(b, side, at + flip * 5.6, at + flip * 9.2, 0, back + d / 2 + 2);
    DRIVES.push(drive, span(b, side, at - flip * 2.4 - 0.7, at - flip * 2.4 + 0.7, 5.4, back - d / 2 - 1.2));
    // a fence with a gate for the car and one for people
    const [g0, g1] = [at + flip * 5.4, at + flip * 9.4].sort((p, q) => p - q);
    const [p0, p1] = [at - flip * 2.4 - 0.9, at - flip * 2.4 + 0.9];
    const cuts = [[g0, g1], [p0, p1]].sort((p, q) => p[0] - q[0]);
    let from = at - 10.4;
    for (const [a, c] of [...cuts, [at + 10.4, 0]]) {
      if (a - from > 0.4) fence(span(b, side, from, a, 5.4, 5.4), 1.25);
      from = c;
    }
    for (const s of [-1, 1]) fence(span(b, side, at + s * 10.4, at + s * 10.4, 5.4, deep), 1.2);
    if (deep > 34) {
      const [sx, sz] = onSide(b, side, at + flip * 6.8, deep - 7);
      add({ kind: 'hut', x: sx, z: sz, w: 5.4, d: 4, floors: 0.7, side, block: id, tone: i });
    }
    for (const [a, k] of [[-8.6, 8], [8.2 * -flip, deep - 4], [-flip * 1, deep - 6]]) {
      const [tx, tz] = onSide(b, side, at + (a === -8.6 ? -flip * 8.7 : a) + rnd() * 0.6, k + rnd());
      TREES.push({ x: tx, z: tz, y: 0, h: 1.5 + rnd() * 0.9, crown: 1.3 + rnd() * 0.6 });
    }
  };
  for (const at of [-251.2, -230, -208.8]) lot('V1', 'n', at);
  for (const at of [-251.2, -230, -208.8]) lot('V1', 's', at);
  for (const at of [-171.2, -150, -96, -74, -48.8]) lot('V2', 'n', at);
  for (const at of [-90, -60]) lot('V2', 's', at);
  for (let i = 0; i < 10; i++) if (i !== 3) lot('V3', 's', -254 + i * 23, 52);
  for (const at of [-254, -230, -153, -127]) lot('V4', 'n', at, 50);
  for (const at of [-608.6, -587.4]) lot('V7', 'w', at, 50);
  for (const at of [-608, -586]) lot('V8', 'e', at, 52);
  // the shop and the club behind their car park
  add({ kind: 'store', x: -160, z: -545.5, w: 18, d: 10, floors: 1.5, side: 's', block: 'V2' });
  add({ kind: 'club', x: -126, z: -547, w: 26, d: 13, floors: 2.2, side: 's', block: 'V2' });
  // the farm
  const farm = (type, x, z, w, d, h, side, more = {}) => add({ kind: 'works', type, x, z, w, d, h, floors: h / 3, side, block: 'V6', ...more });
  farm('shed', 26, -527, 34, 15, 5.2, 's', { tone: 0xa9573f, trim: 0xe9e2d2, gates: 3 });
  farm('shed', 40, -467, 38, 16, 5.6, 'n', { tone: 0xc9c2ae, trim: 0x2f5d3a, gates: 3 });
  for (const z of [-503, -494, -485]) farm('silo', 54, z, 6, 6, 13, 's', { round: true });
  // birches between the gardens and along the streets
  const free = (x, z, m) => !BUILDINGS.some(({ rect: r, block }) => B[block].rural && x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m)
    && !DRIVES.some((r) => x > r[0] - 1.4 && x < r[2] + 1.4 && z > r[1] - 1.4 && z < r[3] + 1.4)
    && ![FUEL5.shop, FUEL5.wash].some((k) => Math.abs(k.x - x) < k.w / 2 + m + 1 && Math.abs(k.z - z) < k.d / 2 + m + 1)
    && !SPOTS.some((s) => s.town === 4 && Math.hypot(s.x - x, s.z - z) < 6);
  for (const b of Object.values(BLOCK).filter((q) => q.rural)) {
    const holes = b.notches.map((q) => notchRect(b, q));
    LAWNS[b.id] = cutRect([b.x0, b.z0, b.x1, b.z1], holes);
    const clear = (x, z, m) => !holes.some((r) => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m);
    for (const side of ['n', 'e', 's', 'w']) {
      const street = { n: ['V1', 'V2', 'V4', 'V5'].includes(b.id), s: ['V1', 'V2', 'V3'].includes(b.id), w: ['V1', 'V2', 'V6', 'V7'].includes(b.id), e: ['V1', 'V2', 'V8', 'V5'].includes(b.id) }[side];
      if (!street) continue;
      const [lo, hi] = side === 'n' || side === 's' ? [b.x0, b.x1] : [b.z0, b.z1];
      for (let a = lo + 14, k = 0; a < hi - 10; a += 8.5, k++) {
        const [x, z] = onSide(b, side, a, 2.6);
        if (k % 4 === 1) {
          // lamps only on one side of a street
          const [lx, lz] = onSide(b, side, a, 1.6);
          if (['V1', 'V2'].includes(b.id) && clear(lx, lz, 1) && !DRIVES.some((r) => lx > r[0] - 1 && lx < r[2] + 1 && lz > r[1] - 1 && lz < r[3] + 1)) LAMPS.push({ x: lx, z: lz, dir: DIR[side] });
        } else if (rnd() < 0.55 && free(x, z, 2) && clear(x, z, 2)) TREES.push({ x, z, y: 0, h: 2.3 + rnd(), crown: 1.1 + rnd() * 0.3, tall: rnd() < 0.5 });
      }
    }
    if (b.kind === 'garden' || b.kind === 'farm') continue;
    for (let i = 0; i < 10; i++) {
      const [x, z] = [b.x0 + 6 + rnd() * (b.x1 - b.x0 - 12), b.z0 + 8 + rnd() * (b.z1 - b.z0 - 16)];
      if (free(x, z, 2.5) && clear(x, z, 3) && !FENCES.some((f) => Math.abs(f.x - x) < f.w / 2 + 1 && Math.abs(f.z - z) < f.d / 2 + 1) && !TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) TREES.push({ x, z, y: 0, h: 1.8 + rnd(), crown: 1.4 + rnd() * 0.6 });
    }
  }
  for (let i = 0; i < 12; i++) TREES.push({ x: -72 + (i % 4) * 11, z: -452 - Math.floor(i / 4) * 6.5, y: 0, h: 1.4 + rnd() * 0.5, crown: 1.4 + rnd() * 0.3 }); // an orchard
}

/** Walks of the park between the towers and on the lawns of the business district. */
export const HIGH_PATHS = [[700.5, 390.8, 703.5, 499.2], [703.5, 443.5, 759.2, 446.5], [650.8, 443.5, 700.5, 446.5], [663.5, 575, 759.2, 577.5]];
/** Gravel walks of the park: [x0, z0, x1, z1]. */
export function PARK_PATHS() {
  const b = BLOCK.S3;
  const [mx, d] = [64, BAY.depth + PAVEMENT];
  return [
    [b.x0 + d, 335, b.x1 - d, 338],
    [b.x0 + d, 398, b.x1 - d, 401],
    [mx - 1.5, b.z0 + d, mx + 1.5, 335],
    [mx - 1.5, 338, mx + 1.5, 398],
    [mx - 1.5, 401, mx + 1.5, b.z1 - d],
    [113, 338, 116, 398],
  ];
}

/** Everything a wheel may roll on, as [x0, z0, x1, z1], without the car park and its street. */
export function townAsphalt(town = 0) {
  const t = TOWNS[town];
  const list = [];
  const clip = (v, lo, hi) => Math.min(hi + HALF, Math.max(lo - HALF, v));
  for (const n of NODES) {
    if (n.town !== town) continue;
    // another road goes on there
    const along = t.gates.some((g) => g.z !== undefined && n.x === (g.side === 'e' ? t.x1 : t.x0) && n.z === g.z);
    const across = t.gates.some((g) => g.x !== undefined && n.z === (g.side === 's' ? t.z1 : t.z0) && n.x === g.x);
    const [x0, x1] = [n.x - BOX, n.x + BOX].map((v) => (along ? v : clip(v, t.x0, t.x1)));
    const [z0, z1] = [n.z - BOX, n.z + BOX].map((v) => (across ? v : clip(v, t.z0, t.z1)));
    list.push({ rect: [x0, z0, x1, z1], x: n.x, z: n.z, alongX: true, wide: 0.36 });
  }
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    if (e.road || a.town !== town) continue;
    if (e.alongX && a.z === 161 && a.x === -150) continue; // laid together with the car park
    list.push(e.alongX
      ? { rect: [a.x + BOX, a.z - HALF, b.x - BOX, a.z + HALF], x: 0, z: a.z, alongX: true }
      : { rect: [a.x - HALF, a.z + BOX, a.x + HALF, b.z - BOX], x: a.x, z: 0, alongX: false });
  }
  for (const b of blocksOf(town)) {
    for (const n of b.notches) {
      const alongX = n.side === 'n' || n.side === 's';
      const [x, z] = onSide(b, n.side, 0, -HALF);
      list.push({ rect: notchRect(b, n), x: alongX ? 0 : x, z: alongX ? z : 0, alongX, wide: n.depth > BAY.depth ? 0.12 : 0.6 });
    }
  }
  return list;
}

const within = (t, x, z, margin) => {
  const out = HALF + PAVEMENT + margin;
  return x > t.x0 - out && x < t.x1 + out && z > t.z0 - out && z < t.z1 + out;
};
/** On a highway, in one of the other cities, in the lake or in the sea. */
export const inEast = (x, z, margin = 0) => x > COAST.walk - margin || within(TOWN2, x, z, margin) || within(TOWN3, x, z, margin) || within(TOWN4, x, z, margin) || within(TOWN5, x, z, margin) || inCountry(x, z, margin) || onHill(x, z, margin) || onLake(x, z, margin) || nearHighway(x, z, margin);
/** The same without the open country. */
const paved = (x, z) => x > COAST.walk || [TOWN2, TOWN3, TOWN4, TOWN5].some((t) => within(t, x, z, 0)) || onHill(x, z) || onLake(x, z) || nearHighway(x, z);
/** True inside a city or on the highway, but outside the block with the car park. */
export const inTown = (x, z, margin = 0) => inWest(x, z, margin) || inEast(x, z, margin);
/** The same for the first city only. */
export function inWest(x, z, margin = 0) {
  if (!within(TOWN, x, z, margin)) return false;
  const m = 145 - PAVEMENT - margin;
  return !(Math.abs(x) < m && z > -175 + PAVEMENT + margin && z < 156 - PAVEMENT - margin);
}

const lawns = Object.values(LAWNS).flat();
/** Soft ground: the lawns of the blocks, and the open country around the cities. */
export const onGrass = (x, z) => lawns.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1) || (!inWest(x, z) && !paved(x, z) && !(x > -153 && x < 153 && z > -183 && z < 164));
