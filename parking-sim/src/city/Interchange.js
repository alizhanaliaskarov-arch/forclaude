// The interchange as one sees it: slip roads, the flyover on its banks and pillars, the road to the works.
import * as THREE from 'three';
import { sweep, worldUV } from '../world/geometry.js';
import { streetUV } from '../world/groundMaps.js';
import { PAINT_Y } from '../world/Paving.js';
import { KERB } from '../world/layout.js';
import { BOX, STOP_LINE, roundCorner } from './plan.js';
import { CROSS, FLYOVER, HIGHWAY, LINKS, SLIPS } from './highway.js';
import { beside, raise, roadSolids, strip } from './HighwayScene.js';
import { banks } from './LakeAndHill.js';
import { markings } from './TownGround.js';

const BEAM = [[-0.05, 0.44], [-0.09, 0.52], [-0.05, 0.6], [-0.09, 0.68], [-0.05, 0.76], [0.05, 0.76], [0.05, 0.44], [-0.05, 0.44]];
const [B0, B1] = FLYOVER.bridge;
const LOW = [CROSS.south, CROSS.north]; // z of the two junctions
/** Triangles between two lines of points, seen from above. */
function between(a, b, y) {
  const pos = [];
  for (let i = 1; i < a.length; i++) for (const [x, z] of [a[i - 1], b[i - 1], b[i], a[i - 1], b[i], a[i]]) pos.push(x, y, z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
/** A line of points beside a slip road that never reaches into the highway itself. */
function edgeOf(road, q, s0, s1, limit = HIGHWAY.edge) {
  return beside(road, q, s0, s1, 4).map(([x, z]) => {
    const p = HIGHWAY.near(x, z);
    if (p.q * road.k >= limit) return [x, z];
    const m = HIGHWAY.at(p.s, road.k * limit);
    return [m.x, m.z];
  });
}
const surface = (paving, g, near, wide = 1.47) => {
  const p = g.attributes.position;
  const wear = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const { s, q } = near(p.getX(i), p.getZ(i));
    g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
    wear.set(streetUV(s, Math.max(-5.8, Math.min(5.8, q * wide))), i * 2);
  }
  g.setAttribute('aWear', new THREE.BufferAttribute(wear, 2));
  paving.add('asphalt', g);
};

/** @returns soil for the lawn */
export function buildInterchangeGround(paving) {
  const { solids } = paving;
  const white = (g) => paving.add('white', worldUV(g, 2.3));
  // slip roads
  for (const r of SLIPS) {
    surface(paving, between(edgeOf(r, -r.edge, 0, r.length), edgeOf(r, r.edge, 0, r.length), 0), r.near, 1.6);
    for (let s = 0; s < r.length; s += 7) {
      const p = r.at(s + 3.5);
      solids.push({ type: 'box', x: p.x, z: p.z, w: 2 * r.edge, d: 8.4, h: 1, y: -1, rot: p.yaw });
    }
    const outer = r.k; // the side away from the highway, as q
    const whole = [0, r.length].map((o) => r.place(o)).sort((a, b) => a - b);
    white(strip(r, outer * 2.95 - 0.08, outer * 2.95 + 0.08, ...whole, PAINT_Y, 5));
    // towards the highway the line begins where the two part; before that broad dashes lie between them
    const apart = partsAt(r);
    const own = [r.place(apart), r.place(r.length)].sort((a, b) => a - b);
    white(strip(r, -outer * 2.95 - 0.08, -outer * 2.95 + 0.08, ...own, PAINT_Y, 5));
    const [h0, h1] = [r.meets, HIGHWAY.near(...point(r, apart)).s].sort((a, b) => a - b);
    for (let s = h0 + 4; s < h1 - 4; s += 7) white(strip(HIGHWAY, r.k * 7.75 - 0.15, r.k * 7.75 + 0.15, s, s + 3.5, PAINT_Y, 4));
    // stripes on the wedge between the two
    for (let i = 0; i < 7; i++) {
      const o = apart + 1.5 + i * 2.6;
      const a = r.at(r.place(o), -outer * 3.1);
      const h = HIGHWAY.near(a.x, a.z);
      const w = h.q * r.k - 7.9;
      if (w < 0.5) continue;
      const m = HIGHWAY.at(h.s, r.k * (7.9 + w / 2));
      if (w < 5) paving.bar('white', m.x, m.z, w + 0.3, 0.55, m.yaw + r.k * (r.side < 0 ? 0.55 : -0.55));
    }
  }

  // the road to the works and the flyover
  for (const r of LINKS) {
    const [s0, s1] = [BOX, r.length - BOX];
    for (const [a, b] of [[-r.edge, -2.5], [-2.5, 0], [0, 2.5], [2.5, r.edge]]) surface(paving, strip(r, a, b, s0, s1, 0, 4), r.near, 1);
    roadSolids(paving, r, s0, s1);
    for (const k of [-1, 1]) white(strip(r, k * 4.9 - 0.08, k * 4.9 + 0.08, s0, s1, PAINT_Y, 4));
    if (r.bridge) { // nobody overtakes up there
      for (const k of [-0.12, 0.12]) white(strip(r, k - 0.05, k + 0.05, STOP_LINE + 0.4, r.length - STOP_LINE - 0.4, PAINT_Y, 4));
    } else for (let s = STOP_LINE + 14; s < r.length - STOP_LINE - 14; s += 6) white(strip(r, -0.06, 0.06, s, s + 3, PAINT_Y, 4));
  }

  // the junctions
  for (const z of LOW) {
    const x = CROSS.x;
    paving.asphalt([x - BOX, z - BOX, x + BOX, z + BOX], (px, pz) => streetUV(px, (pz - z) * 0.36));
    paving.age([x - BOX, z - BOX, x + BOX, z + BOX]);
    const lane = z === CROSS.south ? 2.5 : -2.5;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const b = BOX - (sz * lane + SLIPS[0].edge); // to the edge of the slip road
        const pts = roundCorner(x + sx * BOX, z + sz * BOX, -sx * (BOX - LINKS[0].edge), -sz * b);
        const line = pts.slice(1);
        paving.kerb(sx * sz > 0 ? line : [...line].reverse());
        const [[cx, cz], ...bend] = pts;
        const g = new THREE.ShapeGeometry(new THREE.Shape([[cx, cz], ...bend.map(([u, v]) => [cx + (u - cx) * 0.95, cz + (v - cz) * 0.95])].map(([u, v]) => new THREE.Vector2(u, -v))));
        g.rotateX(-Math.PI / 2);
        g.translate(0, KERB.height - 0.024, 0);
        paving.slabGeometry(g.toNonIndexed());
        solids.push({ type: 'prism', pts, h: KERB.height, slope: 0.05 });
      }
    }
  }
  markings(paving, -1);
  return [banks(FLYOVER, 15)];
}

const point = (r, out) => {
  const p = r.at(r.place(out));
  return [p.x, p.z];
};
/** How far from its highway end a slip road has left the highway behind. */
export function partsAt(r) {
  for (let o = 60; o < r.length; o += 1) {
    const p = r.at(r.place(o), -r.k * r.edge);
    if (HIGHWAY.near(p.x, p.z).q * r.k > HIGHWAY.edge + 0.6) return o;
  }
  return r.length;
}

/** Pillars, walls, rails, lamps and signs. @param props Props, already writing into the batches of this place */
export function furnishInterchange(props, panels) {
  const { matte, metal } = props.b;
  const { solids } = props;
  const road = FLYOVER;
  const e = road.edge + 0.6;
  // the deck: a slab with four beams below
  const profile = [[-e, -0.03], [-e, -0.6]];
  for (const q of [-4.4, -1.5, 1.5, 4.4]) profile.push([q - 0.45, -0.6], [q - 0.35, -1.2], [q + 0.35, -1.2], [q + 0.45, -0.6]);
  profile.push([e, -0.6], [e, -0.03]);
  matte.add(raise(road, sweep(beside(road, 0, B0 - 0.4, B1 + 0.4, 3), profile.reverse())), 0xb8b5ac);
  for (const k of [-1, 1]) {
    // parapets on the bridge, a rail along the banks
    matte.add(raise(road, sweep(beside(road, k * (e - 0.2), B0 - 3, B1 + 3, 3), [[-0.2, -0.04], [-0.2, 0.75], [0.2, 0.75], [0.2, -0.04]].reverse())), 0xcfccc4);
    for (let s = B0 - 2; s <= B1 + 2; s += 2) {
      const p = road.at(s, k * (e - 0.2));
      metal.pole(0x2a6fb0, p.x, p.y + 0.74, p.z, 0.035, 0.42, 6);
    }
    for (const up of [0.95, 1.15]) {
      const [a, b] = [road.at(B0 - 3, k * (e - 0.2)), road.at(B1 + 3, k * (e - 0.2))];
      const mid = road.at((B0 + B1) / 2, k * (e - 0.2));
      metal.bar(0x2a6fb0, [a.x, a.y + up, a.z], [mid.x, mid.y + up, mid.z], 0.03, 6);
      metal.bar(0x2a6fb0, [mid.x, mid.y + up, mid.z], [b.x, b.y + up, b.z], 0.03, 6);
    }
  }
  for (const r of LINKS) {
    const [s0, s1] = [BOX + 3, r.length - BOX - 3];
    for (const k of [-1, 1]) rail(props, r, k * r.rail, s0, s1);
    for (let s = s0 + 9, i = 0; s < s1 - 4; s += 27, i++) {
      if (r.bridge && s > B0 - 4 && s < B1 + 4) continue;
      const k = i % 2 ? 1 : -1;
      const p = r.at(s, k * (r.edge + 0.35));
      props.lamp(p.x, p.z, p.y - 0.05, [[-k, 0]], 8.5);
    }
  }
  // walls where the banks end, wings along their slopes, pillars between the carriageways and beside them
  for (const [s, k] of [[B0, 1], [B1, -1]]) {
    const y = road.y(s);
    const m = road.at(s);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-e - 1.7 * y - 0.5, -0.6], [e + 1.7 * y + 0.5, -0.6], [e + 0.1, y - 0.06], [-e - 0.1, y - 0.06]].map((p) => new THREE.Vector2(...p))), { depth: 0.8, bevelEnabled: false });
    g.translate(0, 0, -0.4);
    matte.add(g, 0xa9a69d, m.x, 0, m.z - 0.3 * k);
    solids.push({ type: 'box', x: m.x, z: m.z - 0.3 * k, w: 2 * e + 8, d: 0.9, h: y - 1.2, wall: true });
  }
  const pier = HIGHWAY.at(CROSS.s).yaw;
  for (const q of [-11.6, 0, 11.6]) {
    const z = CROSS.z + q;
    const y = road.y(CROSS.south - z);
    matte.box(0xb1aea5, CROSS.x, y - 1.95, z, 11.4, 0.78, 1.1, q ? 0 : pier - Math.PI / 2);
    for (const dx of [-4.2, 0, 4.2]) {
      const zz = q ? z : HIGHWAY.at(HIGHWAY.near(CROSS.x + dx, z).s).z;
      matte.pole(0xb1aea5, CROSS.x + dx, -0.05, zz, q ? 0.45 : 0.36, y - 1.85, 16);
      if (q) for (const [h, c] of [[0.1, 0xffc928], [0.5, 0x1b1d20], [0.9, 0xffc928]]) matte.pole(c, CROSS.x + dx, h, zz, 0.465, 0.4, 16);
      solids.push({ type: 'pole', x: CROSS.x + dx, z: zz, r: 0.45, h: y - 1.9 });
    }
  }

  for (const r of SLIPS) {
    const apart = partsAt(r);
    // rails: outside along the whole way, inside once the two roads have parted
    const span = (a, b) => [r.place(a), r.place(b)].sort((p, q) => p - q);
    rail(props, r, r.k * (r.rail + 0.15), ...span(12, r.length - 6));
    rail(props, r, -r.k * (r.rail + 0.15), ...span(apart + 14, r.length - 6));
    // the nose between them: a cushion with arrows
    const n = r.at(r.place(apart + 16), -r.k * (r.edge + 0.9));
    const face = n.yaw + (r.side < 0 ? Math.PI : 0); // towards the wedge's tip
    matte.pole(0xffc928, n.x, -0.05, n.z, 0.75, 1.0, 14);
    matte.pole(0x1b1d20, n.x, 0.3, n.z, 0.765, 0.25, 14);
    solids.push({ type: 'pole', x: n.x, z: n.z, r: 0.75, h: 1 });
    for (let o = r.off ? 100 : 60, i = 0; o < r.length - 22; o += 32, i++) {
      const p = r.at(r.place(o), r.k * (r.edge + 1.1));
      const m = r.at(r.place(o));
      const l = Math.hypot(m.x - p.x, m.z - p.z);
      props.lamp(p.x, p.z, -0.05, [[(m.x - p.x) / l, (m.z - p.z) / l]], 8.5);
    }
    if (r.off) {
      const [fx, fz] = [Math.sin(face), Math.cos(face)];
      const [ux, uz] = [Math.cos(face), -Math.sin(face)];
      const [bx, bz] = [n.x - fx * 1.6, n.z - fz * 1.6];
      for (const s of [-1, 1]) metal.pole(0x8f959b, bx + ux * s * 1.1, -0.06, bz + uz * s * 1.1, 0.06, 4.2, 8);
      matte.box(0x5a6066, bx + fx * 0.07, 2.35, bz + fz * 0.07, 3.3, 1.7, 0.05, face);
      panels.add(r.k > 0 ? 'exitEast' : 'exitWest', bx + fx * 0.11, 3.2, bz + fz * 0.11, 3.24, 1.62, face);
      const q = r.at(r.place(r.length - 70), r.k * (r.edge + 0.9));
      props.sign('speed40', q.x, q.z, q.yaw + (r.back ? 0 : Math.PI), { y: -0.06 });
    }
  }
  // who enters the works
  const [x, z] = [CROSS.x - LINKS[2].edge - 2.6, -245 + BOX + 9];
  for (const s of [-1, 1]) metal.pole(0x8f959b, x + s * 1, -0.06, z, 0.05, 3.1, 8);
  matte.box(0x5a6066, x, 1.75, z + 0.06, 3, 1.5, 0.05);
  panels.add('town4', x, 2.5, z + 0.1, 2.94, 1.46, 0);
  solids.push({ type: 'pole', x, z, r: 0.9, h: 2.5 });
}

/** A guard rail along a road, with what stops a car. */
function rail({ b: { matte, metal }, solids }, road, q, s0, s1) {
  if (s1 - s0 < 4) return;
  metal.add(raise(road, sweep(beside(road, q, s0, s1), BEAM)), 0xaab0b5);
  const n = Math.round((s1 - s0) / 4);
  const at = (i) => road.at(s0 + ((s1 - s0) * i) / n, q);
  for (let i = 0; i <= n; i++) {
    const p = at(i);
    metal.box(0x8f959b, p.x, p.y - 0.08, p.z, 0.1, 0.8, 0.14, p.yaw);
    if (i % 6 === 3) matte.box(0xffe9c0, p.x, p.y + 0.78, p.z, 0.06, 0.09, 0.06, p.yaw);
    if (!i) continue;
    const o = at(i - 1);
    solids.push({ type: 'box', x: (p.x + o.x) / 2, z: (p.z + o.z) / 2, w: 0.24, d: Math.hypot(p.x - o.x, p.z - o.z) + 0.1, h: 0.84, y: (p.y + o.y) / 2, rot: Math.atan2(p.x - o.x, p.z - o.z) });
  }
}
