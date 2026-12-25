// Turns the downloaded "2021 BMW M4 Competition" by Ricy (see CREDITS.md) into the model the game
// drives: real size, the game's surfaces by name, doors, bonnet and boot numbered, wheels upright.
// Run: node tools/bmw/convert.mjs FOLDER_WITH_scene.gltf
// Writes public/models/bmw.glb. The few pictures it uses are in src/vehicle/bmwPictures.js.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { RADIUS, around, axisOf, block, can, islands, move, onScreen, outside, pick, pipe, points, readScene, split, wallAt, writer } from '../cars/lib.mjs';

const dir = process.argv[2].replace(/\/?$/, '/');
const LENGTH = 4.794;

// ---- read: every primitive in the axes of the car (+x left, +y up, +z ahead)
const scene = await readScene(dir);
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
const { strip } = onScreen(buckets.get('glass').filter((x) => !x.panel).map((x) => x.g));
const WIPERS = [[0.6, 0.06], [0.0, -0.53]]; // foot and tip of each blade
for (const [x0, x1] of WIPERS) {
  put('trim', strip([x0, 0.03], [x1, 0.1], 0.014, 0.012, 0.003));
  put('trim', strip([x0 - 0.019, 0.005], [(x0 + x1) / 2 - 0.002, 0.075], 0.012, 0.008, 0.016));
}

// ---- steering wheel around its column
const wheel = parts.filter((p) => named(p, /steering/i));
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
// ---- write
const file = writer('"2021 BMW M4 Competition" by Ricy, https://sketchfab.com/3d-models/2021-bmw-m4-competition-d3f07b471d9f4a2c9a2acf79d88a3645, CC BY 4.0, changed', PLAIN);
const { node } = file;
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
const bytes = file.finish();
writeFileSync(new URL('../../public/models/bmw.glb', import.meta.url), bytes);
console.log(extras, 'triangles', file.triangles, 'bytes', bytes.length, 'axle', ahead.camber.toArray().map((x) => x.toFixed(3)), behind.camber.toArray().map((x) => x.toFixed(3)), 'tyre width', ahead.wide, behind.wide, 'column', column.toArray());
console.log([...buckets].map(([k, l]) => `${k}:${l.reduce((s, { g }) => s + (g.index ? g.index.count : g.attributes.position.count) / 3, 0)}[${[...new Set(l.map((x) => x.panel))]}]`).join(' '));
