// Makes public/models/phantom.glb from "2022 Rolls-Royce Phantom Extended Series II" by ig.ghazigfx (CC BY 4.0, see CREDITS.md).
// Run: node tools/phantom/convert.mjs FOLDER (with scene.gltf and scene.bin)
import * as THREE from 'three';
import { block, islands, move, outside, pick } from '../cars/lib.mjs';
import { Builder, byFace, join, load, within } from '../cars/build.mjs';

const LENGTH = 5.99;
const { parts: source } = await load(process.argv[2], LENGTH, 1);
// the original was cut into lumps of equal size: together again
const LUMPS = [[2, 3, 4, 5, 6, 7], [8, 9, 10, 11], [19, 20, 21], [22, 23, 24, 25], [26, 27, 28], [29, 30, 31, 32, 33, 34], [35, 36, 37, 38, 39, 40], [46, 47], [17, 18], [0], [1], [12], [13], [14], [15], [16], [41], [42], [43], [44], [45], [48]];
const NAMES = ['shell', 'panels', 'cabin', 'tyres', 'lining', 'sides', 'bright', 'glass', 'mesh', 'figure', 'frames', 'tail', 'strip', 'plates', 'badges', 'rubber', 'marks', 'lenses', 'lamps', 'caps', 'tail_lens', 'bonnet'];
const parts = LUMPS.map((l, i) => ({ g: join(l.map((n) => source[n].g)), name: NAMES[i] }));
const FINE = { chrome: 0.0004, rim: 0.0003, trim: 0.0006, m_satin: 0.0003, m_black: 0.0008, grille: 0.0006, seat: 0.0004, interior: 0.0005, tail_glass: 0.0005, lamp_glass: 0.0005 };
const car = new Builder({ id: 'phantom', rim: 'disc', length: LENGTH, dense: true, error: FINE, credit: '"2022 Rolls-Royce Phantom Extended Series II" by ig.ghazigfx, https://sketchfab.com/3d-models/2022-rolls-royce-phantom-extended-series-ii-1923bdcbc32f442e97dd49201aa2c928, CC BY 4.0, changed' });
const wheel = [];
const road = { tyre: { a: [], b: [] }, rim: { a: [], b: [] } };
const SPLIT = 0.08; // the doors meet here
const door = (q) => (q.z > SPLIT ? 1 : 3) + (q.x > 0 ? 0 : 1);
const split = (surface, g) => byFace(g, door).forEach(([p, h]) => car.add(surface, h, p));

car.sort(parts, ({ name }) => (b, i, g) => {
  const c = b.getCenter(new THREE.Vector3());
  const side = c.x > 0 ? 1 : 2;
  const low = b.max.y < 0.8 && Math.min(Math.abs(b.min.x), Math.abs(b.max.x)) > 0.66 && (Math.abs(c.z - 2.155) < 0.42 || Math.abs(c.z + 1.605) < 0.42) && b.max.z - b.min.z < 0.82;
  if (low && !['shell', 'panels'].includes(name)) {
    if (c.x > 0) road[['bright', 'caps'].includes(name) ? 'rim' : 'tyre'][c.z > 0 ? 'a' : 'b'].push(g);
    return null;
  }
  switch (name) {
    case 'shell': return ['paint', i >= 3 && i <= 6 ? side : 0];
    case 'panels': return ['paint', [0, 2, 1, 3, 4, 6, 0, 0, 0, 5, 5][i] ?? 0];
    case 'bonnet': return ['m_satin', 5];
    case 'cabin':
      if (i === 0) return wheel.push(['interior', g]), null;
      if (b.min.x > 0.2 && b.max.x < 0.6 && b.min.y > 0.96 && b.min.z > 0.74 && b.max.z < 0.86) return wheel.push([b.max.y - b.min.y > 0.1 ? 'interior' : 'm_satin', g]), null;
      if (i === 1) return ['m_black', 0];
      if (b.max.z < 0.77 && b.min.y > 0.37 && b.max.y < 1.32) return [Math.abs(c.x) < 0.13 && b.max.z > 0.1 ? 'm_gloss' : 'seat', 0];
      if (b.max.x - b.min.x > 1.3 && b.min.z > 0.4) return byFace(g, (q) => (q.y > 1.075 ? 'interior' : q.y > 0.985 ? 'm_walnut' : 'interior')).forEach(([k, h]) => car.add(k, h, 0));
      return [b.min.z > 0.7 && b.max.y > 0.95 ? 'm_black' : 'lower', 0];
    case 'lining':
      if (i === 4) return ['frit', 0];
      if (i === 5) return byFace(g, (q) => (q.y > 1.08 ? 'headliner' : q.y > 0.6 ? 'lower' : 'carpet')).forEach(([k, h]) => car.add(k, h, 0));
      if (b.min.y > 1.08 && b.max.z < -1.5) return ['frit', 0];
      if (Math.abs(c.x) > 0.7 && b.min.y > 0.3 && b.max.y < 1.2 && b.max.z < 1.3 && b.min.z > -1.2) return ['lower', door(c)];
      if (Math.abs(c.x) > 0.7 && b.max.y > 1.4 && b.max.z < 1.3) return ['interior', 0];
      if (c.z > 2.8 && Math.abs(c.x) < 0.1) return ['chrome', 0];
      return [c.z > 2.6 ? 'grille' : b.min.y > 1 ? 'm_black' : 'trim', 0];
    case 'sides':
      if (c.z > 2) return ['m_satin', 0];
      if (b.max.z - b.min.z > 0.6) return split('chrome', g), null;
      return ['chrome', b.min.z < -1.12 && b.max.z < -0.98 ? 0 : door(c)];
    case 'bright':
      if (b.max.y < 0.8 && Math.abs(c.x) > 0.85 && Math.abs(c.z) < 2.6) return null;
      return ['chrome', c.z < -2.7 && c.y > 0.9 ? 6 : 0];
    case 'glass':
      if (c.z < -2.3) return ['amber', 0];
      if (c.z < 1.2 && Math.abs(c.x) > 0.5) return split('glass', outside(g)), null;
      if (Math.abs(c.x) < 0.1) return car.add('glass', outside(g), 0), null;
      if (Math.abs(c.x) > 0.85) return ['amber', 0];
      return ['lamp_glass', 0];
    case 'mesh': return ['grille', 0];
    case 'figure': case 'badges': return ['chrome', c.z < -2 ? 6 : 0];
    case 'frames': return ['chrome', 0];
    case 'tail': return byFace(g, (q) => (i > 1 ? 'brake_light' : q.y < 0.738 ? 'reverse_light' : 'taillight')).forEach(([k, h]) => {
      car.add(k, h, 0);
      if (k === 'reverse_light') car.add('amber', h.clone(), 0); // the clear part turns orange when it indicates
    });
    case 'tail_lens': return ['tail_glass', 0];
    case 'strip': return car.add('amber', g.clone(), 0), ['drl', 0];
    case 'plates': case 'rubber': case 'tyres': case 'caps': return null;
    case 'marks': return [Math.abs(c.x) > 0.95 ? 'chrome' : Math.abs(c.x) > 0.85 ? 'amber' : 'trim', 0];
    case 'lenses': return b.max.z < 1 ? [side === 1 ? 'mirror_l' : 'mirror_r', side] : ['headlight', 0];
    case 'lamps': return [c.z < 0 ? 'chrome' : 'm_satin', 0];
    default: return ['trim', 0];
  }
});
car.thin();
// the dashboard of the original is a bare shape: instruments, a wide pane of glass, wood and vents
car.pane('gauges', 0.405, 1.075, 0.95, 0.3, 0.1, 0.12);
car.put('m_black', move(block(-0.17, 0.17, -0.064, 0.068, 0.004, 0.06, 0.014), 0.405, 1.075, 0.95, 0.12, 0, 0));
car.pane('screen', -0.02, 1.03, 0.915, 0.27, 0.1, 0.08);
car.put('m_gloss', move(block(-0.148, 0.148, -0.06, 0.06, 0.003, 0.03, 0.01), -0.02, 1.03, 0.915, 0.08, 0, 0));
// the glove box and what is above the knees: below the wood there was nothing
car.put('interior', block(-0.74, -0.13, 0.77, 0.975, 1.03, 1.12, 0.03));
car.put('interior', block(0.16, 0.74, 0.82, 0.975, 1.05, 1.14, 0.03));
car.put('lower', block(-0.68, -0.19, 0.79, 0.935, 1.022, 1.06, 0.014));
car.put('chrome', block(-0.455, -0.415, 0.915, 0.923, 1.016, 1.03, 0.003));
car.facia({
  from: 0.45,
  strips: [0.981, 1.074].flatMap((y) => [[-0.72, -0.18, y, y + 0.004, 'chrome'], [0.14, 0.22, y, y + 0.004, 'chrome']]),
  vents: [[-0.27, 1.03, 0.034], [-0.64, 1.03, 0.034], [0.185, 1.03, 0.03], [0.67, 1.03, 0.034]],
  keys: [[0.02, 0.935, 0.16, 6], [0.02, 0.83, 0.16, 6]],
  knobs: [[0.07, 0.882, 0.019], [-0.03, 0.882, 0.019]],
});
car.pane('mirror_c', 0.012, 1.474, 0.738, 0.216, 0.052, 0.03);
car.arches([[2.155, 0.4], [-1.605, 0.4]], 0.6, 0.94, [0.14, 0.74, -2.5, 2.7]);
car.engine({ z0: 1.6, z1: 2.65, half: 0.6, floor: 0.42, top: 0.92, v: 6 });
car.plate(1, 0.48, 2.998, 0);
car.plate(-1, 0.875, -2.905, 0.1, 6);
car.wipers([[0.62, -0.02], [0, -0.6]]);
{ // a badge in the middle of the steering wheel, and bright edges along its spokes
  const c = new THREE.Box3().setFromBufferAttribute(wheel[0][1].attributes.position).getCenter(new THREE.Vector3());
  const back = new THREE.Vector3(0, 0.3, -0.954).normalize(); // towards the driver
  const meshes = wheel.map(([, g]) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  const hit = [0, -0.02, 0.02, -0.04, -0.06].map((d) => new THREE.Raycaster(c.clone().addScaledVector(back, 0.3).add(new THREE.Vector3(0, d, 0)), back.clone().negate()).intersectObjects(meshes)[0]).find(Boolean);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), back);
  for (const [name, shape] of [['chrome', new THREE.TorusGeometry(0.021, 0.0022, 10, 40)], ['m_gloss', new THREE.CylinderGeometry(0.021, 0.021, 0.005, 40).rotateX(Math.PI / 2)], ['chrome', new THREE.BoxGeometry(0.003, 0.018, 0.0066).translate(-0.006, 0, 0)], ['chrome', new THREE.BoxGeometry(0.003, 0.018, 0.0066).translate(0.006, 0, 0)]]) {
    wheel.push([name, shape.applyQuaternion(turn).translate(...hit.point.clone().addScaledVector(back, 0.001).toArray())]);
  }
}
car.wheel(wheel, wheel[0][1]);
const corner = (k) => {
  const tyre = join(road.tyre[k]);
  const c = new THREE.Box3().setFromBufferAttribute(tyre.attributes.position).getCenter(new THREE.Vector3());
  const disc = new THREE.CylinderGeometry(0.21, 0.21, 0.02, 48).rotateZ(Math.PI / 2).translate(c.x + 0.02, c.y, c.z);
  const caliper = block(c.x - 0.02, c.x + 0.07, c.y - 0.1, c.y + 0.1, c.z - 0.25, c.z - 0.15, 0.02);
  if (!caliper.index) caliper.setIndex([...Array(caliper.attributes.position.count).keys()]);
  return car.roadWheel(tyre, { rim: [['rim', join(road.rim[k])]], tyre: [['brake_disc', disc]], caliper: [['caliper', caliper]] });
};
car.swings([[1, 1.28], [2, 1.28], [3, -1.14, -1], [4, -1.14, -1]], { pivot: [1.12, 1.3], angle: -42 }, { pivot: [1.18, -2.08], angle: 58 }, 0.92);
car.extras.decor = 'wood';
car.write({ ahead: corner('a'), behind: corner('b'), eye: [0.405, 1.3, 0.2] });
