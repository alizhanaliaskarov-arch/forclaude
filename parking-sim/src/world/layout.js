// The plan of the supermarket and its car park: where the stalls, aisles, islands, lamps and the shop are.
// Plain numbers without any rendering, so tests and later game modes can use it too.
// Units are metres; x = east, z = south, the car park is centred on the origin; PLACE is where that lies in the city.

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

/** Where the middle of the car park is in the city: north of Салонная улица. */
export const PLACE = { x: -128, z: -844, road: 'n2' };
/** Access road: runs south from the lot along x = 0 up to the pavement of the street. */
export const ROAD = { half: 5, end: 98 };
export const TURN = 4; // rounded corners where the access road meets the car park
export const CROSSING_Z = LOT.depth / 2 + 8; // zebra over the access road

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

const arc = (cx, cz, r, from, to, n = 8) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
});

/** Kerb lines, walked with the asphalt on the right-hand side of the map: [[x, z], ...]. */
export function kerbLines() {
  const [w, r, a, hd] = [LOT.width / 2, ROAD.half, TURN, LOT.depth / 2];
  const flip = (pts) => pts.map(([x, z]) => [-x, z]).reverse();
  const turn = arc(r + a, hd + a, a, 180, 270);
  const east = [[r, ROAD.end], ...turn, [w, hd], [w, -hd]];
  const inner = KERB.width + WALK;
  return {
    main: [...east, ...flip(east)], // up the access road, round the car park and back
    corners: [1, -1].map((s) => [...turn, [r + a, hd + inner], [r + inner, hd + a]].map(([x, z]) => [s * x, z])), // the raised corners
  };
}

/** What grows on the islands: {trees: [{x, z, h, crown}], bushes: [{x, y, z, size}]}. */
export function greens() {
  const [trees, bushes] = [[], []];
  const y = KERB.height - 0.03;
  PLAN.islands.forEach((i, n) => {
    for (let k = -3; k <= 3; k++) if (k) bushes.push({ x: i.x + (k % 2 ? 0.05 : -0.05), y, z: i.z + k * 1.28, size: 0.36 + 0.07 * ((k * 7 + n * 3 + 21) % 3) });
    trees.push({ x: i.x, z: i.z, h: 2.5 + (n % 3) * 0.25, crown: 1.35 + (n % 2) * 0.2 });
  });
  for (const c of PLAN.corners) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.28;
      bushes.push({ x: c.x + Math.cos(a) * 2.1, y, z: c.z + Math.sin(a) * 1.7, size: 0.4 + 0.08 * (k % 3) });
    }
    trees.push({ x: c.x, z: c.z, h: 3.2, crown: 1.9 });
  }
  for (const s of [-1, 1]) for (const x of [15.5, 22.5, 29.5]) for (let i = -2; i <= 2; i++) bushes.push({ x: s * x + i * 0.48, y: KERB.height + 0.46, z: SHOP.front + 5.9, size: 0.34 + 0.05 * ((i + 5) % 3) });
  return { trees, bushes };
}
