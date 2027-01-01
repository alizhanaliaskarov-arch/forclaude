// The access road of the supermarket: asphalt, kerbs, sidewalks and lane markings.
import { CROSSING_Z, KERB, LOT, ROAD, TURN, WALK, kerbLines } from './layout.js';
import { flatShape } from './geometry.js';
import { roadUV } from './groundMaps.js';

const HD = LOT.depth / 2;

/** Lane arrow: straight ahead, 2.6 m long. */
export const ARROW = [[0, 1.3], [0.42, 0.45], [0.13, 0.45], [0.13, -1.3], [-0.13, -1.3], [-0.13, 0.45], [-0.42, 0.45]];
export const TURN_ARROW = [[0.13, -1.3], [0.13, 0.25], [0.45, 0.62], [0.72, 0.62], [0.72, 0.28], [1.25, 0.78], [0.72, 1.28], [0.72, 0.92], [0.32, 0.92], [-0.13, 0.42], [-0.13, -1.3]];

export function buildRoads(paving) {
  const wear = (x, z) => roadUV(z - HD, x);
  const { half, end } = ROAD;
  const road = [-half, HD, half, end];
  paving.age(road);
  paving.asphalt(road, wear);
  for (const s of [-1, 1]) paving.asphalt([Math.min(s * half, s * (half + TURN)), HD, Math.max(s * half, s * (half + TURN)), HD + TURN], wear);

  const lines = kerbLines();
  paving.kerb(lines.main);
  paving.walk(lines.main);
  for (const pts of lines.corners) paving.solids.push({ type: 'prism', pts, h: KERB.height, slope: 0.12 });
  // behind the bend of the sidewalk: no asphalt may show there
  for (const s of [-1, 1]) {
    const [cx, cz] = [s * (half + TURN), HD + TURN];
    const arc = Array.from({ length: 7 }, (_, i) => {
      const a = (i * 15 * Math.PI) / 180;
      return [cx - s * Math.cos(a) * TURN * 0.9, cz - Math.sin(a) * TURN * 0.9];
    });
    paving.slabGeometry(flatShape([[cx, cz], ...arc], KERB.height - 0.024));
  }

  // what the wheels feel: kerb and sidewalk as low steps
  const [w, k] = [LOT.width / 2, KERB.width + WALK];
  paving.step(-w - k, -HD - k, w + k, -HD);
  for (const s of [-1, 1]) {
    const box = (x0, z0, x1, z1) => paving.step(Math.min(s * x0, s * x1), z0, Math.max(s * x0, s * x1), z1);
    box(w, -HD, w + k, HD + k);
    box(half + TURN, HD, w, HD + k);
    box(half, HD + TURN, half + k, end);
  }

  for (let z = HD + 13; z < end - 10; z += 6) paving.bar('white', 0, z, 0.12, 3);
  paving.bar('white', 0, HD + 6.5, 0.12, 6); // solid near the car park
  paving.bar('white', 0, end - 5, 0.12, 9);
  for (const s of [-1, 1]) paving.bar('white', s * (half - 0.35), (HD + 5 + end) / 2, 0.12, end - 5 - HD);
  paving.bar('white', -2.5, end - 0.6, 4.2, 0.4); // give way before the street
  for (let i = 0; i < 9; i++) paving.bar('white', -4.4 + i * 1.1, CROSSING_Z, 0.55, 3);
  paving.shape('white', ARROW, 2.5, HD + 24);
  paving.shape('white', ARROW, -2.5, HD + 24, Math.PI);
  paving.shape('white', TURN_ARROW, -2.7, end - 9, Math.PI);
  return paving;
}
