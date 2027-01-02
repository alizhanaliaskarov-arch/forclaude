// Makes public/models/cls.glb from "Mercedesbenz-amg-cls" by efeekinci2k13 (CC BY 4.0, see CREDITS.md).
// Run: node tools/cls/convert.mjs FOLDER (with scene.gltf and scene.bin)
import { outside } from '../cars/lib.mjs';
import { Builder, byFace, hangs, join, load, within } from '../cars/build.mjs';

const LENGTH = 4.988;
const { parts } = await load(process.argv[2], LENGTH, 2);
const FINE = { chrome: 0.0005, rim: 0.0005, trim: 0.0008, m_satin: 0.0005, taillight: 0.0025, brake_light: 0.0025, m_black: 0.001, grille: 0.0007 };
const car = new Builder({ id: 'cls', rim: 'amg', length: LENGTH, dense: true, error: FINE, credit: '"Mercedesbenz-amg-cls" by efeekinci2k13, https://sketchfab.com/3d-models/mercedesbenz-amg-cls-1679823c75984162b54c77b0defb72c5, CC BY 4.0, changed' });
const panelOf = hangs({ front: [-0.36, 1.0], rear: [-1.33, -0.13], hood: [0.95, 2.4, 0.86, 0.72], boot: [-2.5, -1.76, 0.67, 0.44] });
const ON_WHEELS = new Set([0, 1, 2, 3, 4, 5, 6, 17, 24, 25, 26, 27, 28, 29, 30, 31, 32, 38, 39, 40, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56, 57, 62, 63, 64, 65, 66, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 90, 96, 101, 113, 123, 124]);
const wheel = [];
const ring = [];
const door = (p) => (p.z > -0.22 ? 1 : 3) + (p.x > 0 ? 0 : 1);
const cabin = (g) => {
  // one shell for the whole cabin: its sides belong to the doors
  for (const [key, h] of byFace(g, (p) => {
    const at = Math.abs(p.x) > 0.63 && p.z > -1.12 && p.z < 0.84 && p.y > 0.33 && p.y < 0.99 ? door(p) : 0;
    return (p.y > 1.02 ? 'headliner' : p.y > 0.74 ? 'interior' : p.y > 0.4 ? 'lower' : 'carpet') + '|' + at;
  })) car.add(key.split('|')[0], h, +key.split('|')[1]);
  return null;
};

car.sort(parts, (part, n) => {
  if (ON_WHEELS.has(n) || n === 61 || n === 70 || n === 92) return null;
  return (b, i, g) => {
    const p = panelOf(b);
    const side = b.min.x > 0 ? 1 : 2;
    switch (n) {
      case 7: case 16: case 10: return ['trim', 0];
      case 11: case 47: return ['tail_glass', 0];
      case 13: case 97: return ['taillight', 0];
      case 98: return ['brake_light', 0];
      case 67: case 33: return byFace(g, (q) => (Math.abs(q.x) > (n === 33 ? 0.72 : 0.6) ? 'amber' : n === 33 ? 'drl' : 'reverse_light')).forEach(([k, h]) => car.add(k, h, 0));
      case 12: return ['reflector', 0];
      case 18: return wheel.push(['chrome', g]), null;
      case 19: return wheel.push(['m_satin', g]), null;
      case 20: return i === 2 ? ['mirror_c', 0] : ['chrome', side];
      case 22: case 23: return ['amber', side];
      case 21: return ['m_black', 0];
      case 34: case 127: return ['lamp_glass', 0];
      case 117: return ['headlight', 0];
      case 58: case 91: return ['m_dark', 0];
      case 59: case 60: return car.add('glass', outside(g), p), null;
      case 105: case 87: return ['grille', 0];
      case 94:
        if ([0, 2, 6, 7, 19, 20].includes(i)) {
          if (i === 0 || i === 6 || i === 7) ring.push(g);
          return wheel.push([i === 2 ? 'm_black' : i > 7 ? 'm_gloss' : 'm_rim', g]), null;
        }
        if ([1, 11, 25].includes(i)) return cabin(g);
        if ([5, 9, 12, 13, 52, 53].includes(i)) return [i === 5 ? 'headliner' : 'm_black', 0];
        if ([8, 14, 17, 18].includes(i)) return ['m_black', 0];
        if ([33, 51].includes(i)) return ['m_gloss', 0];
        if ([28, 29, 30, 31, 10].includes(i)) return ['m_dark', 0];
        if (b.max.z < 0.4 && b.min.y > 0.38) return ['seat', 0];
        if (b.min.z > 0.4 && b.max.y > 0.85) return ['m_black', 0];
        return [b.min.y > 0.7 ? 'interior' : b.max.y < 0.6 ? 'm_dark' : 'lower', 0];
      case 95: return i > 1 && i < 4 ? null : ['m_gloss', i === 4 || i === 5 ? 0 : side + (b.max.z < 0 && i !== 12 && i !== 13 ? 2 : 0)];
      case 118: case 119: return [part.mat === 'chrome' ? 'chrome' : 'trim', i < 2 ? 0 : p];
      default:
    }
    if (part.mat === 'body') return ['paint', n === 93 && i !== 6 && i !== 7 && i !== 8 ? 0 : p];
    const surface = { chrome: 'chrome', silver: 'chrome', black_matt: 'trim', black_shiny: 'm_gloss', black: 'm_dark', glass: 'lamp_glass' }[part.mat];
    return surface ? [surface, p] : null;
  };
});
for (const side of [1, -1]) car.add(side > 0 ? 'mirror_l' : 'mirror_r', within(parts[20].g, [side > 0 ? [0.8, 1.1] : [-1.1, -0.8], [0.9, 1.1], [0.4, 0.49]]), side > 0 ? 1 : 2);
car.thin();
car.pane('gauges', 0.375, 0.955, 0.6, 0.28, 0.1, 0.15);
car.pane('screen', 0.02, 0.9, 0.57, 0.22, 0.12, 0.15);
car.facia({
  from: 0.2,
  strips: [[-0.69, 0.66, 0.802, 0.834, 'm_walnut'], [-0.69, 0.66, 0.7965, 0.7995, 'chrome']],
  vents: [[0.076, 0.761, 0.031], [-0.036, 0.761, 0.031], [-0.63, 0.885, 0.034], [0.62, 0.885, 0.034]],
  keys: [[0.02, 0.712, 0.17, 7]],
  knobs: [[0.055, 0.672, 0.014], [-0.015, 0.672, 0.014]],
});
for (const [n, x, z, y] of [[1, 0.7, [-0.2, 0.78], [0.34, 0.95]], [2, 0.7, [-0.2, 0.78], [0.34, 0.95]], [3, 0.7, [-0.98, -0.3], [0.36, 0.97]], [4, 0.7, [-0.98, -0.3], [0.36, 0.97]]]) car.card(n, x, z, y);
car.arches([[1.605, 0.37], [-1.335, 0.37]], 0.58, 0.9, [0.15, 0.72, -2.1, 2.1]);
car.engine({ z0: 1.15, z1: 2.1, half: 0.55, floor: 0.36, top: 0.72, v: 2 });
car.plate(1, 0.365, 2.49, 0);
car.plate(-1, 0.545, -2.475, 0.12);
car.wipers([[0.6, -0.05], [-0.02, -0.58]]);
car.wheel(wheel, join(ring));
const corner = (z) => {
  const zone = [[0.6, 1.2], [-1, 1], [z - 0.4, z + 0.4]];
  const at = (...ids) => within(join(ids.map((n) => parts[n].g)), zone);
  return car.roadWheel(at(44, 64), {
    rim: [['rim', at(96, 101)], ['rim_dark', at(40, 81)], ['m_black', at(32, 54)], ['m_satin', at(17, 29, 38, 73, 80, 75, 123)]],
    tyre: [['brake_disc', at(45, 55)], ['m_grey', at(57, 66)]],
    caliper: [['caliper', at(1, 26)], ['m_dark', at(3, 5)]],
  });
};
car.swings([[1, 0.93], [2, 0.93], [3, -0.27], [4, -0.27]], { pivot: [0.99, 1.0], angle: -50 }, { pivot: [1.08, -1.8], angle: 62 }, 0.88);
car.extras.decor = 'wood';
car.write({ ahead: corner(1.605), behind: corner(-1.335), eye: [0.375, 1.14, -0.13] });
