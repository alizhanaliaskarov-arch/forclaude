// The highways between the cities: their middle lines, their height, and what is where across them.
// Plain numbers. Every road runs from west to east; q = metres to the right of the middle for somebody
// who drives that way. A bridge or a tunnel is a property of its road.
const smooth = (t) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const STEP = 2;
/** The same for all of them. */
const ACROSS = {
  half: 8.2, // kerb at the junctions, from the middle
  edge: 9.4, // of the asphalt
  rail: 9, // guard rail
  lanes: [2.6, 6], // middle of the fast and of the slow lane
};

function createRoad({ lead, sway = 0, height, line: shape, ...more }) {
  const road = { ...ACROSS, ...more };
  const [[x0, z0], [x1, z1]] = [road.from, road.to];
  const line = shape || ((x) => { // straight for `lead` metres at both ends
    const t = Math.min(1, Math.max(0, (x - x0 - lead) / (x1 - x0 - 2 * lead)));
    return z0 + (z1 - z0) * t ** 3 * (10 - 15 * t + 6 * t * t) + sway * Math.sin(Math.PI * t) ** 4;
  });
  const fine = [];
  for (let x = x0; x <= x1 + 1e-6; x += 0.25) fine.push([x, line(x)]);
  const at = [0];
  for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = at.at(-1);
  const n = Math.round(total / STEP);
  const points = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const s = (k * total) / n;
    while (i < fine.length - 2 && at[i + 1] < s) i++;
    const t = (s - at[i]) / (at[i + 1] - at[i]);
    points.push({ s, x: fine[i][0] + (fine[i + 1][0] - fine[i][0]) * t, z: fine[i][1] + (fine[i + 1][1] - fine[i][1]) * t });
  }
  points.forEach((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n, i + 1)]];
    p.yaw = shape || (i && i < n) ? Math.atan2(b.x - a.x, b.z - a.z) : Math.PI / 2;
  });
  if (shape) { // half a step away from the ends the direction is known, so go on from there
    const turn = (i, j, k) => Math.atan2(points[j].x - points[i].x, points[j].z - points[i].z) * k;
    points[0].yaw = turn(0, 1, 1.5) + turn(1, 2, -0.5);
    points[n].yaw = turn(n - 1, n, 1.5) + turn(n - 2, n - 1, -0.5);
  }
  road.length = points.at(-1).s;
  const gap = points[1].s;
  const [low, high] = [Math.min(...points.map((p) => p.z)), Math.max(...points.map((p) => p.z))];

  /** Height of the road above the ground. */
  road.y = height ? (s) => height(s, road.length) : () => 0;

  /** Point `s` metres from the western end, `q` metres to the right: {x, z, yaw, y}. */
  road.at = (s, q = 0) => {
    const k = Math.min(points.length - 1.000001, Math.max(0, s / gap));
    const [a, b] = [points[Math.floor(k)], points[Math.floor(k) + 1]];
    const t = k - Math.floor(k);
    const yaw = a.yaw + (b.yaw - a.yaw) * t;
    return { x: a.x + (b.x - a.x) * t - Math.cos(yaw) * q, z: a.z + (b.z - a.z) * t + Math.sin(yaw) * q, yaw, y: road.y(s) };
  };

  /** Nearest point of the middle line: {s, q, d, x, z}. */
  road.near = (x, z) => {
    // it always runs from west to east, so the place is close to where x says
    const guess = Math.round(((x - x0) / (x1 - x0)) * (points.length - 1));
    let best = Infinity;
    let i = 0;
    const reach = 40 + Math.ceil(Math.min(400, Math.max(0, low - z, z - high, (high - low) / 2)) / gap);
    for (let k = Math.max(0, guess - reach); k < Math.min(points.length, guess + reach); k++) {
      const d = (points[k].x - x) ** 2 + (points[k].z - z) ** 2;
      if (d < best) [best, i] = [d, k];
    }
    if (best === Infinity) i = guess < 0 ? 0 : points.length - 1;
    const p = points[i];
    const along = Math.max(-gap / 2, Math.min(gap / 2, (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw)));
    const s = Math.min(road.length, Math.max(0, p.s + along));
    const m = road.at(s);
    return { s, q: -(x - m.x) * Math.cos(m.yaw) + (z - m.z) * Math.sin(m.yaw), d: Math.hypot(x - m.x, z - m.z), x: m.x, z: m.z };
  };

  /** Is it on the road or at most `margin` metres beside it? */
  road.covers = (x, z, margin = 0) => x > x0 - margin && x < x1 + margin && z > low - road.edge - margin && z < high + road.edge + margin && road.near(x, z).d < road.edge + margin;
  return road;
}

/** The same road running from north to south: made with x and z exchanged. from and to are places on the real map. */
function turned({ from, to, ...more }) {
  const road = createRoad({ ...more, from: [from[1], from[0]], to: [to[1], to[0]] });
  const { at, near, covers } = road;
  return { ...road, from, to, turned: true,
    at: (s, q = 0) => {
      const p = at(s, -q);
      return { x: p.z, z: p.x, yaw: Math.PI / 2 - p.yaw, y: p.y };
    },
    near: (x, z) => {
      const p = near(z, x);
      return { ...p, q: -p.q, x: p.z, z: p.x };
    },
    covers: (x, z, margin = 0) => covers(z, x, margin),
  };
}

const DECK = 4.6; // metres above the lake
const RAMP = [40, 80]; // where the road begins to climb, and how long it does
export const ROADS = [
  createRoad({ name: 'Приморское шоссе', from: [300, 161], to: [1400, 10], lead: 60, sway: -90, fast: [26.5, 22], limit: 90 }),
  createRoad({
    name: 'Озёрное шоссе', from: [300, 300], to: [640, 380], lead: 40, fast: [18, 16], limit: 60, calm: true,
    height: (s, length) => DECK * smooth((s - RAMP[0]) / RAMP[1]) * smooth((length - RAMP[0] - s) / RAMP[1]),
  }),
  createRoad({ name: 'Горное шоссе', from: [1030, 380], to: [1400, 150], lead: 30, fast: [18, 16], limit: 60, calm: true }),
];
export const [HIGHWAY, LAKE_ROAD, HILL_ROAD] = ROADS;

/** Roads through the country: as wide as a street, without kerbs and barriers. */
const RURAL = { half: 5, edge: 5.7, rail: 6.6, lanes: [2.5], fast: [17], limit: 60, rural: true };
export const TRACKS = [
  turned({ ...RURAL, name: 'Полевая дорога', from: [-90, -500], to: [-150, -180], lead: 46 }),
  createRoad({ ...RURAL, name: 'Лесная дорога', from: [-30, -560], to: [640, -380], lead: 60, sway: -34 }),
];
export const [FIELD_ROAD, FOREST_ROAD] = TRACKS;

/** The part of the lake road that stands on pillars; the rest of the climb is a bank of earth. */
LAKE_ROAD.bridge = [108, LAKE_ROAD.length - 108];
/** The lake under it, an ellipse. */
export const LAKE = (() => {
  const m = LAKE_ROAD.at(LAKE_ROAD.length / 2);
  return { x: m.x, z: m.z + 24, a: 61, b: 142 };
})();
export const onLake = (x, z, margin = 0) => ((x - LAKE.x) / (LAKE.a + margin)) ** 2 + ((z - LAKE.z) / (LAKE.b + margin)) ** 2 < 1;

/** The hill over the other one: how far it reaches, how high it is, and its tunnel. */
export const HILL = { from: 45, rise: 110, height: 40, wide: 92, cut: 10.6 };
const ridge = (s) => HILL.height * smooth((s - HILL.from) / HILL.rise) * smooth((HILL_ROAD.length - HILL.from - s) / HILL.rise);
HILL_ROAD.tunnel = [82, HILL_ROAD.length - 82];
/** Height of the hill beside or above the road; `open` leaves the cutting in front of the portals free. */
export function hillAt(s, q, open = s < HILL_ROAD.tunnel[0] || s > HILL_ROAD.tunnel[1]) {
  const across = Math.max(0, 1 - (q / HILL.wide) ** 2) ** 2;
  return ridge(s) * across * (open ? smooth((Math.abs(q) - HILL.cut) / 15) : 1);
}

// ---------------------------------------------------------------- the interchange
/**
 * Where a road from the business district crosses the highway on a flyover and goes on to the works in the
 * north. Its two junctions lie on level ground, S south and N north of the highway; four slip roads connect
 * them with it: each leaves (or joins) the slow lane sideways.
 */
export const CROSS = (() => {
  const x = 900;
  const { s, z } = HIGHWAY.near(x, -14);
  return { x, s, z, south: 126, north: -154, deck: 6.5 };
})();
/** A straight road from south to north with the same abilities as the others; q = metres to the east. */
function createStreet({ name, x, from, to, height = () => 0, ...more }) {
  const length = from - to;
  return {
    name, x, from: [x, from], to: [x, to], length, half: 5, edge: 5.7, rail: 5.35, limit: 60, straight: true, ...more,
    y: height,
    at: (s, q = 0) => ({ x: x + q, z: from - s, yaw: Math.PI, y: height(s) }),
    near: (px, pz) => {
      const s = Math.min(length, Math.max(0, from - pz));
      return { s, q: px - x, d: Math.hypot(px - x, pz - from + s), x, z: from - s };
    },
    covers: (px, pz, margin = 0) => Math.abs(px - x) < 5.7 + margin && pz < from + margin && pz > to - margin,
  };
}
const CLIMB = [16, 108]; // from the junction: where the flyover begins to rise, and how long it does
/** From the business district over the highway to the works, in three pieces. */
export const LINKS = [
  createStreet({ name: 'Заводская дорога', x: CROSS.x, from: 250, to: CROSS.south }),
  createStreet({
    name: 'Заводская дорога', x: CROSS.x, from: CROSS.south, to: CROSS.north,
    height: (s) => CROSS.deck * smooth((s - CLIMB[0]) / CLIMB[1]) * smooth((CROSS.south - CROSS.north - CLIMB[0] - s) / CLIMB[1]),
  }),
  createStreet({ name: 'Заводская дорога', x: CROSS.x, from: CROSS.north, to: -245 }),
];
export const FLYOVER = LINKS[1];
/** The part that stands on pillars, from wall to wall. */
FLYOVER.bridge = [CROSS.south - CROSS.z - 15.5, CROSS.south - CROSS.z + 15.5];

const [TAPER, BESIDE, CURVE] = [45, 55, 200]; // of a slip road, from the highway: moving over, the lane beside the slow one, the way to the junction
const [SLOW, AUX] = [ACROSS.lanes[1], 9.7]; // middle of the slow lane, and of the lane beside it
/** Where a line `q` metres beside the highway has a given x, in metres along the highway. */
function alongHighway(x, q) {
  let { s } = HIGHWAY.near(x, CROSS.z);
  for (let i = 0; i < 6; i++) {
    const p = HIGHWAY.at(s, q);
    s += (x - p.x) / Math.sin(p.yaw);
  }
  return s;
}
/**
 * One slip road; its middle line is the middle of its lane. `side` -1: west of the crossing, 1: east;
 * `k` 1: south of the highway, -1: north.
 */
function slipRoad(side, k) {
  const [near, far] = [CROSS.x + side * 13, CROSS.x + side * (13 + 4 + CURVE + BESIDE + TAPER)];
  const goal = (k > 0 ? CROSS.south : CROSS.north) + k * 2.5;
  const line = (x) => {
    const u = Math.abs(x - far); // from the highway
    const q = k * (SLOW + (AUX - SLOW) * smooth(u / TAPER));
    const along = HIGHWAY.at(alongHighway(x, q), q).z;
    const t = Math.min(1, Math.max(0, (u - TAPER - BESIDE) / CURVE));
    return along + (goal - along) * t ** 3 * (10 - 15 * t + 6 * t * t);
  };
  const [a, b] = side < 0 ? [far, near] : [near, far];
  const back = k < 0; // traffic runs from east to west
  const off = (side < 0) !== back; // it leaves the highway
  const road = createRoad({
    name: off ? 'Съезд с шоссе' : 'Выезд на шоссе', from: [a, line(a)], to: [b, line(b)], line,
    half: 5.9, edge: 3.4, rail: 3.1, lanes: [0], fast: [12.5], limit: 60, slip: true, back, off, side, k, taper: TAPER,
  });
  /** The place on the highway where the two meet: at the beginning of a way off, at the end of a way on. */
  const [xm] = side < 0 ? road.from : road.to;
  road.meets = alongHighway(xm, k * SLOW);
  /** Metres from its highway end to a place `s`. */
  road.out = (s) => (side < 0 ? s : road.length - s);
  /** The same the other way round. */
  road.place = (out) => (side < 0 ? out : road.length - out);
  return road;
}
export const SLIPS = [slipRoad(-1, 1), slipRoad(1, 1), slipRoad(1, -1), slipRoad(-1, -1)]; // off, on (to the east), off, on (to the west)

/** Everything outside the cities one can drive on. */
const WAYS = [...ROADS, ...LINKS, ...SLIPS, ...TRACKS];
/** The slip road or the link at a place, or null. */
export const linkAt = (x, z, margin = 0) => [...LINKS, ...SLIPS].find((r) => r.covers(x, z, margin)) || null;

/** The highway at a place, not more than `margin` metres beside it: {road, s, q, d, x, z}, or null. */
export function roadAt(x, z, margin = 0) {
  let best = null;
  for (const road of [...ROADS, ...TRACKS]) {
    if (!road.covers(x, z, margin)) continue;
    const p = road.near(x, z);
    if (!best || p.d < best.d) best = { road, ...p };
  }
  return best;
}
export const nearHighway = (x, z, margin = 0) => WAYS.some((r) => r.covers(x, z, margin));
const onTheWay = (road, x, z) => {
  if (!road.covers(x, z, 50)) return false;
  const { s } = road.near(x, z);
  return s > 40 && s < road.length - 40;
};
/** Between the cities, away from their streets? */
export const outOfTown = (x, z) => ROADS.some((r) => x > r.from[0] + 40 && x < r.to[0] - 40 && r.covers(x, z, 50)) || !!linkAt(x, z, 25) || TRACKS.some((r) => onTheWay(r, x, z));
/** Height of the road under a point: 0 everywhere but on the two bridges and their ramps. */
export function deckAt(x, z) {
  const road = [LAKE_ROAD, FLYOVER].find((r) => r.covers(x, z));
  return road ? road.y(road.near(x, z).s) : 0;
}
/** Height of the open ground: 0 everywhere but on the hill. */
export function landAt(x, z) {
  if (!HILL_ROAD.covers(x, z, HILL.wide)) return 0;
  const { s, q } = HILL_ROAD.near(x, z);
  return hillAt(s, q);
}
export const onHill = (x, z, margin = 0) => HILL_ROAD.covers(x, z, HILL.wide * 0.75 + margin) && x > 1060 - margin && x < 1370 + margin;
/** How deep in the tunnel a point is, 0 outside .. 1. */
/** 0..1: how much a camera behind a car at this place has to stay low, because one of them is under the vault. */
export function lowRoof(x, z) {
  const { s, q } = HILL_ROAD.near(x, z);
  if (Math.abs(q) > 11) return 0;
  const [a, b] = HILL_ROAD.tunnel;
  return Math.min(1, Math.max(0, Math.min(s - a, b - s) / 14 + 2));
}
export function inTunnel(x, z, y = 0) {
  if (y > 8 || !HILL_ROAD.covers(x, z, 2)) return 0;
  const { s } = HILL_ROAD.near(x, z);
  const [a, b] = HILL_ROAD.tunnel;
  return Math.min(1, Math.max(0, Math.min(s - a, b - s) / 14));
}
