// Lists what is inside a downloaded car: every mesh with its names, material, size and place.
// Run: node tools/cars/list.mjs FOLDER LENGTH [turn in quarter turns]
import * as THREE from 'three';
import { readScene } from './lib.mjs';

const [dir, length, turn = '0'] = process.argv.slice(2);
const scene = await readScene(dir.replace(/\/?$/, '/'));
const spin = new THREE.Matrix4().makeRotationY((+turn * Math.PI) / 2);
const rows = [];
const all = new THREE.Box3();
scene.traverse((m) => {
  if (!m.isMesh) return;
  const g = m.geometry.index ? m.geometry.clone().toNonIndexed() : m.geometry.clone();
  g.applyMatrix4(m.matrixWorld).applyMatrix4(spin);
  g.computeBoundingBox();
  const names = [];
  for (let o = m; o && o !== scene && names.length < 5; o = o.parent) if (o.name && !names.includes(o.name)) names.push(o.name);
  rows.push({ names, mat: m.material.name, tris: g.attributes.position.count / 3, b: g.boundingBox });
  all.union(g.boundingBox);
});
const k = +length / (all.max.z - all.min.z);
const f = (v) => (v * k).toFixed(2);
const [cx, cz] = [(all.max.x + all.min.x) / 2, (all.max.z + all.min.z) / 2];
console.log('scale', k, 'size', f(all.max.x - all.min.x), f(all.max.y - all.min.y), f(all.max.z - all.min.z), 'meshes', rows.length);
rows.forEach((r, i) => console.log(i, r.mat, r.tris, `x ${f(r.b.min.x - cx)}..${f(r.b.max.x - cx)} y ${f(r.b.min.y - all.min.y)}..${f(r.b.max.y - all.min.y)} z ${f(r.b.min.z - cz)}..${f(r.b.max.z - cz)}`, '|', r.names.slice(0, 4).join(' < ')));
