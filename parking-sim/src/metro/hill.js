// The wooded hill in the north and the tunnel through it: its shape, its walls and what is drawn of it.
import * as THREE from 'three';
import { GRASS_Y } from '../physics/PhysicsWorld.js';
import { beside, strip } from '../city/HighwayScene.js';
import { sweep } from '../world/geometry.js';
import { ROADS } from './map.js';

const road = ROADS.find((r) => r.id === 'k1');
const { path } = road;
/** Metres along the road: where the hill begins and ends, where the tunnel does; half its width, its height. */
export const HILL = { s0: 105, s1: 435, t0: 160, t1: 380, wide: 88, height: 36, cut: 7.4 };
const INSIDE = 6.6; // half width of the tunnel
const SPRING = 3.7; // where the vault begins
const RISE = 3.1;
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Height of the hill; `open` leaves the cutting in front of the portals free. */
export function hillAt(s, q, open = s < HILL.t0 || s > HILL.t1) {
  const along = smooth((s - HILL.s0) / 120) * smooth((HILL.s1 - s) / 120);
  const across = Math.max(0, 1 - (q / HILL.wide) ** 2) ** 2;
  const rough = 1 + 0.1 * Math.sin(s * 0.05 + q * 0.09) + 0.07 * Math.sin(q * 0.13 - s * 0.03);
  return HILL.height * along * across * rough * (open ? smooth((Math.abs(q) - HILL.cut) / 16) : 1);
}
/** The ground it stands on, for whatever wants to be built there. */
export const HILL_GROUND = { ...path.at((HILL.s0 + HILL.s1) / 2), w: 2 * HILL.wide, d: HILL.s1 - HILL.s0 };

/** Where a point is, or null when it is far from the hill. */
const place = (x, z) => {
  if (Math.hypot(x - HILL_GROUND.x, z - HILL_GROUND.z) > 260) return null;
  return path.near(x, z);
};
/** 0..1: how deep in the tunnel. */
export function inTunnel(x, z, y = 0) {
  const p = y < 7 && place(x, z);
  return p && Math.abs(p.q) < INSIDE ? Math.min(1, Math.max(0, Math.min(p.s - HILL.t0, HILL.t1 - p.s) / 14)) : 0;
}
/** 0..1: how much a camera behind a car has to stay low. */
export function lowRoof(x, z) {
  const p = place(x, z);
  return p && Math.abs(p.q) < INSIDE + 1 ? Math.min(1, Math.max(0, Math.min(p.s - HILL.t0, HILL.t1 - p.s) / 14 + 2)) : 0;
}

const steps = (a, b, d) => {
  const n = Math.round((b - a) / d);
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};
/** The hill as corners and triangles: two cuttings and what lies over the tunnel. */
function net(d) {
  const points = [];
  const index = [];
  const { s0, s1, t0, t1, cut, wide } = HILL;
  const side = steps(cut, wide, d);
  for (const [a, b, open] of [[s0, t0, true], [t0, t1, false], [t1, s1, true]]) {
    for (const qs of open ? [side.map((q) => -q).reverse(), side] : [steps(-wide, wide, d)]) {
      const base = points.length / 3;
      const n = qs.length;
      const ss = steps(a, b, d);
      for (const s of ss) for (const q of qs) {
        const p = path.at(s, q);
        points.push(p.x, GRASS_Y - 0.03 + hillAt(s, q, open), p.z);
      }
      for (let i = 1; i < ss.length; i++) for (let j = 1; j < n; j++) {
        const [k, l, m, o] = [(i - 1) * n + j - 1, i * n + j - 1, i * n + j, (i - 1) * n + j].map((v) => base + v);
        index.push(k, m, l, k, o, m);
      }
    }
  }
  return { points, index };
}
export function hillSoil() {
  const { points, index } = net(5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap((_, i) => (i % 3 ? [] : [points[i] / 10, points[i + 2] / 10])), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** For the wheels and the camera: the slopes, the walls of the tunnel, the faces of the portals. */
export function hillSolids() {
  const { points, index } = net(6);
  const out = [{ type: 'land', points: new Float32Array(points), index: new Uint32Array(index), x: 0, z: 0 }];
  const { t0, t1 } = HILL;
  for (let s = t0; s < t1; s += 20) for (const k of [-1, 1]) {
    const p = path.at(s + 10, k * (INSIDE + 0.3));
    out.push({ type: 'box', x: p.x, z: p.z, w: 0.6, d: 20.2, h: 4.4, rot: p.yaw, wall: true });
  }
  for (const s of [t0, t1]) for (const k of [-1, 1]) {
    const p = path.at(s, k * (INSIDE + 6.5));
    out.push({ type: 'box', x: p.x, z: p.z, w: 13, d: 1, h: 7, rot: p.yaw, wall: true });
  }
  return out;
}

const arch = (grow = 0) => { // [q, y] from one foot over the top to the other
  const pts = [[-INSIDE - grow, -0.1], [-INSIDE - grow, SPRING]];
  for (let i = 1; i < 14; i++) {
    const a = Math.PI - (i / 14) * Math.PI;
    pts.push([Math.cos(a) * (INSIDE + grow), SPRING + Math.sin(a) * (RISE + grow)]);
  }
  return [...pts, [INSIDE + grow, SPRING], [INSIDE + grow, -0.1]];
};

/** Vault, lights and portals. @returns {lamps: a mesh that always shines, covered: circles without sky, lights} */
export function furnishHill(matte, metal, boards) {
  const { t0, t1 } = HILL;
  const line = beside(path, 0, t0 - 0.7, t1 + 0.7, 5);
  matte.add(sweep(line, arch().reverse()), 0xc4c1b8);
  matte.add(sweep(line, arch(0.5)), 0x8f8c84); // keeps the sun out
  const covered = [];
  for (let s = t0 + 6; s < t1 - 4; s += 4) covered.push({ ...path.at(s), r: 8 });
  const strips = [];
  for (const k of [-1, 1]) {
    const at = beside(path, k * (INSIDE - 0.04), t0, t1, 5);
    const band = (y0, y1, colour) => matte.add(sweep(at, k > 0 ? [[0, y0], [0, y1]] : [[0, y1], [0, y0]]), colour);
    band(0.4, 2.9, 0xe6e8e4);
    band(2.9, 3.06, 0xc9862b);
    matte.add(strip(path, k > 0 ? road.edge : -INSIDE, k > 0 ? INSIDE : -road.edge, t0 - 0.5, t1 + 0.5, 0.03, 5), 0x9a978e);
    for (let s = t0 + 5; s < t1 - 6; s += 6) {
      const [a, b] = [path.at(s, k * (INSIDE - 0.25)), path.at(s + 6, k * (INSIDE - 0.25))];
      metal.bar(0x7a8086, [a.x, 3.75, a.z], [b.x, 3.75, b.z], 0.06, 5);
    }
    for (let s = t0 + 40; s < t1 - 20; s += 46) {
      const p = path.at(s, k * (INSIDE - 0.06));
      matte.box(0x1f8a4c, p.x, 0, p.z, 0.1, 2.1, 1.1, p.yaw); // way out
    }
    for (let s = t0 + 3; s < t1 - 2; s += 6) {
      const p = path.at(s, k * 2.6);
      strips.push([p, k]);
      metal.box(0x8f959b, p.x, 6.24, p.z, 0.46, 0.16, 3.4, p.yaw);
    }
  }
  const lampGeometry = [];
  for (const [p] of strips) lampGeometry.push(new THREE.BoxGeometry(0.32, 0.08, 3.2).rotateY(p.yaw).translate(p.x, 6.2, p.z));

  for (const [s, k] of [[t0, -1], [t1, 1]]) { // portals
    const m = path.at(s);
    const right = path.at(s, 1);
    const [rx, rz] = [right.x - m.x, right.z - m.z];
    const top = [];
    for (let q = -21; q <= 21; q += 1.5) top.push([q, Math.max(hillAt(s, q, false) + 0.7, 8.2 - Math.abs(q) * 0.05)]);
    // in the frame of the shape +x points to the left of the way
    const shape = new THREE.Shape([[-21, -0.5], ...top.map(([q], i) => [q, top[top.length - 1 - i][1]]), [21, -0.5]].map((p) => new THREE.Vector2(...p)));
    shape.holes.push(new THREE.Path(arch(-0.15).map((p) => new THREE.Vector2(...p))));
    matte.add(new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false }).translate(0, 0, k > 0 ? -0.1 : -0.8), 0xbab7ae, m.x, 0, m.z, m.yaw);
    const face = (d) => [m.x + Math.sin(m.yaw) * d * k, m.z + Math.cos(m.yaw) * d * k];
    const [cx, cz] = face(0.95);
    const ring = arch(0.3);
    for (let i = 1; i < ring.length; i++) matte.bar(0xd8d5cc, [cx + rx * ring[i - 1][0], ring[i - 1][1], cz + rz * ring[i - 1][0]], [cx + rx * ring[i][0], ring[i][1], cz + rz * ring[i][0]], 0.3, 8);
    const [tx, tz] = face(0.4);
    for (let i = 1; i < top.length; i++) {
      const [a, b] = [top[i - 1], top[i]].map(([q, y]) => [tx + rx * q, y, tz + rz * q]);
      matte.bar(0xd8d5cc, a, b, 0.28, 6);
      metal.bar(0x6d757c, [a[0], a[1] + 1.1, a[2]], [b[0], b[1] + 1.1, b[2]], 0.04, 5);
      metal.pole(0x6d757c, a[0], a[1], a[2], 0.04, 1.1, 5);
    }
    boards.add('tunnel', ...[face(1.02)[0], 7.7, face(1.02)[1]], 9, 2.25, m.yaw + (k > 0 ? 0 : Math.PI));
  }
  return { lampGeometry, covered };
}
