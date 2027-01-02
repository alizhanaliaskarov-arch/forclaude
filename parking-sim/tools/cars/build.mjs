// What all scripts share that turn a downloaded car into one the game can drive (see tools/porsche for the
// newest example): loading in real size, thinning out, wheels, the steering wheel, plates, wipers, writing.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { RADIUS, around, axisOf, can, block, islands, move, onScreen, pick, pipe, points, readScene, writer } from './lib.mjs';

await MeshoptSimplifier.ready;
export const boxOf = (g) => {
  const b = new THREE.Box3();
  const v = new THREE.Vector3();
  const p = g.attributes.position;
  const n = g.index ? g.index.count : p.count;
  for (let i = 0; i < n; i++) b.expandByPoint(v.fromBufferAttribute(p, g.index ? g.index.getX(i) : i));
  return b;
};
export const round = (a) => a.map((x) => Math.round(x * 1000) / 1000);

/**
 * The meshes of a car in metres: +x left, +y up, +z ahead, the origin on the ground in the middle.
 * @param turn quarter turns about the upright axis @param skip leaves out what is not the car @returns {parts: [{g, mat, name}]}
 */
export async function load(dir, length, turn = 0, skip = () => false) {
  const scene = await readScene(dir.replace(/\/?$/, '/'));
  const spin = new THREE.Matrix4().makeRotationY((turn * Math.PI) / 2);
  const parts = [];
  scene.traverse((m) => {
    if (!m.isMesh) return;
    const names = [];
    for (let o = m; o && o !== scene && names.length < 3; o = o.parent) if (o.name) names.push(o.name);
    const g = m.geometry.clone().applyMatrix4(spin.clone().multiply(m.matrixWorld));
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (spin.clone().multiply(m.matrixWorld).determinant() < 0) for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.getX(i);
      g.index.setX(i, g.index.getX(i + 1));
      g.index.setX(i + 1, a);
    }
    parts.push({ g, mat: m.material.name, name: names.join(' < ') });
  });
  const all = new THREE.Box3();
  parts.forEach((p, i) => skip(p, i) || all.union(boxOf(p.g)));
  const k = length / (all.max.z - all.min.z);
  const c = all.getCenter(new THREE.Vector3());
  const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -all.min.y, -c.z));
  for (const p of parts) p.g.applyMatrix4(fit);
  return { parts, width: (all.max.x - all.min.x) * k, height: (all.max.y - all.min.y) * k };
}

const SMALL = 0.02; // metres
/** Fewer triangles, as long as nothing moves by more than `error` metres.
 * @param dense the original spends many triangles on small shapes, too: these are thinned out like the rest
 * @param pictured keeps the texture coordinates @param bend how much a turned normal counts, in metres: high for what mirrors its surroundings */
export function lighter(g, error, pictured = false, bend = 0.006, dense = false) {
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
  let keep = null; // small shapes weigh next to nothing in the sum of errors: they stay as they are
  if (error < 0.0005 && !dense) {
    const long = new Float32Array(pos.length / 3);
    for (let i = 0; i < index.length; i++) {
      const [a, b] = [index[i], index[i % 3 === 2 ? i - 2 : i + 1]];
      const d = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
      long[a] = Math.max(long[a], d);
      long[b] = Math.max(long[b], d);
    }
    keep = Uint8Array.from(long, (d) => (d < SMALL ? 1 : 0));
  }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), new Float32Array(pos), 3, new Float32Array(extra), stride, weights, keep, 0, error, error < 0.0005 && !dense ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune']);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const count = pos.length / 3;
  const pull = (from, size) => new THREE.Float32BufferAttribute(Array.from({ length: count * size }, (_, i) => extra[Math.floor(i / size) * stride + from + (i % size)]), size);
  out.setAttribute('normal', pull(0, 3));
  if (pictured) out.setAttribute('uv', pull(3, 2));
  out.setIndex([...idx]);
  return out;
}

/** Keeps one of two faces that lie on each other back to back: the one that looks out of the car. */
export function single(g) {
  const { position: p, normal: n } = g.attributes;
  const best = new Map();
  for (let f = 0; f < g.index.count / 3; f++) {
    const ids = [0, 1, 2].map((k) => g.index.getX(f * 3 + k));
    const key = ids.map((i) => [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join()).sort().join('|');
    const out = ids.reduce((s, i) => s + p.getX(i) * n.getX(i) + (p.getY(i) - 0.6) * n.getY(i) + (p.getZ(i) + 0.4) * n.getZ(i), 0);
    if (!best.has(key) || best.get(key)[1] < out) best.set(key, [f, out]);
  }
  return pick(g, [...best.values()].map(([f]) => f).sort((a, b) => a - b));
}

/** Many pieces as one geometry without an order. */
export function join(list, pictured = false) {
  const out = new THREE.BufferGeometry();
  for (const [k, size] of [['position', 3], ['normal', 3], ...(pictured ? [['uv', 2]] : [])]) {
    const data = [];
    for (const g of list) for (let i = 0; i < g.index.count; i++) for (let c = 0; c < size; c++) data.push(g.attributes[k].getComponent(g.index.getX(i), c));
    out.setAttribute(k, new THREE.Float32BufferAttribute(data, size));
  }
  out.setIndex([...Array(out.attributes.position.count).keys()]);
  return out;
}

/** The faces whose middle lies in a box [[x0, x1], [y0, y1], [z0, z1]]. */
export function within(g, box) {
  const p = g.attributes.position;
  const faces = [];
  for (let f = 0; f < g.index.count / 3; f++) {
    const c = [0, 1, 2].map((a) => (p.getComponent(g.index.getX(f * 3), a) + p.getComponent(g.index.getX(f * 3 + 1), a) + p.getComponent(g.index.getX(f * 3 + 2), a)) / 3);
    if (box.every(([lo, hi], a) => c[a] >= lo && c[a] <= hi)) faces.push(f);
  }
  return pick(g, faces);
}

/** Surfaces that show a live picture must look at the driver. */
export function facing(g) {
  const out = g.clone();
  const { position: p, normal: n } = out.attributes;
  const [u, v, w] = [0, 1, 2].map(() => new THREE.Vector3());
  for (let k = 0; k < out.index.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => out.index.getX(k + j));
    [a, b, c].forEach((j, m) => [u, v, w][m].fromBufferAttribute(p, j));
    if (v.sub(u).cross(w.sub(u)).z > 0) (out.index.setX(k, b), out.index.setX(k + 1, a));
  }
  for (let k = 0; k < n.count; k++) if (n.getZ(k) > 0) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k));
  return out;
}

/** Moves a surface outwards by three millimetres. */
function swell(g) {
  const { position: p, normal: n } = g.attributes;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.003, p.getY(i) + n.getY(i) * 0.003, p.getZ(i) + n.getZ(i) * 0.003);
  return g;
}

const ERROR = { paint: 0.0003, glass: 0.0004, chrome: 0.0002, trim: 0.0006, interior: 0.0007, seat: 0.0008, lower: 0.001, carpet: 0.003, headliner: 0.001, m_black: 0.0012, m_dark: 0.0012, m_gloss: 0.0008, underbody: 0.004, wheelwell: 0.003, lamp_glass: 0.0004, tail_glass: 0.0004 };
const BEND = { paint: 0.03, glass: 0.03, chrome: 0.02, lamp_glass: 0.02 };
export const PLAIN = {
  m_dark: [0x1b1b1c, 0.72, 0.1], m_black: [0x0f0f10, 0.8, 0], m_gloss: [0x141518, 0.3, 0.15], m_grey: [0x55575a, 0.55, 0.4], m_metal: [0xa9adb1, 0.35, 0.85],
  m_satin: [0xb4b7bb, 0.32, 0.9], m_clear: [0xdfe3e6, 0.12, 0.2], m_orange: [0xd8560a, 0.25, 0], m_belt: [0x151516, 0.9, 0], m_rim: [0x1c1a19, 0.55, 0], m_red: [0xb01a16, 0.4, 0], m_cover: [0x4a4e54, 0.4, 0.45], m_white: [0xe4e2dc, 0.6, 0],
};

/**
 * Says for a piece's box what it swings with.
 * @param front, rear [z, z] of the doors @param side they begin this far from the middle @param low and this high
 * @param hood, boot [z, z, half the width, lowest y]
 */
export const hangs = ({ front, rear, side = 0.58, low = 0.24, hood, boot }) => (b) => {
  const [near, far] = [Math.min(Math.abs(b.min.x), Math.abs(b.max.x)), Math.max(Math.abs(b.min.x), Math.abs(b.max.x))];
  const on = ([z0, z1]) => b.min.z > z0 - 0.03 && b.max.z < z1 + 0.03;
  if (b.min.x * b.max.x > 0 && near > side && b.min.y > low) for (const [i, z] of [front, rear].entries()) if (z && on(z)) return i * 2 + (b.min.x > 0 ? 1 : 2);
  for (const [id, lid] of [[5, hood], [6, boot]]) if (lid && on(lid) && far < lid[2] && b.min.y > lid[3]) return id;
  return 0;
};

/** Divides a surface by its faces. @param says (middle of a face) => a key */
export const byFace = (g, says) => {
  const found = new Map();
  const [a, m] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let f = 0; f < g.index.count / 3; f++) {
    m.set(0, 0, 0);
    for (let k = 0; k < 3; k++) m.add(a.fromBufferAttribute(g.attributes.position, g.index.getX(f * 3 + k)));
    const key = says(m.divideScalar(3));
    if (key != null) (found.get(key) ?? found.set(key, []).get(key)).push(f);
  }
  return [...found].map(([key, faces]) => [key, pick(g, faces)]);
};

/**
 * A panel of a body made in one piece: everything that can be reached from one face without crossing a seam.
 * @param from [x, y, z] near its middle @param open (normal, middle of a face) => false at a seam @param crease a bend
 * sharper than this many degrees is a seam, too @returns numbers of the faces
 */
export const reach = (g, from, open, crease = 0) => {
  const { position: p, normal: n } = g.attributes;
  const count = g.index.count / 3;
  const ids = new Map(); // corners at the same place are one
  const at = new Int32Array(count * 3);
  const mid = new Float32Array(count * 3);
  const up = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) {
    const k = g.index.getX(i);
    const key = [p.getX(k), p.getY(k), p.getZ(k)].map((v) => Math.round(v * 5e3)).join();
    at[i] = ids.get(key) ?? (ids.set(key, ids.size), ids.size - 1);
    const f = Math.floor(i / 3) * 3;
    for (let c = 0; c < 3; c++) {
      mid[f + c] += p.getComponent(k, c) / 3;
      up[f + c] += n.getComponent(k, c) / 3;
    }
  }
  const flat = new Float32Array(count * 3); // as the face lies, whatever its corners say
  const [u, v, w] = [0, 1, 2].map(() => new THREE.Vector3());
  if (crease) for (let f = 0; f < count; f++) {
    [u, v, w].forEach((x, k) => x.fromBufferAttribute(p, g.index.getX(f * 3 + k)));
    v.sub(u).cross(w.sub(u)).normalize().toArray(flat, f * 3);
  }
  const straight = Math.cos((crease * Math.PI) / 180);
  const bent = (a, b) => crease && Math.abs(flat[a * 3] * flat[b * 3] + flat[a * 3 + 1] * flat[b * 3 + 1] + flat[a * 3 + 2] * flat[b * 3 + 2]) < straight;
  const round = Array.from({ length: ids.size }, () => []);
  for (let i = 0; i < count * 3; i++) round[at[i]].push(Math.floor(i / 3));
  const [m, d] = [new THREE.Vector3(), new THREE.Vector3()];
  const ok = (f) => open(d.fromArray(up, f * 3).normalize(), m.fromArray(mid, f * 3));
  let [first, near] = [-1, Infinity];
  for (let f = 0; f < count; f++) {
    const away = Math.hypot(mid[f * 3] - from[0], mid[f * 3 + 1] - from[1], mid[f * 3 + 2] - from[2]);
    if (away < near && ok(f)) [first, near] = [f, away];
  }
  const seen = new Uint8Array(count);
  const out = [first];
  seen[first] = 1;
  for (let k = 0; k < out.length; k++) for (let c = 0; c < 3; c++) for (const f of round[at[out[k] * 3 + c]]) if (!seen[f] && !bent(out[k], f)) {
    seen[f] = 1;
    if (ok(f)) out.push(f);
  }
  return out;
};

/** Puts a car that stands askew on its wheels. @param wheels geometries of the tyres: front left, front right, rear left, rear right @param on which parts belong to the car */
export function level(parts, wheels, length, on = () => true) {
  const c = wheels.map((g) => boxOf(g).getCenter(new THREE.Vector3()));
  const z = c[0].clone().add(c[1]).sub(c[2]).sub(c[3]).normalize();
  const x = c[0].clone().sub(c[1]).add(c[2]).sub(c[3]);
  x.addScaledVector(z, -x.dot(z)).normalize();
  wheels = wheels.map((g) => g.clone());
  const turn = new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z).invert();
  for (const g of [...wheels, ...parts.map((p) => p.g)]) g.applyMatrix4(turn);
  const all = new THREE.Box3();
  parts.forEach((p, i) => on(p, i) && all.union(boxOf(p.g)));
  const k = length / (all.max.z - all.min.z);
  const m = all.getCenter(new THREE.Vector3());
  const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-m.x, -Math.min(...wheels.map((g) => boxOf(g).min.y)), -m.z));
  for (const p of parts) p.g.applyMatrix4(fit);
}

/** Sorts triangles by the colour of their first corner: hex -> geometry, the most frequent first. */
export function byColour(parts) {
  const found = new Map();
  for (const { g } of parts) {
    const c = g.attributes.color;
    const hex = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
    const faces = new Map();
    for (let f = 0; f < g.index.count / 3; f++) {
      const i = g.index.getX(f * 3);
      const key = hex(c.getX(i)) + hex(c.getY(i)) + hex(c.getZ(i)) + (c.itemSize > 3 && c.getW(i) < 0.99 ? hex(c.getW(i)) : '');
      (faces.get(key) ?? faces.set(key, []).get(key)).push(f);
    }
    const bare = g.clone();
    bare.deleteAttribute('color');
    for (const [key, list] of faces) (found.get(key) ?? found.set(key, []).get(key)).push(pick(bare, list));
  }
  return [...found].map(([key, list]) => [key, join(list)]).sort((a, b) => b[1].index.count - a[1].index.count);
}

/** Collects the surfaces of a car and writes it. `doubled` names the surfaces whose faces lie back to back in the original. */
export class Builder {
  constructor({ id, rim, credit, length, plain = {}, error = {}, dense = false, doubled = [] }) {
    Object.assign(this, { id, rim, credit, length, dense, doubled, error: { ...ERROR, ...error }, plain: { ...PLAIN, ...plain } });
    this.found = new Map(); // `surface|panel` -> geometries, thinned out at the end
    this.buckets = new Map(); // surface -> [{g, panel}]
    this.steering = new Map();
    this.extras = {};
    this.report = {};
  }

  /** A piece of the original. @param panel what it swings with: 1..4 doors, 5 bonnet, 6 boot, 0 the body */
  add(name, g, panel = 0) {
    if (!g.index.count) return;
    const key = name + '|' + panel;
    (this.found.get(key) ?? this.found.set(key, []).get(key)).push(g);
  }

  /** Something made here, as it is. */
  put(name, g, panel = 0) {
    (this.buckets.get(name) ?? this.buckets.set(name, []).get(name)).push({ g, panel });
  }

  /** @param classify (part, number) => null | [surface, panel] | (box, place by size, geometry) => null | [surface, panel] */
  sort(parts, classify) {
    parts.forEach((part, n) => {
      const what = classify(part, n);
      if (!what) return;
      if (typeof what !== 'function') return this.add(what[0], part.g, what[1]);
      islands(part.g).sort((a, b) => b.faces.length - a.faces.length).forEach((o, i) => {
        const one = pick(part.g, o.faces);
        const [name, panel] = what(o.box, i, one) || [];
        if (name) this.add(name, one, panel);
      });
    });
  }

  /** What one sees of the bare body from inside: a lining under the roof and on the posts, for models without one.
   * @param box [[x0, x1], [y0, y1], [z0, z1]] @param off how far it keeps from the paint */
  lining(box, off = 0.012, surface = 'headliner') {
    for (const [key, list] of [...this.found]) {
      const [name, panel] = key.split('|');
      if (name !== 'paint' || +panel > 4) continue;
      const g = within(join(list), box);
      if (!g.index.count) continue;
      const { position: p, normal: n } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, p.getX(i) - n.getX(i) * off, p.getY(i) - n.getY(i) * off, p.getZ(i) - n.getZ(i) * off);
        n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
      }
      for (let k = 0; k < g.index.count; k += 3) {
        const a = g.index.getX(k);
        g.index.setX(k, g.index.getX(k + 1));
        g.index.setX(k + 1, a);
      }
      this.add(surface, g, +panel);
    }
  }

  /** The inside of a door for models without one. @param x of its inner face @param z, y from and to */
  card(panel, x, [z0, z1], [y0, y1]) {
    const s = panel % 2 ? 1 : -1;
    const slab = (surface, x0, x1, a, b, c, d, r) => this.put(surface, s > 0 ? block(x0, x1, a, b, c, d, r) : block(-x1, -x0, a, b, c, d, r), panel);
    const h = y1 - y0;
    slab('lower', x, x + 0.05, y0, y0 + h * 0.48, z0, z1, 0.02);
    slab('interior', x - 0.008, x + 0.05, y0 + h * 0.46, y1, z0, z1, 0.022);
    slab('interior', x - 0.055, x + 0.01, y0 + h * 0.5, y0 + h * 0.6, z0 + 0.1, z0 + (z1 - z0) * 0.72, 0.02); // armrest
    slab('stitch', x - 0.01, x, y0 + h * 0.71, y0 + h * 0.713, z0 + 0.03, z1 - 0.03, 0.001);
    slab('m_satin', x - 0.022, x, y0 + h * 0.76, y0 + h * 0.81, z0 + (z1 - z0) * 0.66, z0 + (z1 - z0) * 0.66 + 0.11, 0.006); // handle
    slab('m_gloss', x - 0.057, x - 0.01, y0 + h * 0.6, y0 + h * 0.607, z0 + (z1 - z0) * 0.5, z0 + (z1 - z0) * 0.7, 0.003); // window switches
    const g = move(new THREE.CylinderGeometry(0.075, 0.08, 0.014, 28), s * (x - 0.004), y0 + h * 0.24, z1 - 0.14, 0, 0, Math.PI / 2);
    this.put('m_black', g, panel);
  }

  thin() {
    for (const [key, list] of this.found) {
      const [name, panel] = key.split('|');
      let g = join(list);
      const before = g.index.count / 3;
      if (this.doubled.includes(name)) g = single(g);
      if (name.startsWith('mirror_') || name === 'screen' || name === 'gauges') g = facing(g);
      g = lighter(g, this.error[name] ?? 0.0005, false, BEND[name], this.dense);
      if (name === 'paint') g = righted(g);
      const r = (this.report[name] ??= [0, 0]);
      r[0] += before;
      r[1] += g.index.count / 3;
      this.put(name, g, +panel);
    }
    for (const { g } of this.buckets.get('amber') ?? []) swell(g);
    this.found.clear();
    // turn signals: a second skin that only ever adds light
    for (const { g, panel } of this.buckets.get('m_orange') ?? []) {
      this.put('amber', swell(g.clone()), panel);
    }
  }

  box(name, want = () => true) {
    const b = new THREE.Box3();
    for (const { g, panel } of this.buckets.get(name) ?? []) if (want(panel)) b.union(boxOf(g));
    return b;
  }

  /** A flat number plate, leaning by `lean`, in front of (end 1) or behind (end -1) the car. */
  plate(end, y, z, lean = 0, panel = 0) {
    const g = move(new THREE.BoxGeometry(0.52, 0.113, 0.006), 0, y, z, lean);
    this.put('plate', g, panel);
    const b = boxOf(g);
    this.extras[end > 0 ? 'plate_f' : 'plate_r'] = round([b.min.y, b.max.y]);
  }

  /** Instruments painted by the game on a pane of its own. */
  pane(name, x, y, z, w, h, lean) {
    const g = new THREE.PlaneGeometry(w, h);
    move(g, 0, 0, 0, 0, Math.PI, 0);
    move(g, 0, 0, 0, lean, 0, 0);
    this.put(name, move(g, x, y, z));
  }

  /**
   * Vents, trim and switches for a dashboard that came as a bare shape: every piece lies on the surface.
   * @param from z to look from, in front of the seats
   * @param strips [[x0, x1, y0, y1, surface], ...] bands that follow the shape
   * @param vents [[x, y, radius], ...] round ones @param slots [[x, y, width, height], ...] long ones
   * @param keys [[x, y, width, how many], ...] rows of switches @param knobs [[x, y, radius], ...]
   */
  facia({ from, strips = [], vents = [], slots = [], keys = [], knobs = [] }) {
    const meshes = [...this.buckets].filter(([n]) => !['glass', 'frit', 'paint', 'seat', 'gauges', 'screen'].includes(n)).flatMap(([, l]) => l)
      .filter((x) => !x.panel).map(({ g }) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    const ray = new THREE.Raycaster();
    const depth = (x, y) => {
      ray.set(new THREE.Vector3(x, y, from), new THREE.Vector3(0, 0, 1));
      return ray.intersectObjects(meshes, false)[0]?.point.z ?? from + 0.6;
    };
    const list = [];
    // a piece made flat, facing the driver (-z), laid against the surface around x, y
    const lay = (name, g, x, y, w, h, out = 0) => {
      const [l, r, d, u] = [depth(x - w / 2, y), depth(x + w / 2, y), depth(x, y - h / 2), depth(x, y + h / 2)];
      const m = depth(x, y);
      const ry = Math.max(-0.35, Math.min(0.35, -Math.atan2(r - l, w)));
      const rx = Math.max(-0.5, Math.min(0.5, Math.atan2(u - d, h)));
      const z = Math.min(m, (l + r) / 2, (d + u) / 2) - out;
      list.push([name, move(g, x, y, z, rx, ry, 0)]);
    };
    const ring = (w, h, r, edge) => {
      const shape = new THREE.Shape();
      const path = (o, a, b, q) => {
        o.moveTo(-a + q, -b); o.lineTo(a - q, -b); o.absarc(a - q, -b + q, q, -Math.PI / 2, 0); o.lineTo(a, b - q);
        o.absarc(a - q, b - q, q, 0, Math.PI / 2); o.lineTo(-a + q, b); o.absarc(-a + q, b - q, q, Math.PI / 2, Math.PI); o.lineTo(-a, -b + q); o.absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5);
        return o;
      };
      path(shape, w / 2, h / 2, r);
      shape.holes.push(path(new THREE.Path(), w / 2 - edge, h / 2 - edge, Math.max(0.001, r - edge)));
      return new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -0.008);
    };
    for (const [x0, x1, y0, y1, surface] of strips) {
      const n = Math.ceil((x1 - x0) / 0.025);
      const [pos, idx] = [[], []];
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const near = (y) => Math.min(depth(x, y), depth(x - 0.02, y), depth(x + 0.02, y));
        const [lo, mid, hi] = [near(y0), near((y0 + y1) / 2), near(y1)];
        pos.push(x, y0 - 0.002, lo + 0.006, x, y0, lo - 0.005, x, (y0 + y1) / 2, Math.min(mid, (lo + hi) / 2) - 0.008, x, y1, hi - 0.005, x, y1 + 0.002, hi + 0.006);
        if (i) for (let k = 0; k < 4; k++) {
          const [a, b] = [(i - 1) * 5 + k, i * 5 + k];
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      if (g.attributes.normal.getZ(2) > 0) {
        for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
        g.setIndex(idx);
        g.computeVertexNormals();
      }
      list.push([surface, g]);
    }
    const slats = (w, h, n) => {
      const all = [];
      for (let i = 0; i < n; i++) {
        const y = (i - (n - 1) / 2) * (h / n);
        const half = w ?? Math.sqrt(Math.max(0, (h / 2) ** 2 - y * y)) * 2;
        if (half > 0.01) all.push(move(new THREE.BoxGeometry(half, 0.0022, 0.007), 0, y, -0.0055, 0.5, 0, 0));
      }
      return all;
    };
    for (const [x, y, r] of vents) {
      const d = r * 2;
      lay('chrome', new THREE.TorusGeometry(r, 0.0035, 8, 36).translate(0, 0, -0.006), x, y, d, d);
      lay('m_dark', new THREE.CylinderGeometry(r, r, 0.004, 32).rotateX(Math.PI / 2), x, y, d, d, 0.001);
      for (const s of slats(null, d * 0.92, 6)) lay('m_gloss', s, x, y, d, d);
      lay('chrome', new THREE.SphereGeometry(0.0055, 12, 8).translate(0, 0, -0.01), x, y, d, d);
    }
    for (const [x, y, w, h] of slots) {
      lay('m_satin', ring(w, h, 0.008, 0.0035), x, y, w, h);
      lay('m_dark', new THREE.BoxGeometry(w - 0.005, h - 0.005, 0.004), x, y, w, h, 0.001);
      for (const s of slats(w - 0.008, h * 0.85, 4)) lay('m_gloss', s, x, y, w, h);
      lay('m_satin', new THREE.BoxGeometry(0.006, h * 0.5, 0.006).translate(w * 0.2, 0, -0.009), x, y, w, h);
    }
    for (const [x, y, w, n] of keys) {
      lay('m_gloss', block(-w / 2 - 0.006, w / 2 + 0.006, -0.013, 0.013, -0.004, 0.006, 0.004), x, y, w, 0.03);
      for (let i = 0; i < n; i++) {
        const at = (i - (n - 1) / 2) * (w / n);
        lay('m_black', block(at - w / n / 2 + 0.0012, at + w / n / 2 - 0.0012, -0.0095, 0.0095, -0.0075, 0, 0.0025), x, y, w, 0.03);
        lay('m_satin', new THREE.BoxGeometry(w / n * 0.34, 0.0016, 0.001).translate(at, 0.001, -0.008), x, y, w, 0.03);
      }
    }
    for (const [x, y, r] of knobs) {
      lay('m_black', new THREE.CylinderGeometry(r * 0.86, r, 0.018, 28).rotateX(Math.PI / 2).translate(0, 0, -0.009), x, y, r * 2, r * 2);
      lay('chrome', new THREE.TorusGeometry(r, 0.0022, 8, 32).translate(0, 0, -0.003), x, y, r * 2, r * 2);
      lay('m_satin', new THREE.BoxGeometry(0.002, r * 0.6, 0.002).translate(0, r * 0.45, -0.0185), x, y, r * 2, r * 2);
    }
    for (const [name, g] of list) {
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      this.put(name, g);
    }
  }

  /** @param blades [[foot, tip], ...] in metres to the left of the middle */
  wipers(blades, even = true) {
    const { strip } = onScreen(this.buckets.get('glass').filter((x) => !x.panel).map((x) => x.g), even);
    for (const [x0, x1] of blades) {
      const s = Math.sign(x1 - x0);
      this.put('trim', strip([x0, 0.03], [x1, 0.1], 0.014, 0.012, 0.007));
      this.put('trim', strip([x0 + s * 0.019, 0.005], [(x0 + x1) / 2 - 0.002, 0.075], 0.012, 0.008, 0.021));
    }
    this.extras.wipers = blades.flatMap(([a, b]) => [b, a, (a + b) / 2 - 0.002, a + Math.sign(b - a) * 0.019].map((x) => Math.round(x * 1000) / 1000));
  }

  /** The steering wheel turns about its column. @param pieces [[surface, geometry], ...] @param ring the piece that is a ring */
  wheel(pieces, ring, spokes = false) {
    const [column] = axisOf(points([{ g: ring.toNonIndexed() }]));
    if (column.z > 0) column.negate(); // towards the driver
    const centre = boxOf(ring).getCenter(new THREE.Vector3());
    for (const [name, g] of pieces) (this.steering.get(name) ?? this.steering.set(name, []).get(name)).push({ g: lighter(g, 0.0004, false, 0.006, this.dense).translate(-centre.x, -centre.y, -centre.z) });
    if (spokes) {
      const r = boxOf(ring).max.x - centre.x;
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), column);
      const own = (name, g) => (this.steering.get(name) ?? this.steering.set(name, []).get(name)).push({ g: g.applyQuaternion(turn) });
      // seen by the driver -z is near; the arms lie a little deeper than the ring
      for (const a of [0, Math.PI, -Math.PI / 2]) {
        const [w, long] = [a < 0 ? 0.03 : 0.042, r * 0.93];
        own('interior', move(block(r * 0.2, long, -w / 2, w / 2, 0.012, 0.03, 0.008), 0, 0, 0, 0, 0, a));
        own('m_satin', move(block(r * 0.42, long - 0.01, -w * 0.3, w * 0.3, 0.007, 0.014, 0.003), 0, 0, 0, 0, 0, a));
      }
      own('interior', block(-r * 0.36, r * 0.36, -r * 0.3, r * 0.28, -0.008, 0.034, 0.018));
      own('chrome', move(new THREE.TorusGeometry(0.017, 0.0025, 8, 28), 0, 0, -0.009, 0, 0, 0));
    }
    this.column = round(column.toArray());
    this.centre = centre;
  }

  /**
   * One wheel of the original as the game wants it: axle along x, outer face to +x, radius 0.335.
   * @param tyre its geometry @param rest {rim: [[surface, g]], tyre: [[surface, g]], caliper: [[surface, g]]}
   */
  roadWheel(tyre, rest) {
    const b = boxOf(tyre);
    const c = b.getCenter(new THREE.Vector3());
    const r = (b.max.y - b.min.y) / 2;
    const fit = new THREE.Matrix4().makeScale(RADIUS / r, RADIUS / r, RADIUS / r).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    const out = { tyre: new Map(), caliper: new Map(), rim: new Map(), at: c, r };
    const put = (set, s, g) => (out[set].get(s) ?? out[set].set(s, []).get(s)).push({ g });
    const g = tyre.clone().applyMatrix4(fit);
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
      if (!faces.length) return;
      const h = lighter(pick(g, faces), i ? 0.0016 : 0.0006);
      h.setAttribute('uv', new THREE.Float32BufferAttribute(h.attributes.position.count * 2, 2));
      put('tyre', i ? 'tread' : 'tire', around(h, !i));
    });
    const FINE = { rim: 0.0002, brake_disc: 0.0005, caliper: 0.0005, m_grey: 0.0008 };
    for (const [set, list] of Object.entries(rest)) for (const [name, q] of list) if (q.index.count) put(set, name, lighter(q.clone().applyMatrix4(fit), FINE[name] ?? 0.0003, false, 0.006, this.dense));
    return out;
  }

  /** The insides of the wheel arches and a floor, for models without them. @param wheels [[z of the axle, radius], ...] */
  arches(wheels, inner, outer, floor) {
    for (const [z, r] of wheels) for (const s of [1, -1]) {
      const g = new THREE.CylinderGeometry(r, r, outer - inner, 24, 1, true, 0, Math.PI);
      g.scale(-1, 1, 1);
      g.index.array.reverse();
      const n = g.attributes.normal;
      for (let i = 0; i < n.count; i++) n.setXYZ(i, -Math.abs(n.getX(i)) * Math.sign(g.attributes.position.getX(i) || 1), -n.getY(i), -n.getZ(i));
      move(g, 0, 0, 0, 0, 0, Math.PI / 2); // axle along x
      const p = g.attributes.position;
      if (boxOf(g).max.y < r * 0.5) move(g, 0, 0, 0, Math.PI, 0, 0);
      this.put('wheelwell', move(g, (s * (inner + outer)) / 2, r * 0.93, z));
      const back = new THREE.CircleGeometry(r, 24, 0, Math.PI);
      this.put('wheelwell', move(back, s * inner, r * 0.93, z, 0, (s * Math.PI) / 2, 0));
    }
    if (floor) {
      const [y, half, z0, z1] = floor;
      this.put('underbody', block(-half, half, y, y + 0.03, z0, z1, 0.01));
    }
  }

  /** @param doors [[panel, z of the hinge, -1 when it is at the back], ...] */
  swings(doors, hood, boot, hingeX = 0.88) {
    const rad = Math.PI / 180;
    const NAMES = [, 'door_fl', 'door_fr', 'door_rl', 'door_rr'];
    this.extras.panels = JSON.stringify([
      ...doors.map(([id, z, way = 1]) => {
        const side = id % 2 ? 1 : -1;
        return { id, name: NAMES[id], pivot: round([side * hingeX, 0.5, z]), axis: [0, 1, 0], angle: -side * way * 64 * rad, reach: Math.round((z - this.box('paint', (p) => p === id)[way > 0 ? 'min' : 'max'].z) * 100) / 100 };
      }),
      { id: 5, name: 'hood', pivot: round([0, ...hood.pivot]), axis: [1, 0, 0], angle: hood.angle * rad },
      { id: 6, name: 'boot', pivot: round([0, ...boot.pivot]), axis: [1, 0, 0], angle: boot.angle * rad },
    ]);
  }

  /** @param ahead, behind what roadWheel() gave for the left wheels */
  write({ ahead, behind, eye }) {
    // a surface the game doesn't know would be plain white
    const known = readFileSync(new URL('../../src/vehicle/materials.js', import.meta.url), 'utf8');
    for (const name of new Set([...this.buckets.keys(), ...[...this.found.keys()].map((k) => k.split('|')[0])])) if (!PLAIN[name] && !name.startsWith('mirror_') && !known.includes(` ${name}:`)) console.log('UNKNOWN SURFACE', name);
    const rect = (name) => {
      const b = this.box(name);
      return round([b.min.x, b.max.x, b.min.y, b.max.y]);
    };
    const mirror = (name) => round(this.box(name).getCenter(new THREE.Vector3()).toArray());
    const radius = (ahead.r + behind.r) / 2;
    const extras = {
      length: this.length, wheelbase: ahead.at.z - behind.at.z, wheel_radius: radius, track_half: (ahead.at.x + behind.at.x) / 2,
      front_axle: this.length / 2 - ahead.at.z, tyre_width: radius / RADIUS, rim_radius: 0.255,
      eye: round(eye ?? [this.centre.x, this.centre.y + 0.21, this.centre.z - 0.6]),
      mirror_c: mirror('mirror_c'), mirror_side: mirror('mirror_l'), gauges: rect('gauges'), screen: rect('screen'), ...this.extras,
    };
    for (const [end, name] of [[1, 'front'], [-1, 'rear']]) if (!points((this.found.get('amber|0') ?? this.buckets.get('amber') ?? []).map((g) => ({ g: g.g ?? g }))).some((p) => p.x > 0.4 && p.z * end > this.length / 2 - 0.55)) console.log('NO TURN SIGNAL', name);
    const file = writer(this.credit, this.plain);
    file.node('body', this.buckets, { extras }, true);
    file.node('steering_wheel', this.steering, { translation: this.centre.toArray(), extras: { axis: this.column } });
    file.node('tyre', behind.tyre);
    file.node('tyre_front', 'tyre');
    file.node('caliper', behind.caliper);
    file.node('caliper_front', ahead.caliper);
    file.node('rim_' + this.rim, behind.rim);
    const bytes = file.finish();
    writeFileSync(new URL(`../../public/models/${this.id}.glb`, import.meta.url), bytes);
    console.log(extras, 'triangles', file.triangles, 'bytes', bytes.length, 'column', this.column);
    console.log(Object.entries(this.report).map(([k, [a, b]]) => `${k}:${a}>${b}`).join(' '));
    const small = (m) => [...m].map(([k, l]) => k + ':' + l.reduce((s, { g }) => s + (g.index ?? g.attributes.position).count / 3, 0)).join(' ');
    console.log(small(this.steering), '|', small(behind.tyre), '|', small(behind.rim), '|', small(behind.caliper));
  }

  /** A tidy engine bay for a model that has none under its bonnet: a tub and an engine with its hoses. @param v cylinders per side */
  engine({ z0, z1, half, floor, top, v = 4, across = false }) {
    const wall = (w, h, x, y, z, rx, ry) => this.put('m_grey', move(new THREE.PlaneGeometry(w, h), x, y, z, rx, ry));
    const high = top - floor;
    wall(half * 2, z1 - z0, 0, floor, (z0 + z1) / 2, -Math.PI / 2, 0);
    for (const s of [1, -1]) wall(z1 - z0, high, s * half, floor + high / 2, (z0 + z1) / 2, 0, (-s * Math.PI) / 2);
    wall(half * 2, high, 0, floor + high / 2, z0, 0, 0);
    wall(half * 2, high * 0.8, 0, floor + high * 0.4, z1, 0, Math.PI);
    if (across) return;
    const m = (z0 + z1) / 2 + 0.03;
    const y = top - 0.12;
    this.put('m_cover', block(-0.24, 0.24, floor + 0.05, y, m - 0.3, m + 0.3, 0.04));
    this.put('m_metal', block(-0.1, 0.1, y - 0.005, y + 0.012, m - 0.2, m + 0.2, 0.006));
    for (const s of [1, -1]) {
      for (let i = 0; i < v; i++) {
        const z = m - 0.21 + (i * 0.42) / Math.max(1, v - 1);
        this.put('m_metal', pipe([[s * 0.1, y + 0.005, z], [s * 0.2, y + 0.005, z], [s * 0.27, y - 0.08, z]], 0.026, 10));
      }
      this.put('m_grey', block(s > 0 ? 0.25 : -0.36, s > 0 ? 0.36 : -0.25, floor + 0.04, y - 0.14, m - 0.27, m + 0.27, 0.03));
      this.put('m_black', can(0.07, 0.06, s * (half - 0.1), y - 0.03, z0 + 0.16));
      this.put('m_metal', can(0.028, 0.03, s * (half - 0.1), y + 0.01, z0 + 0.16));
    }
    this.put('m_black', block(half - 0.2, half - 0.03, floor + 0.05, y - 0.05, m + 0.02, m + 0.3, 0.02));
    this.put('m_red', can(0.018, 0.035, half - 0.08, y - 0.04, m + 0.08));
    this.put('m_black', block(0.03 - half, 0.22 - half, floor + 0.05, y - 0.03, m + 0.02, m + 0.32, 0.03));
    this.put('m_dark', pipe([[0.14 - half, y - 0.1, m + 0.05], [0.18 - half, y - 0.06, m - 0.15], [-0.25, y - 0.05, m - 0.27], [-0.05, y - 0.05, m - 0.29]], 0.045, 20));
    this.put('m_black', block(0.05 - half, half - 0.05, floor + 0.03, y - 0.03, z1 - 0.07, z1 - 0.01, 0.02));
  }
}

/** New normals for a surface whose own are uneven: smooth across edges that bend less than `crease` degrees.
 * @param keep how much of the original normal stays (0..1) */
export function smooth(g, crease = 32, keep = 0) {
  const flat = g.index ? g.toNonIndexed() : g;
  const { position: p, normal: n } = flat.attributes;
  const count = p.count / 3;
  const [a, b, c, e1, e2] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  const face = new Float32Array(count * 3);
  const corners = new Map(); // place -> [face, weight]
  const at = new Array(count * 3);
  for (let f = 0; f < count; f++) {
    const v = [a, b, c].map((x, k) => x.fromBufferAttribute(p, f * 3 + k));
    const cross = e1.subVectors(b, a).cross(e2.subVectors(c, a));
    const area = cross.length();
    cross.divideScalar(area || 1);
    // wound the other way round here and there
    if (cross.x * n.getX(f * 3) + cross.y * n.getY(f * 3) + cross.z * n.getZ(f * 3) < 0) cross.negate();
    cross.toArray(face, f * 3);
    v.forEach((x, k) => {
      const u = e1.subVectors(v[(k + 1) % 3], x);
      const w = e2.subVectors(v[(k + 2) % 3], x);
      const key = x.toArray().map((t) => Math.round(t * 5e3)).join();
      at[f * 3 + k] = key;
      (corners.get(key) ?? corners.set(key, []).get(key)).push([f, (u.angleTo(w) || 0) * Math.sqrt(area)]);
    });
  }
  // a face that looks the other way than all it touches was turned over by mistake
  const edges = new Map();
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [at[i], at[i % 3 === 2 ? i - 2 : i + 1]].sort();
    (edges.get(u + '|' + v) ?? edges.set(u + '|' + v, []).get(u + '|' + v)).push(Math.floor(i / 3));
  }
  const against = new Int8Array(count).fill(1); // 1 nothing known, 2 all against it, 0 some agree
  for (const list of edges.values()) for (const f of list) for (const h of list) if (f !== h && against[f]) {
    const d = face[f * 3] * face[h * 3] + face[f * 3 + 1] * face[h * 3 + 1] + face[f * 3 + 2] * face[h * 3 + 2];
    against[f] = d < -0.4 && !(list.length > 2) ? 2 : 0;
  }
  against.forEach((v, f) => {
    if (v !== 2) return;
    for (let k = 0; k < 3; k++) face[f * 3 + k] *= -1;
    for (let k = 0; k < 3; k++) {
      const x = p.getComponent(f * 3 + 1, k);
      p.setComponent(f * 3 + 1, k, p.getComponent(f * 3 + 2, k));
      p.setComponent(f * 3 + 2, k, x);
    }
    [at[f * 3 + 1], at[f * 3 + 2]] = [at[f * 3 + 2], at[f * 3 + 1]];
  });
  const limit = Math.cos((crease * Math.PI) / 180);
  for (let i = 0; i < p.count; i++) {
    const f = Math.floor(i / 3) * 3;
    a.set(0, 0, 0);
    for (const [g2, w] of corners.get(at[i])) {
      b.fromArray(face, g2 * 3);
      if (b.x * face[f] + b.y * face[f + 1] + b.z * face[f + 2] > limit) a.addScaledVector(b, w);
    }
    a.normalize();
    if (keep) a.multiplyScalar(1 - keep).addScaledVector(b.fromBufferAttribute(n, i), keep).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
  }
  flat.setIndex([...Array(p.count).keys()]);
  return flat;
}

/** Closes holes that up to `most` edges run around, such as a triangle the original lost. @param large longest edge, metres */
export function patch(g, most = 5, large = 0.25) {
  const p = g.attributes.position;
  const key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((t) => Math.round(t * 5e3)).join();
  const edges = new Map();
  for (let i = 0; i < g.index.count; i++) {
    const [a, b] = [g.index.getX(i), g.index.getX(i % 3 === 2 ? i - 2 : i + 1)];
    const [u, v] = [key(a), key(b)];
    const id = u < v ? u + '|' + v : v + '|' + u;
    edges.set(id, edges.has(id) ? null : [u, v, a, b]);
  }
  const from = new Map(); // place -> open edges that start there
  for (const e of edges.values()) if (e && e[0] !== e[1]) (from.get(e[0]) ?? from.set(e[0], []).get(e[0])).push(e);
  const index = [...g.index.array];
  const used = new Set();
  let closed = 0;
  const v = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
  for (const start of [...from.values()].flat()) {
    if (used.has(start)) continue;
    // the shortest way round
    let ways = [[start]];
    let loop = null;
    while (ways.length && !loop && ways[0].length < most) {
      ways = ways.flatMap((w) => (from.get(w[w.length - 1][1]) ?? []).filter((e) => !used.has(e) && !w.includes(e)).map((e) => [...w, e])).slice(0, 60);
      loop = ways.find((w) => w[w.length - 1][1] === start[0]);
    }
    if (!loop || loop.length < 3 || loop.some((e) => v(e[2]).distanceTo(v(e[3])) > large)) continue;
    loop.forEach((e) => used.add(e));
    for (let k = 1; k < loop.length - 1; k++) index.push(loop[0][2], loop[k + 1][2], loop[k][2]);
    closed++;
  }
  const out = g.clone();
  out.setIndex(index);
  return [out, closed];
}

/** Turns round triangles that face away from their own normals: making a skin lighter leaves a few, and they look like holes. */
function righted(g) {
  const { position: p, normal: n } = g.attributes;
  const [a, b, c, t] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const index = [...g.index.array];
  for (let i = 0; i < index.length; i += 3) {
    const at = [index[i], index[i + 1], index[i + 2]];
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, at[k]));
    b.sub(a).cross(c.sub(a)).normalize();
    a.set(0, 0, 0);
    for (const k of at) a.add(t.fromBufferAttribute(n, k));
    if (b.dot(a) < -0.6) [index[i + 1], index[i + 2]] = [at[2], at[1]];
  }
  const out = g.clone();
  out.setIndex(index);
  return out;
}

/** Turns every triangle towards `to`, a point or a function (corner) => point: linings that the original left with their faces any way round. */
export function towards(g, to) {
  const flat = g.index ? g.toNonIndexed() : g.clone();
  const p = flat.attributes.position;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (let i = 0; i < p.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k));
    n.copy(b).sub(a).cross(c.clone().sub(a));
    if (n.dot(a.clone().sub(to.isVector3 ? to : to(a))) > 0) {
      p.setXYZ(i + 1, c.x, c.y, c.z);
      p.setXYZ(i + 2, b.x, b.y, b.z);
    }
  }
  flat.deleteAttribute('normal');
  flat.computeVertexNormals(); // one to a face, which smooth() then goes by
  flat.setIndex([...Array(p.count).keys()]);
  return smooth(flat, 50);
}
