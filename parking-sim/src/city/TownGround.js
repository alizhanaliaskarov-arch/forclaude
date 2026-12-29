// Streets and blocks of the city on the ground: asphalt, kerbs, sidewalks, lawns, markings.
import * as THREE from 'three';
import { ARROW, TURN_ARROW } from '../world/Roads.js';
import { flatShape, roundedRect } from '../world/geometry.js';
import { streetUV } from '../world/groundMaps.js';
import { KERB, pathsOf } from '../world/layout.js';
import { FLYOVER, HIGHWAY } from './highway.js';
import {
  BAY, BLOCK, BOX, BUILDINGS, COAST, CORNER, DIR, EDGES, HALF, ISLANDS, LANE, LAWNS, LAWN_Y, NODES, HIGH_PATHS, PARK_PATHS, PAVEMENT, PLAZA, POND, SEA_PATHS, SPOTS, STATIONS, STOP_LINE, TOWNS, WASHES, YARDS, ZEBRA, arrives,
  blockOutline, blocksOf, cornerPlates, cutRect, gateCorners, notchRect, outerKerb, townAsphalt,
} from './plan.js';

const SLAB = KERB.height - 0.02;

/** The outline moved inwards by `d` metres (the inside is on the right when walking along it). */
function inset(pts, d) {
  const n = pts.length;
  const unit = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  return pts.map((p, i) => {
    const u = unit(pts[(i - 1 + n) % n], p);
    const v = unit(p, pts[(i + 1) % n]);
    const m = [-(u[1] + v[1]) / 2, (u[0] + v[0]) / 2];
    const k = d / (m[0] * m[0] + m[1] * m[1]);
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
}

/** Flat ground with rectangular holes. */
function plate(pts, holes, y) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const [x0, z0, x1, z1] of holes) s.holes.push(new THREE.Path([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g.toNonIndexed();
}

const lawnGeometry = (g) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 10, p.getZ(i) / 10);
  return g;
};
const rectShape = ([x0, z0, x1, z1], y) => lawnGeometry(flatShape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y));

/** @returns lawns inside the blocks, to be drawn with the rest of the grass */
export function buildTownGround(paving, town = 0) {
  const soil = [];
  const { solids } = paving;

  for (const { rect, x, z, alongX, wide = 1 } of townAsphalt(town)) {
    paving.age(rect);
    paving.asphalt(rect, alongX ? (px, pz) => streetUV(px, (pz - z) * wide) : (px, pz) => streetUV(pz, (px - x) * wide));
  }

  const { rural } = TOWNS[town];
  for (const b of blocksOf(town)) {
    const line = blockOutline(b);
    if (rural) { // grass up to the edge of the asphalt
      soil.push(lawnGeometry(flatShape(line, 0.03)));
      for (const [x0, z0, x1, z1] of LAWNS[b.id]) solids.push({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: 1, y: -0.985 });
      continue;
    }
    paving.kerb(line, true);
    const lawns = LAWNS[b.id];
    const works = YARDS[b.id];
    const g = plate(inset(line, KERB.width * 0.8), works ? [works] : lawns, SLAB);
    paving.slabGeometry(g);
    if (works) paving.asphalt(works, (px, pz) => streetUV(px, 40 + (pz % 3)), 12, SLAB);
    for (const [x0, z0, x1, z1] of lawns) soil.push(rectShape([x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3], LAWN_Y));
    // what the wheels feel
    const r = CORNER;
    const corners = [[b.x0, b.z0, b.x0 + r, b.z0 + r], [b.x1 - r, b.z0, b.x1, b.z0 + r], [b.x1 - r, b.z1 - r, b.x1, b.z1], [b.x0, b.z1 - r, b.x0 + r, b.z1]];
    for (const [x0, z0, x1, z1] of cutRect([b.x0, b.z0, b.x1, b.z1], [...corners, ...b.notches.map((n) => notchRect(b, n))])) paving.step(x0, z0, x1, z1);
    for (const pts of cornerPlates(b)) solids.push({ type: 'prism', pts, h: KERB.height, slope: 0.12 });
  }

  // the far side of the ring road, with a gap where the highway comes in
  const t = TOWNS[town];
  const outer = outerKerb(t);
  if (!rural) for (const line of outer) {
    paving.kerb(line);
    paving.walk(line);
  }
  const o = [t.x0 - HALF, t.z0 - HALF, t.x1 + HALF, t.z1 + HALF];
  const w = PAVEMENT;
  if (!rural) for (const [side, z0, z1] of [['n', o[1] - w, o[1]], ['s', o[3], o[3] + w]]) {
    let from = o[0] - w;
    for (const g of t.gates.filter((q) => q.side === side)) {
      paving.step(from, z0, g.x - BOX, z1);
      from = g.x + BOX;
    }
    paving.step(from, z0, o[2] + w, z1);
  }
  if (!rural) for (const [side, x0, x1] of [['w', o[0] - w, o[0]], ['e', o[2], o[2] + w]]) {
    let from = o[1];
    for (const g of t.gates.filter((q) => q.side === side).sort((a, b) => a.z - b.z)) {
      paving.step(x0, from, x1, g.z - BOX);
      from = g.z + BOX;
    }
    paving.step(x0, from, x1, o[3]);
  }
  const [mx, mz] = [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2];
  for (const corner of [[o[0], o[1]], [o[2], o[1]], [o[0], o[3]], [o[2], o[3]]]) {
    const bend = outer.flat().filter(([x, z]) => Math.abs(x - corner[0]) < 18.01 && Math.abs(z - corner[1]) < 18.01);
    soil.push(lawnGeometry(flatShape([corner, ...bend.map(([x, z]) => [x + Math.sign(corner[0] - mx) * 0.8, z + Math.sign(corner[1] - mz) * 0.8])], 0.03)));
    if (!rural) for (let i = 0; i < bend.length - 1; i += 3) solids.push({ type: 'prism', pts: [corner, ...bend.slice(i, i + 4)], h: KERB.height, slope: 0.05 });
  }
  for (const pts of t.gates.flatMap((g) => gateCorners(t, g))) {
    if (rural) {
      soil.push(lawnGeometry(flatShape(pts, 0.03)));
      // closes the seam between this corner and the lawn of the block beside it
      const [[cx, cz], first, last] = [pts[0], pts[1], pts.at(-1)];
      const [ax, az] = [first, last].reduce((o, p) => [o[0] + p[0] - cx, o[1] + p[1] - cz], [0, 0]); // towards the junction
      const south = TOWNS[town].gates.some((g) => g.x !== undefined && Math.abs(Math.abs(g.x - cx) - BOX) < 0.1);
      const [x0, x1] = south ? [cx + Math.sign(ax) * 0.4, cx - Math.sign(ax) * 8] : [cx, cx + ax];
      const [z0, z1] = south ? [cz, cz + az] : [cz + Math.sign(az) * 0.4, cz - Math.sign(az) * 8];
      const [w, e, n, s] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)];
      soil.push(lawnGeometry(flatShape([[w, n], [e, n], [e, s], [w, s]], 0.022)));
      continue;
    }
    solids.push({ type: 'prism', pts, h: KERB.height, slope: 0.05 });
    const [[cx, cz], ...bend] = pts;
    const shape = [[cx, cz], ...bend.map(([x, z]) => [cx + (x - cx) * 0.93, cz + (z - cz) * 0.93])];
    paving.slabGeometry(flatShape(shape, SLAB - 0.004));
  }

  for (const i of ISLANDS.filter((q) => q.town === town)) {
    const line = roundedRect(i.x, i.z, i.halfW, i.halfL, 1.6);
    paving.kerb(line, true);
    soil.push(lawnGeometry(flatShape(inset(line, 0.25), LAWN_Y + 0.02)));
    paving.step(i.x - i.halfW, i.z - i.halfL, i.x + i.halfW, i.z + i.halfL);
  }

  for (const h of BUILDINGS.filter((q) => BLOCK[q.block].town === town)) {
    if (h.kind === 'flats') for (const [x0, z0, x1, z1] of pathsOf(h)) paving.slab([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], LAWN_Y + 0.02);
    if (h.kind === 'house') { // from the garden gate to the door
      const [nx, nz] = DIR[h.side];
      const [a, b] = [h.d / 2 - 0.1, h.d / 2 + 13];
      const s = 0.7;
      const pts = [[a, -s], [b, -s], [b, s], [a, s]].map(([p, q]) => [h.x + nx * p + nz * q, h.z + nz * p - nx * q]);
      const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
      const box = BLOCK[h.block];
      const [x0, x1] = [Math.max(Math.min(...xs), box.x0 + 5.7), Math.min(Math.max(...xs), box.x1 - 5.7)];
      const [z0, z1] = [Math.max(Math.min(...zs), box.z0 + 5.7), Math.min(Math.max(...zs), box.z1 - 5.7)];
      paving.slab([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], LAWN_Y + 0.02);
    }
  }
  for (const [x0, z0, x1, z1] of [PARK_PATHS(), SEA_PATHS, HIGH_PATHS, [], []][town]) paving.slab([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], LAWN_Y + 0.02);
  if (town === 1) {
    paving.slabGeometry(ring(PLAZA.x, PLAZA.z, 3, 3, PLAZA.r - 3, LAWN_Y + 0.025));
    // the promenade between the ring road and the beach
    const [x0, x1, z0, z1] = [o[2] + w - 0.05, COAST.walk, o[1] - w, o[3] + w];
    paving.slab([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], SLAB + 0.002);
    paving.step(x0, z0, x1, z1);
  } else if (!town) paving.slabGeometry(ring(POND.x, POND.z, POND.a, POND.b, 1.8, LAWN_Y + 0.025));

  markings(paving, town);
  return soil;
}

function ring(x, z, a, b, w, y) {
  const s = new THREE.Shape();
  s.absellipse(x, -z, a + w, b + w, 0, Math.PI * 2);
  const h = new THREE.Path();
  h.absellipse(x, -z, a, b, 0, Math.PI * 2);
  s.holes.push(h);
  const g = new THREE.ShapeGeometry(s, 40);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g.toNonIndexed();
}

/** @param town number of a city, or -1 for the junctions of the interchange */
export function markings(p, town) {
  // a bar in the frame of a street: `s` metres from the junction, `q` metres to the right of an arriving driver
  for (const n of NODES.filter((q) => q.town === town)) {
    for (const [leg, id] of Object.entries(n.legs)) {
      const d = DIR[leg]; // away from the junction
      const r = [d[1], -d[0]];
      const at = (s, q) => [n.x + d[0] * s + r[0] * q, n.z + d[1] * s + r[1] * q];
      const bar = (s, q, across, along) => {
        const [x, z] = at(s, q);
        if (d[0]) p.bar('white', x, z, along, across);
        else p.bar('white', x, z, across, along);
      };
      const { slip, link } = EDGES[id];
      const wide = EDGES[id].highway && !slip && !EDGES[id].road.rural;
      const site = EDGES[id].alongX && n.z === 161 && EDGES[id].length === 300;
      const heading = Math.atan2(d[0], d[1]); // an arrow for heading 0 points north, that is, at the junction from the south
      if (slip) { // one lane, and only towards the junction
        if (!arrives(n, leg)) continue;
        bar(STOP_LINE, LANE, 4.9, 0.4);
        p.shape('white', TURN_ARROW, ...at(STOP_LINE + 9, LANE), heading);
        p.shape('white', TURN_ARROW.map(([a, b]) => [-a, b]), ...at(STOP_LINE + 24, LANE), heading);
        continue;
      }
      if (n.lights) {
        const stripes = wide ? 15 : 9;
        for (let i = 0; n.town >= 0 && i < stripes; i++) bar(ZEBRA, (i - (stripes - 1) / 2) * 1.1, 0.55, 3.4);
        if (wide) {
          bar(STOP_LINE, 4.3, 7, 0.4);
          const [left, slow] = HIGHWAY.lanes;
          for (const far of [8, 26]) {
            p.shape('white', TURN_ARROW.map(([a, b]) => [-a, b]), ...at(STOP_LINE + far, left), heading);
            p.shape('white', ARROW, ...at(STOP_LINE + far, slow), heading);
          }
          continue;
        }
        bar(STOP_LINE, LANE, 4.4, 0.4);
        if (EDGES[id].road === FLYOVER) continue; // it climbs: painted together with the bridge
        bar(STOP_LINE + 6.2, 0, 0.12, 12);
        // what the lane is for
        const straight = n.legs[{ n: 's', s: 'n', e: 'w', w: 'e' }[leg]] !== undefined;
        const [x, z] = at(STOP_LINE + 8, LANE);
        if (straight) p.shape('white', ARROW, x, z, heading);
        else p.shape('white', TURN_ARROW, x, z, heading);
      } else if (n.minor === leg) {
        for (let i = 0; i < 5; i++) bar(BOX + 0.9, 0.75 + i * 0.95, 0.6, 0.35);
        bar(BOX + 6, 0, 0.12, 10);
      }
      if (site || link || EDGES[id].road?.rural) continue;
      const half = EDGES[id].length / 2;
      const from = n.lights ? STOP_LINE + 15 : n.minor === leg ? BOX + 14 : BOX + 2;
      for (let s = half - 1.5; s > from; s -= 6) if (s < half) bar(s, 0, 0.12, 3);
    }
    if (n.count === 3 && !n.lights) {
      // the main street goes straight on past the side street
      const alongX = n.minor === 'n' || n.minor === 's';
      for (let s = -10; s <= 10; s += 5) p.bar('white', n.x + (alongX ? s : 0), n.z + (alongX ? 0 : s), alongX ? 2.4 : 0.12, alongX ? 0.12 : 2.4);
    }
  }

  for (const s of SPOTS.filter((q) => q.town === town)) {
    const [fx, fz] = [Math.sin(s.yaw), Math.cos(s.yaw)];
    const alongX = Math.abs(fx) > 0.5;
    const line = (along, across, l, w) => {
      const [x, z] = [s.x + fx * along + fz * across, s.z + fz * along - fx * across];
      p.bar('white', x, z, alongX ? l : w, alongX ? w : l);
    };
    if (s.kind === 'bay') {
      if (s.index) line(-s.l / 2, 0, 0.1, 2.3);
    } else if (s.kind === 'stall') {
      line(0, -1.3, 5, 0.1);
      if (s.index === s.of - 1) line(0, 1.3, 5, 0.1);
      if (s.index === 0) line(0, 1.3, 5, 0.1);
    }
  }
  for (const b of blocksOf(town)) {
    for (const n of b.notches) {
      if (!n.count) continue;
      const [x, z] = { n: [n.at, b.z0 + 0.05], s: [n.at, b.z1 - 0.05], w: [b.x0 + 0.05, n.at], e: [b.x1 - 0.05, n.at] }[n.side];
      const l = n.count * BAY.length + 0.5;
      const alongX = n.side === 'n' || n.side === 's';
      for (let k = -l / 2 + 0.5; k < l / 2; k += 2) p.bar('white', x + (alongX ? k : 0), z + (alongX ? 0 : k), alongX ? 1 : 0.1, alongX ? 0.1 : 1);
    }
  }
  if (town < 0 || TOWNS[town].rural) return;
  const FUEL = STATIONS[['W2', 'A2', 'M3', 'R2'][town]];
  for (const q of FUEL.pumps) {
    for (const s of [-1, 1]) for (const k of [-1.25, 1.25]) p.bar('yellow', q.x + s * 2.15 + k, q.z, 0.1, 5.6);
  }
  const shop = FUEL.wash;
  p.bar('yellow', shop.x + shop.w / 2 + 3, shop.z, 5, 0.1);
  if (!WASHES[town]) return;
  // the way through the car wash: in from the street, round at the back, out by the second gate
  const { x, z, l } = WASHES[town];
  for (const at of [x + l / 2 + 9, x + l / 2 + 3.5]) p.shape('white', ARROW, at, z, -Math.PI / 2);
  p.shape('white', ARROW, x - l / 2 - 8, z + 8, Math.PI);
  p.shape('white', ARROW, x + 4, z + 15.5, Math.PI / 2);
  for (const s of [-1, 1]) p.bar('yellow', x + l / 2 + 4, z + s * 1.7, 7, 0.1);
}
