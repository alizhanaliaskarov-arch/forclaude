// How far away the dashboard is, seen from the driver's head: a table of z over x and height, with the surface that is hit.
// Run: node tools/cars/dash.mjs ID [z to look from] [x from] [x to] [y from] [y to]
import * as THREE from 'three';
import { loadModel } from '../../tests/models.mjs';

const [id, from = 0.05, x0 = -0.3, x1 = 0.6, y0 = 0.6, y1 = 1.1] = process.argv.slice(2).map((v, i) => (i ? +v : v));
const body = (await loadModel(id)).getObjectByName('body');
const meshes = [];
body.traverse((o) => o.isMesh && (o.material.side = THREE.DoubleSide, meshes.push(o)));
const ray = new THREE.Raycaster();
const xs = [];
for (let x = x1; x >= x0 - 1e-6; x -= 0.09) xs.push(x);
console.log('y \\ x', xs.map((x) => x.toFixed(2).padStart(9)).join(' '));
for (let y = y1; y >= y0 - 1e-6; y -= 0.04) console.log(y.toFixed(2).padEnd(5), xs.map((x) => {
  ray.set(new THREE.Vector3(x, y, from), new THREE.Vector3(0, 0, 1));
  const h = ray.intersectObjects(meshes, false)[0];
  return (h ? h.point.z.toFixed(2) + ' ' + h.object.material.name.slice(0, 4) : '-').padStart(9);
}).join(' '));
