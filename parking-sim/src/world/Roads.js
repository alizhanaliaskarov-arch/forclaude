// The access road and the street it meets: asphalt, kerbs, sidewalks and lane markings.
import { ASPHALT, CROSSING_Z, KERB, LOT, PATHS, ROAD, STREET, TURN, WALK, kerbLines } from './layout.js';
import { flatShape } from './geometry.js';
import { roadUV, streetUV } from './groundMaps.js';
import { CORNER, SITE, cornerPlates } from '../city/plan.js';

const HD = LOT.depth / 2;
const NORTH = STREET.z - STREET.half;
const SOUTH = STREET.z + STREET.half;
const MARKS = STREET.length / 2 - 5; // up to the stop lines at the junctions

/** Lane arrow: straight ahead, 2.6 m long. */
export const ARROW = [[0, 1.3], [0.42, 0.45], [0.13, 0.45], [0.13, -1.3], [-0.13, -1.3], [-0.13, 0.45], [-0.42, 0.45]];
export const TURN_ARROW = [[0.13, -1.3], [0.13, 0.25], [0.45, 0.62], [0.72, 0.62], [0.72, 0.28], [1.25, 0.78], [0.72, 1.28], [0.72, 0.92], [0.32, 0.92], [-0.13, 0.42], [-0.13, -1.3]];

export function buildRoads(paving) {
  // asphalt: everything but the car park itself
  for (const r of ASPHALT.slice(1)) {
    const street = r[1] >= NORTH;
    paving.age(r);
    paving.asphalt(r, street ? (x, z) => streetUV(x + 20, z - STREET.z) : (x, z) => roadUV(z - HD, x));
  }

  const lines = kerbLines();
  paving.kerb(lines.main, true);
  paving.walk(lines.aroundLot);
  paving.walk(lines.aroundBlock);
  for (const pts of lines.corners) paving.solids.push({ type: 'prism', pts, h: KERB.height, slope: 0.12 });
  // behind the bend of the sidewalk: no asphalt may show there
  const fill = ([[cx, cz], ...arc]) => paving.slabGeometry(flatShape([[cx, cz], ...arc.map(([x, z]) => [cx + (x - cx) * 0.9, cz + (z - cz) * 0.9])], KERB.height - 0.024));
  for (const s of [-1, 1]) {
    for (const [r, z, a0] of [[TURN.street, NORTH - TURN.street, 0], [TURN.lot, HD + TURN.lot, 180]]) {
      const c = [s * (ROAD.half + r), z];
      fill([c, ...Array.from({ length: 7 }, (_, i) => {
        const a = ((a0 + 90 + i * 15) * Math.PI) / 180;
        return [c[0] + (a0 ? -s * Math.abs(Math.cos(a)) : s * Math.cos(a)) * r, c[1] + (a0 ? -Math.abs(Math.sin(a)) : Math.sin(a)) * r];
      })]);
    }
  }
  // the sidewalk goes on along the road as far as the crossing
  const [x0, x1, z0, z1] = [ROAD.half + KERB.width, ROAD.half + KERB.width + WALK, HD + TURN.lot, CROSSING_Z + 2];
  for (const s of [-1, 1]) {
    paving.slab([[s * x0, z0], [s * x1, z0], [s * x1, z1], [s * x0, z1]]);
    paving.step(Math.min(s * x0, s * x1), z0, Math.max(s * x0, s * x1), z1);
  }

  for (const [x0, z0, x1, z1] of PATHS) paving.slab([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.02);

  // what the wheels feel: kerb and sidewalk as low steps
  const [w, k, e] = [LOT.width / 2, KERB.width + WALK, STREET.length / 2];
  const b = SITE;
  paving.step(b.x0 + CORNER, b.z0, b.x1 - CORNER, b.z0 + k);
  for (const [x0, x1] of [[b.x0, b.x0 + k], [b.x1 - k, b.x1]]) paving.step(x0, b.z0 + CORNER, x1, b.z1 - CORNER);
  for (const pts of cornerPlates(b)) {
    paving.solids.push({ type: 'prism', pts, h: KERB.height, slope: 0.12 });
    fill(pts);
  }
  paving.step(-w - k, -HD - k, w + k, -HD);
  for (const s of [-1, 1]) {
    const box = (x0, z0, x1, z1) => paving.step(Math.min(s * x0, s * x1), z0, Math.max(s * x0, s * x1), z1);
    box(w, -HD, w + k, HD + k);
    box(ROAD.half + TURN.lot, HD, w, HD + k);
    box(ROAD.half, HD + TURN.lot, ROAD.half + KERB.width, NORTH - TURN.street);
    box(ROAD.half + TURN.street, NORTH - k, e, NORTH);
  }

  // access road
  for (let z = HD + 13; z < NORTH - 14; z += 6) paving.bar('white', 0, z, 0.12, 3);
  paving.bar('white', 0, HD + 6.5, 0.12, 6); // solid near the car park
  paving.bar('white', 0, NORTH - 8.5, 0.12, 9);
  for (const s of [-1, 1]) paving.bar('white', s * (ROAD.half - 0.35), (HD + 5 + NORTH - 7) / 2, 0.12, NORTH - 12 - HD);
  paving.bar('white', -2.5, NORTH - 3.6, 4.2, 0.4); // give way before the street
  for (let i = 0; i < 9; i++) paving.bar('white', -4.4 + i * 1.1, CROSSING_Z, 0.55, 3);
  paving.shape('white', ARROW, 2.5, HD + 24);
  paving.shape('white', ARROW, -2.5, HD + 24, Math.PI);
  paving.shape('white', TURN_ARROW, -2.7, NORTH - 11, Math.PI);

  // street
  const gap = 9;
  for (const s of [-1, 1]) {
    for (let x = gap + 2; x < MARKS - 13; x += 6) paving.bar('white', s * x, STREET.z, 3, 0.12);
    paving.bar('white', s * (gap + MARKS) / 2, NORTH + 0.35, MARKS - gap, 0.12);
  }
  paving.bar('white', 0, SOUTH - 0.35, 2 * MARKS, 0.12);
  for (let i = 0; i < 9; i++) paving.bar('white', 17, STREET.z - 4.4 + i * 1.1, 3, 0.55);
  return paving;
}
