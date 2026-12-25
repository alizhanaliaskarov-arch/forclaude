// Measures a finished model and prints what src/vehicle/specs.js and src/vehicle/styling.js want to know about it.
// Run: node tools/cars/measure.mjs porsche [z of the spoiler's seat]
import * as THREE from 'three';
import { loadModel, outlineOf } from '../../tests/models.mjs';

const [id, seatZ] = process.argv.slice(2);
const r3 = (n) => Math.round(n * 1000) / 1000;
const body = (await loadModel(id)).getObjectByName('body');
const meshes = [];
body.traverse((o) => o.isMesh && (o.material.side = THREE.DoubleSide, meshes.push(o)));
const u = body.userData;
const ray = new THREE.Raycaster();
const down = (x, z) => {
  ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects(meshes, false)[0];
};
const pane = (sign, x) => {
  const p = [];
  let gap = 0;
  for (let z = u.length / 2; z > -0.6 && gap < 5; z -= 0.01) {
    const h = down(x, z * sign);
    if (h?.object.material.name === 'glass') (p.push([h.point.y, z * sign]), (gap = 0));
    else if (p.length && h?.object.material.name !== 'defroster') gap++;
  }
  return { top: p.at(-1), foot: p[0] };
};
const [f, fs, r, rs] = [pane(1, 0), pane(1, 0.5), pane(-1, 0), pane(-1, 0.5)];
const paint = new THREE.Box3();
for (const m of meshes) if (m.material.name === 'paint' || m.material.name === 'glass') paint.expandByObject(m);
const p = JSON.parse(u.panels);
console.log(id, 'wheelbase', r3(u.wheelbase), 'axles', r3(u.length / 2 - u.front_axle - u.wheelbase / 2), 'trackHalf', r3(u.track_half), 'wheelRadius', r3(u.wheel_radius), 'length', u.length, 'roof top', r3(down(0, (f.top[1] + r.top[1]) / 2)?.point.y), 'mirrors at', u.mirror_side);
console.log('  outline:', JSON.stringify(await outlineOf(id)).replaceAll('],[', '], [').replaceAll(/(\d),(-?\d)/g, '$1, $2'));
console.log('  glass:', JSON.stringify([f.foot[1], f.top[1], r.top[1], r.foot[1]].map(r3)));
console.log('  front:', JSON.stringify([f.top[0], fs.top[0], f.foot[0], f.foot[1] - f.top[1]].map(r3)), 'rear:', JSON.stringify([r.top[0], r.foot[0], rs.foot[0], r.top[1] - r.foot[1]].map(r3)));
const across = (z) => [0, 0.2, 0.4, 0.5, 0.59].map((x) => r3(down(x, z)?.point.y ?? 0));
if (seatZ) console.log('  seat:', JSON.stringify({ z: +seatZ, y: across(+seatZ) }));
else for (let z = -u.length / 2 + 0.05; z < -u.length / 2 + 0.6; z += 0.05) console.log('  z', r3(z), across(z).join(' '), down(0, z)?.object.material.name);
console.log('  doors', p.filter((x) => x.name.startsWith('door')).map((x) => x.name + ' ' + x.pivot).join('; '));
