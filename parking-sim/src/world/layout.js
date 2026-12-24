// The plan of the site: where the stalls, aisles, islands, lamps, roads and the shop are.
// Plain numbers without any rendering, so tests and later game modes can use it too.
// Units are metres; x = east, z = south, the car park is centred on the origin.

import { BOX, SITE, blockOutline, inWest } from '../city/plan.js';

export const LOT = {
  width: 100, // x
  depth: 72, // z
  stallWidth: 2.6,
  stallDepth: 5.2,
  aisle: 7,
  entranceHalf: 6, // half-width of the opening in the south kerb
};
export const KERB = { width: 0.3, height: 0.15 };
export const WALK = 3; // sidewalk around the car park

/** Access road: runs south from the lot along x = 0 and meets the street. */
export const ROAD = { half: 5, length: 120 };
/** The city street at the end of the access road, between two junctions. */
export const STREET = { z: LOT.depth / 2 + ROAD.length + 5, half: 5, length: 300 - 2 * BOX, walk: 3 };

/** Rounded corners where the access road meets the car park and the street. */
export const TURN = { lot: 4, street: 6 };
export const CROSSING_Z = LOT.depth / 2 + 8; // zebra over the access road
const HD = LOT.depth / 2;
const RS = STREET.z - STREET.half; // north edge of the street

/** Everything paved with asphalt, as [x0, z0, x1, z1]; the rounded corners lie on top of it. */
export const ASPHALT = [
  [-LOT.width / 2, -HD, LOT.width / 2, HD],
  [-ROAD.half, HD, ROAD.half, RS],
  [-STREET.length / 2, RS, STREET.length / 2, RS + 2 * STREET.half],
  ...[-1, 1].flatMap((s) => {
    const box = (d, z0, z1) => (s < 0 ? [-ROAD.half - d, z0, -ROAD.half, z1] : [ROAD.half, z0, ROAD.half + d, z1]);
    return [box(TURN.lot, HD, HD + TURN.lot), box(TURN.street, RS - TURN.street, RS)];
  }),
];

/** The supermarket north of the car park; the forecourt joins it to the sidewalk. */
export const SHOP = { x: 0, width: 66, depth: 34, height: 6.6, front: -48.5 };

const WHEEL_STOP = 0.7; // from the closed end of a stall

/** Special cells of the grid, by stall id. */
const SPECIAL = { A17: 'crossing', A15: 'accessible', A16: 'accessible', A18: 'accessible', A19: 'accessible', C10: 'trolleys', E24: 'trolleys' };

function plan() {
  const { width, depth, stallWidth: sw, stallDepth: sd, aisle } = LOT;
  // a single row along the north edge, then double rows whose cars stand nose to nose;
  // nose = which way (sign of z) a car drives in, i.e. where its wheel stop is
  const rows = [];
  let z = -depth / 2 + 1;
  rows.push({ z0: z, z1: z + sd, nose: -1 });
  z += sd + aisle;
  const doubles = [];
  while (z + 2 * sd < depth / 2 - aisle - 1) {
    rows.push({ z0: z, z1: z + sd, nose: 1 });
    rows.push({ z0: z + sd, z1: z + 2 * sd, nose: -1 });
    doubles.push({ z0: z, mid: z + sd, z1: z + 2 * sd });
    z += 2 * sd + aisle;
  }
  const count = Math.floor((width - 14) / sw);
  const x0 = -(count * sw) / 2;
  const x1 = -x0;

  const cells = [];
  rows.forEach((r, row) => {
    r.name = String.fromCharCode(65 + row);
    for (let i = 0; i < count; i++) {
      const id = r.name + (i + 1);
      const cz = (r.z0 + r.z1) / 2;
      cells.push({
        id,
        row,
        col: i,
        x: x0 + (i + 0.5) * sw,
        z: cz,
        nose: r.nose,
        angle: r.nose < 0 ? Math.PI : 0, // heading of a car that drove in forwards
        stopZ: cz + r.nose * (sd / 2 - WHEEL_STOP),
        kind: SPECIAL[id] || 'normal',
      });
    }
  });

  // aisles between the rows, one-way in turns; the last one is the wide lane at the entrance
  const aisles = [];
  for (let i = 0; i < doubles.length; i++) {
    const north = i ? doubles[i - 1].z1 : rows[0].z1;
    aisles.push({ z: (north + doubles[i].z0) / 2, dir: i % 2 ? 1 : -1 });
  }

  // planted islands close the ends of the double rows; lamps stand between the parked noses
  const islands = [];
  const lamps = [];
  for (const d of doubles) {
    for (const side of [-1, 1]) islands.push({ x: side * (x1 + 0.95), z: d.mid, halfW: 0.8, halfL: sd - 0.3 });
    for (const line of [6, 16, 27]) lamps.push({ x: x0 + line * sw, z: d.mid });
  }
  const corners = [-1, 1].map((side) => ({ x: side * (x1 + 3.55), z: -depth / 2 + 3.1, halfW: 3.2, halfL: 2.75 }));

  return { rows, doubles, cells, stalls: cells.filter((c) => c.kind === 'normal' || c.kind === 'accessible'), aisles, islands, corners, lamps, x0, x1, count };
}

export const PLAN = plan();

/** Tall lamps on the sidewalk: position and the side their arm points to (unit vector). */
export function perimeterLamps() {
  const hw = LOT.width / 2 + KERB.width + WALK / 2;
  const hd = LOT.depth / 2 + KERB.width + WALK / 2;
  const list = [];
  for (let x = -45; x <= 45; x += 22.5) {
    list.push({ x: x + (x === 0 ? 11.2 : 0), z: -hd, dir: [0, 1] });
    if (Math.abs(x) > LOT.entranceHalf + 2) list.push({ x, z: hd, dir: [0, -1] });
  }
  for (let z = -22; z <= 26; z += 22) {
    list.push({ x: -hw, z, dir: [1, 0] });
    list.push({ x: hw, z, dir: [-1, 0] });
  }
  return list;
}

/** Apartment blocks nearby: centre, size, number of floors; the entrances look south or, for turned ones, east. */
export const BLOCKS = [
  ...[-112, -56, 0, 56, 112].map((x, i) => ({ x, z: 190, w: 42, d: 13, floors: [9, 5, 9, 5, 9][i], side: 's' })),
  ...[[-104, -28, 9], [-108, 32, 5], [-104, 92, 5], [106, -24, 5], [104, 36, 9], [108, 96, 5]].map(([x, z, floors]) => ({ x, z, w: 42, d: 13, floors, side: 'e' })),
  ...[-96, -36, 30, 92].map((x, i) => ({ x, z: -128, w: 42, d: 13, floors: [9, 5, 9, 5][i], side: 's' })),
];

/** Footpaths in front of the entrances of a house with flats: [x0, z0, x1, z1]. */
export function pathsOf({ x, z, w, d, side }) {
  const [nx, nz] = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[side];
  const at = (a0, b0, a1, b1) => {
    const p = [[a0, b0], [a1, b1]].map(([a, b]) => [x + nz * a + nx * b, z - nx * a + nz * b]);
    return [Math.min(p[0][0], p[1][0]), Math.min(p[0][1], p[1][1]), Math.max(p[0][0], p[1][0]), Math.max(p[0][1], p[1][1])];
  };
  const out = [at(-w / 2 - 5, d / 2 + 2.6, w / 2 + 5, d / 2 + 4.8)];
  for (const c of [3, 10]) out.push(at(-w / 2 + (c + 0.5) * 3 - 1, d / 2 + 1.7, -w / 2 + (c + 0.5) * 3 + 1, d / 2 + 2.6));
  out.push(at(w / 2 + 3, -d / 2 - 4, w / 2 + 5, d / 2 + 2.6)); // around the end of the house
  return out;
}
export const PATHS = BLOCKS.flatMap(pathsOf);

const arc = (cx, cz, r, from, to, n = 8) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
});

/** Kerb lines, walked with the asphalt on the right-hand side of the map: [[x, z], ...]. */
export function kerbLines() {
  const [w, r, a, b] = [LOT.width / 2, ROAD.half, TURN.lot, TURN.street];
  const flip = (pts) => pts.map(([x, z]) => [-x, z]).reverse();
  const streetTurn = arc(r + b, RS - b, b, 90, 180);
  const lotTurn = arc(r + a, HD + a, a, 180, 270);
  const east = [...streetTurn, ...lotTurn, [w, HD], [w, -HD]];
  const ring = blockOutline(SITE); // clockwise from the north-west corner
  return {
    // a closed line: access road, all the way round the car park and back, then round the whole block
    main: [...east, ...flip(east), ...ring.slice(ring.length - 9), ...ring.slice(0, ring.length - 9)],
    ring,
    aroundLot: [...lotTurn, [w, HD], [w, -HD], ...flip([...lotTurn, [w, HD], [w, -HD]])],
    // the sidewalk along the streets, from one side of the access road round the block to the other
    aroundBlock: [...flip(streetTurn), ...ring.slice(ring.length - 9), ...ring.slice(0, ring.length - 9), ...streetTurn],
    // outlines of the raised corners: the kerb arc, closed by the inner edge of the sidewalk
    corners: [1, -1].flatMap((s) => {
      const inner = KERB.width + WALK;
      return [
        [...streetTurn, [r + inner, RS - b], [r + b, RS - inner]],
        [...lotTurn, [r + a, HD + inner], [r + inner, HD + a]],
      ].map((pts) => pts.map(([x, z]) => [s * x, z]));
    }),
  };
}

/** True if (x, z) is paved or built on, with a margin around it. Trees keep away from there. (Highway and second city: inEast in plan.js) */
export function builtUp(x, z, margin = 0) {
  const inside = (x0, z0, x1, z1) => x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin;
  const hw = LOT.width / 2 + KERB.width + WALK;
  const hd = LOT.depth / 2 + KERB.width + WALK;
  return (
    inside(-hw, -hd, hw, hd) ||
    inside(-ROAD.half - 0.5, 0, ROAD.half + 0.5, STREET.z) ||
    inside(-ROAD.half - KERB.width - WALK, 0, ROAD.half + KERB.width + WALK, CROSSING_Z + 2) || // sidewalk to the crossing
    inWest(x, z, margin) ||
    inside(SHOP.x - SHOP.width / 2 - 6, SHOP.front - SHOP.depth - 3, SHOP.x + SHOP.width / 2 + 6, -hd) ||
    BLOCKS.some((b) => {
      const [w, d] = b.side === 'e' || b.side === 'w' ? [b.d, b.w] : [b.w, b.d];
      return inside(b.x - w / 2 - 2.5, b.z - d / 2 - 2.5, b.x + w / 2 + 2.5, b.z + d / 2 + 2.5);
    }) ||
    PATHS.some((r) => inside(...r))
  );
}
