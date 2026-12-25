// Makes public/models/porsche.glb from "(FREE) Porsche 911 Turbo S" by 3D Cars Studio (CC BY 4.0, see CREDITS.md).
// Run: node tools/porsche/convert.mjs FOLDER (with scene.gltf and scene.bin)
import * as THREE from 'three';
import { islands, outside, pick } from '../cars/lib.mjs';
import { Builder, boxOf, join, load, within } from '../cars/build.mjs';

const LENGTH = 4.535;
const { parts } = await load(process.argv[2], LENGTH, 3);
const car = new Builder({ id: 'porsche', rim: 'turbo', length: LENGTH, credit: '"(FREE) Porsche 911 Turbo S" by 3D Cars Studio, https://sketchfab.com/3d-models/free-porsche-911-turbo-s-081cf9a708bb4b8b8f14d55b56ffdfe9, CC BY 4.0, changed', plain: { m_insert: [0x202124, 0.75, 0], m_crest: [0xb08a3c, 0.35, 0.8] } });

const inside = (b, x, y, z) => b.min.x >= x[0] && b.max.x <= x[1] && b.min.y >= y[0] && b.max.y <= y[1] && b.min.z >= z[0] && b.max.z <= z[1];
const onWheel = (b) => inside(b, [0.15, 0.53], [0.62, 0.99], [0.18, 0.365]);
const wheel = [];
const ring = [];
const SURFACE = {
  body_main: 'paint', belts: 'm_belt', black_metal: 'm_dark', carbon_int: 'm_walnut', chrom_int: 'm_satin', dynamics: 'm_dark', bl_pl__GL_int_ext: 'm_gloss',
  headlights_plastic_ring: 'm_satin', hedlights_grid: 'm_dark', pl_leather_int: 'interior', leather_int: 'seat', leather_perforated: 'm_insert', leather_seam: 'stitch',
  rim_chrome: 'chrome', pipes_chrom: 'chrome', 'Material.001': 'lower', bl_pl_M_int: 'm_black', interior_grid: 'm_dark', bl_pl_M_ext: 'trim', reisin: 'm_black',
  rug_interior: 'carpet', upholstery: 'headliner', LOGO1: 'm_satin', monitor: 'm_black', reflectors: 'reflector',
};
const LID = { 4: new Set([4, 9, 15, 18]), 54: new Set([11, 19]) }; // what opens at the back
const tyre = [];
const WHEELS = { 0: tyre, 9: [], 16: [], 70: [], 71: [], 2: [] };

car.sort(parts, ({ mat, name }, n) => {
  const door = /door_1/.test(name) ? 2 : /door_2/.test(name) ? 1 : 0;
  if (n in WHEELS && n !== 2) return null;
  if ([72, 44].includes(n)) return null; // printed dots of the glass, number plate
  if (/^windows$/.test(mat)) return (b, i, g) => (car.add('glass', outside(g), door), null);
  if (mat === 'windows_edge') return ['frit', door];
  if (mat === 'Mirror') return [{ 1: 'mirror_l', 2: 'mirror_r', 0: 'mirror_c' }[door], door];
  return (b, i, g) => {
    const c = b.getCenter(new THREE.Vector3());
    let s = SURFACE[mat];
    if (!door && onWheel(b)) {
      const what = { leather_int: 'm_rim', pl_leather_int: 'm_gloss', chrom_int: 'm_satin', carbon_int: 'm_walnut', LOGO1: 'm_crest', leather_perforated: 'm_rim' }[mat] ?? 'm_black';
      wheel.push([what, g]);
      if (mat === 'leather_int') ring.push(g);
      return null;
    }
    switch (n) {
      case 2: return WHEELS[2].push(g), null;
      case 4: return ['paint', i === 5 ? 5 : LID[4].has(i) ? 6 : 0];
      case 7: case 66: return [c.y < 0.3 ? 'underbody' : 'm_black', 0];
      case 21: return [i < 2 ? 'headlight' : 'lens', 0];
      case 25: s = c.z > 0.36 && c.y > 0.75 ? 'interior' : 'seat'; break;
      case 33:
        if (c.z < 0) return ['reverse_light', 0];
        if (c.y < 0.5) return car.add('amber', g), ['drl', 0];
        return [Math.abs(c.x) > 0.85 ? 'm_orange' : 'm_satin', 0];
      case 34: return Math.abs(c.x) > 0.88 && c.y < 0.45 ? null : [i === 4 ? 'm_crest' : 'm_satin', c.z > 1.9 && Math.abs(c.x) < 0.1 ? 5 : 0];
      case 43: return i === 4 ? ['screen', 0] : i > 4 ? ['m_gloss', 0] : null;
      case 46: s = c.y > 1.05 ? 'headliner' : 'interior'; break;
      case 54: return ['trim', LID[54].has(i) ? 6 : 0];
      case 56:
        for (const side of [1, -1]) car.add('amber', within(g, [side > 0 ? [0.52, 1] : [-1, -0.52], [0, 2], [-3, 0]]));
        return ['taillight', 0];
      case 59: return i === 2 ? ['brake_light', 6] : ['reflector', 0];
      case 68: return i > 8 ? null : [c.z < 0 ? 'tail_glass' : 'lamp_glass', 0];
      case 69: return ['headliner', 0];
      default:
    }
    if (!s) throw new Error('mesh ' + n + ' ' + mat);
    return [s, door];
  };
});

car.thin();
car.pane('gauges', 0.342, 0.848, 0.43, 0.34, 0.117, 0.3);
car.arches([[1.232, 0.375], [-1.205, 0.39]], 0.6, 0.86, [0.13, 0.8, -1.9, 1.9]);
{
  // the luggage tub under the bonnet, and the engine bay
  const { put } = car;
  for (const [z0, z1, half, floor, top, dark] of [[1.0, 1.8, 0.42, 0.4, 0.68, 'carpet'], [-2.0, -1.72, 0.55, 0.55, 0.8, 'm_black']]) {
    const w = (a, b, x, y, z, rx, ry) => put.call(car, dark, new THREE.PlaneGeometry(a, b).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1))));
    const h = top - floor;
    w(half * 2, z1 - z0, 0, floor, (z0 + z1) / 2, -Math.PI / 2, 0);
    for (const s of [1, -1]) w(z1 - z0, h, s * half, floor + h / 2, (z0 + z1) / 2, 0, (-s * Math.PI) / 2);
    w(half * 2, h, 0, floor + h / 2, z0, 0, 0);
    w(half * 2, h, 0, floor + h / 2, z1, 0, Math.PI);
  }
}
car.plate(1, 0.4, 2.275, -0.05);
car.plate(-1, 0.555, -2.235, 0.12);
car.wipers([[0.5, -0.02], [-0.06, -0.55]]);
car.wheel(wheel, join(ring));

const corner = (z) => {
  const zone = [[0.4, 1.2], [-1, 1], z > 0 ? [0.8, 1.65] : [-1.65, -0.8]];
  const at = (n) => within(parts[n].g, zone);
  return car.roadWheel(at(0), { rim: [['rim', at(71)], ['rim_dark', at(70)], ['m_dark', within(join(WHEELS[2]), zone)]], tyre: [['brake_disc', at(16)]], caliper: [['caliper', at(9)]] });
};
car.swings([[1, 0.68], [2, 0.68]], { pivot: [0.88, 0.8], angle: -55 }, { pivot: [0.93, -1.78], angle: 38 }, 0.84);
car.extras.decor = 'carbon';
car.write({ ahead: corner(1), behind: corner(-1), eye: [0.342, 1.05, -0.35] });
void [islands, pick, boxOf];
