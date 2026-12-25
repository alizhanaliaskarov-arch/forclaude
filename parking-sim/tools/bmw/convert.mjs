// Turns the downloaded "2021 BMW M4 Competition" by Ricy (see CREDITS.md) into the model the game
// drives: real size, the game's surfaces by name, doors, bonnet and boot numbered, wheels upright.
// Run: node tools/bmw/convert.mjs FOLDER_WITH_scene.gltf
// Writes public/models/bmw.glb. The few pictures it uses are in src/vehicle/bmwPictures.js.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

globalThis.self ??= globalThis;
const dir = process.argv[2].replace(/\/?$/, '/');
const gltf = JSON.parse(readFileSync(dir + 'scene.gltf', 'utf8'));
const LENGTH = 4.794;

// ---- read: every primitive in the axes of the car (+x left, +y up, +z ahead)
for (const m of gltf.materials) for (const k of ['pbrMetallicRoughness', 'extensions', 'emissiveTexture', 'normalTexture', 'occlusionTexture']) delete m[k];
delete gltf.textures;
delete gltf.images;
delete gltf.buffers[0].uri;
const chunk = (data, type, fill) => {
  const pad = Buffer.alloc((4 - (data.length % 4)) % 4, fill);
  const h = Buffer.alloc(8);
  h.writeUInt32LE(data.length + pad.length, 0);
  h.writeUInt32LE(type, 4);
  return Buffer.concat([h, data, pad]);
};
/** A .glb file from its description and its data. */
const glb = (json, data) => {
  const rest = Buffer.concat([chunk(Buffer.from(JSON.stringify(json)), 0x4e4f534a, 32), chunk(data, 0x4e4942, 0)]);
  const h = Buffer.alloc(12);
  h.writeUInt32LE(0x46546c67, 0);
  h.writeUInt32LE(2, 4);
  h.writeUInt32LE(12 + rest.length, 8);
  return Buffer.concat([h, rest]);
};
const file = glb(gltf, readFileSync(dir + 'scene.bin'));
const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
scene.updateMatrixWorld(true);
const parts = [];
scene.traverse((m) => {
  if (!m.isMesh) return;
  const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  if (m.matrixWorld.determinant() < 0) for (let i = 0, a = g.index.array; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]];
  parts.push({ object: m.name.replace(/_Material.*/, ''), mat: +m.material.name.match(/(\d+)$/)[1], g });
});
const all = new THREE.Box3();
for (const p of parts) all.union(new THREE.Box3().setFromBufferAttribute(p.g.attributes.position));
const K = LENGTH / (all.max.z - all.min.z);
const shift = new THREE.Matrix4().makeScale(K, K, K).multiply(new THREE.Matrix4().makeTranslation(0, -all.min.y, -(all.max.z + all.min.z) / 2));
for (const p of parts) {
  p.g.applyMatrix4(shift);
  p.box = new THREE.Box3().setFromBufferAttribute(p.g.attributes.position);
}
const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(shift); // from the numbers of the original
if (process.argv[3] === 'list') {
  for (const p of parts) console.log(p.object, '|', p.mat, p.g.index.count / 3, ...[p.box.min, p.box.max].map((v) => v.toArray().map((n) => n.toFixed(2)).join(' ')));
  process.exit(0);
}

// ---- what is what
const named = (p, re) => re.test(p.object);
const WHEEL = [751, 752, 753, 408, 773, 774];
const isWheel = (p) => WHEEL.includes(p.mat) || (Math.abs(p.box.getCenter(new THREE.Vector3()).x) > 0.68 && p.box.max.y < 0.5 && p.box.max.x - p.box.min.x < 0.35 && [694, 697, 362, 717].includes(p.mat));
const INNER = /dash|seat|steer|interior|box003|visor|plds|plane003|object002/i;

/** Which door, lid or none; what the surface is called in the game. null = left out */
function surface(p) {
  const { mat, box } = p;
  const door = p.panel === 1 || p.panel === 2;
  const c = box.getCenter(new THREE.Vector3());
  const outer = !p.inner && !door;
  switch (mat) {
    case 692: return 'paint';
    case 694: return p.inner ? 'm_gloss' : 'trim';
    case 697: return p.inner ? 'm_black' : 'trim';
    case 698: return 'm_carbon';
    case 695: case 802: return 'm_silver';
    case 696: return 'reverse_light';
    case 699: return p.inner ? null : 'glass';
    case 700: return 'm_alu';
    case 701: return c.z < -1.5 ? 'reverse_light' : 'chrome';
    case 706: return !outer ? 'm_dark' : c.y > 0.6 && box.min.y > 0.55 ? 'trim' : 'wheelwell';
    case 707: return 'trim';
    case 708: return 'lens';
    case 161: case 716: return 'drl';
    case 718: return 'm_laser';
    case 717: return named(p, /glsslight/i) ? 'headlight' : named(p, /tail/i) ? 'trim' : 'chrome';
    case 279: return 'm_black';
    case 739: return 'taillight';
    case 738: return 'reflector';
    case 740: return 'brake_light';
    case 775: return p.inner ? null : c.z > 0 ? 'lamp_glass' : 'tail_glass';
    case 776: return null; // eight thousand faces inside the lamps, smaller than a pixel
    case 362: case 538: case 574: return 'm_badge';
    case 786: case 787: case 790: return 'chrome';
    case 801: return 'trim';
    case 803: return 'm_blue';
    case 804: return 'm_navy';
    case 805: return 'm_red';
    case 826: return null; // a number plate of the game takes its place
    case 847: return 'm_perforated';
    case 848: return 'm_suede';
    case 849: return 'm_leather';
    case 850: return p.box.max.y > 1.3 && p.box.max.x > 0.8 ? 'm_roof' : 'm_black';
    case 1014: return 'm_black';
    case 1015: return 'm_visor';
    case 1069: case 1082: case 1046: return 'm_pedal';
    case 932: return c.x > 0 ? 'mirror_l' : 'mirror_r';
    case 999: return 'mirror_c';
    case 1824: return 'm_speaker';
    case 1860: return 'm_silver';
    case 1522: return 'screen';
    case 1548: return 'gauges';
    case 1001: return 'm_buttons';
    case 1063: return 'm_badge';
    default: throw new Error(`material ${mat} in ${p.object}`);
  }
}

// ---- pieces of a mesh that hang together without a sharp fold
function islands(g) {
  const p = g.attributes.position;
  const idx = g.index.array;
  const n = idx.length / 3;
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  const ids = new Map();
  const id = Array.from({ length: p.count }, (_, i) => ids.get(key(i)) ?? ids.set(key(i), ids.size).get(key(i)));
  const v = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
  const normal = Array.from({ length: n }, (_, f) => {
    const [a, b, c] = [v(idx[f * 3]), v(idx[f * 3 + 1]), v(idx[f * 3 + 2])];
    return b.sub(a).cross(c.sub(a)).normalize();
  });
  const edges = new Map();
  for (let f = 0; f < n; f++) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [id[idx[f * 3 + k]], id[idx[f * 3 + ((k + 1) % 3)]]];
      const e = a < b ? a * 1e6 + b : b * 1e6 + a;
      if (!edges.has(e)) edges.set(e, []);
      edges.get(e).push(f);
    }
  }
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (a) => {
    while (root[a] !== a) a = root[a] = root[root[a]];
    return a;
  };
  for (const fs of edges.values()) for (let i = 1; i < fs.length; i++) if (normal[fs[0]].dot(normal[fs[i]]) > 0.64) root[find(fs[i])] = find(fs[0]);
  const out = new Map();
  for (let f = 0; f < n; f++) {
    const r = find(f);
    if (!out.has(r)) out.set(r, { faces: [], box: new THREE.Box3() });
    const o = out.get(r);
    o.faces.push(f);
    for (let k = 0; k < 3; k++) o.box.expandByPoint(v(idx[f * 3 + k]));
  }
  return [...out.values()];
}
const pick = (g, faces) => {
  const out = g.clone();
  out.setIndex(faces.flatMap((f) => [0, 1, 2].map((k) => g.index.getX(f * 3 + k))));
  return out;
};

/** Cuts along the plane x = at; the two sides come back as two lists of loose triangles. */
function split(g, plane) {
  const flat = g.toNonIndexed();
  const names = Object.keys(flat.attributes);
  const sides = [[], []];
  const n = flat.attributes.position.count;
  const vert = (i) => Object.fromEntries(names.map((k) => [k, Array.from({ length: flat.attributes[k].itemSize }, (_, c) => flat.attributes[k].getComponent(i, c))]));
  const mix = (a, b, t) => Object.fromEntries(names.map((k) => [k, a[k].map((x, i) => x + (b[k][i] - x) * t)]));
  for (let i = 0; i < n; i += 3) {
    const tri = [vert(i), vert(i + 1), vert(i + 2)];
    for (const s of [0, 1]) {
      const poly = [];
      const d = (q) => (s ? 1 : -1) * (Math.abs(q.position[0]) - plane);
      for (let k = 0; k < 3; k++) {
        const [a, b] = [tri[k], tri[(k + 1) % 3]];
        const [da, db] = [d(a), d(b)];
        if (da >= 0) poly.push(a);
        if (da * db < 0) poly.push(mix(a, b, da / (da - db)));
      }
      for (let k = 1; k < poly.length - 1; k++) sides[s].push(poly[0], poly[k], poly[k + 1]);
    }
  }
  return sides.map((list) => {
    const out = new THREE.BufferGeometry();
    for (const k of names) out.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap((q) => q[k]), flat.attributes[k].itemSize));
    out.setIndex([...Array(list.length).keys()]);
    return out;
  });
}

/** Without the faces that look into the car: the game draws windows from outside only. */
function outside(g) {
  const { position: p, normal: n } = g.attributes;
  const keep = [];
  for (let f = 0; f < g.index.count / 3; f++) {
    let sum = 0;
    for (let k = 0; k < 3; k++) {
      const i = g.index.getX(f * 3 + k);
      sum += p.getX(i) * n.getX(i) + (p.getY(i) - 0.6) * n.getY(i) + (p.getZ(i) + 0.4) * n.getZ(i);
    }
    if (sum > 0) keep.push(f);
  }
  return pick(g, keep);
}

// ---- sort
const buckets = new Map(); // surface -> [{g, panel}]
const put = (name, g, panel = 0) => (buckets.has(name) ? buckets.get(name) : buckets.set(name, []).get(name)).push({ g, panel });
const body = parts.filter((p) => !isWheel(p) && !named(p, /steering/i));
const LID = 0.78 * K; // here the shut line of the boot runs through the tail lamps
const TAIL = [739, 738, 740, 279, 775, 701, 697, 717, 694];
const SHUT = -1.82; // the front edge of the boot lid, at the foot of the rear window
let lidTop = null;
for (const p of body) {
  p.inner = named(p, INNER);
  const c = p.box.getCenter(new THREE.Vector3());
  const long = p.box.max.z - p.box.min.z;
  if (named(p, /driver_door/i)) p.panel = 1;
  else if (named(p, /passenger_door/i)) p.panel = 2;
  const name = surface(p);
  if (!name) continue;
  if (name === 'glass') p.g = outside(p.g);
  if (p.panel) {
    put(name, p.g, p.panel);
  } else if (p.mat === 692) {
    for (const i of islands(p.g)) {
      const b = i.box;
      const m = b.getCenter(new THREE.Vector3());
      const wide = b.max.x - b.min.x;
      let panel = 0;
      if (wide > 1.2 && Math.abs(m.x) < 0.05) {
        if (m.z > 0.9 && b.min.y > 0.68 && b.max.z < at(0, 0, 3.2).z) panel = 5;
        else if (m.z < -1.6 && b.min.y > 0.78) panel = 6;
      }
      if (!panel && Math.abs(m.x) < 0.05 && wide > 0.8 && m.z < -2 && b.min.y > 0.45 && b.max.x < 0.8) panel = 6;
      if (process.argv[3] === 'islands' && i.faces.length > 25) console.log(p.object, i.faces.length, b.min.toArray().map((x) => x.toFixed(2)).join(' '), '|', b.max.toArray().map((x) => x.toFixed(2)).join(' '), '->', panel);
      if (panel === 6 && b.min.y > 0.78) {
        // the same sheet runs up beside the rear window: that part stays with the body
        const ahead = (f) => [0, 1, 2].every((k) => p.g.attributes.position.getZ(p.g.index.getX(f * 3 + k)) > SHUT - 0.02);
        put(name, pick(p.g, i.faces.filter(ahead)), 0);
        const lid = pick(p.g, i.faces.filter((f) => !ahead(f)));
        lidTop = new THREE.Box3();
        for (let k = 0; k < lid.index.count; k++) lidTop.expandByPoint(new THREE.Vector3().fromBufferAttribute(p.g.attributes.position, lid.index.getX(k)));
        console.log('lid', lidTop.min, lidTop.max);
        put(name, lid, 6);
        continue;
      }
      put(name, pick(p.g, i.faces), panel);
    }
  } else if (TAIL.includes(p.mat) && p.box.min.y > 0.72 && p.box.max.z < -1.6 && p.box.max.y < 1) {
    const [lid, side] = split(p.g, LID);
    if (lid.index.count) put(name, lid, 6);
    if (side.index.count) put(name, side, 0);
  } else if (c.z < -2.1 && p.box.min.y > 0.7 && long < 0.25 && Math.abs(c.x) < 0.5) {
    put(name, p.g, 6); // badges and the lip on the lid
  } else {
    put(name, p.g, 0);
  }
}

// turn signals: a second skin over the daytime strips in front and the brake lamps behind, that only ever adds light
for (const [from, end] of [['drl', 1], ['brake_light', -1]]) {
  for (const { g, panel } of buckets.get(from)) {
    const [, outer] = split(g, end > 0 ? 0.72 : 0.62);
    if (!outer.index.count) continue;
    const { position: p, normal: n } = outer.attributes;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.002, p.getY(i) + n.getY(i) * 0.002, p.getZ(i) + n.getZ(i) * 0.002 + end * 0.002);
    put('amber', outer, panel);
  }
}

// ---- what the original leaves out
const move = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const block = (x0, x1, y0, y1, z0, z1, r = 0.015) => move(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, Math.min(r, (y1 - y0) / 2.1, (x1 - x0) / 2.1, (z1 - z0) / 2.1)), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const pipe = (pts, r, k = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), k, r, 10);
const can = (r, h, x, y, z) => move(new THREE.CylinderGeometry(r, r, h, 24), x, y, z);
/** An open tub seen from above: floor and four walls that look inwards. rows: [z, half width, height of the rim] */
function tub(z0, z1, half, floor, rim) {
  const g = [];
  const wall = (a, b, c, d) => g.push(...a, ...b, ...c, ...a, ...c, ...d);
  const [A, B, C, D] = [[half, z0], [half, z1], [-half, z1], [-half, z0]];
  wall([A[0], floor, z0], [D[0], floor, z0], [C[0], floor, z1], [B[0], floor, z1]);
  for (const [[x0, a], [x1, b]] of [[A, B], [B, C], [C, D], [D, A]]) wall([x0, floor, a], [x1, floor, b], [x1, rim(x1, b), b], [x0, rim(x0, a), a]);
  const out = new THREE.BufferGeometry();
  // whichever way round it came, it has to be seen from the middle
  const mid = new THREE.Vector3(0, floor + 0.2, (z0 + z1) / 2);
  for (let i = 0; i < g.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3(...g.slice(i + k, i + k + 3)));
    if (b.clone().sub(a).cross(c.clone().sub(a)).dot(mid.clone().sub(a)) < 0) [g[i + 3], g[i + 4], g[i + 5], g[i + 6], g[i + 7], g[i + 8]] = [c.x, c.y, c.z, b.x, b.y, b.z];
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(g, 3));
  out.computeVertexNormals();
  return out;
}
// engine bay: the straight six under its cover, strut braces, air boxes, battery, tanks
put('wheelwell', tub(0.86, 2.14, 0.6, 0.34, () => 0.72));
put('m_black', block(-0.19, 0.19, 0.5, 0.735, 0.98, 1.78, 0.03));
for (let i = 0; i < 6; i++) put('m_dark', block(-0.05, 0.05, 0.73, 0.748, 1.03 + i * 0.12, 1.115 + i * 0.12, 0.008));
for (const x of [-0.115, 0.115]) put('m_carbon', block(x - 0.05, x + 0.05, 0.732, 0.744, 1.02, 1.74, 0.005));
for (const s of [1, -1]) {
  put('m_black', can(0.085, 0.07, s * 0.5, 0.74, 1.4)); // strut towers
  put('m_alu', can(0.03, 0.02, s * 0.5, 0.785, 1.4));
  put('m_alu', pipe([[s * 0.5, 0.79, 1.4], [s * 0.3, 0.785, 1.62], [s * 0.12, 0.77, 1.98]], 0.012));
  put('m_alu', pipe([[s * 0.5, 0.79, 1.4], [s * 0.35, 0.79, 1.1], [s * 0.2, 0.79, 0.92]], 0.012));
  put('m_black', block(s > 0 ? 0.27 : -0.52, s > 0 ? 0.52 : -0.27, 0.45, 0.68, 1.72, 2.05, 0.03)); // air boxes
  put('m_dark', pipe([[s * 0.38, 0.66, 1.78], [s * 0.33, 0.69, 1.6], [s * 0.2, 0.66, 1.45]], 0.035));
}
put('m_dark', block(0.27, 0.54, 0.45, 0.69, 0.94, 1.18, 0.02));
put('m_blue', can(0.024, 0.03, -0.32, 0.725, 1.12));
put('m_leather', block(-0.5, -0.27, 0.45, 0.7, 1.0, 1.2, 0.03));
put('m_black', block(-0.55, 0.55, 0.42, 0.72, 2.07, 2.13, 0.02)); // radiator

// walls between the engine, the cabin and the boot, each seen from one side only
const wallAt = (z, half, y0, y1, ry) => move(new THREE.PlaneGeometry(half * 2, y1 - y0), 0, (y0 + y1) / 2, z, 0, ry);
put('wheelwell', wallAt(0.85, 0.84, 0.25, 0.97, 0));

// boot: a carpeted box, its floor lid with a strap
const back = -1.42;
const end = -2.16;
put('carpet', tub(end, back, 0.52, 0.5, (x, z) => (z === end ? 0.62 : 0.98)));
put('carpet', wallAt(back - 0.045, 0.74, 0.4, 1.02, Math.PI));
for (const s of [1, -1]) put('carpet', move(new THREE.PlaneGeometry(0.75, 0.62), s * 0.6, 0.75, end + 0.37, 0, (-s * Math.PI) / 2));
put('m_black', block(-0.09, 0.09, 0.502, 0.512, end + 0.05, end + 0.09, 0.004));
put('m_silver', block(-0.45, 0.45, 0.615, 0.632, end - 0.03, end + 0.02, 0.006)); // sill

// number plate behind; its place is where the original had one
const plate = body.find((p) => p.mat === 826);
const pc = plate.box.getCenter(new THREE.Vector3());
const flat = new THREE.BoxGeometry(0.52, 0.113, 0.006).applyMatrix4(new THREE.Matrix4());
{
  // it leans like the metal behind it
  const n = plate.g.attributes.normal;
  const lean = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) if (n.getZ(i) < -0.7) lean.add(new THREE.Vector3().fromBufferAttribute(n, i));
  move(flat, 0, 0, 0, -Math.asin(lean.normalize().y));
  move(flat, 0, pc.y, plate.box.min.z - 0.004);
}
put('plate', flat, 6);

// ---- wipers: they lie on the foot of the windscreen
const screenGlass = new THREE.Group();
for (const { g, panel } of buckets.get('glass')) if (!panel) screenGlass.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
const ray = new THREE.Raycaster();
const onGlass = (x, z) => {
  ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(screenGlass, true)[0]?.point;
};
const foot = (x) => {
  for (let z = 1.2; z > 0; z -= 0.01) if (onGlass(x, z)) return z;
  throw new Error('no windscreen at ' + x);
};
const strip = (a, b, wide, high, lift) => {
  const n = 14;
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const x = a[0] + ((b[0] - a[0]) * i) / n;
    const z = foot(x) - (a[1] + ((b[1] - a[1]) * i) / n);
    const p = onGlass(x, z);
    return [p.x, p.y + lift, p.z];
  });
  const pos = [];
  for (let i = 0; i < n; i++) {
    const [p, q] = [rows[i], rows[i + 1]];
    const c = (r, dz, dy) => [r[0], r[1] + dy - dz * 0.45, r[2] + dz];
    const ring = (r) => [c(r, wide / 2, 0), c(r, wide / 2, high), c(r, -wide / 2, high), c(r, -wide / 2, 0)];
    const [P, Q] = [ring(p), ring(q)];
    for (let k = 0; k < 4; k++) pos.push(...P[k], ...Q[(k + 1) % 4], ...Q[k], ...P[k], ...P[(k + 1) % 4], ...Q[(k + 1) % 4]);
    if (i === 0) pos.push(...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]);
    if (i === n - 1) pos.push(...Q[0], ...Q[2], ...Q[1], ...Q[0], ...Q[3], ...Q[2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
};
const WIPERS = [[0.6, 0.06], [0.0, -0.53]]; // foot and tip of each blade
for (const [x0, x1] of WIPERS) {
  put('trim', strip([x0, 0.03], [x1, 0.1], 0.014, 0.012, 0.003));
  put('trim', strip([x0 - 0.019, 0.005], [(x0 + x1) / 2 - 0.002, 0.075], 0.012, 0.008, 0.016));
}

// ---- steering wheel around its column
const wheel = parts.filter((p) => named(p, /steering/i));
const points = (list) => list.flatMap(({ g }) => Array.from({ length: g.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i)));
/** Direction in which the points spread least, and their middle. */
function axisOf(pts) {
  const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
  const m = [0, 0, 0, 0, 0, 0];
  for (const p of pts) {
    const [x, y, z] = [p.x - c.x, p.y - c.y, p.z - c.z];
    [x * x, x * y, x * z, y * y, y * z, z * z].forEach((v, i) => (m[i] += v / pts.length));
  }
  // power iteration on (trace - M) finds the smallest one
  const t = m[0] + m[3] + m[5];
  const v = new THREE.Vector3(0.6, 0.5, 0.62);
  for (let i = 0; i < 3000; i++) v.set(t * v.x - m[0] * v.x - m[1] * v.y - m[2] * v.z, t * v.y - m[1] * v.x - m[3] * v.y - m[4] * v.z, t * v.z - m[2] * v.x - m[4] * v.y - m[5] * v.z).normalize();
  return [v, c];
}
const rimPts = points(wheel.filter((p) => p.mat === 706));
const [column] = axisOf(rimPts);
if (column.z > 0) column.negate(); // towards the driver
const wheelBox = new THREE.Box3().setFromPoints(rimPts);
const centre = wheelBox.getCenter(new THREE.Vector3());
const steering = new Map();
for (const p of wheel) {
  p.inner = true;
  p.g.translate(-centre.x, -centre.y, -centre.z);
  const s = p.mat === 706 ? 'm_rim' : surface(p);
  (steering.get(s) ?? steering.set(s, []).get(s)).push({ g: p.g });
}

// ---- wheels: upright, axle along x, outer face to +x, radius 0.335
const RADIUS = 0.335;
/** Coordinates for lettering and tread: u once around the wheel, v from the tread to the rim, or across the tread. */
function around(g, side) {
  const flat = g.toNonIndexed();
  const { position: p, uv } = flat.attributes;
  for (let i = 0; i < p.count; i += 3) {
    let first = 0;
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)];
      let u = Math.atan2(y, z) / (2 * Math.PI);
      if (k === 0) first = u;
      else u -= Math.round(u - first); // no triangle runs back across the whole picture
      uv.setXY(i + k, u, side ? (RADIUS - Math.hypot(y, z)) / 0.07 : x / 0.26 + 0.5);
    }
  }
  flat.setIndex([...Array(p.count).keys()]);
  return flat;
}
function wheelSet(front) {
  const mine = parts.filter((p) => {
    const c = p.box.getCenter(new THREE.Vector3());
    return isWheel(p) && c.x > 0 && c.z > 0 === front;
  });
  const tyre = points(mine.filter((p) => p.mat === 751));
  const [axle] = axisOf(tyre);
  if (axle.x < 0) axle.negate();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(axle, -axle.y).normalize();
  const basis = new THREE.Matrix4().makeBasis(axle, up, new THREE.Vector3().crossVectors(axle, up)).invert();
  const b = new THREE.Box3().setFromPoints(tyre.map((p) => p.clone().applyMatrix4(basis)));
  const c = b.getCenter(new THREE.Vector3());
  const r = (b.max.y - b.min.y) / 2;
  const turn = new THREE.Matrix4().makeScale(RADIUS / r, RADIUS / r, RADIUS / r).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(basis);
  const out = { tyre: new Map(), caliper: new Map(), rim: new Map() };
  const add = (set, s, g) => (out[set].get(s) ?? out[set].set(s, []).get(s)).push({ g });
  for (const p of mine) {
    const g = p.g.clone().applyMatrix4(turn);
    const k = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
    const off = Math.abs(k.getCenter(new THREE.Vector3()).z) > 0.05; // beside the axle
    if (p.mat === 773 || p.mat === 774 || (p.mat === 697 && off)) add('caliper', p.mat === 773 ? 'caliper' : p.mat === 774 ? 'm_letter' : 'trim', g);
    else if (p.mat === 751 || p.mat === 752) add('tyre', p.mat === 751 ? 'tire' : 'tread', around(g, p.mat === 751));
    else if (p.mat === 408) add('tyre', 'm_disc', g);
    else if (p.mat === 717) add('tyre', 'm_alu', g);
    else add('rim', p.mat === 753 ? 'rim' : p.mat === 362 ? 'm_badge' : 'rim_dark', g);
  }
  const at = c.clone().applyMatrix4(basis.clone().invert());
  return { ...out, at, r, wide: b.max.x - b.min.x, camber: axle };
}
const [ahead, behind] = [wheelSet(true), wheelSet(false)];
const rimBox = new THREE.Box3().setFromPoints(points(behind.rim.get('rim')));

// ---- plain colours share one material: colour, roughness and metal travel with the points
const PLAIN = {
  m_dark: [0x232427, 0.62, 0.1], m_black: [0x101112, 0.8, 0], m_gloss: [0x08090a, 0.16, 0.2], m_silver: [0xa6abb1, 0.3, 0.9],
  m_alu: [0xb9bdc2, 0.36, 0.8], m_roof: [0x3b3b3e, 1, 0], m_visor: [0x29292b, 0.95, 0], m_pedal: [0x9da2a8, 0.4, 0.8],
  m_blue: [0x1f7fd0, 0.4, 0], m_navy: [0x0d1c72, 0.4, 0], m_red: [0xc01713, 0.35, 0.1], m_speaker: [0x3c3d40, 0.7, 0.2],
  m_rim: [0x161617, 0.58, 0], m_letter: [0xd9dade, 0.5, 0],
};
function gather(sets) {
  const all = new Map();
  for (const [name, list] of sets) {
    if (!PLAIN[name]) {
      all.set(name, list);
      continue;
    }
    const [hex, rough, metal] = PLAIN[name];
    const c = new THREE.Color(hex);
    if (!all.has('plain')) all.set('plain', []);
    all.get('plain').push(...list.map((x) => ({ ...x, tone: [c.r, c.g, c.b].map((v) => Math.round(v * 1e4) / 1e4), finish: [rough, metal] })));
  }
  return all;
}

// ---- write
const bin = [];
let size = 0;
const out = { asset: { version: '2.0', copyright: '"2021 BMW M4 Competition" by Ricy, https://sketchfab.com/3d-models/2021-bmw-m4-competition-d3f07b471d9f4a2c9a2acf79d88a3645, CC BY 4.0, changed' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
function accessor(array, type, target, extra = {}) {
  const buf = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const pad = (4 - (buf.length % 4)) % 4;
  out.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buf.length, target });
  bin.push(buf, Buffer.alloc(pad));
  size += buf.length + pad;
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
  out.accessors.push({ bufferView: out.bufferViews.length - 1, componentType: array instanceof Float32Array ? 5126 : 5125, count: array.length / n, type, ...extra });
  return out.accessors.length - 1;
}
let triangles = 0;
function primitive(name, list, panels) {
  const [pos, nor, uv, pan, col, fin, index] = [[], [], [], [], [], [], []];
  const plain = name === 'plain';
  const seen = new Map(); // vertices that are the same in every respect are stored once
  for (const { g, panel = 0, tone = [], finish = [] } of list) {
    const { position: p, normal: n, uv: t } = g.attributes;
    const count = g.index ? g.index.count : p.count;
    for (let i = 0; i < count; i++) {
      const k = g.index ? g.index.getX(i) : i;
      const v = [p.getX(k), p.getY(k), p.getZ(k)].map((x) => Math.round(x * 2e4) / 2e4);
      const m = [n.getX(k), n.getY(k), n.getZ(k)].map((x) => Math.round(x * 500) / 500);
      const w = t && !plain ? [t.getX(k), t.getY(k)].map((x) => Math.round(x * 4096) / 4096) : [0, 0];
      const key = [...v, ...m, ...w, panel, ...tone, ...finish].join();
      let at = seen.get(key);
      if (at === undefined) {
        seen.set(key, (at = seen.size));
        pos.push(...v);
        nor.push(...m);
        uv.push(...w);
        pan.push(panel);
        col.push(...tone);
        fin.push(...finish);
      }
      index.push(at);
    }
  }
  const keep = [];
  for (let i = 0; i < index.length; i += 3) if (index[i] !== index[i + 1] && index[i] !== index[i + 2] && index[i + 1] !== index[i + 2]) keep.push(index[i], index[i + 1], index[i + 2]);
  triangles += keep.length / 3;
  let material = out.materials.findIndex((m) => m.name === name);
  if (material < 0) material = out.materials.push({ name }) - 1;
  const lo = [0, 1, 2].map((c) => pos.reduce((a, x, i) => (i % 3 === c ? Math.min(a, x) : a), Infinity));
  const hi = [0, 1, 2].map((c) => pos.reduce((a, x, i) => (i % 3 === c ? Math.max(a, x) : a), -Infinity));
  const attributes = { POSITION: accessor(new Float32Array(pos), 'VEC3', 34962, { min: lo, max: hi }), NORMAL: accessor(new Float32Array(nor), 'VEC3', 34962), ...(plain ? {} : { TEXCOORD_0: accessor(new Float32Array(uv), 'VEC2', 34962) }) };
  if (plain) {
    attributes.COLOR_0 = accessor(new Float32Array(col), 'VEC3', 34962);
    attributes._FINISH = accessor(new Float32Array(fin), 'VEC2', 34962);
  }
  if (panels) attributes._PANEL = accessor(new Float32Array(pan), 'SCALAR', 34962);
  return { attributes, indices: accessor(new Uint32Array(keep), 'SCALAR', 34963), material };
}
function node(name, sets, more = {}, panels = false) {
  out.meshes.push({ name, primitives: [...gather(sets)].map(([s, list]) => primitive(s, list, panels)) });
  out.nodes.push({ name, mesh: out.meshes.length - 1, ...more });
  out.scenes[0].nodes.push(out.nodes.length - 1);
}
const boxOf = (name) => {
  const b = new THREE.Box3();
  for (const { g } of buckets.get(name)) b.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position));
  return b;
};
const rect = (name) => {
  const b = boxOf(name);
  return [b.min.x, b.max.x, b.min.y, b.max.y];
};
const round = (a) => a.map((x) => Math.round(x * 1000) / 1000);
const flatPlate = new THREE.Box3().setFromBufferAttribute(flat.attributes.position);
const hinge = { x: at(1.27, 0, 0).x, z: at(0, 0, 1.2).z };
const hood = new THREE.Box3();
for (const { g, panel } of buckets.get('paint')) if (panel === 5) for (let i = 0; i < g.index.count; i++) hood.expandByPoint(new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(i)));
const mirrorAt = (name) => boxOf(name).getCenter(new THREE.Vector3()).toArray();
const rad = Math.PI / 180;
const wheelRadius = (ahead.r + behind.r) / 2;
const extras = {
  length: LENGTH,
  wheelbase: ahead.at.z - behind.at.z,
  wheel_radius: wheelRadius,
  track_half: (ahead.at.x + behind.at.x) / 2,
  front_axle: LENGTH / 2 - ahead.at.z,
  tyre_width: wheelRadius / RADIUS,
  rim_radius: rimBox.max.y,
  eye: round([centre.x, 1.15, at(0, 0, -0.36).z]),
  mirror_c: round(mirrorAt('mirror_c')),
  mirror_side: round(mirrorAt('mirror_l')),
  plate_f: [0.4, 0.51],
  plate_r: round([flatPlate.min.y, flatPlate.max.y]),
  gauges: round(rect('gauges')),
  screen: round(rect('screen')),
  // from and to of each blade and its arm, across the car: that is how the game finds them
  wipers: WIPERS.flatMap(([a, b]) => [b, a, (a + b) / 2 - 0.002, a - 0.019].map((x) => Math.round(x * 1000) / 1000)),
  panels: JSON.stringify([
    { id: 1, name: 'door_fl', pivot: round([hinge.x, 0.5, hinge.z]), axis: [0, 1, 0], angle: -62 * rad, reach: 1.38 },
    { id: 2, name: 'door_fr', pivot: round([-hinge.x, 0.5, hinge.z]), axis: [0, 1, 0], angle: 62 * rad, reach: 1.38 },
    { id: 5, name: 'hood', pivot: round([0, hood.max.y - 0.04, hood.min.z + 0.02]), axis: [1, 0, 0], angle: -46 * rad },
    { id: 6, name: 'boot', pivot: round([0, 0.95, SHUT + 0.03]), axis: [1, 0, 0], angle: 70 * rad },
  ]),
};
node('body', buckets, { extras }, true);
node('steering_wheel', steering, { translation: centre.toArray(), extras: { axis: round(column.toArray()) } });
node('tyre', behind.tyre);
node('tyre_front', ahead.tyre);
node('caliper', behind.caliper);
node('caliper_front', ahead.caliper);
node('rim_m4', behind.rim);
out.buffers.push({ byteLength: size });
writeFileSync(new URL('../../public/models/bmw.glb', import.meta.url), glb(out, Buffer.concat(bin)));
console.log(extras, 'triangles', triangles, 'bytes', size, 'axle', ahead.camber.toArray().map((x) => x.toFixed(3)), behind.camber.toArray().map((x) => x.toFixed(3)), 'tyre width', ahead.wide, behind.wide, 'column', column.toArray());
console.log([...buckets].map(([k, l]) => `${k}:${l.reduce((s, { g }) => s + (g.index ? g.index.count : g.attributes.position.count) / 3, 0)}[${[...new Set(l.map((x) => x.panel))]}]`).join(' '));
