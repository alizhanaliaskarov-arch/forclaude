// Turns the downloaded "Toyota_land_cruiser" by Jean-llace cars (see CREDITS.md) into the model the game
// drives: real size, the game's surfaces by name, six panels numbered, an engine under the bonnet, fewer
// triangles where nobody can see them missing.
// Run: node tools/landcruiser/convert.mjs FOLDER     Writes public/models/landcruiser.glb.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { RADIUS, around, axisOf, block, can, islands, move, onScreen, outside, pick, pipe, points, readScene, split, writer } from '../cars/lib.mjs';

const dir = process.argv[2].replace(/\/?$/, '/');
const LENGTH = 4.99;
await MeshoptSimplifier.ready;

// ---- read: the axes are already those of the car (+x left, +y up, +z ahead)
const scene = await readScene(dir);
const parts = []; // by their number in the file
scene.traverse((m) => m.isMesh && parts.push(m.geometry.clone().applyMatrix4(m.matrixWorld)));
const all = new THREE.Box3();
const box = (g) => new THREE.Box3().setFromBufferAttribute(g.index ? g.toNonIndexed().attributes.position : g.attributes.position);
for (const g of parts) all.union(box(g));
const K = LENGTH / (all.max.z - all.min.z);
const mid = (all.max.z + all.min.z) / 2;
const shift = new THREE.Matrix4().makeScale(K, K, K).multiply(new THREE.Matrix4().makeTranslation(0, -all.min.y, -mid));
for (const g of parts) g.applyMatrix4(shift);

const SMALL = 0.02; // metres
/** @param bend how much a turned normal counts, in metres: high for what mirrors its surroundings
 * Fewer triangles, as long as nothing moves by more than `error` metres. */
function lighter(g, error, pictured = false, bend = 0.006) {
  if (!error) return g;
  const { position: p, normal: n, uv } = g.attributes;
  const seen = new Map();
  const [pos, extra, index] = [[], [], []];
  for (let i = 0; i < g.index.count; i++) {
    const k = g.index.getX(i);
    const v = [p.getX(k), p.getY(k), p.getZ(k)].map((x) => Math.round(x * 2e4) / 2e4);
    const e = [n.getX(k), n.getY(k), n.getZ(k)].map((x) => Math.round(x * 250) / 250).concat(pictured ? [uv.getX(k), uv.getY(k)].map((x) => Math.round(x * 4096) / 4096) : []);
    const key = v.join() + '|' + e.join();
    if (!seen.has(key)) {
      seen.set(key, seen.size);
      pos.push(...v);
      extra.push(...e);
    }
    index.push(seen.get(key));
  }
  const stride = pictured ? 5 : 3;
  const weights = pictured ? [bend, bend, bend, 0.03, 0.03] : [bend, bend, bend];
  // small shapes (sensors, edges of strips) weigh next to nothing in the sum of errors: they stay as they are
  let keep = null;
  if (error < 0.0005) {
    const long = new Float32Array(pos.length / 3);
    for (let i = 0; i < index.length; i++) {
      const [a, b] = [index[i], index[i % 3 === 2 ? i - 2 : i + 1]];
      const d = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
      long[a] = Math.max(long[a], d);
      long[b] = Math.max(long[b], d);
    }
    keep = Uint8Array.from(long, (d) => (d < SMALL ? 1 : 0));
  }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), new Float32Array(pos), 3, new Float32Array(extra), stride, weights, keep, 0, error, error < 0.0005 ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune']);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const count = pos.length / 3;
  const pull = (from, size) => new THREE.Float32BufferAttribute(Array.from({ length: count * size }, (_, i) => extra[Math.floor(i / size) * stride + from + (i % size)]), size);
  out.setAttribute('normal', pull(0, 3));
  if (pictured) out.setAttribute('uv', pull(3, 2));
  out.setIndex([...idx]);
  return out;
}

const buckets = new Map(); // surface -> [{g, panel}]
const put = (name, g, panel = 0) => (buckets.has(name) ? buckets.get(name) : buckets.set(name, []).get(name)).push({ g, panel });

// ---- what is what. Meshes that are one thing: number -> [surface, panel]
const WHOLE = {
  0: ['headlight', 0], 12: ['m_orange', 2], 36: ['m_orange', 1], 30: ['lamp_glass', 1], 60: ['lamp_glass', 2],
  // doors: card, insert, handles, wood, window frame, skin
  31: ['m_saddle', 1], 32: ['lower', 1], 33: ['m_satin', 1], 34: ['m_walnut', 1], 35: ['trim', 1], 96: ['chrome', 1],
  1: ['m_saddle', 2], 3: ['lower', 2], 5: ['m_satin', 2], 7: ['m_walnut', 2], 10: ['trim', 2], 94: ['chrome', 2],
  38: ['m_saddle', 3], 39: ['lower', 3], 40: ['m_satin', 3], 41: ['m_walnut', 3], 42: ['paint', 3], 43: ['trim', 3], 44: ['trim', 3],
  16: ['m_saddle', 4], 61: ['lower', 4], 62: ['m_satin', 4], 63: ['m_walnut', 4], 64: ['paint', 4], 65: ['trim', 4], 66: ['trim', 4],
  // tail gate
  46: ['trim', 6], 47: ['taillight', 6], 48: ['m_clear', 6], 49: ['brake_light', 6], 50: ['m_dark', 6], 51: ['m_dark', 6], 53: ['tail_glass', 6], 99: ['chrome', 6],
  // bumpers and lamps
  17: ['brake_light', 0], 18: ['taillight', 0], 20: ['tail_glass', 0], 24: ['lens', 0], 26: ['trim', 0], 28: ['chrome', 0], 29: ['lamp_glass', 0],
  54: ['trim', 0], 55: ['m_dark', 0], 56: ['reflector', 0], 58: ['m_satin', 0], 59: ['tail_glass', 0], 23: ['m_black', 0],
  9: ['m_walnut', 0], 21: ['m_black', 5], 22: ['paint', 5],
};
const GONE = new Set([27, 52, 101]); // number plates and the panes of the instruments: the game has its own
const SKIN = new Set([2, 4, 5, 6, 7, 12, 13, 27, 28, 32, 33].map(String)); // painted pieces of the big mesh 11
const has = (o, [x0, x1], [y0, y1], [z0, z1]) => o.min.x >= x0 && o.max.x <= x1 && o.min.y >= y0 && o.max.y <= y1 && o.min.z >= z0 && o.max.z <= z1;

/** Pieces of the meshes that hold many things. b: box of the piece in the units of the file, i: its place by size */
function piece(n, b, i) {
  const c = b.getCenter(new THREE.Vector3());
  const s = b.getSize(new THREE.Vector3());
  switch (n) {
    case 2: // everything in saddle brown
      if (i === 0 || c.y > 1.55 || (c.y > 1.3 && (c.z < -1.3 || (Math.abs(c.x) > 0.6 && s.y > 0.3)))) return 'headliner';
      if (i === 2 || i === 85 || i === 665 || (b.max.y < 0.62 && s.y < 0.2)) return 'carpet';
      if (c.z > 0.62 && b.max.y > 0.98) return b.max.y > 1.17 ? 'interior' : 'm_saddle';
      return 'm_saddle';
    case 4:
      if (has(b, [0.28, 0.67], [1.17, 1.31], [0.838, 0.935]) && ![9, 10, 33].includes(i)) return null; // the painted dials
      return c.y < 0.7 ? 'm_black' : c.z < 0.2 ? 'm_belt' : 'm_gloss';
    case 6: return i === 34 || c.z > 1.2 ? 'm_black' : 'm_satin'; // 34: the lining of the bonnet
    case 8: return i === 0 ? 'screen' : 'm_gloss';
    case 11:
      if (i === 80) return 'mirror_c';
      if (i === 1 || i === 16) return 'm_gloss'; // and the mirror around it
      if (has(b, [-0.8, 0.42], [1.28, 1.37], [1.12, 1.27]) && s.x < 0.62) return null; // the original wipers
      if (i === 3 || i === 15) return 'chrome';
      if ([14, 8].includes(i)) return 'chrome';
      if (SKIN.has(String(i))) return i > 30 ? 'chrome' : 'paint';
      if (i === 9) return 'underbody';
      if ([17, 18, 21, 22].includes(i)) return 'wheelwell';
      if (i === 70 || i === 71 || i === 72 || i === 69 || (c.y > 1.9 && s.z > 1)) return 'm_satin';
      if (c.z > 2.2 && Math.abs(c.x) < 0.5 && c.y > 0.82) return i === 0 ? 'trim' : s.x > 0.5 && s.y < 0.07 ? 'm_satin' : 'trim';
      return Math.abs(c.x) < 0.66 && c.y > 1.5 && c.z < 0.7 && c.z > 0.4 ? 'headliner' : 'trim';
    case 13: return 'm_orange';
    case 14: case 37: return 'paint';
    case 15: return c.z > 0 ? 'drl' : 'reverse_light';
    case 19: return c.z > 0 ? 'lamp_glass' : 'tail_glass';
    case 25: return 'paint';
    case 45: return i === 0 ? 'chrome' : 'paint';
    case 57: return 'paint';
    default: throw new Error('mesh ' + n);
  }
}
const PANEL = { 14: 2, 37: 1, 45: 6 };
const WINDOWS = { 95: 2, 97: 1, 98: 3, 103: 4, 100: 6, 102: 0 };
// how far a surface may move, in metres
const ERROR = { paint: 0.0003, glass: 0.0004, chrome: 0.0002, trim: 0.0006, m_saddle: 0.0008, interior: 0.0007, lower: 0.001, carpet: 0.003, headliner: 0.001, m_black: 0.0012, m_dark: 0.0012, m_gloss: 0.0008, m_belt: 0.0012, underbody: 0.004, wheelwell: 0.003, lamp_glass: 0.0004, tail_glass: 0.0004 };
const report = {};
const found = new Map(); // `surface|panel` -> pieces
const add = (name, g, panel) => (found.get(name + '|' + panel) ?? found.set(name + '|' + panel, []).get(name + '|' + panel)).push(g);
const file0 = (b) => new THREE.Box3(b.min.clone().divideScalar(K), b.max.clone().divideScalar(K)).translate(new THREE.Vector3(0, all.min.y, mid));
for (const [n, g] of parts.entries()) {
  if (GONE.has(n) || (n >= 67 && n <= 93) || n >= 104) continue;
  if (WHOLE[n]) {
    add(WHOLE[n][0], g, WHOLE[n][1]);
    continue;
  }
  const list = islands(g).sort((a, b) => b.faces.length - a.faces.length);
  for (const [i, o] of list.entries()) {
    const b = file0(o.box);
    const one = pick(g, o.faces);
    if (n in WINDOWS) {
      const c = b.getCenter(new THREE.Vector3());
      if (n === 102 && c.z > 0.7 && c.y < 1.45 && b.max.x - b.min.x < 0.3) continue; // panes of the instruments
      const door = n === 95 || n === 97;
      if (door && Math.abs(c.x) > 1) {
        const big = b.max.y - b.min.y > 0.1;
        add(big ? (c.x > 0 ? 'mirror_l' : 'mirror_r') : 'lamp_glass', one, WINDOWS[n]);
        continue;
      }
      const pane = outside(one);
      if (pane.index.count) add('glass', pane, WINDOWS[n]);
      continue;
    }
    const name = piece(n, b, i);
    if (name === 'mirror_c' || name === 'screen') {
      // these show a live picture on their front only, and some of their faces look ahead in the original
      const { index, attributes: { position: q, normal } } = one;
      const [u, v, w] = [0, 1, 2].map(() => new THREE.Vector3());
      for (let k = 0; k < index.count; k += 3) {
        const [e, f, h] = [0, 1, 2].map((j) => index.getX(k + j));
        [e, f, h].forEach((j, m) => [u, v, w][m].fromBufferAttribute(q, j));
        if (v.sub(u).cross(w.sub(u)).z > 0) (index.setX(k, f), index.setX(k + 1, e));
      }
      const fresh = normal.clone();
      for (let k = 0; k < fresh.count; k++) if (fresh.getZ(k) > 0) fresh.setXYZ(k, -fresh.getX(k), -fresh.getY(k), -fresh.getZ(k));
      one.setAttribute('normal', fresh);
    }
    if (name) add(name, one, n === 6 && i === 34 ? 5 : PANEL[n] ?? 0);
  }
}
const join = (list) => {
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) out.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap((g) => Array.from({ length: g.index.count * 3 }, (_, i) => g.attributes[k].getComponent(g.index.getX(Math.floor(i / 3)), i % 3))), 3));
  out.setIndex([...Array(out.attributes.position.count).keys()]);
  return out;
};
for (const [key, list] of found) {
  const [name, panel] = key.split('|');
  const g = join(list);
  const small = lighter(g, ERROR[name] ?? 0.0005, false, { paint: 0.03, glass: 0.03, chrome: 0.02, lamp_glass: 0.02 }[name]);
  const r = (report[name] ??= [0, 0]);
  r[0] += g.index.count / 3;
  r[1] += small.index.count / 3;
  put(name, small, +panel);
}

// turn signals: a second skin that only ever adds light, over the amber lamps at the corners and in the mirrors
for (const { g, panel } of buckets.get('m_orange')) {
  const { position: p, normal: n } = g.attributes;
  const skin = g.clone();
  for (let i = 0; i < p.count; i++) skin.attributes.position.setXYZ(i, p.getX(i) + n.getX(i) * 0.003, p.getY(i) + n.getY(i) * 0.003, p.getZ(i) + n.getZ(i) * 0.003);
  put('amber', skin, panel);
}

// ---- instruments: one picture behind the two rings of the original
const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(shift);
{
  const c = at(0.47, 1.2425, 0.857);
  const [w, h] = [0.366 * K, 0.366 * K * (220 / 640)];
  const pane = new THREE.PlaneGeometry(w, h);
  move(pane, 0, 0, 0, 0, Math.PI, 0);
  move(pane, 0, 0, 0, Math.atan(0.318), 0, 0);
  put('gauges', move(pane, c.x, c.y, c.z));
}

// ---- engine: the V8 the bonnet of the original hides nothing under
{
  const [z0, z1, half] = [at(0, 0, 1.28).z, at(0, 0, 2.26).z, 0.6];
  const floor = 0.62;
  const wall = (w, h, x, y, z, rx, ry) => put('m_grey', move(new THREE.PlaneGeometry(w, h), x, y, z, rx, ry));
  wall(half * 2, z1 - z0, 0, floor, (z0 + z1) / 2, -Math.PI / 2, 0);
  for (const s of [1, -1]) wall(z1 - z0, 0.46, s * half, floor + 0.23, (z0 + z1) / 2, 0, (-s * Math.PI) / 2);
  wall(1.2, 0.6, 0, 0.7, at(0, 0, 1.2).z, 0, 0);
  wall(1.64, 0.26, 0, 1.11, at(0, 0, 1.2).z, 0, 0); // between the engine and the cabin
  wall(half * 2, 0.4, 0, floor + 0.2, z1, 0, Math.PI);
  const m = (z0 + z1) / 2 + 0.03;
  put('m_cover', block(-0.24, 0.24, 0.68, 0.98, m - 0.3, m + 0.3, 0.04));
  put('m_metal', block(-0.1, 0.1, 0.975, 0.992, m - 0.2, m + 0.2, 0.006));
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) put('m_metal', pipe([[s * 0.1, 0.985, m - 0.21 + i * 0.14], [s * 0.2, 0.985, m - 0.21 + i * 0.14], [s * 0.27, 0.9, m - 0.21 + i * 0.14]], 0.026, 10));
    put('m_grey', block(s > 0 ? 0.25 : -0.36, s > 0 ? 0.36 : -0.25, 0.66, 0.84, m - 0.27, m + 0.27, 0.03)); // heads
    put('m_black', can(0.075, 0.06, s * 0.5, 0.96, z0 + 0.16)); // brake servo, tank
    put('m_metal', can(0.03, 0.03, s * 0.5, 1.0, z0 + 0.16));
  }
  put('m_black', block(0.4, 0.58, 0.68, 0.93, m + 0.02, m + 0.3, 0.02)); // battery
  put('m_metal', can(0.012, 0.03, 0.45, 0.94, m + 0.25));
  put('m_red', can(0.018, 0.035, 0.53, 0.94, m + 0.08));
  put('m_black', block(-0.58, -0.38, 0.68, 0.95, m + 0.02, m + 0.32, 0.03)); // air box and its hose
  put('m_dark', pipe([[-0.46, 0.88, m + 0.05], [-0.42, 0.92, m - 0.15], [-0.25, 0.93, m - 0.27], [-0.05, 0.93, m - 0.29]], 0.045, 20));
  put('m_black', block(-0.55, 0.55, 0.64, 0.98, z1 - 0.07, z1 - 0.01, 0.02)); // radiator
  put('m_metal', pipe([[-0.52, 0.99, z1 - 0.04], [0.52, 0.99, z1 - 0.04]], 0.014, 4));
}

// ---- number plates where the original has them
const PLATE = {};
for (const [n, end] of [[27, 1], [52, -1]]) {
  const b = box(parts[n]);
  const c = b.getCenter(new THREE.Vector3());
  const flat = new THREE.BoxGeometry(0.52, 0.113, 0.006);
  const lean = Math.atan2(b.max.z - b.min.z, b.max.y - b.min.y) * (end > 0 ? 0 : 1);
  move(flat, 0, c.y, (end > 0 ? b.max.z : b.min.z) + end * 0.004, lean);
  put('plate', flat, end < 0 ? 6 : 0);
  const f = box(flat);
  PLATE[end] = [f.min.y, f.max.y];
}

// ---- wipers: they lie on the foot of the windscreen
const { strip } = onScreen(buckets.get('glass').filter((x) => !x.panel).map((x) => x.g), true);
const WIPERS = [[0.6, 0.02], [0.02, -0.56]]; // foot and tip of each blade
for (const [x0, x1] of WIPERS) {
  put('trim', strip([x0, 0.03], [x1, 0.1], 0.014, 0.012, 0.007));
  put('trim', strip([x0 - 0.019, 0.005], [(x0 + x1) / 2 - 0.002, 0.075], 0.012, 0.008, 0.021));
}

// ---- steering wheel around its column
const [column] = axisOf(points([{ g: pick(parts[68], islands(parts[68]).sort((a, b) => b.faces.length - a.faces.length)[0].faces).toNonIndexed() }]));
if (column.z > 0) column.negate(); // towards the driver
const centre = new THREE.Box3().union(box(parts[67])).union(box(parts[68])).getCenter(new THREE.Vector3());
const steering = new Map();
const onWheel = (name, g) => (steering.get(name) ?? steering.set(name, []).get(name)).push({ g: lighter(g, 0.0004).translate(-centre.x, -centre.y, -centre.z) });
onWheel('m_rim', parts[67]);
onWheel('m_satin', parts[69]);
islands(parts[68]).sort((a, b) => b.faces.length - a.faces.length).forEach((o, i) => onWheel(i === 0 || i === 3 ? 'm_walnut' : 'm_gloss', pick(parts[68], o.faces)));

// ---- wheels: axle along x, outer face to +x, radius 0.335
function wheelSet({ tyre, rim, cap, dot, hub, disc, caliper }) {
  const b = box(parts[tyre]);
  const c = b.getCenter(new THREE.Vector3());
  const r = (b.max.y - b.min.y) / 2;
  const fit = new THREE.Matrix4().makeScale(RADIUS / r, RADIUS / r, RADIUS / r).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const out = { tyre: new Map(), caliper: new Map(), rim: new Map() };
  const add2 = (set, s, g) => (out[set].get(s) ?? out[set].set(s, []).get(s)).push({ g });
  const g = parts[tyre].clone().applyMatrix4(fit);
  const { position: p, normal: n } = g.attributes;
  const sides = [[], []];
  for (let f = 0; f < g.index.count / 3; f++) {
    let [nx, d] = [0, 0];
    for (let k = 0; k < 3; k++) {
      const i = g.index.getX(f * 3 + k);
      nx += Math.abs(n.getX(i)) / 3;
      d += Math.hypot(p.getY(i), p.getZ(i)) / 3;
    }
    sides[(nx > 0.55 && d < 0.32) || d < 0.3 ? 0 : 1].push(f);
  }
  sides.forEach((faces, i) => {
    const h = lighter(pick(g, faces), i ? 0.0016 : 0.0006);
    h.setAttribute('uv', new THREE.Float32BufferAttribute(h.attributes.position.count * 2, 2));
    add2('tyre', i ? 'tread' : 'tire', around(h, !i));
  });
  const fitted = (k) => parts[k].clone().applyMatrix4(fit);
  add2('rim', 'rim', lighter(fitted(rim), 0.0002));
  add2('rim', 'rim_dark', lighter(fitted(dot), 0.0003));
  add2('rim', 'm_metal', lighter(fitted(cap), 0.0003));
  add2('tyre', 'brake_disc', lighter(fitted(disc), 0.0005));
  add2('tyre', 'm_grey', lighter(fitted(hub), 0.0008));
  add2('caliper', 'caliper', lighter(fitted(caliper), 0.0005));
  return { ...out, at: c, r };
}
const ahead = wheelSet({ tyre: 73, rim: 71, cap: 70, dot: 72, hub: 74, disc: 75, caliper: 90 });
const behind = wheelSet({ tyre: 83, rim: 81, cap: 80, dot: 82, hub: 84, disc: 85, caliper: 92 });

// ---- plain colours share one material: colour, roughness and metal travel with the points
const PLAIN = {
  m_dark: [0x1b1b1c, 0.72, 0.1], m_black: [0x0f0f10, 0.8, 0], m_gloss: [0x141518, 0.3, 0.15], m_grey: [0x55575a, 0.55, 0.4], m_metal: [0xa9adb1, 0.35, 0.85],
  m_satin: [0xb4b7bb, 0.32, 0.9], m_clear: [0xdfe3e6, 0.12, 0.2], m_orange: [0xd8560a, 0.25, 0], m_belt: [0x151516, 0.9, 0], m_rim: [0x1c1a19, 0.55, 0], m_red: [0xb01a16, 0.4, 0], m_cover: [0x4a4e54, 0.4, 0.45],
};
// ---- write
const file = writer('"Toyota_land_cruiser" by Jean-llace cars, https://sketchfab.com/3d-models/toyota-land-cruiser-5d9786f638b24c8ead09bb158dc8812d, CC BY 4.0, changed', PLAIN);
const { node } = file;
const boxOf = (name, want = () => true) => {
  const b = new THREE.Box3();
  for (const { g, panel } of buckets.get(name)) if (want(panel)) b.union(box(g));
  return b;
};
const round = (a) => a.map((x) => Math.round(x * 1000) / 1000);
const rect = (name) => {
  const b = boxOf(name);
  return round([b.min.x, b.max.x, b.min.y, b.max.y]);
};
const mirrorAt = (name) => round(boxOf(name).getCenter(new THREE.Vector3()).toArray());
const door = (n) => boxOf('paint', (p) => p === n);
const [fl, rl, hood, lid] = [door(1), door(3), door(5), door(6)];
const rad = Math.PI / 180;
const wheelRadius = (ahead.r + behind.r) / 2;
const hinge = { x: 0.9, f: fl.max.z - 0.06, r: rl.max.z - 0.05 };
const swing = (id, name, z, side) => ({ id, name, pivot: round([side * hinge.x, 0.5, z]), axis: [0, 1, 0], angle: -side * 64 * rad, reach: Math.round((z - (id < 3 ? fl : rl).min.z) * 100) / 100 });
const extras = {
  length: LENGTH,
  wheelbase: ahead.at.z - behind.at.z,
  wheel_radius: wheelRadius,
  track_half: (ahead.at.x + behind.at.x) / 2,
  front_axle: LENGTH / 2 - ahead.at.z,
  tyre_width: wheelRadius / RADIUS,
  rim_radius: 0.255,
  eye: round([centre.x, 1.42, centre.z - 0.62]),
  mirror_c: mirrorAt('mirror_c'),
  mirror_side: mirrorAt('mirror_l'),
  plate_f: round(PLATE[1]),
  plate_r: round(PLATE[-1]),
  gauges: rect('gauges'),
  screen: rect('screen'),
  wipers: WIPERS.flatMap(([a, b]) => [b, a, (a + b) / 2 - 0.002, a - 0.019].map((x) => Math.round(x * 1000) / 1000)),
  panels: JSON.stringify([
    swing(1, 'door_fl', hinge.f, 1), swing(2, 'door_fr', hinge.f, -1), swing(3, 'door_rl', hinge.r, 1), swing(4, 'door_rr', hinge.r, -1),
    { id: 5, name: 'hood', pivot: round([0, hood.max.y - 0.05, hood.min.z + 0.03]), axis: [1, 0, 0], angle: -48 * rad },
    { id: 6, name: 'boot', pivot: round([0, lid.max.y - 0.03, lid.max.z - 0.02]), axis: [1, 0, 0], angle: 80 * rad },
  ]),
};
node('body', buckets, { extras }, true);
node('steering_wheel', steering, { translation: centre.toArray(), extras: { axis: round(column.toArray()) } });
node('tyre', behind.tyre);
node('tyre_front', 'tyre');
node('caliper', behind.caliper);
node('caliper_front', ahead.caliper);
node('rim_lc', behind.rim);
const bytes = file.finish();
writeFileSync(new URL('../../public/models/landcruiser.glb', import.meta.url), bytes);
console.log(extras, 'triangles', file.triangles, 'bytes', bytes.length, 'column', round(column.toArray()));
console.log(Object.entries(report).map(([k, [a, b]]) => `${k}:${a}>${b}`).join(' '));
const small = (m) => [...m].map(([k, l]) => k + ':' + l.reduce((s, { g }) => s + g.index.count / 3, 0)).join(' ');
console.log(small(steering), '|', small(behind.tyre), '|', small(behind.rim), '|', small(behind.caliper));
