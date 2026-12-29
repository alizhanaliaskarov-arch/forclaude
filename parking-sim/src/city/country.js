// The country north of the first city: its fields, and which land belongs to it. Plain numbers.

/** {rect: [x0, z0, x1, z1], crop, alongX: which way the rows run}. */
export const FIELDS = [
  { rect: [-425, -425, -178, -222], crop: 'wheat', alongX: false },
  { rect: [-52, -432, 92, -222], crop: 'sunflowers', alongX: false },
  { rect: [104, -432, 292, -222], crop: 'potatoes', alongX: true },
  { rect: [78, -522, 222, -446], crop: 'wheat', alongX: true },
  { rect: [-300, -812, 40, -698], crop: 'stubble', alongX: true },
  { rect: [66, -800, 250, -640], crop: 'potatoes', alongX: false },
];
/** The village with everything around its streets. */
export const HOMES = [-338, -688, 68, -436];
/** The windmill beside the road through the fields. */
export const MILL = { x: -76, z: -348, r: 3.4 };
/** A pond at the edge of the village. */
export const VILLAGE_POND = { x: 92, z: -588, a: 21, b: 13 };

const inside = ([x0, z0, x1, z1], x, z, m) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m;
export const inField = (x, z, m = 0) => FIELDS.some((f) => inside(f.rect, x, z, m));
/** Where no wild tree, wood or house of the big city may stand. */
export const inCountry = (x, z, m = 0) => inside(HOMES, x, z, m) || inField(x, z, m)
  || Math.hypot(x - MILL.x, z - MILL.z) < 14 + m || Math.hypot(x - VILLAGE_POND.x, z - VILLAGE_POND.z) < 30 + m;
