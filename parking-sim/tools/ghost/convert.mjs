// Makes public/models/ghost.glb from "Rolls Royce Ghost" by Jagguz_wrld (CC BY 4.0, see CREDITS.md).
// Run: node tools/ghost/convert.mjs FOLDER (with scene.gltf and scene.bin)
import { move, outside, pick } from '../cars/lib.mjs';
import { Builder, byFace, hangs, join, load, reach, within } from '../cars/build.mjs';
import * as THREE from 'three';

const LENGTH = 5.546;
const { parts } = await load(process.argv[2], LENGTH);
const FINE = { chrome: 0.0003, rim: 0.0003, trim: 0.0006, m_satin: 0.0005, m_black: 0.0008, grille: 0.0005, seat: 0.0008 };
const car = new Builder({ id: 'ghost', rim: 'comb', length: LENGTH, dense: true, error: FINE, credit: '"Rolls Royce Ghost" by Jagguz_wrld, https://sketchfab.com/3d-models/rolls-royce-ghost-a45a10b1225644739475f8dd541f8875, CC BY 4.0, changed' });
const panelOf = hangs({ front: [-0.2, 1.06], rear: [-1.55, -0.2], side: 0.58, low: 0.2, hood: [1.1, 2.62, 0.4, 0.9], boot: [-2.7, -1.9, 0.6, 0.7] });

// the body is one piece with grooves where its panels end
const body = join([58, 59, 60].map((n) => parts[n].g));
const taken = new Uint8Array(body.index.count / 3);
const panel = (id, from, open, crease) => {
  const faces = reach(body, from, open, crease).filter((f) => !taken[f]);
  for (const f of faces) taken[f] = 1;
  car.add('paint', pick(body, faces), id);
};
for (const s of [1, -1]) {
  const side = (n, m) => n.x * s > 0.45 && m.x * s > 0.5;
  panel(s > 0 ? 1 : 2, [s * 0.98, 0.7, 0.4], side, 8);
  panel(s > 0 ? 3 : 4, [s * 0.98, 0.7, -0.6], side, 8);
}
panel(5, [0, 1.05, 1.7], (n, m) => n.y > 0.3 && m.z > 1.13 && m.y > 0.9, 14);
panel(6, [0, 1.1, -2.4], (n, m) => Math.abs(n.x) < 0.5 && m.z < -1.95 && (n.y > 0.2 || n.z < -0.3), 14);
car.add('paint', pick(body, [...taken.keys()].filter((f) => !taken[f])), 0);

const wheel = [];
const door = (q) => (q.z > -0.2 ? 1 : 3) + (q.x > 0 ? 0 : 1);
const doors = (g, surface, on = () => true) => byFace(g, (q) => (on(q) ? door(q) : 0)).forEach(([p, h]) => car.add(typeof surface === 'function' ? surface(h) : surface, h, p));
const INSIDE = { seat: 'seat', interior_box_white: 'interior', inter_seat_under: 'lower', interior_white_dash_board: 'interior', interior_dash_board_black: 'm_black', interior_metal1: 'm_satin', interior_metal_ring: 'chrome', interior_box_black1: 'm_gloss', interior_box_black: 'm_gloss', interior_car_under_white_carpet: 'carpet', interior_under_black: 'm_dark', interior_under_plus: 'm_dark', interior_car_back_wall: 'headliner', interior_music_box: 'interior', interior_blue_light: 'm_satin', interior_mettal_switch: 'm_satin', interior_clock: 'm_gloss', interior_black_clock: 'm_gloss', interior__miroor: 'm_black', interior_hand_brake: 'm_black', interior_srean_under_platic: 'lower', interior_scren_stant_metal: 'm_satin' };
car.sort(parts, (part, n) => {
  if ((n >= 53 && n <= 60) || (n >= 82 && n <= 99) || (n >= 128 && n <= 133) || n === 135 || n === 107 || n === 108) return null;
  if (n === 140 || n === 145 || n === 143 || (n >= 147 && n <= 149)) return null; // plates and caps
  if (n === 46 || n === 47) return null; // the side walls once more
  return (b, i, g) => {
    const p = panelOf(b);
    switch (n) {
      case 0: return car.add('glass', outside(g), 0), null;
      case 1: case 4: return ['glass', n === 4 ? 1 : 2];
      case 2: case 5: return ['glass', n === 5 ? 3 : 4];
      case 3: case 6: return ['glass', 0];
      case 7: return ['glass', 0];
      case 66: case 67: return doors(g, n === 66 ? 'm_gloss' : 'chrome', (q) => q.z > -1.15 && Math.abs(q.x) > 0.6), null;
      case 101: return ['m_gloss', 0];
      case 68: return ['frit', 0];
      case 72: case 74: return ['chrome', 1];
      case 73: return ['chrome', 3];
      case 75: return ['chrome', 2];
      case 76: return ['chrome', 4];
      case 27: case 57: case 28: return wheel.push([n === 28 ? 'interior' : n === 57 ? 'm_satin' : 'm_gloss', g]), null;
      case 48: return wheel.push(['interior', g]), null;
      case 144: return wheel.push(['m_satin', g]), null;
      case 29: return b.max.z < 0.8 ? (wheel.push(['m_satin', g]), null) : ['m_black', 0];
      case 23: return byFace(g, (q) => {
        const at = Math.abs(q.x) > 0.6 && q.z > -1.05 && q.z < 0.86 && q.y > 0.32 ? door(q) : 0;
        return (q.y > 1.04 ? 'interior' : q.y > 0.68 ? 'interior' : 'lower') + '|' + at;
      }).forEach(([k, h]) => car.add(k.split('|')[0], h, +k.split('|')[1])), null;
      case 116: case 117: case 118: case 119: return doors(g, n === 116 ? 'seat' : n === 119 ? 'm_gloss' : 'm_black', (q) => Math.abs(q.x) > 0.55), null;
      case 122: return ['m_satin', Math.abs(b.min.x) > 0.7 && Math.abs(b.max.x) > 0.7 && b.max.z < 0.86 && b.min.z > -1.1 ? door(b.getCenter(new THREE.Vector3())) : 0];
      case 124: return b.min.z > 0.7 ? ['m_gloss', 0] : ['m_black', 0];
      case 25: case 26: return ['m_gloss', 0];
      case 121: return [b.min.x > 0 ? 'mirror_l' : 'mirror_r', b.min.x > 0 ? 1 : 2];
      case 126: return ['mirror_c', 0];
      case 136: case 137: return [i ? 'm_black' : 'paint', n === 136 ? 1 : 2];
      case 44: return [b.max.z > 2.2 || b.min.z < -2.2 || b.max.y > 0.7 ? 'm_dark' : 'underbody', 0];
      case 125:
        if (b.min.z > 0) return byFace(g, (q) => (Math.abs(q.x) > 0.79 ? 'amber' : q.y > 0.832 || q.y < 0.722 ? 'drl' : 'm_satin')).forEach(([k, h]) => car.add(k, h, 0));
        return byFace(g, (q) => (q.y > 0.965 || Math.abs(q.x) > 0.765 ? 'taillight' : q.y > 0.88 ? 'brake_light' : Math.abs(q.x) > 0.69 ? 'amber' : 'reverse_light')).forEach(([k, h]) => car.add(k, h, 0));
      case 123: return ['grille', 0];
      case 102: case 45: case 138: case 139: return ['grille', 0];
      case 151: case 134: return ['m_dark', 0];
      case 61: case 63: return null;
      case 64: case 65: return ['paint', 0];
      case 70: case 71: return ['chrome', 0];
      case 141: case 142: case 146: case 150: return ['chrome', n === 150 || n === 141 ? 0 : 0];
      case 77: return ['chrome', 6];
      case 79: case 81: case 78: case 80: return ['m_gloss', 0];
      default:
    }
    if (part.mat === 'Stainless_Steel') return ['chrome', 0];
    if (INSIDE[part.mat]) return [INSIDE[part.mat], 0];
    return [part.mat.startsWith('interior') ? 'm_black' : 'trim', p > 4 ? 0 : p];
  };
});
for (const s of [1, -1]) for (const x of [0.55, 0.7]) car.put('headlight', move(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 24), s * x, 0.777, 2.72 - (x - 0.42) * 0.3, Math.PI / 2, 0, 0));
car.thin();
car.lining([[-0.8, 0.8], [1.05, 1.6], [-1.7, 0.6]]);
car.pane('gauges', 0.435, 0.955, 0.9, 0.3, 0.1, 0.1);
car.pane('screen', 0, 0.955, 0.93, 0.27, 0.1, 0.1);
car.arches([[1.79, 0.4], [-1.58, 0.4]], 0.6, 0.93, [0.14, 0.74, -2.3, 2.3]);
car.engine({ z0: 1.3, z1: 2.35, half: 0.6, floor: 0.4, top: 0.84, v: 6 });
car.plate(1, 0.47, 2.768, 0);
car.plate(-1, 0.9, -2.64, 0.2, 6);
car.wipers([[0.6, -0.03], [0, -0.6]]);
car.wheel(wheel, wheel.filter(([k]) => k === 'interior')[0][1]);
const corner = (z, front) => {
  const zone = [[0.6, 1.2], [-1, 1], [z - 0.45, z + 0.45]];
  const at = (...ids) => within(join(ids.map((n) => parts[n].g)), zone);
  return car.roadWheel(at(front ? 53 : 54), {
    rim: [['rim', at(front ? 82 : 99)], ['rim_dark', at(132, 133)], ['chrome', at(front ? 143 : 147)]],
    tyre: [['brake_disc', at(front ? 128 : 131)]],
    caliper: [['caliper', at(107)], ['m_grey', at(108)]],
  });
};
car.swings([[1, 1.03], [2, 1.03], [3, -1.12, -1], [4, -1.12, -1]], { pivot: [1.1, 1.16], angle: -44 }, { pivot: [1.2, -1.98], angle: 58 }, 0.92);
car.extras.decor = 'wood';
car.write({ ahead: corner(1.795, true), behind: corner(-1.575, false), eye: [0.435, 1.23, -0.04] });
