// Makes public/models/gallardo.glb from "Lamborghini Gallardo 2010" by temp0.crazy and the cabin of "Audi A5 Sportback
// S Line - 2021" by Unn Interativa (both CC BY 4.0, see CREDITS.md): the Gallardo's own is only a few black boxes.
// Run: node tools/gallardo/convert.mjs FOLDER_OF_THE_GALLARDO FOLDER_OF_THE_A5 (each with scene.gltf and scene.bin)
import * as THREE from 'three';
import { axisOf, block, outside, pick, points } from '../cars/lib.mjs';
import { Builder, boxOf, hangs, join, load, single, within } from '../cars/build.mjs';
import { cabin, kind, panelOf, steering } from '../audi/cabin.mjs';

const LENGTH = 4.345;
const { parts } = await load(process.argv[2], LENGTH, 2);
const car = new Builder({
  id: 'gallardo', rim: 'cross', length: LENGTH, dense: true,
  plain: { m_gold: [0xc59a2e, 0.3, 0.85] },
  error: { paint: 0.00012, trim: 0.0008, m_dark: 0.0008, m_satin: 0.0006, m_gold: 0.0002, stitch: 0.001, chrome: 0.0003, headlight: 0.0005, drl: 0.0006, lens: 0.0006, taillight: 0.0008, brake_light: 0.0006, reverse_light: 0.0008, m_orange: 0.0008, mirror_l: 0.0003, mirror_r: 0.0003 },
  credit: '"Lamborghini Gallardo 2010" by temp0.crazy, https://sketchfab.com/3d-models/lamborghini-gallardo-2010-ff0eb2242d0e42eb8b7034b4db639e56, and the cabin of "Audi A5 Sportback S Line - 2021" by Unn Interativa, https://sketchfab.com/3d-models/audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9, both CC BY 4.0, changed',
});
const swingsWith = hangs({ front: [-0.57, 0.7], side: 0.66, low: 0.3 });
let emblem;
const spot = ({ index, attributes: { position: p } }, f) => [0, 1, 2].map((k) => index.getX(f * 3 + k)).map((i) => [p.getX(i), p.getY(i), p.getZ(i)].join()).join();
/** The faces of a surface that another one, taken from it, hasn't got. */
const rest = (g, taken) => {
  const has = new Set(Array.from({ length: taken.index.count / 3 }, (_, f) => spot(taken, f)));
  return pick(g, Array.from({ length: g.index.count / 3 }, (_, f) => f).filter((f) => !has.has(spot(g, f))));
};
const inside = (g) => rest(g, outside(g));

car.sort(parts, (part, n) => {
  if (n > 34 && n < 64) return null; // the wheels come below, the steering wheel is another
  if (n === 9) return car.add('lamp_glass', outside(part.g)), null;
  if ([3, 7, 16, 32, 34, 66].includes(n)) part.g = outside(part.g); // glass with a thickness
  return (b, i, g) => {
    const mid = b.getCenter(new THREE.Vector3());
    const [x, y, z] = [Math.abs(mid.x), mid.y, mid.z];
    const door = swingsWith(b);
    switch (n) {
      case 0: {
        // the posts and the roof are painted inside, too: there they get the lining
        if (b.max.y < 0.88 || b.min.y < 0.2 && b.max.z < 1) return ['paint', door];
        const out = outside(g);
        const inner = within(inside(g), [[-0.82, 0.82], [0.8, 1.2], [-1.1, 1.3]]);
        car.add('headliner', inner, door);
        car.add('paint', out, door);
        car.add('paint', rest(inside(g), inner), door);
        return null;
      }
      case 1: return ['m_gloss', 0];
      case 2: return [mid.x > 0 ? 'mirror_l' : 'mirror_r', door];
      case 3: return ['glass', 0];
      case 4: return ['trim', 0];
      case 5: return ['trim', 0];
      case 6: return [z > 1 ? null : 'trim', door];
      case 7: return [y > 0.5 ? 'tail_glass' : 'reverse_light', 0];
      case 8: return ['brake_light', 6];
      case 10: return ['m_dark', 0];
      case 11: return [y > 0.85 ? 'm_dark' : 'chrome', y > 0.85 ? 6 : 0];
      case 12: return [y > 0.85 ? null : 'chrome', 0];
      case 13:
        if (x < 0.72) car.add('amber', g); // the diodes turn orange when it indicates
        return [x > 0.72 ? 'headlight' : 'drl', 0];
      case 14: return ['lens', 0];
      case 16: return ['m_orange', 0];
      case 17: return ['m_satin', 0];
      case 18:
        if (x > 0.62) car.add('amber', g);
        return [x > 0.52 ? 'taillight' : 'brake_light', 0];
      case 19: return ['trim', 0];
      case 20: case 21: return ['grille', 0];
      case 22: return ['chrome', 0];
      case 23: emblem = g.clone(); return ['m_gold', 5];
      case 24: return [i === 0 || y < 0.81 ? 'm_grey' : i === 1 || i === 8 ? 'm_black' : 'm_metal', 0];
      case 25: return ['m_dark', 0];
      case 26: return [b.max.y > 0.68 && b.max.y < 0.7 ? 'wheelwell' : b.max.z - b.min.z > 3 ? 'underbody' : 'm_dark', 0];
      case 29:
        if (b.min.y > 0.7 && b.max.y > 1.1) return ['headliner', 0];
        if (b.max.z < -0.7) return ['m_black', 0];
        if (b.max.x > 0.8 && b.min.y < 0.3) car.add('m_black', within(g, [[-1, 1], [0, 1], [-1, -0.35]]));
        return null;
      case 31: case 33: return ['paint', mid.x > 0 ? 1 : 2];
      case 32: case 34: return ['glass', mid.x > 0 ? 1 : 2];
      case 64: return ['paint', 5];
      case 65: case 68: return ['paint', 6];
      case 66: return ['glass', 6];
      case 67: case 69: case 70: return ['trim', 6];
      default: return null; // wipers, made anew, and what hides behind them
    }
  };
});

// ---------------------------------------------------------------- the borrowed cabin, lower and further ahead
const donor = (await load(process.argv[3], 4.757)).parts;
const wheel = [];
let ring;
const badge = new THREE.Box3();
const NARROW = 0.9;
const [FLAT, DOWN, AHEAD] = [0.84, -0.035, 0.1];
const low = (y) => y * FLAT + DOWN;
const shift = (g, x, y, z, sx = 1, sy = 1, sz = 1) => {
  g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(sx, sy, sz)));
  return g;
};
donor.forEach((p, n) => {
  const m = kind(p);
  if (m !== 'Interior' && n !== 123 && n !== 682) return;
  const g = single(p.g);
  const b = boxOf(g);
  if (n === 123 || n === 124) return car.add(n === 123 ? 'mirror_c' : 'headliner', shift(g, 0, -0.17, AHEAD - 0.07));
  if (n === 682) return car.add('m_satin', shift(g, 0, DOWN, AHEAD, NARROW, FLAT));
  const held = steering(n, b);
  if (held) {
    shift(g, -0.04, low(0.9) - 0.9, AHEAD - 0.02);
    if (n === 211) ring = g;
    if (n >= 970 && n <= 973) return badge.union(boxOf(g)), undefined; // another maker's badge
    return wheel.push([held, g]);
  }
  if (n >= 617 && n <= 631) return; // the lining of another roof
  const door = panelOf(n, m, b);
  if (door > 2) return;
  if (door) {
    const long = 1.2; // stretched backwards from the front edge
    return car.add(cabin(n, b), shift(g, 0, DOWN, 0.7 - 0.81 * long, NARROW, FLAT, long), door);
  }
  if (n === 656 || n === 657) return car.add('m_belt', shift(g, 0, DOWN, -0.36, NARROW, FLAT));
  if (b.max.z < -0.3 && !(n >= 293 && n <= 296) && n !== 280 && n !== 281 && !(n >= 831 && n <= 835)) return; // the back seats
  if (b.min.z < -0.55 && n !== 616) return;
  shift(g, 0, DOWN, AHEAD, NARROW, FLAT);
  car.add(cabin(n, b), n === 616 ? within(g, [[-1, 1], [-1, 0.45], [-0.7, 2]]) : g);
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
  const k = 0.05 / (e.max.x - e.min.x);
  const turn = (a, b) => new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(a, b));
  const Z = new THREE.Vector3(0, 0, 1);
  emblem.applyMatrix4(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(turn(Z.clone().negate(), column)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(turn(out, Z)).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)));
  wheel.push(['m_gold', emblem]);
}

car.thin();
car.pane('gauges', 0.405 * NARROW, low(0.918), 0.63 + AHEAD, 0.27, 0.09, 0.35);
car.pane('screen', 0.001, low(0.989), 0.655 + AHEAD, 0.212, 0.092, 0.1);
{
  // the luggage tub under the bonnet
  const [z0, z1, half, floor, top] = [1.18, 1.84, 0.42, 0.26, 0.56];
  const w = (a, b, x, y, z, rx, ry) => car.put('carpet', new THREE.PlaneGeometry(a, b).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1))));
  const h = top - floor;
  w(half * 2, z1 - z0, 0, floor, (z0 + z1) / 2, -Math.PI / 2, 0);
  for (const s of [1, -1]) {
    w(z1 - z0, h, s * half, floor + h / 2, (z0 + z1) / 2, 0, (-s * Math.PI) / 2);
    car.put('m_black', block(s > 0 ? half : -0.78, s > 0 ? 0.78 : -half, top - 0.05, top, 1.12, 1.56, 0.01)); // the edge around it
  }
  w(half * 2, h, 0, floor + h / 2, z0, 0, 0);
  w(half * 2, h * 0.8, 0, floor + h * 0.4, z1, 0, Math.PI);
  car.put('m_black', block(-0.6, 0.6, top - 0.12, top - 0.07, z1, z1 + 0.1, 0.01));
  car.put('m_black', block(-0.75, 0.75, top - 0.04, 0.68, 1.1, z0, 0.01));
}
car.plate(1, 0.3, 2.13, -0.05);
car.plate(-1, 0.64, -2.15, 0.1);
car.wipers([[0.5, -0.02], [-0.06, -0.52]]);
car.wheel(wheel, ring);

const corner = (k, caliper) => car.roadWheel(parts[k + 3].g, { rim: [['rim', parts[k + 4].g], ['chrome', parts[k].g], ['m_gold', parts[k + 1].g]], tyre: [['brake_disc', parts[k + 5].g], ['m_grey', parts[k + 2].g]], caliper: [['caliper', join([parts[caliper].g])]] });
car.swings([[1, 0.68], [2, 0.68]], { pivot: [0.77, 1.1], angle: -52 }, { pivot: [0.94, -0.8], angle: 44 }, 0.84);
car.extras.decor = 'carbon';
car.write({ ahead: corner(41, 61), behind: corner(35, 60), eye: [0.345, 0.95, -0.2] });
