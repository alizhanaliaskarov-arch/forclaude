// Small geometry kit: many simple shapes with their own colours packed into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const color = new THREE.Color();

export class Batch {
  constructor() {
    this.parts = [];
  }

  /** Adds any geometry, moved to (x, y, z) and turned by (rx, ry, rz). */
  add(geo, hex, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();
    m4.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), one);
    g.applyMatrix4(m4);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    color.set(hex);
    for (let i = 0; i < n; i++) color.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(g);
    return this;
  }

  /** Box centred on (x, z), standing on y. */
  box(hex, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    return this.add(g, hex, x, y, z, ry, rx, rz);
  }

  /** Upright cylinder standing on y. */
  pole(hex, x, y, z, r, h, seg = 8, rTop = r) {
    const g = new THREE.CylinderGeometry(rTop, r, h, seg);
    g.translate(0, h / 2, 0);
    return this.add(g, hex, x, y, z);
  }

  /** Round bar between two points. */
  bar(hex, a, b, r, seg = 6) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize()));
    return this.add(g, hex, ...a);
  }

  /** A copy of a finished geometry (made by another Batch), turned and moved into place. */
  stamp(geo, x, y, z, ry = 0) {
    const g = geo.clone();
    m4.compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(0, ry, 0)), one);
    g.applyMatrix4(m4);
    this.parts.push(g);
    return this;
  }

  /** Everything collected so far as one geometry. */
  geometry() {
    if (!this.parts.length) this.add(new THREE.PlaneGeometry(0.001, 0.001), 0); // nothing in it: a speck
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }

  mesh(material, name, { cast = true, receive = true, uvSize = 0 } = {}) {
    const geo = this.geometry();
    if (uvSize) worldUV(geo, uvSize);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

/** Makes uvs from world position, picking the plane each face looks along; `size` metres per tile. */
export function worldUV(geo, size) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (ay >= ax && ay >= az) uv.set([p.getX(i) / size, -p.getZ(i) / size], i * 2);
    else if (ax > az) uv.set([p.getZ(i) / size, p.getY(i) / size], i * 2);
    else uv.set([p.getX(i) / size, p.getY(i) / size], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/**
 * Sweeps a profile along a polyline on the ground, with mitred corners.
 * Walking east, positive offsets lie to the south; list the profile from the path outwards.
 * @param pts [[x, z], ...] @param profile [[offset, height], ...]
 */
export function sweep(pts, profile, closed = false) {
  const n = pts.length;
  const rings = [];
  let along = 0;
  const count = closed ? n + 1 : n;
  for (let k = 0; k < count; k++) {
    const i = k % n;
    const p = pts[i];
    const a = closed || i > 0 ? pts[(i - 1 + n) % n] : p;
    const b = closed || i < n - 1 ? pts[(i + 1) % n] : p;
    const d1 = norm(p[0] - a[0], p[1] - a[1]) || norm(b[0] - p[0], b[1] - p[1]);
    const d2 = norm(b[0] - p[0], b[1] - p[1]) || d1;
    let nx = -(d1[1] + d2[1]) / 2;
    let nz = (d1[0] + d2[0]) / 2;
    const l2 = nx * nx + nz * nz;
    nx /= l2;
    nz /= l2;
    if (k > 0) along += Math.hypot(p[0] - pts[(k - 1) % n][0], p[1] - pts[(k - 1) % n][1]);
    rings.push({ p, nx, nz, along });
  }
  const pos = [];
  const uv = [];
  const lens = [0];
  for (let j = 1; j < profile.length; j++) lens.push(lens[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  const point = (r, j) => [r.p[0] + r.nx * profile[j][0], profile[j][1], r.p[1] + r.nz * profile[j][0]];
  for (let k = 0; k < rings.length - 1; k++) {
    const [r, s] = [rings[k], rings[k + 1]];
    for (let j = 0; j < profile.length - 1; j++) {
      const quad = [[r, j], [s, j + 1], [s, j], [r, j], [r, j + 1], [s, j + 1]];
      for (const [ring, jj] of quad) {
        pos.push(...point(ring, jj));
        uv.push(ring.along, lens[jj]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function norm(x, z) {
  const l = Math.hypot(x, z);
  return l > 1e-9 ? [x / l, z / l] : null;
}

/** Outline of a rectangle with rounded corners, clockwise seen from above: [[x, z], ...]. */
export function roundedRect(cx, cz, halfW, halfL, r, steps = 5) {
  const pts = [];
  for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) {
    for (let i = 0; i <= steps; i++) {
      const a = ((from + (90 * i) / steps) * Math.PI) / 180;
      pts.push([cx + sx * (halfW - r) + Math.cos(a) * r, cz + sz * (halfL - r) + Math.sin(a) * r]);
    }
  }
  return pts;
}

/** Flat polygon from an outline, facing up at height y. */
export function flatShape(pts, y) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g.toNonIndexed();
}
