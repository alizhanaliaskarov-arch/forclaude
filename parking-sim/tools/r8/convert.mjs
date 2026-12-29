// Makes public/models/r8.glb from "Audi R8" by wallon and the cabin of "Audi A5 Sportback S Line - 2021" by
// Unn Interativa (both CC BY 4.0, see CREDITS.md): the R8 comes without one.
// Run: node tools/r8/convert.mjs FOLDER_OF_THE_R8 FOLDER_OF_THE_A5 (each with scene.gltf and scene.bin)
import * as THREE from 'three';
import { axisOf, block, islands, outside, pick, points } from '../cars/lib.mjs';
import { Builder, boxOf, join, load, single, within } from '../cars/build.mjs';
import { cabin, kind, panelOf, steering } from '../audi/cabin.mjs';

const LENGTH = 4.43;
const SLIM = 0.96; // the original is wider than a lane likes
const { parts } = await load(process.argv[2], LENGTH);
const wheels = [0, 1, 2, 3, 4, 5, 6, 7].reduce((m, n) => m.set(n, parts[n].g.clone().translate(-0.02, 0, 0)), new Map());
for (const p of parts) p.g.translate(-0.02, 0, 0).applyMatrix4(new THREE.Matrix4().makeScale(SLIM, 1, 1));
const car = new Builder({
  id: 'r8', rim: 'six', length: LENGTH, dense: true,
  error: { trim: 0.0009, m_carbon: 0.0008, m_dark: 0.001, m_metal: 0.001, m_satin: 0.0006, stitch: 0.001, lens: 0.0008, headlight: 0.0008, drl: 0.0008, amber: 0.001, taillight: 0.0008, brake_light: 0.0008, reverse_light: 0.001 },
  credit: '"Audi R8" by wallon, https://sketchfab.com/3d-models/audi-r8-e17e438f076f4427a58d93aa779edaed, and the cabin of "Audi A5 Sportback S Line - 2021" by Unn Interativa, https://sketchfab.com/3d-models/audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9, both CC BY 4.0, changed',
});
const has = (...list) => new Set(list);
const PAINT = has(22, 24, 26, 30, 31, 32, 36, 37, 38, 43, 48, 51);
const LID = { 25: 'paint', 28: 'trim', 29: 'trim', 57: 'trim', 16: 'm_dark' };
const LEFT_OUT = has(0, 1, 2, 3, 4, 5, 6, 7, 83, 88, 89, 91, 93); // wheels, number plate, wipers, the makeshift cabin

car.sort(parts, (part, n) => {
  if (LEFT_OUT.has(n)) return null;
  if (PAINT.has(n)) return ['paint', 0];
  if (LID[n]) return [LID[n], 6];
  if (n === 19) return ['paint', 5];
  if (n === 20) return ['trim', 5];
  if (n === 87) return car.add('glass', outside(part.g), 6), null;
  if (n === 35) return car.add('glass', outside(part.g), 0), null;
  if (n === 85) return ['headliner', 0];
  if (n === 18 || n === 23) return ['m_carbon', 0];
  if (n === 84) return (b) => [b.max.y > 0.6 ? 'wheelwell' : 'underbody', 0];
  if ([21, 53, 54, 55, 75, 76].includes(n)) return (b, i, g) => {
    const door = b.min.x > 0 ? 1 : 2;
    if (n === 76) return car.add('glass', outside(g), door), null;
    return [n === 21 ? 'paint' : 'trim', door];
  };
  if (n === 56) {
    // the mirrors: only what looks back is glass
    const nz = part.g.attributes.normal;
    for (const o of islands(part.g)) {
      const door = o.box.min.x > 0 ? 1 : 2;
      const back = (f) => [0, 1, 2].every((k) => nz.getZ(part.g.index.getX(f * 3 + k)) < -0.75);
      car.add(door === 1 ? 'mirror_l' : 'mirror_r', pick(part.g, o.faces.filter(back)), door);
      car.add('m_gloss', pick(part.g, o.faces.filter((f) => !back(f))), door);
    }
    return null;
  }
  if (n === 42 || n === 63) return ['lamp_glass', 0];
  if (n === 15) return ['tail_glass', 0];
  if (n === 46) return car.add('amber', part.g), ['drl', 0];
  if (n === 61 || n === 66) return ['headlight', 0];
  if (n === 68 || n === 72) return ['lens', 0];
  if (n === 12) return ['taillight', 0];
  if (n === 9) return ['brake_light', 0];
  if (n === 11) return car.add('amber', part.g), ['taillight', 0];
  if (n === 10) return ['reverse_light', 0];
  if ([8, 14, 77].includes(n)) return ['m_gloss', 0];
  if (n === 50) return ['chrome', 0];
  if (n === 90) return (b) => [b.max.y > 0.84 && b.max.x - b.min.x > 0.1 ? 'm_red' : b.min.y < 0.62 ? 'm_grey' : 'm_metal', 0];
  if ([79, 80, 81, 82, 86].includes(n)) return ['m_black', 0];
  if (part.mat === 'pure_black') return ['m_dark', 0];
  if (part.mat === 'black') return ['trim', 0];
  throw new Error('mesh ' + n + ' ' + part.mat);
});

// ---------------------------------------------------------------- the borrowed cabin
const donor = (await load(process.argv[3], 4.757)).parts;
const wheel = [];
let ring;
const NARROW = 0.9;
const shift = (g, x, y, z, sx = 1, sz = 1) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(sx, 1, sz)));
donor.forEach((p, n) => {
  const m = kind(p);
  if (m !== 'Interior' && n !== 123 && n !== 682) return;
  const g = single(p.g);
  const b = boxOf(g);
  if (n === 123 || n === 124) return car.add(n === 123 ? 'mirror_c' : 'headliner', shift(g, 0, -0.1, -0.08));
  if (n === 682) return car.add('m_satin', shift(g, 0, -0.1, -0.1, NARROW));
  const held = steering(n, b);
  if (held) {
    shift(g, -0.04, -0.1, -0.1);
    if (n === 211) ring = g;
    return wheel.push([held, g]);
  }
  if (n >= 617 && n <= 631) return; // the lining of another roof
  const door = panelOf(n, m, b);
  if (door > 2) return;
  if (door) {
    // longer doors: stretched backwards from their front edge
    const long = 1.3;
    return car.add(cabin(n, b), shift(g, 0, -0.1, 0.71 - 0.81 * long, NARROW, long), door);
  }
  if (n === 656 || n === 657) return car.add('m_belt', shift(g, 0, -0.1, -0.4, NARROW)); // on the post behind the door
  if (b.max.z < -0.3 && !(n >= 293 && n <= 296) && n !== 280 && n !== 281 && !(n >= 831 && n <= 835)) return; // the back seats
  if (b.min.z < -0.55 && n !== 616) return;
  shift(g, 0, -0.1, -0.1, NARROW);
  car.add(cabin(n, b), n === 616 ? within(g, [[-1, 1], [-1, 2], [-0.7, 2]]) : g);
});

car.thin();
for (const s of [1, 2]) car.put('lower', s === 1 ? block(0.7, 0.735, 0.36, 0.74, -0.46, 0.68, 0.02) : block(-0.735, -0.7, 0.36, 0.74, -0.46, 0.68, 0.02), s);
car.pane('gauges', 0.405 * NARROW, 0.818, 0.53, 0.27, 0.103, 0.35);
car.pane('screen', 0.001, 0.889, 0.555, 0.212, 0.108, 0.1);
{
  // the luggage tub under the bonnet
  const [z0, z1, half, floor, top] = [1.15, 1.8, 0.4, 0.34, 0.58];
  const w = (a, b, x, y, z, rx, ry) => car.put('carpet', new THREE.PlaneGeometry(a, b).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1))));
  const h = top - floor;
  w(half * 2, z1 - z0, 0, floor, (z0 + z1) / 2, -Math.PI / 2, 0);
  for (const s of [1, -1]) w(z1 - z0, h, s * half, floor + h / 2, (z0 + z1) / 2, 0, (-s * Math.PI) / 2);
  w(half * 2, h, 0, floor + h / 2, z0, 0, 0);
  w(half * 2, h, 0, floor + h / 2, z1, 0, Math.PI);
}
car.plate(1, 0.31, 2.09, -0.05);
car.plate(-1, 0.645, -2.135, 0.2);
car.wipers([[0.5, -0.02], [-0.06, -0.52]]);
car.wheel(wheel, ring);

/** A wheel of the original leans and is turned: this puts its axle along x. */
const corner = (rim, tyre, caliper, disc, z) => {
  const left = (n) => pick(wheels.get(n), islands(wheels.get(n)).filter((o) => o.box.min.x > 0.3).flatMap((o) => o.faces));
  const rubber = left(tyre);
  const axle = axisOf(points([{ g: rubber.toNonIndexed() }]))[0].clone();
  if (axle.x < 0) axle.negate();
  const c = boxOf(rubber).getCenter(new THREE.Vector3());
  const fit = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(axle, new THREE.Vector3(1, 0, 0)))).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const straight = (g) => g.applyMatrix4(fit);
  const out = car.roadWheel(straight(rubber), { rim: [['rim', straight(left(rim))]], tyre: [['brake_disc', straight(left(disc))]], caliper: [['caliper', straight(left(caliper))]] });
  console.log('wheel', z, 'radius', out.r, 'at', out.at.toArray().map((v) => v.toFixed(3)).join(), 'axle', axle.toArray().map((v) => v.toFixed(2)).join());
  out.at.x *= SLIM;
  out.at.z = z;
  return out;
};
car.swings([[1, 0.66], [2, 0.66]], { pivot: [0.8, 0.72], angle: -52 }, { pivot: [1.17, -0.74], angle: 42 }, 0.84);
car.extras.decor = 'carbon';
car.write({ ahead: corner(5, 6, 7, 4, 1.095), behind: corner(0, 1, 3, 2, -1.48), eye: [0.365, 0.99, -0.32] });
