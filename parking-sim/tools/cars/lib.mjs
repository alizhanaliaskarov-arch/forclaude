// What the scripts share that turn a downloaded car into a model of the game: reading and writing .glb,
// cutting meshes, simple shapes, wipers, tyre coordinates. See tools/bmw and tools/mercedes.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

globalThis.self ??= globalThis;

export const chunk = (data, type, fill) => {
  const pad = Buffer.alloc((4 - (data.length % 4)) % 4, fill);
  const h = Buffer.alloc(8);
  h.writeUInt32LE(data.length + pad.length, 0);
  h.writeUInt32LE(type, 4);
  return Buffer.concat([h, data, pad]);
};
/** A .glb file from its description and its data. */
export const glb = (json, data) => {
  const rest = Buffer.concat([chunk(Buffer.from(JSON.stringify(json)), 0x4e4f534a, 32), chunk(data, 0x4e4942, 0)]);
  const h = Buffer.alloc(12);
  h.writeUInt32LE(0x46546c67, 0);
  h.writeUInt32LE(2, 4);
  h.writeUInt32LE(12 + rest.length, 8);
  return Buffer.concat([h, rest]);
};
/** The scene of a folder with scene.gltf, without its pictures. */
export async function readScene(dir) {
  const gltf = JSON.parse(readFileSync(dir + 'scene.gltf', 'utf8'));
  for (const m of gltf.materials) for (const k of ['pbrMetallicRoughness', 'extensions', 'emissiveTexture', 'normalTexture', 'occlusionTexture']) delete m[k];
  delete gltf.textures;
  delete gltf.images;
  delete gltf.buffers[0].uri;
  const file = glb(gltf, readFileSync(dir + 'scene.bin'));
  const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  scene.updateMatrixWorld(true);
  return scene;
}

// ---- pieces of a mesh that hang together without a sharp fold
export function islands(g) {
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
export const pick = (g, faces) => {
  if (faces.length * 12 < g.attributes.position.count) {
    // a small piece of something big: only its own corners, or thousands of pieces fill the memory
    const small = new THREE.BufferGeometry();
    const ids = new Map();
    const index = [];
    for (const f of faces) for (let k = 0; k < 3; k++) {
      const i = g.index.getX(f * 3 + k);
      if (!ids.has(i)) ids.set(i, ids.size);
      index.push(ids.get(i));
    }
    for (const [name, a] of Object.entries(g.attributes)) {
      const data = new Float32Array(ids.size * a.itemSize);
      for (const [from, to] of ids) for (let c = 0; c < a.itemSize; c++) data[to * a.itemSize + c] = a.getComponent(from, c);
      small.setAttribute(name, new THREE.BufferAttribute(data, a.itemSize));
    }
    small.setIndex(index);
    return small;
  }
  const out = g.clone();
  out.setIndex(faces.flatMap((f) => [0, 1, 2].map((k) => g.index.getX(f * 3 + k))));
  return out;
};

/** Cuts along the plane x = at; the two sides come back as two lists of loose triangles. */
export function split(g, plane) {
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
export function outside(g) {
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

export const move = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
export const block = (x0, x1, y0, y1, z0, z1, r = 0.015) => move(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, Math.min(r, (y1 - y0) / 2.1, (x1 - x0) / 2.1, (z1 - z0) / 2.1)), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
export const pipe = (pts, r, k = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), k, r, 10);
export const can = (r, h, x, y, z) => move(new THREE.CylinderGeometry(r, r, h, 24), x, y, z);
export const wallAt = (z, half, y0, y1, ry) => move(new THREE.PlaneGeometry(half * 2, y1 - y0), 0, (y0 + y1) / 2, z, 0, ry);
/** Draws strips that lie on the windscreen. @param windows geometries of the fixed glass @param even the foot of the glass as a smooth curve, where the model has it in steps */
export function onScreen(windows, even = false) {
  const screenGlass = new THREE.Group();
  for (const g of windows) screenGlass.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  const ray = new THREE.Raycaster();
  const onGlass = (x, z) => {
    ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(screenGlass, true)[0]?.point;
  };
  const found = (x) => {
    for (let z = 1.2; z > 0; z -= 0.01) if (onGlass(x, z)) return z;
    throw new Error('no windscreen at ' + x);
  };
  const [near, far] = even ? [found(0.05), found(0.55)] : [];
  const foot = (x) => (even ? near + ((far - near) * (x * x - 0.0025)) / 0.3 : found(x));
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
  return { strip, foot };
}

export const points = (list) => list.flatMap(({ g }) => Array.from({ length: g.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i)));
/** Direction in which the points spread least, and their middle. */
export function axisOf(pts) {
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
export const RADIUS = 0.335;
/** Coordinates for lettering and tread: u once around the wheel, v from the tread to the rim, or across the tread. */
export function around(g, side) {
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
/** Joins the surfaces that have a plain colour. */
function gather(sets, PLAIN) {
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

/** Collects nodes and writes them as one .glb. @param plainColors name -> [colour, roughness, metal]: these share one material */
export function writer(copyright, plainColors) {
  const bin = [];
  let size = 0;
  const out = { asset: { version: '2.0', copyright: copyright }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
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
    done.triangles += keep.length / 3;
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
    if (typeof sets === 'string') {
      // the same shape as another node
      out.nodes.push({ name, mesh: out.nodes.find((n) => n.name === sets).mesh, ...more });
      out.scenes[0].nodes.push(out.nodes.length - 1);
      return;
    }
    out.meshes.push({ name, primitives: [...gather(sets, plainColors)].map(([s, list]) => primitive(s, list, panels)) });
    out.nodes.push({ name, mesh: out.meshes.length - 1, ...more });
    out.scenes[0].nodes.push(out.nodes.length - 1);
  }
  const done = { triangles: 0, node };
  done.finish = () => {
    out.buffers.push({ byteLength: size });
    return glb(out, Buffer.concat(bin));
  };
  return done;
}
