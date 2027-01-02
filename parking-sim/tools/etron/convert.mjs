// Makes public/models/etron.glb from "Audi e-Tron GT - made with Blender" by gbarzu (CC BY 4.0, see CREDITS.md).
// Run: node tools/etron/convert.mjs FOLDER (with scene.gltf and scene.bin)
import { block, move, outside } from '../cars/lib.mjs';
import { Builder, boxOf, byFace, hangs, join, level, load, single, within } from '../cars/build.mjs';

const LENGTH = 4.989;
const { parts } = await load(process.argv[2], LENGTH);
// the car stands askew on a disc of cobbles, with its front wheels turned
const tyres = join([1, 5, 10].map((n) => parts[n].g));
const quarter = (s, a) => within(tyres, [s > 0 ? [0.02, 9] : [-9, 0.02], [-9, 9], a > 0 ? [0, 9] : [-9, 0]]);
const FRONT = [quarter(1, 1), quarter(-1, 1)];
level(parts, [...FRONT, quarter(1, -1), quarter(-1, -1)], LENGTH, (p) => p.mat !== 'Ground');

const FINE = { chrome: 0.0005, rim: 0.0004, trim: 0.0008, m_satin: 0.0005, m_black: 0.001, grille: 0.0007, brake_light: 0.001, seat: 0.0015, interior: 0.0012 };
const car = new Builder({ id: 'etron', rim: 'gtx', length: LENGTH, dense: true, doubled: ['paint', 'trim', 'm_dark'], error: FINE, credit: '"Audi e-Tron GT - made with Blender" by gbarzu, https://sketchfab.com/3d-models/audi-e-tron-gt-made-with-blender-a48a8c4ac4474c47b8ddf5bba754db40, CC BY 4.0, changed' });
const panelOf = hangs({ front: [-0.26, 0.96], rear: [-1.42, -0.12], side: 0.55, low: 0.2, hood: [0.9, 2.42, 0.78, 0.64], boot: [-2.45, -1.78, 0.66, 0.58] });
const wheel = [];

car.sort(parts, (part, n) => {
  if (n <= 15 || (n >= 119 && n <= 120) || n >= 125 || (n >= 17 && n <= 22)) return null;
  return (b, i, g) => {
    const p = panelOf(b);
    const side = b.min.x > 0 ? 1 : 2;
    switch (n) {
      case 16: case 23: case 24: case 45: case 62: case 93: return ['m_dark', 0];
      case 28: case 27: return [n === 28 ? 'm_gloss' : 'trim', side];
      case 29: return [side === 1 ? 'mirror_l' : 'mirror_r', side];
      case 34: return ['amber', side];
      case 35: case 37: case 38: case 36: case 46: return ['chrome', 0];
      case 40: case 41: return ['chrome', 6];
      case 39: case 122: case 123: return n === 39 ? ['m_black', 0] : (wheel.push([n === 122 ? 'm_gloss' : 'm_black', g]), null);
      case 52: case 121: return wheel.push([n === 52 ? 'm_satin' : 'm_rim', g]), null;
      case 42: return ['m_gloss', 0];
      case 47: case 54: return n === 54 ? ['m_black', 0] : ['chrome', 0];
      case 53: return ['m_black', 0];
      case 48: case 51: return ['taillight', 0];
      case 49: return byFace(g, (q) => (Math.abs(q.x) > 0.5 ? 'amber' : 'taillight')).forEach(([k, h]) => car.add(k, h, 0));
      case 50: return ['brake_light', 0];
      case 65: case 66: case 83: case 80: case 116: return car.add('glass', outside(g), p === 5 || p === 6 ? 0 : p), null;
      case 85: return ['m_gloss', 0]; // the roof is dark glass, too
      case 70: case 73: return ['tail_glass', 0];
      case 86: return ['lamp_glass', 0];
      case 87: case 101: case 104: return ['m_gloss', 0];
      case 102: return ['headlight', 0];
      case 103: return byFace(g, (q) => (Math.abs(q.x) > 0.7 ? 'amber' : 'drl')).forEach(([k, h]) => car.add(k, h, 0));
      case 105: case 106: case 107: case 109: return ['chrome', 0];
      case 108: case 110: return ['m_satin', 0];
      case 79: case 115: case 117: return ['frit', 0];
      case 95: case 97: return ['interior', 0];
      case 99: return byFace(g, (q) => (q.z > 1 ? 'm_dark' : q.y > 0.72 ? 'interior' : 'lower')).forEach(([k, h]) => car.add(k, h, 0));
      case 100: return null;
      case 111: case 112: return byFace(g, (q) => (q.y < 0.7 ? 'lower' : 'interior')).forEach(([k, h]) => car.add(k, h, (n === 111 ? 1 : 3) + (b.min.x > 0 ? 0 : 1)));
      case 113: case 114: return ['m_gloss', (n === 113 ? 1 : 3) + (b.min.x > 0 ? 0 : 1)];
      case 118:
        return byFace(single(g), (q) => {
          const [x, y, z] = [Math.abs(q.x), q.y, q.z];
          if (y > 1.13) return 'headliner';
          if (z > -1.5 && z < 0.2 && x > 0.12 && x < 0.63 && y > 0.34) return 'seat';
          return y > 0.72 ? 'interior' : y > 0.34 ? 'lower' : 'carpet';
        }).forEach(([k, h]) => car.add(k, h, 0));
      default:
    }
    if (part.mat.startsWith('Body')) return ['paint', n === 56 || n === 64 || n === 69 || n === 71 ? 0 : p];
    return [{ CarbonFiber: 'trim', ObgonOyna: 'chrome', GrayMetal: 'chrome', GlossyBlue: 'm_satin', InteriorBlack: 'interior' }[part.mat] ?? 'trim', p];
  };
});
car.pane('mirror_c', 0.001, 1.168, 0.4405, 0.25, 0.05, 0.02);
car.pane('gauges', 0.365, 0.93, 0.6, 0.3, 0.11, 0.2);
car.pane('screen', 0.02, 0.888, 0.515, 0.24, 0.12, 0.32);
car.put('m_black', move(block(-0.165, 0.165, -0.07, 0.065, 0.004, 0.05, 0.012), 0.365, 0.93, 0.6, 0.2, 0, 0));
car.put('m_black', move(block(-0.13, 0.13, -0.068, 0.068, 0.004, 0.03, 0.01), 0.02, 0.888, 0.515, 0.32, 0, 0));
car.put('m_black', block(-0.72, 0.72, 0.18, 0.72, 1.0, 1.03, 0.01)); // the bulkhead
car.arches([[1.48, 0.385], [-1.415, 0.385]], 0.55, 0.88, [0.13, 0.75, -2, 2]);
car.engine({ z0: 1.1, z1: 2, half: 0.5, floor: 0.4, top: 0.68, v: 0 });
car.plate(1, 0.47, 2.49, 0);
car.plate(-1, 0.7, -2.4, 0.15, 6);
car.thin();
car.facia({
  from: 0.1,
  strips: [[-0.66, 0.64, 0.79, 0.812, 'm_walnut'], [-0.66, 0.64, 0.7845, 0.7875, 'chrome']],
  slots: [[-0.24, 0.875, 0.16, 0.036], [-0.57, 0.875, 0.12, 0.036], [0.61, 0.872, 0.07, 0.036]],
  keys: [[0.02, 0.752, 0.22, 8]],
});
car.wipers([[0.6, -0.02], [0, -0.58]]);
car.wheel(wheel, join(wheel.filter(([k]) => k === 'm_rim').map(([, g]) => g)));

const at = (...ids) => within(join(ids.map((n) => parts[n].g)), [[0.4, 1.2], [-1, 1], [-1.9, -0.9]]);
const behind = car.roadWheel(at(1), {
  rim: [['rim', at(13)], ['rim_dark', at(12)]],
  tyre: [['brake_disc', at(0)]],
  caliper: [['caliper', at(125)]],
});
const front = boxOf(join([parts[10].g])).getCenter(behind.at.clone());
const ahead = { ...behind, at: front };
car.swings([[1, 0.86], [2, 0.86], [3, -0.2], [4, -0.2]], { pivot: [0.96, 1.0], angle: -48 }, { pivot: [1.06, -1.82], angle: 62 }, 0.9);
car.extras.decor = 'carbon';
car.write({ ahead, behind, eye: [0.365, 1.1, -0.17] });
