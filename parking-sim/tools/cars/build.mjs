// What all scripts share that turn a downloaded car into one the game can drive (see tools/porsche for the
// newest example): loading in real size, thinning out, wheels, the steering wheel, plates, wipers, writing.
import { writeFileSync } from 'node:fs';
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

/** Collects the surfaces of a car and writes it. */
export class Builder {
  constructor({ id, rim, credit, length, plain = {}, error = {}, dense = false }) {
    Object.assign(this, { id, rim, credit, length, dense, error: { ...ERROR, ...error }, plain: { ...PLAIN, ...plain } });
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

  thin() {
    for (const [key, list] of this.found) {
      const [name, panel] = key.split('|');
      let g = join(list);
      const before = g.index.count / 3;
      if (name.startsWith('mirror_') || name === 'screen' || name === 'gauges') g = facing(g);
      g = lighter(g, this.error[name] ?? 0.0005, false, BEND[name], this.dense);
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
  wheel(pieces, ring) {
    const [column] = axisOf(points([{ g: ring.toNonIndexed() }]));
    if (column.z > 0) column.negate(); // towards the driver
    const centre = boxOf(ring).getCenter(new THREE.Vector3());
    for (const [name, g] of pieces) (this.steering.get(name) ?? this.steering.set(name, []).get(name)).push({ g: lighter(g, 0.0004, false, 0.006, this.dense).translate(-centre.x, -centre.y, -centre.z) });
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

  /** @param doors [[panel, z of the hinge, x of the hinge, reach], ...] */
  swings(doors, hood, boot, hingeX = 0.88) {
    const rad = Math.PI / 180;
    const NAMES = [, 'door_fl', 'door_fr', 'door_rl', 'door_rr'];
    this.extras.panels = JSON.stringify([
      ...doors.map(([id, z]) => {
        const side = id % 2 ? 1 : -1;
        return { id, name: NAMES[id], pivot: round([side * hingeX, 0.5, z]), axis: [0, 1, 0], angle: -side * 64 * rad, reach: Math.round((z - this.box('paint', (p) => p === id).min.z) * 100) / 100 };
      }),
      { id: 5, name: 'hood', pivot: round([0, ...hood.pivot]), axis: [1, 0, 0], angle: hood.angle * rad },
      { id: 6, name: 'boot', pivot: round([0, ...boot.pivot]), axis: [1, 0, 0], angle: boot.angle * rad },
    ]);
  }

  /** @param ahead, behind what roadWheel() gave for the left wheels */
  write({ ahead, behind, eye }) {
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
    const small = (m) => [...m].map(([k, l]) => k + ':' + l.reduce((s, { g }) => s + g.index.count / 3, 0)).join(' ');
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
