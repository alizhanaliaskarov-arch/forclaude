// Makes public/models/m8.glb from "BMW M8 F92 Coupé Competition" by kevin (ケビン) (CC BY 4.0, see CREDITS.md).
// Run: node tools/m8/convert.mjs FOLDER_WITH_scene.gltf
// The original holds several equipments one inside the other: the numbers below are the parts of one of them.
import * as THREE from 'three';
import { move } from '../cars/lib.mjs';
import { Builder, boxOf, byFace, load, single } from '../cars/build.mjs';

const LENGTH = 4.867;
const { parts } = await load(process.argv[2], LENGTH);
const car = new Builder({
  id: 'm8', rim: 'blade', length: LENGTH, dense: true, plain: { m_blue: [0x1b5fb0, 0.3, 0.1] },
  error: { paint: 0.00015, m_dark: 0.003, m_grey: 0.003, interior: 0.0008, seat: 0.0008, headlight: 0.0006, grille: 0.0006, m_gloss: 0.0008 },
  credit: '"BMW M8 F92 Coupé Competition" by kevin (ケビン), https://sketchfab.com/3d-models/bmw-m8-f92-coupe-competition-25d5b4f6d13e4217afa09bbf89f8d993, CC BY 4.0, changed',
});

/** number of a part -> [surface, panel]: 1 and 2 the doors, 5 the bonnet, 6 the boot lid */
const IS = new Map();
const are = (surface, panel, ...numbers) => numbers.forEach((n) => IS.set(n, [surface, panel]));
// the body
are('paint', 0, 232, 378, 380, 315, 411);
are('paint', 1, 283, 280);
are('paint', 2, 286, 364);
are('paint', 5, 393);
are('paint', 6, 322);
are('m_gloss', 0, 13, 64, 122, 131, 132);
are('m_gloss', 1, 60, 62, 58, 279);
are('m_gloss', 2, 61, 63, 57, 121);
are('trim', 0, 126, 233, 409, 246);
are('m_gloss', 0, 249);
are('m_dark', 0, 251, 252);
are('chrome', 0, 255, 257);
are('trim', 1, 284, 285);
are('trim', 2, 287, 288);
are('m_black', 0, 120, 366, 367);
are('trim', 6, 323, 326);
are('m_dark', 6, 324);
are('m_dark', 5, 395);
are('m_satin', 5, 180);
are('grille', 0, 11, 130);
are('wheelwell', 0, 144);
are('underbody', 0, 143);
// under the bonnet
are('m_dark', 0, 118, 413);
are('m_cover', 0, 187);
are('m_gloss', 0, 422);
// glass
are('glass', 0, 117, 112, 113, 114);
are('glass', 1, 183);
are('glass', 2, 181);
are('mirror_l', 1, 59);
are('mirror_r', 2, 363);
// lamps
are('m_grey', 0, 330, 343);
are('m_dark', 0, 331, 344, 4, 5);
are('headlight', 0, 95, 106, 333, 346, 334, 347, 335, 348);
are('amber', 0, 332, 345, 92, 104);
are('amber', 1, 281);
are('amber', 2, 362);
are('lamp_glass', 0, 115, 116);
are('m_dark', 0, 316, 340);
are('m_dark', 6, 319, 337);
are('taillight', 0, 317, 341);
are('taillight', 6, 320, 338);
are('brake_light', 0, 318, 342, 105);
are('amber', 6, 321, 339);
are('reverse_light', 6, 93, 103);
are('tail_glass', 0, 357, 358, 86);
are('tail_glass', 6, 102, 178);
// the cabin
are('seat', 0, 108, 109, 349, 351, 353, 355, 418, 420, 421);
are('interior', 0, 352, 356, 375);
are('stitch', 0, 350, 354);
are('lower', 0, 371);
are('m_gloss', 0, 372);
are('m_black', 0, 368, 370, 373, 374, 416);
are('mirror_c', 0, 369);
are('m_satin', 0, 100, 101, 410);
are('headliner', 0, 99);
for (const [panel, first] of [[2, 396], [1, 402]]) {
  are('m_satin', panel, first);
  are('seat', panel, first + 1);
  are('interior', panel, first + 2);
  are('lower', panel, first + 4);
  are('m_gloss', panel, first + 5);
}

car.sort(parts, (part, n) => {
  if (n === 408) return (b) => [b.min.y > 1.05 && Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) < 0.62 ? 'm_black' : 'trim', 0];
  if (n === 415) return byFace(part.g, (q) => (q.y > 0.98 ? 'headliner' : q.y < 0.44 ? 'carpet' : 'interior')).forEach(([k, g]) => car.add(k, g, 0));
  return IS.get(n) ?? null;
});
car.thin();
const box = (n) => boxOf(parts[n].g);
const gauges = box(0);
const screen = box(128);
car.pane('gauges', 0.395, 0.91, gauges.min.z + 0.004, 0.27, 0.1, 0.35);
car.pane('screen', (screen.min.x + screen.max.x) / 2, (screen.min.y + screen.max.y) / 2, screen.min.z + 0.006, screen.max.x - screen.min.x - 0.01, screen.max.y - screen.min.y - 0.01, 0.2);

/** The roundel: a dark ring, four quarters. @param out leaning of what it lies on, degrees up from the horizon */
function roundel(at, out, back, panel) {
  const r = 0.041;
  const put = (surface, g, lift) => {
    move(g, 0, 0, lift);
    move(g, 0, 0, 0, -(out * Math.PI) / 180, 0, 0);
    if (back) move(g, 0, 0, 0, 0, Math.PI, 0);
    car.put(surface, move(g, ...at), panel);
  };
  put('m_black', move(new THREE.CylinderGeometry(r, r, 0.005, 40), 0, 0, 0, Math.PI / 2), 0);
  put('chrome', new THREE.TorusGeometry(r, 0.0016, 8, 40), 0.0025);
  put('chrome', new THREE.TorusGeometry(r * 0.64, 0.001, 8, 40), 0.003);
  for (let i = 0; i < 4; i++) put(i % 2 ? 'm_blue' : 'm_white', new THREE.CircleGeometry(r * 0.63, 12, (i * Math.PI) / 2, Math.PI / 2), 0.0032);
}
const nose = box(68).getCenter(new THREE.Vector3());
const tail = box(73).getCenter(new THREE.Vector3());
roundel([0, nose.y + 0.002, nose.z + 0.002], 55, false, 5);
roundel([0, tail.y, tail.z - 0.002], 8, true, 6);

car.plate(1, 0.4, 2.44, -0.05);
car.plate(-1, 0.6, -2.312, 0.1);
car.wipers([[0.6, -0.04], [-0.02, -0.56]]);
// the roundel again, on the steering wheel: it faces the driver
const facing = new THREE.Matrix4().compose(new THREE.Vector3(0.3932, 0.878, 0.2485), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.391, -0.92).normalize()), new THREE.Vector3(1, 1, 1));
const hub = [['m_black', move(new THREE.CylinderGeometry(0.0235, 0.0235, 0.005, 36), 0, 0, 0, Math.PI / 2)]];
for (let i = 0; i < 4; i++) hub.push([i % 2 ? 'm_blue' : 'm_white', move(new THREE.CircleGeometry(0.0145, 10, (i * Math.PI) / 2, Math.PI / 2), 0, 0, 0.0031)]);
for (const [, g] of hub) g.applyMatrix4(facing);
car.wheel([['m_gloss', parts[388].g], ['interior', parts[389].g], ['m_satin', parts[390].g], ...hub], parts[389].g);
const corner = (tyre, rim, disc, caliper) => car.roadWheel(parts[tyre].g, { rim: rim.map((n, i) => [['rim', 'rim', 'm_black'][i], parts[n].g]), tyre: [['brake_disc', single(parts[disc].g)]], caliper: caliper.map((n) => ['caliper', parts[n].g]) });
car.swings([[1, 0.8], [2, 0.8]], { pivot: [0.97, 0.9], angle: -46 }, { pivot: [1.04, -1.72], angle: 62 }, 0.88);
car.extras.decor = 'carbon';
car.write({ ahead: corner(96, [69, 292, 293], 163, [386, 387]), behind: corner(189, [188, 424, 425], 160, [385, 175]), eye: [0.395, 1.1, -0.18] });
