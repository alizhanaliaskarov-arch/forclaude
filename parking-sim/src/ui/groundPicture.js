// The picture of the training ground for the small map of a race.
import { BLOCK, BUILDINGS, COAST, EDGES, HALF, ISLANDS, HIGH_PATHS, LAWNS, NODES, PARK_PATHS, PLAZA, POND, SALON, SEA_PATHS, STATIONS, TOWN, TOWN2, TOWN3, TOWN4, TOWN5, WASHES, YARDS, blockOutline, notchRect } from '../city/plan.js';
import { FIELDS, MILL, VILLAGE_POND } from '../city/country.js';
import { DECKS } from '../city/decks.js';
import { FLYOVER, HILL_ROAD, LAKE, ROADS, SLIPS, TRACKS } from '../city/highway.js';
import { hillOutline } from '../city/LakeAndHill.js';
import { C, line, sign } from './mapPen.js';
import { BLOCKS, LOT, ROAD, SHOP, STREET } from '../world/layout.js';

const EDGE = 40; // metres shown around the ring road
const FAR = TOWN2.x1 + 110; // how much of the sea is shown
/** The pictures the map is made of; `fine` = pixels per metre compared with the cities. */
export const PIECES = [
  { x0: TOWN.x0 - EDGE, z0: TOWN.z0 - EDGE, x1: TOWN.x1 + EDGE, z1: TOWN.z1 + EDGE, fine: 1 },
  { x0: TOWN2.x0 - EDGE, z0: TOWN2.z0 - EDGE, x1: FAR, z1: TOWN2.z1 + EDGE, fine: 1 },
  { x0: TOWN3.x0 - EDGE, z0: TOWN3.z0 - EDGE, x1: TOWN3.x1 + EDGE, z1: TOWN3.z1 + EDGE, fine: 1 },
  { x0: TOWN4.x0 - EDGE, z0: TOWN4.z0 - EDGE, x1: TOWN4.x1 + EDGE, z1: TOWN4.z1 + EDGE, fine: 1 },
  { x0: TOWN5.x0 - 175, z0: TOWN5.z0 - 205, x1: TOWN.x1 + EDGE - 20, z1: TOWN.z0 - EDGE, fine: 0.9 },
  { x0: TOWN.x1 + EDGE - 20, z0: TOWN4.z0 - EDGE, x1: TOWN4.x0 - EDGE, z1: TOWN4.z1 + EDGE, fine: 0.7 },
  { x0: TOWN.x1 + EDGE, z0: TOWN4.z1 + EDGE, x1: TOWN2.x0 - EDGE, z1: TOWN3.z0 - EDGE, fine: 0.7 },
  { x0: TOWN.x1 + EDGE, z0: TOWN3.z0 - EDGE, x1: TOWN3.x0 - EDGE, z1: TOWN3.z1 + EDGE, fine: 0.7 },
  { x0: TOWN3.x1 + EDGE, z0: TOWN3.z0 - EDGE, x1: TOWN2.x0 - EDGE, z1: TOWN3.z1 + EDGE, fine: 0.7 },
];
const { W2: FUEL, A2: FUEL2, M3: FUEL3, R2: FUEL4, V8: FUEL5 } = STATIONS;

export function paint({ x0: left, z0: top, x1: right, z1: low, fine }, k0) {
  const k = k0 * fine;
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round((right - left) * k), Math.round((low - top) * k)];
  const g = c.getContext('2d');
  g.scale(k, k);
  g.translate(-left, -top);
  const box = (color, x0, z0, x1, z1) => {
    g.fillStyle = color;
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
  };
  box(C.land, left, top, right, low);
  box(C.sand, COAST.walk, top, COAST.water, low);
  box(C.water, COAST.water, top, right, low);
  box(C.block, TOWN2.x1, TOWN2.z0 - 8, COAST.walk, TOWN2.z1 + 8);
  box(C.path, COAST.walk, 6.8, 1866, 13.2);
  for (const r of SLIPS) line(g, Array.from({ length: 41 }, (_, i) => r.at((r.length * i) / 40)).map((p) => [p.x, p.z]), 2 * r.edge, C.street);
  for (const { rect, crop } of FIELDS) box(C[crop], ...rect);
  for (const r of TRACKS) line(g, Array.from({ length: 61 }, (_, i) => r.at((r.length * i) / 60)).map((p) => [p.x, p.z]), 2 * HALF, C.street);
  g.strokeStyle = C.street;
  g.lineWidth = 2 * HALF;
  g.lineCap = 'round';
  for (const e of EDGES) {
    if (e.highway) continue;
    g.beginPath();
    g.moveTo(NODES[e.a].x, NODES[e.a].z);
    g.lineTo(NODES[e.b].x, NODES[e.b].z);
    g.stroke();
  }
  g.fillStyle = C.hill;
  g.beginPath();
  for (const p of hillOutline()) g.lineTo(...p);
  g.fill();
  g.fillStyle = C.water;
  g.beginPath();
  g.ellipse(LAKE.x, LAKE.z, LAKE.a, LAKE.b, 0, 0, Math.PI * 2);
  g.fill();
  for (const r of ROADS) {
    const part = (s0, s1) => Array.from({ length: 81 }, (_, i) => r.at(s0 + ((s1 - s0) * i) / 80)).map((p) => [p.x, p.z]);
    line(g, part(0, r.length), 2 * r.edge, C.street);
    line(g, part(0, r.length), 1, C.block);
    if (r.tunnel) { // pale, for it runs under the hill
      g.globalAlpha = 0.55;
      line(g, part(r.tunnel[0] + 9, r.tunnel[1] - 9), 2 * r.edge, C.hill);
      g.globalAlpha = 1;
    }
  }
  for (const [w, color] of [[2 * FLYOVER.edge + 4, C.block], [2 * FLYOVER.edge, C.street]]) line(g, FLYOVER.bridge.map((s) => FLYOVER.at(s)).map((p) => [p.x, p.z]), w, color); // over the highway
  for (const [id, b] of Object.entries(BLOCK)) {
    g.beginPath();
    for (const p of blockOutline(b)) g.lineTo(...p);
    g.closePath();
    g.fillStyle = b.rural ? C.lawn : C.block;
    g.fill();
    if (YARDS[id]) box(C.yard, ...YARDS[id]);
    for (const n of b.notches) if (!n.count) box(C.yard, ...notchRect(b, n));
    for (const r of LAWNS[id] || []) box(C.lawn, ...r);
  }
  for (const i of ISLANDS) box(C.lawn, i.x - i.halfW, i.z - i.halfL, i.x + i.halfW, i.z + i.halfL);
  for (const r of [...PARK_PATHS(), ...SEA_PATHS, ...HIGH_PATHS]) box(C.path, ...r);
  for (const [color, x, z, a, b] of [[C.water, POND.x, POND.z, POND.a, POND.b], [C.water, VILLAGE_POND.x, VILLAGE_POND.z, VILLAGE_POND.a, VILLAGE_POND.b], [C.house, MILL.x, MILL.z, 5, 5], [C.path, PLAZA.x, PLAZA.z, PLAZA.r, PLAZA.r], [C.water, PLAZA.x, PLAZA.z, 3, 3], [C.block, 1877, 10, 8, 8], [C.house, 1877, 10, 3, 3]]) {
    g.beginPath();
    g.ellipse(x, z, a, b, 0, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  // the block with the car park
  box(C.lawn, -145, -175, 145, 156);
  box(C.yard, -LOT.width / 2, -LOT.depth / 2, LOT.width / 2, LOT.depth / 2);
  box(C.street, -ROAD.half, LOT.depth / 2, ROAD.half, STREET.z);
  box(C.house, SHOP.x - SHOP.width / 2, SHOP.front - SHOP.depth, SHOP.x + SHOP.width / 2, SHOP.front);
  for (const b of BUILDINGS) {
    if (!b.round) {
      box(C.house, ...b.rect);
      continue;
    }
    g.fillStyle = C.house;
    g.beginPath();
    g.arc(b.x, b.z, b.w / 2, 0, Math.PI * 2);
    g.fill();
  }
  for (const b of BLOCKS) {
    const [w, d] = b.side === 'e' || b.side === 'w' ? [b.d, b.w] : [b.w, b.d];
    box(C.house, b.x - w / 2, b.z - d / 2, b.x + w / 2, b.z + d / 2);
  }
  for (const { x, z, l, w } of WASHES) box(C.house, x - l / 2, z - w / 2, x + l / 2, z + w / 2);
  for (const { rect: [x0, z0, x1, z1] } of DECKS) {
    box('#6f8fb5', x0, z0, x1, z1);
    sign(g, (x0 + x1) / 2, (z0 + z1) / 2, 7);
  }
  for (const k2 of [FUEL.shop, FUEL.wash, FUEL2.shop, FUEL2.wash, FUEL3.shop, FUEL3.wash, FUEL4.shop, FUEL4.wash, FUEL5.shop, FUEL5.wash]) box(C.house, k2.x - k2.w / 2, k2.z - k2.d / 2, k2.x + k2.w / 2, k2.z + k2.d / 2);
  return c;
}
