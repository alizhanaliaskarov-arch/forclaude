// Makes public/models/hilux.glb from "2022 Toyota Hilux" by BHP3D (CC BY 4.0, see CREDITS.md).
// Run: node tools/hilux/convert.mjs FOLDER_WITH_scene.gltf
// The original has its steering wheel on the right: everything between the front seats and the windscreen is mirrored.
import * as THREE from 'three';
import { Builder, boxOf, join, load } from '../cars/build.mjs';

const LENGTH = 5.325;
const { parts } = await load(process.argv[2], LENGTH, 2);
const car = new Builder({
  id: 'hilux', rim: 'duo', length: LENGTH, dense: true,
  error: { paint: 0.0009, trim: 0.0045, m_dark: 0.006, m_grey: 0.0025, m_satin: 0.0025, chrome: 0.0008, interior: 0.0026, seat: 0.003, headliner: 0.003, m_black: 0.002, lower: 0.002, carpet: 0.004, underbody: 0.008, amber: 0.004, taillight: 0.003, reverse_light: 0.005, headlight: 0.0035, lamp_glass: 0.0012, tail_glass: 0.0012, m_white: 0.0008 },
  credit: '"2022 Toyota Hilux" by BHP3D, https://sketchfab.com/3d-models/2022-toyota-hilux-82bd37c5065040098fb0b86e07fcb959, CC BY 4.0, changed',
});

for (let n = 28; n <= 127; n++) if (n < 38 || (n > 59 && n < 77) || n > 94) {
  const g = parts[n].g.scale(-1, 1, 1);
  for (let i = 0, a = g.index.array; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]];
  g.boundingBox = null;
}

/** number of a part -> [surface, panel]: 1..4 the doors, 5 the bonnet, 6 the tailgate */
const IS = new Map();
const are = (surface, panel, ...numbers) => numbers.forEach((n) => IS.set(n, [surface, panel]));
are('underbody', 0, 39);
are('trim', 0, 38, 41, 43, 44, 49, 52, 58);
are('m_satin', 0, 42, 50, 53);
are('trim', 0, 48, 51, 54);
are('m_dark', 0, 59, 128);
are('m_grey', 0, 129, 130);
are('headlight', 0, 131, 135, 136, 137);
are('amber', 0, 133, 134, 159, 160);
are('lamp_glass', 0, 139, 140);
are('taillight', 0, 156, 161);
are('reverse_light', 0, 157, 158);
are('tail_glass', 0, 163);
are('glass', 0, 164, 165);
are('paint', 6, 238);
are('chrome', 6, 237);
are('m_white', 6, 239);
are('trim', 6, 243, 241);
are('brake_light', 6, 244);
are('tail_glass', 6, 245);
// the cabin
are('m_black', 0, 61, 62, 64, 71, 72, 74, 79, 84, 86, 91, 117, 122);
are('interior', 0, 65, 87, 99, 115, 116);
are('carpet', 0, 75);
are('m_satin', 0, 67, 88, 101, 118);
are('m_grey', 0, 73, 76);
are('lower', 0, 82, 121, 151);
are('headliner', 0, 83, 92);
are('mirror_c', 0, 94);
are('m_gloss', 0, 112, 113, 114);
are('seat', 0, 153, 154);
are('stitch', 0, 155);
are('m_belt', 0, 152);
for (const [panel, first, mirror] of [[1, 166, 'mirror_l'], [2, 186, 'mirror_r']]) {
  are('trim', panel, first, first + 13, first + 14, first + 15);
  are('m_grey', panel, first + 1);
  are('lower', panel, first + 2);
  are('interior', panel, first + 3);
  are('paint', panel, first + 6);
  are(mirror, panel, first + 11);
  are('m_satin', panel, first + 12);
}
are('amber', 1, 183);
are('amber', 2, 204);
are('glass', 1, 184);
are('glass', 2, 205);
for (const [panel, first] of [[4, 206], [3, 221]]) {
  are('trim', panel, first);
  are('m_grey', panel, first + 1);
  are('lower', panel, first + 2);
  are('interior', panel, first + 3);
  are('paint', panel, first + 6);
}
are('m_satin', 4, 216);
are('trim', 4, 217);
are('glass', 4, 220);
are('m_satin', 3, 232);
are('trim', 3, 233);
are('glass', 3, 236);

const FINE = new Set(['m_white', 'chrome', 'headlight', 'amber', 'reverse_light', 'stitch', 'm_gloss']);
const size = new THREE.Vector3();
car.sort(parts, (part, n) => {
  if (n === 40) return (b, i) => (b.min.z > 1.3 && b.max.z < 2.62 && b.min.y > 1.05 && b.max.y < 1.33 && b.max.x - b.min.x > 0.02 ? ['paint', 5] : b.getSize(size).length() < 0.12 ? null : ['paint', 0]);
  const what = IS.get(n);
  if (!what || FINE.has(what[0])) return what ?? null;
  // thousands of bolts, clips and letters nobody will ever see
  return (b, i, g) => (b.getSize(size).length() < (what[0] === 'm_satin' ? 0.05 : 0.09) ? null : what);
});
car.thin();
const screen = boxOf(parts[127].g);
const middle = (b) => b.getCenter(new THREE.Vector3());
car.pane('gauges', 0.375, 1.235, 0.985, 0.28, 0.1, 0.35);
car.pane('screen', middle(screen).x, middle(screen).y, screen.min.z - 0.004, 0.175, 0.095, 0.3);
car.engine({ z0: 1.4, z1: 2.35, half: 0.55, floor: 0.62, top: 1.06, v: 2 });
car.arches([[1.54, 0.43], [-1.42, 0.43]], 0.56, 0.92);
car.plate(1, 0.61, 2.668, 0);
car.plate(-1, 0.62, -2.665, 0);
car.wipers([[0.62, -0.04], [-0.04, -0.6]]);
const ring = parts[30].g;
car.wheel([['interior', ring], ['m_black', parts[29].g], ['m_satin', parts[28].g], ['m_satin', parts[33].g], ['m_gloss', parts[32].g], ['m_grey', parts[31].g]], ring);
const corner = (n) => car.roadWheel(parts[n + 1].g, { rim: [['rim', parts[n + 2].g], ['m_black', parts[n + 3].g]], tyre: [['m_black', parts[n].g], ['brake_disc', parts[n + 6].g]], caliper: [['caliper', parts[n + 5].g]] });
car.swings([[1, 1.16], [2, 1.16], [3, 0.1], [4, 0.1]], { pivot: [1.27, 1.36], angle: -48 }, { pivot: [0.76, -2.53], angle: -86 }, 0.87);
car.extras.decor = 'metal';
car.write({ ahead: corner(21), behind: corner(14), eye: [0.375, 1.47, 0.3] });
