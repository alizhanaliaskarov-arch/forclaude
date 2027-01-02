// Makes public/models/gt86.glb from "Toyota GT86 3D Model (Free)" by Mpgs.studio (CC BY 4.0, see CREDITS.md).
// Run: node tools/gt86/convert.mjs FOLDER (with scene.gltf and scene.bin)
import { outside } from '../cars/lib.mjs';
import { Builder, boxOf, hangs, join, load, within } from '../cars/build.mjs';

const LENGTH = 4.24;
const { parts } = await load(process.argv[2], LENGTH);
const car = new Builder({ id: 'gt86', rim: 'gt', length: LENGTH, dense: true, error: { chrome: 0.0005, rim: 0.0005, trim: 0.0008, m_satin: 0.0005, brake_light: 0.001 }, credit: '"Toyota GT86 3D Model (Free)" by Mpgs.studio, https://sketchfab.com/3d-models/toyota-gt86-3d-model-free-ec05296ddf2f4c22a570512245d1fba0, CC BY 4.0, changed' });
const panelOf = hangs({ front: [-0.67, 0.64], hood: [0.69, 1.88, 0.74, 0.68], boot: [-2.02, -1.43, 0.66, 0.6] });
const wheel = [];
const ring = [];
const ON_WHEELS = new Set([30, 32, 33, 34, 35, 40, 45, 46, 50, 56, 57, 58, 59, 60, 61, 62, 63, 23, 24]);

car.sort(parts, (part, n) => {
  if (ON_WHEELS.has(n) || n === 47) return null;
  return (b, i, g) => {
    const p = panelOf(b);
    switch (n) {
      case 0:
        if (b.min.z > 1.5) return ['lamp_glass', 0];
        if (b.max.z < -1.68) return ['tail_glass', 0];
        return car.add('glass', outside(g), p), null;
      case 1: return ['chrome', b.min.z > 0 ? 0 : 6];
      case 2: return ['frit', 0];
      case 3: return [b.min.z > 0 ? 'm_orange' : 'reverse_light', 0];
      case 5: return [i === 2 ? 'reflector' : 'taillight', 0];
      case 8: return ['paint', 6];
      case 22: return b.max.x > 0.8 ? null : ['chrome', 0];
      case 28: return [b.min.x > 0 ? 'mirror_l' : 'mirror_r', b.min.x > 0 ? 1 : 2];
      case 31:
        if ([13, 14, 31].includes(i)) {
          if (i < 31) wheel.push(['m_rim', g]) && ring.push(g);
          return null; // the arms are too coarse
        }
        if (i === 34) return null;
        if ([1, 35].includes(i)) return ['m_black', 0];
        if ([2, 3].includes(i)) return ['interior', 0];
        if ([4, 5, 6, 10, 11, 12, 23, 24, 25, 26, 27, 28, 32, 33].includes(i) || (i > 16 && i < 23) || i === 29 || i === 30) return ['seat', 0];
        return [i === 15 ? 'lower' : i === 16 ? 'm_gloss' : i === 0 ? 'interior' : 'm_black', 0];
      case 36: case 44: return [b.max.x - b.min.x > 1.2 ? 'm_black' : 'seat', 0];
      case 37: case 42: return [i === 2 ? 'trim' : i === 0 ? 'trim' : 'm_gloss', i === 1 || i === 2 ? 0 : b.min.x > 0 ? 1 : 2];
      case 39: return b.min.y > 0.86 && b.max.y < 0.93 && b.min.z > 0.6 ? null : b.min.y > 0.78 && b.max.y < 0.93 && b.min.z > 0.7 && b.max.x - b.min.x > 0.4 ? null : ['trim', 0]; // the wipers are made anew
      case 6: case 7: case 25: return [n === 25 ? 'drl' : 'm_satin', 0];
      case 21: case 18: case 27: return ['m_satin', 0];
      case 52: case 54: return ['brake_light', 0];
      case 51: case 53: return ['reflector', 0];
      case 38: case 41: return ['m_gloss', 0];
      case 55: return Math.abs(b.max.x) > 0.7 && b.max.y > 0.3 ? null : ['chrome', 0];
      default:
    }
    if (part.mat === 'body.001') return ['paint', p];
    return [{ 'chrome.002': 'chrome', 'gum.002': 'trim', logo: 'trim' }[part.mat], p];
  };
});
for (const side of [1, -1]) {
  const zone = [side > 0 ? [0.3, 0.9] : [-0.9, -0.3], [0.5, 0.9], [1.4, 2]];
  car.add('headlight', within(join([parts[6].g, parts[7].g]), zone));
  car.add('amber', within(parts[6].g, [side > 0 ? [0.42, 0.9] : [-0.9, -0.42], [0.5, 0.9], [1.6, 2]]));
  car.add('amber', within(parts[21].g, [zone[0], [0.6, 0.77], [-2, -1.6]]));
}
car.lining([[-0.8, 0.8], [0.86, 1.3], [-1.75, 0.8]]);
car.thin();
car.pane('mirror_c', -0.01, 1.166, 0.128, 0.205, 0.042, 0.02);
car.pane('gauges', 0.355, 0.852, 0.362, 0.27, 0.095, 0.2);
car.pane('screen', 0.015, 0.785, 0.322, 0.2, 0.11, 0.15);
car.facia({
  from: 0.05,
  strips: [[-0.66, -0.12, 0.765, 0.787, 'm_satin']],
  vents: [[-0.6, 0.835, 0.034], [0.6, 0.835, 0.034]],
  slots: [[0.05, 0.869, 0.088, 0.036], [-0.05, 0.869, 0.088, 0.036]],
  keys: [[0.01, 0.707, 0.16, 6]],
  knobs: [[0.066, 0.662, 0.018], [0.01, 0.662, 0.018]],
});
car.card(1, 0.66, [-0.6, 0.36], [0.32, 0.88]);
car.card(2, 0.66, [-0.6, 0.36], [0.32, 0.88]);
car.arches([[1.215, 0.36], [-1.265, 0.36]], 0.55, 0.86, [0.13, 0.7, -1.8, 1.8]);
car.engine({ z0: 0.95, z1: 1.8, half: 0.5, floor: 0.34, top: 0.68, v: 2 });
car.plate(1, 0.42, 2.125, -0.05);
car.plate(-1, 0.72, -2.015, 0.08, 6);
car.wipers([[0.5, -0.02], [-0.06, -0.52]]);
car.wheel(wheel, join(ring), true);

const corner = (z) => {
  const zone = [[0.4, 1.2], [-1, 1], z > 0 ? [0.8, 1.7] : [-1.7, -0.8]];
  const at = (...ids) => within(join(ids.map((n) => parts[n].g)), zone);
  const inner = at(55, 57, 59, 61, 62);
  const mid = boxOf(at(34, 33)).getCenter(boxOf(inner).min.clone());
  const tall = (g) => within(g, [[-2, 2], [0, 1], z > 0 ? [mid.z - 0.1, mid.z + 0.3] : [mid.z - 0.3, mid.z + 0.1]]);
  const shoe = (g) => within(g, [[-2, 2], [0, 1], z > 0 ? [mid.z - 0.3, mid.z - 0.1] : [mid.z + 0.1, mid.z + 0.3]]);
  return car.roadWheel(at(33, 34), { rim: [['rim', at(56, 60)], ['rim_dark', at(40, 46)], ['m_satin', at(22, 23, 24)], ['m_dark', at(30)]], tyre: [['brake_disc', tall(inner)]], caliper: [['caliper', shoe(inner)]] });
};
car.swings([[1, 0.6], [2, 0.6]], { pivot: [0.88, 0.72], angle: -50 }, { pivot: [0.98, -1.45], angle: 60 }, 0.82);
car.extras.decor = 'metal';
car.write({ ahead: corner(1), behind: corner(-1), eye: [0.355, 1.05, -0.24] });
