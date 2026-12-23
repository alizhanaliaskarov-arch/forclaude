// The plan of the city around the car park: junctions, streets, blocks, kerbs with parking bays,
// buildings, trees and lamps. Plain numbers without rendering, shared by the scenery, the traffic,
// the map and the tests. Metres; x = east, z = south. All streets have one lane each way.
import { mulberry32 } from '../world/random.js';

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

const LIGHTS = new Set(['-150,161', '150,161', '-150,300', '150,300', '0,300']);
export const NODES = [];
export const EDGES = [];
{
  const key = (x, z) => `${x},${z}`;
  const byKey = {};
  const node = (x, z) => (byKey[key(x, z)] ??= NODES[NODES.push({ id: NODES.length, x, z, legs: {}, lights: LIGHTS.has(key(x, z)) }) - 1]);
  const link = (a, b) => {
    const alongX = a.z === b.z;
    const id = EDGES.length;
    EDGES.push({ id, a: a.id, b: b.id, alongX, length: Math.hypot(b.x - a.x, b.z - a.z) });
    a.legs[alongX ? 'e' : 's'] = id;
    b.legs[alongX ? 'w' : 'n'] = id;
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
  for (const n of NODES) {
    n.count = Object.keys(n.legs).length;
    // at a T without lights the street that ends there gives way
    if (n.count === 3 && !n.lights) n.minor = ['n', 'e', 's', 'w'].find((k) => n.legs[k] !== undefined && n.legs[{ n: 's', s: 'n', e: 'w', w: 'e' }[k]] === undefined);
  }
}
export const DIR = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** The street somebody stands on, or null. */
export function streetAt(x, z) {
  if (x < TOWN.x0 - 7 || x > TOWN.x1 + 7 || z < TOWN.z0 - 7 || z > TOWN.z1 + 7) return null;
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    const across = e.alongX ? Math.abs(z - a.z) : Math.abs(x - a.x);
    const along = e.alongX ? [x, a.x, b.x] : [z, a.z, b.z];
    if (across < 7.5 && along[0] > along[1] + 7 && along[0] < along[2] - 7) return STREETS.find((s) => (e.alongX ? s.z === a.z : s.x === a.x)).name;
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
  E2: { x0: 155, z0: -5, x1: 295, z1: 156, kind: 'offices', notches: [yard('w', 34, 102, 23.4, 'stalls'), bay('e', 75, 5), bay('s', 225, 4)] },
  S1: { x0: -145, z0: 166, x1: 145, z1: 295, kind: 'court', notches: [bay('s', -80, 5), bay('s', 75, 5), bay('w', 230, 4), bay('e', 230, 4)] },
  W3: { x0: -295, z0: 166, x1: -155, z1: 295, kind: 'flats', notches: [bay('n', -225, 4), bay('e', 230, 4), bay('s', -225, 5)] },
  E3: { x0: 155, z0: 166, x1: 295, z1: 295, kind: 'flats', notches: [bay('n', 225, 4), bay('w', 230, 4), bay('s', 225, 5)] },
  W4: { x0: -295, z0: 305, x1: -155, z1: 425, kind: 'centre', notches: [bay('n', -225, 6), bay('e', 365, 5), bay('s', -225, 4)] },
  S2: { x0: -145, z0: 305, x1: -5, z1: 425, kind: 'centre', notches: [bay('n', -75, 6), bay('w', 365, 5), bay('e', 365, 5), bay('s', -75, 4)] },
  S3: { x0: 5, z0: 305, x1: 145, z1: 425, kind: 'park', notches: [bay('n', 75, 6), bay('w', 365, 4), bay('e', 365, 5), bay('s', 75, 5)] },
  E4: { x0: 155, z0: 305, x1: 295, z1: 425, kind: 'mall', notches: [yard('n', 178, 272, 23.4, 'stalls'), bay('w', 365, 4), bay('s', 225, 4)] },
};
Object.entries(BLOCK).forEach(([id, b]) => (b.id = id));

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

/** The ring road's outer kerb, walked the other way round, so that the sidewalk lies outside. */
export function outerKerb() {
  const r = HALF + BOX;
  const [x0, x1, z0, z1] = [TOWN.x0 - HALF, TOWN.x1 + HALF, TOWN.z0 - HALF, TOWN.z1 + HALF];
  return [
    ...arc(x0 + r, z0 + r, r, 270, 180, 12),
    ...arc(x0 + r, z1 - r, r, 180, 90, 12),
    ...arc(x1 - r, z1 - r, r, 90, 0, 12),
    ...arc(x1 - r, z0 + r, r, 360, 270, 12),
  ];
}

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
    ISLANDS.push({ x: ix, z: iz, halfW: b.notches && (n.side === 'n' || n.side === 's') ? half : 2.1, halfL: n.side === 'n' || n.side === 's' ? 2.1 : half, kind: n.kind });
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
/** In front of the workshop next to the pumps: cars that stop here are repaired. */
export const SERVICE = { x: -181.6, z: 94.3, yaw: WEST, w: 3, l: 6, block: 'W2', side: 'e', kind: 'service' };

/** The car wash: a bay open at both ends, along x; one drives in from the street and out at the back. */
export const WASHING = { x: -179, z: 112, l: 12, w: 5.2, h: 3.3 };
export const WASH_SPOT = { x: WASHING.x, z: WASHING.z, yaw: WEST, w: 3.4, l: 7, block: 'W2', side: 'e', kind: 'wash' };

// ---------------------------------------------------------------- buildings
/**
 * {kind: 'flats' | 'street' | 'tower' | 'house' | 'mall' | 'shop', x, z, w, d, floors, side, block, ...};
 * w runs along the front, d away from it, `side` says where the front looks.
 */
export const BUILDINGS = [];
export const TREES = []; // {x, z, h, crown, tall?}
export const LAMPS = []; // {x, z, dir}
export const LAWNS = {}; // block id -> [[x0, z0, x1, z1], ...]
export const FENCES = []; // {x, z, w, d, h, hedge?}
export const PLAY = []; // playgrounds {x, z}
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

  for (const b of [B.W1, B.E1]) {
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
    for (let i = 0; i < 6; i++) for (const s of ['n', 's']) house(s, b.x0 + 14.5 + i * 22.2);
    for (let i = 0; i < 4; i++) for (const s of ['w', 'e']) house(s, b.z0 + 47 + i * 22);
    for (let i = 0; i < 26; i++) TREES.push({ x: b.x0 + 42 + rnd() * 56, z: b.z0 + 42 + rnd() * 76, h: 2.5 + rnd() * 2, crown: 1.7 + rnd() });
  }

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
  add({ kind: 'tower', x: 248, z: 68, w: 36, d: 21, floors: 18, side: 'w', block: 'E2' });
  row(B.E2, 'n', 164, 286, 14, [3, 6]);
  row(B.E2, 's', 164, 286, 14, [3, 6]);

  add({ kind: 'mall', x: 225, z: 382, w: 104, d: 60, floors: 1, side: 'n', block: 'E4' });

  // ---- trees along the sidewalks, wherever nothing else stands
  const spotsNear = (x, z, r) => SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < r);
  const built = (x, z, m) => BUILDINGS.some(({ rect: r }) => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m);
  for (const b of Object.values(BLOCK)) {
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
        TREES.push({ x, z, h: 2.7 + rnd() * 0.8, crown: 1.5 + rnd() * 0.5, tall: false });
      }
    }
  }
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
  LAWNS.E2 = [[182, 27, 289.2, 126]];
  LAWNS.E4 = [];
}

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
export function townAsphalt() {
  const list = [];
  const clip = (v, lo, hi) => Math.min(hi + HALF, Math.max(lo - HALF, v));
  for (const n of NODES) {
    const [x0, x1] = [n.x - BOX, n.x + BOX].map((v) => clip(v, TOWN.x0, TOWN.x1));
    const [z0, z1] = [n.z - BOX, n.z + BOX].map((v) => clip(v, TOWN.z0, TOWN.z1));
    list.push({ rect: [x0, z0, x1, z1], x: n.x, z: n.z, alongX: true, wide: 0.36 });
  }
  for (const e of EDGES) {
    const [a, b] = [NODES[e.a], NODES[e.b]];
    if (e.alongX && a.z === 161 && a.x === -150) continue; // laid together with the car park
    list.push(e.alongX
      ? { rect: [a.x + BOX, a.z - HALF, b.x - BOX, a.z + HALF], x: 0, z: a.z, alongX: true }
      : { rect: [a.x - HALF, a.z + BOX, a.x + HALF, b.z - BOX], x: a.x, z: 0, alongX: false });
  }
  for (const b of Object.values(BLOCK)) {
    for (const n of b.notches) {
      const alongX = n.side === 'n' || n.side === 's';
      const [x, z] = onSide(b, n.side, 0, -HALF);
      list.push({ rect: notchRect(b, n), x: alongX ? 0 : x, z: alongX ? z : 0, alongX, wide: n.depth > BAY.depth ? 0.12 : 0.6 });
    }
  }
  return list;
}

/** True inside the city, but outside the block with the car park. */
export function inTown(x, z, margin = 0) {
  const out = HALF + PAVEMENT + margin;
  if (x < TOWN.x0 - out || x > TOWN.x1 + out || z < TOWN.z0 - out || z > TOWN.z1 + out) return false;
  const m = 145 - PAVEMENT - margin;
  return !(Math.abs(x) < m && z > -175 + PAVEMENT + margin && z < 156 - PAVEMENT - margin);
}

const lawns = Object.values(LAWNS).flat();
export const onGrass = (x, z) => lawns.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
