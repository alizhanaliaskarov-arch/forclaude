// Makes public/models/innova.glb from "Toyota Kijang Innova Zenix 2023 (highpoly)" by 3dShowroom (CC BY 4.0, see CREDITS.md).
// Run: node tools/innova/convert.mjs FOLDER (with scene.gltf and scene.bin)
import * as THREE from 'three';
import { outside } from '../cars/lib.mjs';
import { Builder, byFace, hangs, join, load, within } from '../cars/build.mjs';

const LENGTH = 4.755;
const { parts } = await load(process.argv[2], LENGTH);
// the original is driven from the right: everything changes sides
for (const { g } of parts) {
  g.scale(-1, 1, 1);
  for (let i = 0; i < g.index.count; i += 3) {
    const a = g.index.getX(i);
    g.index.setX(i, g.index.getX(i + 1));
    g.index.setX(i + 1, a);
  }
}
const FINE = { chrome: 0.0006, rim: 0.0004, paint: 0.0005, trim: 0.002, m_satin: 0.0008, m_black: 0.0018, m_gloss: 0.0008, seat: 0.0016, lower: 0.0025, interior: 0.001, grille: 0.0009, headliner: 0.0022, m_belt: 0.0015, taillight: 0.0015, brake_light: 0.0015, lamp_glass: 0.0005 };
const car = new Builder({ id: 'innova', rim: 'zenix', length: LENGTH, dense: true, error: FINE, credit: '"Toyota Kijang Innova Zenix 2023 (highpoly)" by 3dShowroom, https://sketchfab.com/3d-models/toyota-kijang-innova-zenix-2023-highpoly-c8e1bbc9292b4e198dba839c32f02fa9, CC BY 4.0, changed' });
const panelOf = hangs({ front: [-0.13, 1.0], rear: [-1.25, -0.04], side: 0.5, low: 0.28, hood: [1.23, 2.32, 0.87, 0.95], boot: [-2.42, -1.78, 0.78, 0.6] });
const wheel = [];
let ring = null;
const SKIP = new Set([8, 9, 41, 53, 59, 60, 62, 63, 67, 68, 69, 72, 7, 11]);
const door = (z, x) => (z > -0.1 ? 1 : 3) + (x > 0 ? 0 : 1);
const PLAIN = { 0: 'm_gloss', 49: 'm_gloss', 1: 'm_gloss', 2: 'm_black', 3: 'm_gloss', 4: 'm_black', 5: 'm_black', 6: 'm_black', 10: 'm_satin', 12: 'm_black', 16: 'm_black', 21: 'm_black', 22: 'm_satin', 25: 'carpet', 28: 'interior', 29: 'm_black', 30: 'm_black', 31: 'm_black', 34: 'm_satin', 35: 'seat', 36: 'm_gloss', 37: 'm_gloss', 38: 'seat', 39: 'm_satin', 40: 'm_gloss', 42: 'seat', 45: 'headliner', 46: 'm_black', 47: 'headliner', 50: 'headliner', 51: 'm_black', 52: 'm_black', 54: 'seat', 55: 'seat', 56: 'carpet', 57: 'm_red', 58: 'trim', 61: 'm_belt', 13: 'm_dark', 24: 'lower', 26: 'lower', 27: 'lower', 33: 'm_dark' };

car.sort(parts, (part, n) => {
  if (SKIP.has(n)) return null;
  return (b, i, g) => {
    const p = panelOf(b);
    const c = b.getCenter(new THREE.Vector3());
    const [x, y, z] = [Math.abs(c.x), c.y, c.z];
    const side = c.x > 0 ? 1 : 2;
    const onWheel = x > 0.66 && b.max.y < 0.69 && (Math.abs(z - 1.45) < 0.33 || Math.abs(z + 1.4) < 0.33) && b.max.z - b.min.z < 0.66;
    if (onWheel && [18, 19, 20].includes(n)) return null;
    if (n !== 43 && n !== 44 && c.x > 0.25 && c.x < 0.45 && y > 0.95 && b.max.y < 1.32 && b.min.z > 0.4 && b.max.z < 0.58 && b.max.x - b.min.x < 0.2) return wheel.push([n === 20 || n === 39 ? 'm_satin' : 'm_black', g]), null;
    switch (n) {
      case 14: return ['paint', b.max.y - b.min.y < 0.2 && x > 0.82 && z > 0.6 && z < 0.9 && y > 1.2 ? side : p];
      case 15: return [z > 2.2 && y > 0.7 ? 'grille' : 'trim', y > 1.15 && z > 0.6 && z < 0.95 && x > 0.75 ? side : p];
      case 17: return ['chrome', p];
      case 18: return ['underbody', 0];
      case 19: return [z > 2.2 ? 'grille' : 'trim', p];
      case 20:
        if (x > 0.9 && y > 1.2 && b.max.y - b.min.y > 0.07) return [side === 1 ? 'mirror_l' : 'mirror_r', side];
        if (z > 1.6 && y > 0.86 && x > 0.4) return [x < 0.58 && z > 2 ? 'headlight' : x > 0.58 && b.max.z - b.min.z > 0.25 ? 'drl' : 'm_satin', 0];
        return ['chrome', y > 1.15 && z > 0.6 && z < 0.95 && x > 0.75 ? side : p];
      case 23: return ['m_satin', p];
      case 32: return [y < 0.55 && x > 0.6 ? 'wheelwell' : z > 1.6 && y > 0.82 && x > 0.4 ? 'm_black' : 'm_dark', p];
      case 43: case 44: if (n === 44 && i === 0) ring = g; return wheel.push(['interior', g]), null;
      case 48: return ['mirror_c', 0];
      case 64: return byFace(g, (q) => (Math.abs(q.x) > 0.74 && q.y < 1.15 ? 'amber' : q.y > 1.145 ? 'taillight' : 'brake_light')).forEach(([k, h]) => car.add(k, h, 0));
      case 65: return ['tail_glass', 0];
      case 66: return ['m_black', 0];
      case 70: return ['amber', 0];
      case 71: return ['reflector', 0];
      case 73: return ['brake_light', 6];
      case 74:
        if (z > 0.55 && x < 0.55 && b.max.y < 1.25) return null; // the cover of the instruments
        if (z > 1.4 && y < 1.1) return ['lamp_glass', 0];
        if (z < -1.7 && x < 0.3) return car.add('glass', outside(g), 6), null;
        if (y < 1.05) return ['lamp_glass', 0];
        return car.add('glass', outside(g), p === 5 || p === 6 ? 0 : p), null;
      default:
    }
    const surface = PLAIN[n] ?? 'm_dark';
    // what lines the doors swings with them
    const lines = x > 0.6 && b.min.y > 0.34 && b.max.y < 1.32 && b.min.z > -1.2 && b.max.z < 0.98 && !(b.min.z < -0.2 && b.max.z > 0.1);
    return [surface, p || (lines && !['m_belt', 'm_red'].includes(surface) && surface !== 'headliner' ? door(z, c.x) : 0)];
  };
});
for (const x of [0.58]) for (const s of [1, -1]) car.add('reverse_light', within(parts[64].g, [s > 0 ? [0.5, 0.66] : [-0.66, -0.5], [1.08, 1.12], [-2.5, -1.8]]), 0);
car.thin();
car.pane('screen', 0, 1.235, 0.725, 0.24, 0.13, 0.15);
car.pane('gauges', 0.335, 1.125, 0.82, 0.31, 0.13, 0.5);
car.plate(1, 0.6, 2.375, 0);
car.plate(-1, 0.93, -2.325, 0.05, 6);
car.wipers([[0.62, -0.02], [0, -0.6]]);
car.wheel(wheel, ring);
const corner = (z) => {
  const zone = [[0.6, 1.2], [-1, 1], [z - 0.36, z + 0.36]];
  const at = (...ids) => within(join(ids.map((n) => parts[n].g)), zone);
  const low = (g) => within(g, [[0.6, 0.9], [-1, 0.67], [z - 0.335, z + 0.335]]);
  const caliper = new THREE.BoxGeometry(0.07, 0.19, 0.09).translate(0.8, 0.36, z - 0.2);
  return car.roadWheel(at(69), { rim: [['rim', at(67)]], tyre: [['brake_disc', low(at(18))]], caliper: [['caliper', caliper]] });
};
car.swings([[1, 0.98], [2, 0.98], [3, -0.1], [4, -0.1]], { pivot: [1.18, 1.26], angle: -46 }, { pivot: [1.62, -1.86], angle: 74 }, 0.86);
car.extras.decor = 'wood';
car.write({ ahead: corner(1.445), behind: corner(-1.405), eye: [0.345, 1.4, 0.02] });
