// Makes public/models/audi.glb from "Audi A5 Sportback S Line - 2021" by Unn Interativa (CC BY 4.0, see CREDITS.md).
// Run: node tools/audi/convert.mjs FOLDER (with scene.gltf and scene.bin)
import * as THREE from 'three';
import { split } from '../cars/lib.mjs';
import { Builder, boxOf, join, load, single, within } from '../cars/build.mjs';
import { cabin, kind, panelOf, steering } from './cabin.mjs';

const LENGTH = 4.757;
const { parts } = await load(process.argv[2], LENGTH);
for (const p of parts) p.g = single(p.g); // every face is there twice, once for each side
const car = new Builder({ id: 'audi', rim: 'sline', length: LENGTH, dense: true, error: { lens: 0.0012, drl: 0.0008, m_orange: 0.0008, amber: 0.001, reverse_light: 0.001, taillight: 0.0008, brake_light: 0.0008, reflector: 0.001, m_gloss: 0.001, trim: 0.001, m_satin: 0.0008, stitch: 0.001 }, credit: '"Audi A5 Sportback S Line - 2021" by Unn Interativa, https://sketchfab.com/3d-models/audi-a5-sportback-s-line-2021-aa9b8d495d324fa1adfe6eab519e21a9, CC BY 4.0, changed' });
const between = (n, a, b) => n >= a && n <= b;
const wheel = [];
const SURFACE = {
  Ibis_White: 'paint', BlackChrome: 'm_gloss', BlackTrims: 'trim', Grille1: 'trim', UnderCarrier: 'trim', ChromeTrims: 'chrome', lambert1: 'chrome', Windows: 'glass', WindowsTrims: 'm_gloss',
  HeadLightsGlass: 'lamp_glass', BrakeLightsGlass: 'tail_glass', RedMain: 'taillight', DarkRed: 'brake_light', Red1: 'reflector', Reflectors: 'reflector', BlueAmbientLED: 'm_dark', Black1: 'trim', RedBadges: 'm_red',
};
const ON_WHEELS = new Set(['Tires', 'Rims1', 'Rims2', 'BrakeRotors1', 'BrakeRotors1_0', 'BrakeRotors1_1', 'BrakeRotors2', 'Calipers']);

car.sort(parts, (part, n) => {
  const m = kind(part);
  const b = boxOf(part.g);
  if (ON_WHEELS.has(m) || m === 'material' || between(n, 897, 900)) return null; // wheels, number plates, wipers
  const panel = panelOf(n, m, b);
  if (m === 'Mirrors') return [n === 123 ? 'mirror_c' : n === 130 ? 'mirror_l' : 'mirror_r', panel];
  if (m === 'Interior') {
    const held = steering(n, b);
    if (held) return wheel.push([held, part.g]), null;
    return [cabin(n, b), panel];
  }
  if (m === 'DRLs') {
    if (n === 138 || n === 139) return car.add('m_orange', within(part.g, [[-2, 2], [0, 2], [0.565, 1]]), panel), null;
    if (b.max.z < 0) return ['reverse_light', panel];
    if (n === 636 || n === 637) car.add('amber', part.g);
    return [n === 184 || n === 185 ? 'headlight' : [251, 252, 253, 254, 354, 355].includes(n) ? 'lens' : 'drl', panel];
  }
  if (m === 'RedMain' && [730, 731, 746, 747].includes(n)) car.add('amber', part.g, panel);
  if (between(n, 386, 389)) return ['reflector', panel];
  if (n === 659) return ['underbody', 0];
  if (m === 'lambert1' && b.max.z < 1.4) return ['m_satin', 0];
  if (n === 276 || n === 277) {
    // one pane for both doors: cut between them
    const turn = new THREE.Matrix4().set(0, 0, 1, 10, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1); // the cut runs across x
    const [back, front] = split(part.g.clone().applyMatrix4(turn), 10 - 0.265);
    for (const [g, door] of [[front, 1], [back, 3]]) car.add('glass', g.applyMatrix4(turn.clone().invert()), door + (n === 276 ? 1 : 0));
    return null;
  }
  if (!SURFACE[m]) throw new Error('mesh ' + n + ' ' + m);
  return [SURFACE[m], panel];
});

car.thin();
car.pane('gauges', 0.405, 0.918, 0.63, 0.3, 0.103, 0.35);
car.pane('screen', 0.001, 0.989, 0.655, 0.236, 0.108, 0.1);
car.arches([[1.46, 0.375], [-1.33, 0.375]], 0.6, 0.88);
car.engine({ z0: 1.1, z1: 1.95, half: 0.56, floor: 0.4, top: 0.74, v: 2 });
car.plate(1, 0.475, 2.386, -0.04);
car.plate(-1, 0.805, -2.262, 0.2, 6);
car.wipers([[0.56, -0.04], [-0.06, -0.55]]);
car.wheel(wheel, parts[211].g);

const corner = (z) => {
  const zone = [[0.5, 1.2], [-1, 1], z > 0 ? [1, 2] : [-2, -0.9]];
  const at = (...names) => within(join(parts.filter((p) => names.includes(kind(p))).map((p) => p.g)), zone);
  return car.roadWheel(at('Tires'), { rim: [['rim', at('Rims1')], ['rim_dark', at('Rims2')]], tyre: [['brake_disc', at('BrakeRotors1', 'BrakeRotors1_0', 'BrakeRotors1_1')], ['m_grey', at('BrakeRotors2')]], caliper: [['caliper', at('Calipers')]] });
};
car.swings([[1, 0.8], [2, 0.8], [3, -0.24], [4, -0.24]], { pivot: [0.96, 0.86], angle: -50 }, { pivot: [1.3, -1.1], angle: 62 });
car.write({ ahead: corner(1), behind: corner(-1), eye: [0.405, 1.1, -0.2] });
