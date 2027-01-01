// Turns the downloaded "Mercedes E Class W212" by Peter_D (see CREDITS.md) into the model the game
// drives: real size, the game's surfaces by name, five panels numbered, fewer triangles where nobody
// can see them missing.
// Run: python3 -I tools/mercedes/pictures.py FOLDER MAPS.json && node tools/mercedes/convert.mjs FOLDER MAPS.json
// Writes public/models/mercedes.glb. The pictures it uses are in src/vehicle/mercedesPictures.js.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { RADIUS, around, axisOf, islands, move, onScreen, outside, pick, points, readScene, split, writer } from '../cars/lib.mjs';

const dir = process.argv[2].replace(/\/?$/, '/');
const maps = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const LENGTH = 4.879;
await MeshoptSimplifier.ready;

// ---- read: every primitive in the axes of the car (+x left, +y up, +z ahead)
const scene = await readScene(dir);
const parts = [];
const turn = new THREE.Matrix4().makeRotationY(Math.PI);
scene.traverse((m) => {
  if (!m.isMesh) return;
  const g = m.geometry.clone().applyMatrix4(turn.clone().multiply(m.matrixWorld));
  if (m.matrixWorld.determinant() < 0) for (let i = 0, a = g.index.array; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]];
  const found = m.name.match(/^mesh_(.+?)_mat_(.+?)_0/);
  if (!found) throw new Error('mesh ' + m.name);
  const [, object, mat] = found;
  parts.push({ object, mat, g });
});
const all = new THREE.Box3();
for (const p of parts) all.union(new THREE.Box3().setFromBufferAttribute(p.g.attributes.position));
const K = LENGTH / (all.max.z - all.min.z);
const shift = new THREE.Matrix4().makeScale(K, K, K).multiply(new THREE.Matrix4().makeTranslation(0, -all.min.y, -(all.max.z + all.min.z) / 2));
for (const p of parts) p.g.applyMatrix4(shift);

// ---- what is what: the colour under the middle of a face decides
const N = maps.size;
/** The same mesh in pieces by name. @param name (colour, middle of the face, its normal, u, v) => surface, null = left out */
function sorted(g, atlas, name) {
  const { position: p, normal: n, uv } = g.attributes;
  const sets = new Map();
  for (let f = 0; f < g.index.count / 3; f++) {
    const c = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const i = g.index.getX(f * 3 + k);
      [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), uv.getX(i), uv.getY(i)].forEach((x, j) => (c[j] += x / 3));
    }
    const [u, v] = [c[6] - Math.floor(c[6]), c[7] - Math.floor(c[7])];
    const at = Math.min(N - 1, Math.floor(v * N)) * N + Math.min(N - 1, Math.floor(u * N));
    const colour = maps[atlas]?.slice(at * 3, at * 3 + 3);
    const s = name({ colour, at, x: c[0], y: c[1], z: c[2], nx: c[3], ny: c[4], nz: c[5], u, v });
    if (s) (sets.get(s) ?? sets.set(s, []).get(s)).push(f);
  }
  return [...sets].map(([s, faces]) => [s, pick(g, faces)]);
}
/** Coordinates of the whole atlas -> of the piece that was cut out of it. */
function cropped(g, name) {
  const [x0, y0, x1, y1] = maps.crops[name];
  const { uv } = g.attributes;
  const out = new THREE.Float32BufferAttribute(uv.count * 2, 2);
  for (let i = 0; i < uv.count; i++) out.setXY(i, (uv.getX(i) - Math.floor(uv.getX(i)) - x0) / (x1 - x0), (uv.getY(i) - Math.floor(uv.getY(i)) - y0) / (y1 - y0));
  g.setAttribute('uv', out);
  return g;
}

const SMALL = 0.02; // metres
const PICTURED = new Set(['m_hide', 'm_wood', 'm_engine', 'm_badge', 'm_buttons', 'tire', 'tread']);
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
const PANEL = { DoorFL: 1, DoorFR: 2, DoorRL: 3, DoorRR: 4, Hood: 5, Trunk: 6 };
const box = (g) => new THREE.Box3().setFromBufferAttribute(g.toNonIndexed().attributes.position);
const lum = (c) => (c[0] + c[1] + c[2]) / 3;

/** Pieces of one of the original's materials. */
function surfaces(mat, g, panel) {
  switch (mat) {
    case 'body': return [['paint', g]];
    case 'rubber': return [['m_black', g]];
    case 'glass': {
      const out = [];
      for (const i of islands(g)) {
        const one = pick(g, i.faces);
        const c = i.box.getCenter(new THREE.Vector3());
        if (panel) out.push([i.box.max.x - i.box.min.x < 0.16 && Math.abs(c.x) > 0.85 ? 'lamp_glass' : 'glass', one]); // cover of the lamp in the mirror
        else out.push([c.y < 0.9 ? 'lamp_glass' : 'glass', one]);
      }
      return out.map(([s, h]) => [s, s === 'glass' ? outside(h) : h]).filter(([, h]) => h.index.count);
    }
    case 'plastic': return sorted(g, 'plastic', ({ at }) => (maps.mesh[at] ? 'grille' : 'trim'));
    case 'chrome': {
      const out = [];
      for (const i of islands(g)) {
        const one = pick(g, i.faces);
        const c = i.box.getCenter(new THREE.Vector3());
        const size = i.box.getSize(new THREE.Vector3());
        // the glass of the mirrors is one smooth sheet that looks back
        let nz = 0;
        for (const f of i.faces) nz += g.attributes.normal.getZ(g.index.getX(f * 3)) / i.faces.length;
        if ((panel === 1 || panel === 2) && nz < -0.6 && size.x > 0.15 && Math.abs(c.x) > 0.9 && c.y > 0.95) out.push([c.x > 0 ? 'mirror_l' : 'mirror_r', one]);
        else out.push(...sorted(one, 'chrome', ({ u, v }) => (u > 0.172 && u < 0.25 && v > 0.09 && v < 0.168 ? 'm_badge' : 'chrome')));
      }
      return out;
    }
    case 'lights':
      return sorted(g, 'lights', ({ colour: [r, gr, b], x, y, z }) => {
        if (r > 200 && gr < 160) return 'm_orange';
        if (y > 1) return 'brake_light';
        if (Math.abs(r - b) < 20) return r < 120 ? 'm_gloss' : !panel ? 'm_clear' : 'reverse_light';
        if (z < 0) return r < 100 ? 'taillight' : 'reflector';
        if (r > 195) return 'headlight';
        return gr > 235 ? 'drl' : 'lens';
      });
    case 'lights_glass': return sorted(g, 'lights', ({ y, z, v }) => (z > 0 ? 'lamp_glass' : y < 0.765 && v > 0 ? 'm_edge' : 'tail_glass')).map(([s, h]) => [s === 'm_edge' ? 'lamp_glass' : s, h]);
    case 'lights_glass2': return []; // a second red sheet right behind the first
    case 'leather': return [['m_hide', g]];
    case 'inside_panel': {
      const out = [];
      for (const i of islands(g)) {
        const c = i.box.getCenter(new THREE.Vector3());
        const one = pick(g, i.faces);
        if (!panel && c.y > 1.2 && c.z > 0.1 && i.faces.length < 60 && i.box.max.x - i.box.min.x > 0.2) out.push(['mirror_c', one]);
        else out.push(...sorted(one, 'inside_panel', ({ colour: [r, , b] }) => (r - b > 25 ? 'm_wood' : 'm_satin')));
      }
      return out;
    }
    case 'salon':
      return sorted(g, 'salon', ({ colour, x, y, z, ny }) => (lum(colour) < 42 ? 'm_belt' : y > 1.16 || (y > 1.0 && z < -0.6) || (y > 0.94 && z > 0.44 && Math.abs(x) > 0.6) ? 'headliner' : y < 0.36 && ny > 0.3 ? 'carpet' : y < 0.62 ? 'lower' : 'interior'));
    case 'inside_gauges': {
      const out = [];
      for (const i of islands(g)) {
        const c = i.box.getCenter(new THREE.Vector3());
        const s = i.box.getSize(new THREE.Vector3());
        const face = s.x > 0.09 && s.y > 0.07 && s.z < 0.005;
        out.push([!face ? 'm_buttons' : c.x > 0.12 ? 'gauges' : 'screen', pick(g, i.faces)]);
      }
      return out;
    }
    case 'bottom':
      return sorted(g, 'bottom', ({ colour, u, v, y }) => (u < 0.355 && v < 0.375 && y > 0.3 ? 'm_engine' : lum(colour) > 120 ? 'm_metal' : lum(colour) > 62 ? 'm_grey' : y > 0.42 ? 'm_dark' : 'underbody'));
    case 'brakes': return [['m_grey', g]];
    default: throw new Error(mat);
  }
}
// how far a surface may move, in metres
const ERROR = { paint: 0.0003, glass: 0.0004, chrome: 0, trim: 0.001, m_hide: 0.0013, interior: 0.0011, lower: 0.002, carpet: 0.003, headliner: 0.0012, m_wood: 0.0006, m_satin: 0.0009, m_buttons: 0.0005, m_dark: 0.0015, m_grey: 0.002, m_metal: 0.002, m_engine: 0.0012, underbody: 0.004, m_black: 0.003, lamp_glass: 0.0008, tail_glass: 0.0006, m_belt: 0.0012 };
const LOOSE = /^(Wheel|Brake|Gauge_|Wipper|SteeringWheel)/; // moves by itself, or is drawn by the game
const report = {};
for (const p of parts) {
  if (LOOSE.test(p.object)) continue;
  const panel = PANEL[p.object] ?? 0;
  for (let [name, g] of surfaces(p.mat, p.g, panel)) {
    if (name === 'm_engine') cropped(g, 'engine');
    if (name === 'm_wood') cropped(g, 'wood');
    if (name === 'm_badge') cropped(g, 'star');
    const before = g.index.count / 3;
    g = lighter(g, ERROR[name] ?? 0.0005, PICTURED.has(name), { paint: 0.03, glass: 0.03, chrome: 0.02, trim: 0.008 }[name]);
    const r = (report[name] ??= [0, 0]);
    r[0] += before;
    r[1] += g.index.count / 3;
    put(name, g, panel);
  }
}

// turn signals: a second skin that only ever adds light, over the daytime strips in front, the clear strips
// behind and the lamps in the mirrors
for (const [from, end] of [['drl', 1], ['m_clear', -1], ['m_orange', 1]]) {
  for (const { g, panel } of buckets.get(from)) {
    const [, outer] = split(g, from === 'drl' ? 0.6 : 0);
    if (!outer.index.count) continue;
    const { position: p, normal: n } = outer.attributes;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.002, p.getY(i) + n.getY(i) * 0.002, p.getZ(i) + n.getZ(i) * 0.002 + end * 0.002);
    put('amber', outer, panel);
  }
}

// ---- number plates on the black holders of the original
const holders = new THREE.Group();
for (const { g } of buckets.get('trim')) holders.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
const ray = new THREE.Raycaster();
const holder = (y, end) => {
  ray.set(new THREE.Vector3(0.12, y, end * 4), new THREE.Vector3(0, 0, -end));
  return ray.intersectObject(holders, true)[0]?.point.z;
};
const PLATE = {};
for (const [end, from, to] of [[1, 0.25, 0.6], [-1, 0.6, 0.9]]) {
  // the holder is where the black plastic stands out flat
  const rows = [];
  for (let y = from; y <= to; y += 0.004) rows.push([y, holder(y, end)]);
  const best = rows.map(([y]) => {
    const at = [-0.05, -0.025, 0, 0.025, 0.05].map((d) => holder(y + d, end));
    const lean = (at[4] - at[0]) / 0.1;
    const bend = Math.max(...at.map((z, i) => Math.abs(z - at[2] - lean * (i - 2) * 0.025)));
    return { y, z: at[2], lean, bend };
  }).filter((r) => Number.isFinite(r.bend) && r.bend < 0.004);
  const far = Math.max(...best.map((r) => r.z * end));
  const good = best.filter((r) => r.z * end > far - 0.02);
  const { y, z, lean } = good[good.length >> 1];
  const flat = new THREE.BoxGeometry(0.52, 0.113, 0.006);
  move(flat, 0, y, z + end * 0.006, Math.atan(lean));
  put('plate', flat, end < 0 ? 6 : 0);
  const b = new THREE.Box3().setFromBufferAttribute(flat.attributes.position);
  PLATE[end] = [b.min.y, b.max.y];
  console.log('plate', end, y.toFixed(3), z.toFixed(3), 'lean', lean.toFixed(3), good.length);
}

// ---- wipers: they lie on the foot of the windscreen
const { strip } = onScreen(buckets.get('glass').filter((x) => !x.panel).map((x) => x.g));
const WIPERS = [[0.6, 0.02], [0.02, -0.56]]; // foot and tip of each blade
for (const [x0, x1] of WIPERS) {
  put('trim', strip([x0, 0.03], [x1, 0.1], 0.014, 0.012, 0.003));
  put('trim', strip([x0 - 0.019, 0.005], [(x0 + x1) / 2 - 0.002, 0.075], 0.012, 0.008, 0.016));
}

// ---- steering wheel around its column
const wheel = parts.filter((p) => p.object === 'SteeringWheel');
const rimPts = points(wheel.filter((p) => p.mat === 'leather'));
const [column] = axisOf(rimPts);
if (column.z > 0) column.negate(); // towards the driver
const centre = new THREE.Box3().setFromPoints(rimPts).getCenter(new THREE.Vector3());
const steering = new Map();
for (const p of wheel) {
  const name = { leather: 'm_hide', inside_gauges: 'm_buttons', inside_panel: 'm_satin', salon: 'm_dark' }[p.mat];
  const g = lighter(p.g, 0.0004, PICTURED.has(name)).translate(-centre.x, -centre.y, -centre.z);
  (steering.get(name) ?? steering.set(name, []).get(name)).push({ g });
}

// ---- wheels: axle along x, outer face to +x, radius 0.335
function wheelSet(front) {
  // the names of the rear wheels are mixed up: their place counts
  const mine = (object) => parts.filter((p) => {
    if (!new RegExp(`^${object}[FR][LR]$`).test(p.object)) return false;
    const c = box(p.g).getCenter(new THREE.Vector3());
    return c.x > 0 && c.z > 0 === front;
  });
  const tyre = mine('Wheel').find((p) => p.mat === 'tires').g;
  const b = box(tyre);
  const c = b.getCenter(new THREE.Vector3());
  const r = (b.max.y - b.min.y) / 2;
  const fit = new THREE.Matrix4().makeScale(RADIUS / r, RADIUS / r, RADIUS / r).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const out = { tyre: new Map(), caliper: new Map(), rim: new Map() };
  const add = (set, s, g) => (out[set].get(s) ?? out[set].set(s, []).get(s)).push({ g });
  for (const p of mine('Wheel')) {
    const g = p.g.clone().applyMatrix4(fit);
    if (p.mat === 'tires') for (const [s, h] of sorted(g, null, ({ nx, y, z }) => (Math.abs(nx) > 0.55 || Math.hypot(y, z) < 0.3 ? 'tire' : 'tread'))) add('tyre', s, around(lighter(h, 0.0008, true), s === 'tire'));
    else for (const [s, h] of sorted(g, 'wheels', ({ colour }) => (lum(colour) > 100 ? 'rim' : 'rim_dark'))) add('rim', s, lighter(h, 0.0004));
  }
  for (const p of mine('BrakeDisk')) for (const [s, h] of sorted(p.g.clone().applyMatrix4(fit), 'brakes', ({ colour }) => (lum(colour) > 130 ? 'brake_disc' : 'm_grey'))) add('tyre', s, lighter(h, 0.0006));
  for (const p of mine('Brake')) for (const [s, h] of sorted(p.g.clone().applyMatrix4(fit), 'brakes', ({ colour: [red, gr] }) => (red - gr > 30 ? 'caliper' : gr > 130 ? 'm_clear' : 'm_dark'))) add('caliper', s, lighter(h, 0.0005));
  return { ...out, at: c, r };
}
const [ahead, behind] = [wheelSet(true), wheelSet(false)];

// ---- plain colours share one material: colour, roughness and metal travel with the points
const PLAIN = {
  m_dark: [0x1b1b1c, 0.72, 0.1], m_black: [0x0c0c0d, 0.85, 0], m_gloss: [0x101114, 0.2, 0.3], m_grey: [0x55575a, 0.55, 0.4], m_metal: [0xa9adb1, 0.4, 0.8],
  m_satin: [0xb4b7bb, 0.32, 0.9], m_clear: [0xdfe3e6, 0.12, 0.2], m_orange: [0xd8560a, 0.25, 0], m_belt: [0x151516, 0.9, 0],
};
// ---- write
const file = writer('"Mercedes E Class W212" by Peter_D, https://sketchfab.com/3d-models/mercedes-e-class-w212-119c5e10733142b197aa53b86f6aeb04, CC BY 4.0, changed', PLAIN);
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
const hinge = { x: 0.88, f: fl.max.z - 0.06, r: rl.max.z - 0.05 };
const swing = (id, name, z, side) => ({ id, name, pivot: round([side * hinge.x, 0.5, z]), axis: [0, 1, 0], angle: -side * 64 * rad, reach: Math.round((z - (id < 3 ? fl : rl).min.z) * 100) / 100 });
const extras = {
  length: LENGTH,
  wheelbase: ahead.at.z - behind.at.z,
  wheel_radius: wheelRadius,
  track_half: (ahead.at.x + behind.at.x) / 2,
  front_axle: LENGTH / 2 - ahead.at.z,
  tyre_width: wheelRadius / RADIUS,
  rim_radius: 0.255,
  eye: round([centre.x, 1.15, centre.z - 0.75]),
  mirror_c: mirrorAt('mirror_c'),
  mirror_side: mirrorAt('mirror_l'),
  plate_f: round(PLATE[1]),
  plate_r: round(PLATE[-1]),
  gauges: rect('gauges'),
  screen: rect('screen'),
  mesh: 24, // cells of the grille, per metre
  wipers: WIPERS.flatMap(([a, b]) => [b, a, (a + b) / 2 - 0.002, a - 0.019].map((x) => Math.round(x * 1000) / 1000)),
  panels: JSON.stringify([
    swing(1, 'door_fl', hinge.f, 1), swing(2, 'door_fr', hinge.f, -1), swing(3, 'door_rl', hinge.r, 1), swing(4, 'door_rr', hinge.r, -1),
    { id: 5, name: 'hood', pivot: round([0, hood.max.y - 0.05, hood.min.z + 0.03]), axis: [1, 0, 0], angle: -48 * rad },
    { id: 6, name: 'boot', pivot: round([0, lid.max.y - 0.05, lid.max.z - 0.03]), axis: [1, 0, 0], angle: 72 * rad },
  ]),
};
node('body', buckets, { extras }, true);
node('steering_wheel', steering, { translation: centre.toArray(), extras: { axis: round(column.toArray()) } });
node('tyre', behind.tyre);
node('tyre_front', 'tyre');
node('caliper', behind.caliper);
node('caliper_front', ahead.caliper);
node('rim_e', behind.rim);
const bytes = file.finish();
writeFileSync(new URL('../../public/models/mercedes.glb', import.meta.url), bytes);
console.log(extras, 'triangles', file.triangles, 'bytes', bytes.length, 'column', round(column.toArray()));
console.log(Object.entries(report).map(([k, [a, b]]) => `${k}:${a}>${b}`).join(' '));
const small = (m) => [...m].map(([k, l]) => k + ':' + l.reduce((s, { g }) => s + g.index.count / 3, 0)).join(' ');
console.log(small(steering), '|', small(behind.tyre), '|', small(behind.rim), '|', small(behind.caliper));
