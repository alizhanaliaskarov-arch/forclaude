// Makes public/models/supra.glb from "Toyota Supra MK IV (1994)" by Martin Trafas and the cabin of "Audi A5 Sportback
// S Line - 2021" by Unn Interativa (both CC BY 4.0, see CREDITS.md): the Supra comes with a bare black one.
// Run: node tools/supra/convert.mjs FOLDER_OF_THE_SUPRA FOLDER_OF_THE_A5 (each with scene.gltf and scene.bin)
import * as THREE from 'three';
import { axisOf, block, can, islands, move, pipe, points } from '../cars/lib.mjs';
import { Builder, boxOf, hangs, join, load, single, within } from '../cars/build.mjs';
import { cabin, kind, panelOf, steering } from '../audi/cabin.mjs';

const LENGTH = 4.515;
const { parts } = await load(process.argv[2], LENGTH, 2);
const car = new Builder({
  id: 'supra', rim: 'supra', length: LENGTH, dense: true,
  error: { trim: 0.0008, m_dark: 0.0008, m_satin: 0.0006, stitch: 0.001, chrome: 0.0005, headlight: 0.0005, lens: 0.0006, taillight: 0.0006, brake_light: 0.0006, reverse_light: 0.0008, m_orange: 0.0008, m_wing: 0.0004, mirror_l: 0.0003, mirror_r: 0.0003 },
  credit: '"Toyota Supra MK IV (1994)" by Martin Trafas, https://sketchfab.com/3d-models/toyota-supra-mk-iv-1994-eb9bb1eb41db431cb078088ae1ce45f8, and the cabin of "Audi A5 Sportback S Line - 2021" by Unn Interativa, https://sketchfab.com/3d-models/audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9, both CC BY 4.0, changed',
});
const swingsWith = hangs({ front: [-0.7, 0.66], side: 0.68, low: 0.3 });
const isHatch = (b) => b.min.y > 0.84 && b.max.z < -0.8 && b.min.x > -0.6 && b.max.x < 0.6;
let emblem;

car.sort(parts, (part, n) => {
  if (n > 15 && n < 32) return null; // the wheels come below
  return (b, i, g) => {
    const mid = b.getCenter(new THREE.Vector3());
    const [x, y, z] = [Math.abs(mid.x), mid.y, mid.z];
    const door = swingsWith(b);
    const side = mid.x > 0 ? 1 : 2;
    const lid = isHatch(b) ? 6 : 0;
    switch (n) {
      case 0:
        if (b.min.z > 0.5 && b.max.z < 2.095 && b.min.y > 0.62 && b.max.x > 0.7 && b.min.x < -0.7) return ['paint', 5];
        if (b.max.z < -0.8 && b.min.y > 0.81) return ['paint', 6];
        return ['paint', y > 0.33 ? door : 0];
      case 1: // the badges
        if (z > 2) emblem = g.clone();
        return ['chrome', z > 2 ? 0 : 6];
      case 2: return ['brake_light', 6];
      case 3: return b.max.x - b.min.x < 0.115 && b.max.x - b.min.x > 0.1 && b.max.z > 1.955 ? ['headlight', 0] : x > 0.5 && x < 0.57 ? ['headlight', 0] : ['chrome', 0];
      case 4: return ['reverse_light', 0];
      case 5: case 6: return ['m_orange', 0];
      case 7:
        if (door) return [b.max.y < 0.95 ? 'trim' : 'glass', door];
        return b.max.x - b.min.x < 0.2 && b.max.z - b.min.z < 0.02 ? ['trim', 0] : ['glass', b.max.z < -0.8 && x < 0.1 ? 6 : 0];
      case 8: return ['drl', 0];
      case 9: return [x > 0.42 ? 'taillight' : 'brake_light', 0];
      case 10: return ['m_dark', 0];
      case 11:
        if (z < -2 && b.max.x - b.min.x < 0.1) return null; // caps over the round lamps
        if (y > 0.93) return null;
        if (z < -1.5) return [x < 0.7 ? 'lamp_glass' : 'm_orange', 0];
        return z > 1.8 && b.max.x - b.min.x < 0.09 ? ['lens', 0] : ['lamp_glass', 0];
      case 12:
        if (z > 0.55 && z < 0.9 && x < 0.6 && b.max.x - b.min.x < 0.6) return null; // wipers, made anew
        if (y < 0.4 && z < -0.5) return [b.max.z - b.min.z > 0.6 ? 'm_metal' : 'chrome', 0]; // exhaust
        if (door && x > 0.8) return ['trim', door];
        return ['trim', y > 0.93 && z < -0.95 && x < 0.5 ? 6 : lid];
      case 13:
        if (b.max.y > 1.2) {
          // the lining: what lies below the windows is covered by the new cabin
          car.add('headliner', within(g, [[-0.8, 0.8], [0.93, 1.3], [-0.85, 0.7]]));
          car.add('m_black', within(g, [[-0.8, 0.8], [0.6, 1.3], [-1.9, -0.66]]));
          return null;
        }
        if (y > 0.6 && b.min.y > 0.6) return null; // box seats, flat floor
        return [b.max.y - b.min.y > 0.35 && b.max.z - b.min.z > 0.3 ? 'wheelwell' : 'underbody', 0];
      case 14: return ['m_wing', 6];
      case 15: return null;
      case 32: case 35: return ['paint', side];
      case 33: case 36: return [i ? null : side === 1 ? 'mirror_l' : 'mirror_r', side];
      default: return ['trim', side];
    }
  };
});

// ---------------------------------------------------------------- the borrowed cabin
const donor = (await load(process.argv[3], 4.757)).parts;
const wheel = [];
let ring;
const badge = new THREE.Box3();
const NARROW = 0.93;
const [DOWN, BACK] = [-0.125, -0.09];
const shift = (g, x, y, z, sx = 1, sz = 1) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(sx, 1, sz)));
donor.forEach((p, n) => {
  const m = kind(p);
  if (m !== 'Interior' && n !== 123 && n !== 682) return;
  const g = single(p.g);
  const b = boxOf(g);
  if (n === 123 || n === 124) return car.add(n === 123 ? 'mirror_c' : 'headliner', shift(g, 0, DOWN, BACK - 0.02));
  if (n === 682) return car.add('m_satin', shift(g, 0, DOWN, BACK, NARROW));
  const held = steering(n, b);
  if (held) {
    shift(g, -0.03, DOWN, BACK);
    if (n === 211) ring = g;
    if (n >= 970 && n <= 973) return badge.union(boxOf(g)), undefined; // another maker's badge
    return wheel.push([held, g]);
  }
  if (n >= 617 && n <= 631) return; // the lining of another roof
  const door = panelOf(n, m, b);
  if (door > 2) return;
  if (door) {
    const long = 1.24; // stretched backwards from the front edge
    return car.add(cabin(n, b), shift(g, 0, DOWN, 0.64 - 0.81 * long, NARROW, long), door);
  }
  if (n === 656 || n === 657) return car.add('m_belt', shift(g, 0, DOWN, -0.38, NARROW));
  if (b.max.z < -0.3 && !(n >= 293 && n <= 296) && n !== 280 && n !== 281 && !(n >= 831 && n <= 835)) return; // the back seats
  if (b.min.z < -0.55 && n !== 616) return;
  shift(g, 0, DOWN, BACK, NARROW);
  car.add(cabin(n, b), n === 616 ? within(g, [[-1, 1], [-1, 2], [-0.8, 2]]) : g);
});
{
  // the badge of the bonnet, on the wheel
  const c = badge.getCenter(new THREE.Vector3());
  const [column] = axisOf(points([{ g: ring.toNonIndexed() }]));
  if (column.z > 0) column.negate();
  const e = boxOf(emblem);
  const [out] = axisOf(points([{ g: emblem.toNonIndexed() }]));
  if (out.z < 0) out.negate();
  const o = e.getCenter(new THREE.Vector3());
  const k = 0.07 / (e.max.x - e.min.x);
  emblem.applyMatrix4(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), column))).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(out, new THREE.Vector3(0, 0, 1)))).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)));
  wheel.push(['m_satin', emblem]);
}

car.thin();
car.pane('gauges', 0.405 * NARROW, 0.918 + DOWN, 0.63 + BACK, 0.27, 0.103, 0.35);
car.pane('screen', 0.001, 0.989 + DOWN, 0.655 + BACK, 0.212, 0.108, 0.1);
{
  // small rear seats and a flat luggage floor behind them
  for (const s of [1, -1]) {
    car.put('seat', move(block(-0.25, 0.25, -0.07, 0.07, -0.2, 0.2, 0.05), s * 0.3, 0.42, -0.86, -0.1));
    car.put('seat', move(block(-0.25, 0.25, -0.24, 0.24, -0.06, 0.06, 0.05), s * 0.3, 0.66, -1.12, -0.35));
  }
  car.put('interior', block(-0.05, 0.05, 0.36, 0.55, -1.08, -0.7, 0.03));
  car.put('carpet', block(-0.56, 0.56, 0.6, 0.64, -1.98, -1.16, 0.01));
  for (const s of [1, -1]) {
    car.put('lower', block(s > 0 ? 0.55 : -0.72, s > 0 ? 0.72 : -0.55, 0.3, 0.9, -1.72, -0.68, 0.03));
    car.put('lower', block(s > 0 ? 0.52 : -0.58, s > 0 ? 0.58 : -0.52, 0.6, 0.8, -1.98, -1.66, 0.02));
  }
  car.put('lower', block(-0.55, 0.55, 0.6, 0.8, -2, -1.96, 0.01));
  car.put('carpet', block(-0.6, 0.6, 0.24, 0.27, -1.2, -0.62, 0.01));
}
car.engine({ z0: 0.88, z1: 1.86, half: 0.5, floor: 0.3, top: 0.74, across: true });
{
  // a straight six with both camshaft covers, the pipes of the turbochargers and what stands around it
  car.put('m_grey', block(-0.15, 0.15, 0.32, 0.58, 0.96, 1.66, 0.03));
  for (const s of [1, -1]) car.put('m_cover', block(s > 0 ? 0.02 : -0.13, s > 0 ? 0.13 : -0.02, 0.57, 0.645, 0.95, 1.67, 0.025));
  car.put('m_black', block(-0.018, 0.018, 0.57, 0.63, 0.98, 1.64, 0.006));
  for (let i = 0; i < 6; i++) {
    const z = 1.02 + i * 0.115;
    car.put('m_metal', pipe([[0.13, 0.55, z], [0.22, 0.58, z], [0.3, 0.53, z]], 0.02, 10));
    car.put('m_dark', pipe([[-0.13, 0.53, z], [-0.2, 0.52, z], [-0.24, 0.45, z]], 0.018, 8));
  }
  car.put('m_metal', block(0.27, 0.36, 0.47, 0.57, 0.98, 1.64, 0.03));
  for (const z of [1.18, 1.46]) {
    car.put('m_metal', move(can(0.075, 0.08, 0, 0, 0), -0.29, 0.44, z, Math.PI / 2));
    car.put('m_dark', move(can(0.05, 0.1, 0, 0, 0), -0.29, 0.44, z + 0.07, Math.PI / 2));
  }
  car.put('m_dark', pipe([[-0.32, 0.46, 1.55], [-0.3, 0.55, 1.68], [-0.05, 0.58, 1.76], [0.22, 0.58, 1.74], [0.32, 0.54, 1.62]], 0.034, 24));
  car.put('m_black', block(-0.48, -0.32, 0.34, 0.56, 1.62, 1.82, 0.03));
  car.put('m_black', block(0.34, 0.48, 0.34, 0.6, 0.92, 1.12, 0.02));
  car.put('m_red', can(0.018, 0.03, 0.44, 0.61, 0.96));
  car.put('m_black', block(-0.45, 0.45, 0.34, 0.66, 1.79, 1.85, 0.02));
}
car.plate(1, 0.36, 2.262, -0.05);
car.plate(-1, 0.6, -2.235, 0.05);
car.wipers([[0.5, -0.02], [-0.06, -0.52]]);
car.wheel(wheel, ring);

const corner = (disc, tyre, rim, caliper) => {
  const pads = islands(parts[disc].g);
  if (!pads.length) throw new Error('no disc');
  return car.roadWheel(parts[tyre].g, { rim: [['rim', parts[rim].g]], tyre: [['brake_disc', parts[disc].g]], caliper: [['caliper', join([parts[caliper].g])]] });
};
const left = (list) => list.find((l) => boxOf(parts[l[1]].g).min.x > 0);
const sets = [[16, 17, 18, 22], [19, 20, 21, 23], [26, 27, 28, 24], [29, 30, 31, 25]];
const ahead = left(sets.filter((s) => boxOf(parts[s[1]].g).min.z > 0));
const behind = left(sets.filter((s) => boxOf(parts[s[1]].g).max.z < 0));
car.swings([[1, 0.62], [2, 0.62]], { pivot: [0.88, 0.66], angle: -50 }, { pivot: [1.2, -0.84], angle: 58 }, 0.84);
car.extras.decor = 'metal';
car.write({ ahead: corner(...ahead), behind: corner(...behind), eye: [0.36, 1.0, -0.28] });
