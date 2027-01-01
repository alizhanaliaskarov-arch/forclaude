// Works out how much daylight gets to every place in the cabin and writes it into public/models/ID.glb.
// Run: node tools/cars/light.mjs [id ...] after the car has been converted; without names all cars are done.
// The cabin is cut into cells. From each of them rays go out in all directions: through a window they meet the sky or
// the road, elsewhere they end at the upholstery. What is kept for a cell is the mean of it and the side it comes from
// (the first two bands of spherical harmonics), four bytes in all. src/vehicle/cabinLight.js reads them.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadModel } from '../../tests/models.mjs';
import { glb } from './lib.mjs';

const VOXEL = 0.028; // metres, of what stands in the way
const CELL = 0.1; // of the light
const RAYS = 220;
const OPEN = /^(glass|lamp_glass|tail_glass|amber|mirror)/;
const BOUNCE = 0.1; // what comes back from the upholstery, where the open sky is 1

const dirs = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / RAYS;
  const a = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const sky = (y) => (y > 0 ? 0.8 + 0.3 * y : 0.34);

/** Cells of the box that a surface goes through. */
function solid(scene, lo, n) {
  const full = new Uint8Array(n[0] * n[1] * n[2]);
  const [a, b, c, p] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  scene.getObjectByName('body').traverse((m) => {
    if (!m.isMesh || OPEN.test(m.material.name)) return;
    const { position } = m.geometry.attributes;
    const index = m.geometry.index;
    for (let i = 0; i < index.count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(m.matrixWorld));
      const k = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (VOXEL * 0.7)));
      for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
        p.copy(a).multiplyScalar(1 - (u + v) / k).addScaledVector(b, u / k).addScaledVector(c, v / k);
        const q = [p.x, p.y, p.z].map((x, j) => Math.floor((x - lo[j]) / VOXEL));
        if (q.every((x, j) => x >= 0 && x < n[j])) full[(q[2] * n[1] + q[1]) * n[0] + q[0]] = 1;
      }
    }
  });
  return full;
}

async function light(id) {
  const scene = await loadModel(id);
  const ud = scene.getObjectByName('body').userData;
  const all = new THREE.Box3().setFromObject(scene.getObjectByName('body'));
  const lo = [all.min.x - 0.1, 0, all.min.z - 0.1];
  const hi = [all.max.x + 0.1, all.max.y + 0.1, all.max.z + 0.1];
  const n = lo.map((v, j) => Math.ceil((hi[j] - v) / VOXEL));
  const full = solid(scene, lo, n);
  const at = (x, y, z) => full[(z * n[1] + y) * n[0] + x];
  const box = { min: [-1.1, 0.15, Math.max(lo[2], ud.eye[2] - 2.75)], max: [1.1, all.max.y + 0.12, Math.min(hi[2], ud.eye[2] + 1.55)] };
  const size = box.min.map((v, j) => Math.ceil((box.max[j] - v) / CELL));
  const step = box.min.map((v, j) => (box.max[j] - v) / size[j]);
  const cells = [];
  for (let k = 0; k < size[2]; k++) for (let j = 0; j < size[1]; j++) for (let i = 0; i < size[0]; i++) {
    const from = [i, j, k].map((v, a) => (box.min[a] + (v + 0.5) * step[a] - lo[a]) / VOXEL);
    let [sum, near] = [0, 0];
    const to = [0, 0, 0];
    for (const d of dirs) {
      let value = d[1] < 0 ? sky(d[1]) : sky(d[1]);
      for (let t = 1.2; ; t += 0.8) {
        const q = [0, 1, 2].map((a) => Math.floor(from[a] + d[a] * t));
        if (q[1] < 0) { value = 0.06; break; } // the road under the car
        if (q.some((v, a) => v < 0 || v >= n[a])) break;
        if (at(...q)) { value = BOUNCE; if (t < 3) near++; break; }
      }
      sum += value;
      d.forEach((v, a) => void (to[a] += v * value));
    }
    cells.push(near > RAYS * 0.55 ? null : [sum / RAYS, ...to.map((v) => (3 * v) / RAYS)]);
  }
  // inside the dashboard there is no light to speak of: such cells take after their neighbours
  for (let left = 1, turn = 0; left && turn < 6; turn++) {
    left = 0;
    const old = cells.slice();
    for (let c = 0; c < cells.length; c++) if (!old[c]) {
      const [i, j, k] = [c % size[0], Math.floor(c / size[0]) % size[1], Math.floor(c / size[0] / size[1])];
      const near = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([a, b, e]) => [i + a, j + b, k + e]).filter((q) => q.every((v, a) => v >= 0 && v < size[a])).map(([a, b, e]) => old[(e * size[1] + b) * size[0] + a]).filter(Boolean);
      if (near.length) cells[c] = near.reduce((s, q) => s.map((v, a) => v + q[a] / near.length), [0, 0, 0, 0]);
      else left++;
    }
  }
  const data = Buffer.alloc(cells.length * 4);
  cells.forEach((c, i) => {
    const [mean, ...way] = c ?? [BOUNCE, 0, 0, 0];
    way.forEach((v, a) => void (data[i * 4 + a] = Math.round(255 * Math.min(1, Math.max(0, v / (3 * mean) * 0.5 + 0.5)))));
    data[i * 4 + 3] = Math.round(255 * Math.sqrt(Math.min(1, mean)));
  });
  const round = (l) => l.map((v) => Math.round(v * 1000) / 1000);
  return { min: round(box.min), max: round(box.max), size, data: data.toString('base64') };
}

const folder = new URL('../../public/models/', import.meta.url);
const ids = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(folder).map((f) => f.replace('.glb', '')).filter((f) => !['wheels', 'parked', 'traffic'].includes(f));
for (const id of ids) {
  const url = new URL(id + '.glb', folder);
  const file = readFileSync(url);
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + length).toString());
  const body = json.nodes.find((o) => o.name === 'body');
  if (!body?.extras?.eye) { console.log(id, 'is no car to drive'); continue; }
  const start = Date.now();
  const made = await light(id);
  body.extras.light = JSON.stringify(made);
  const at = 20 + length;
  writeFileSync(url, glb(json, file.subarray(at + 8, at + 8 + file.readUInt32LE(at))));
  const a = Buffer.from(made.data, 'base64');
  let mean = 0;
  for (let i = 3; i < a.length; i += 4) mean += (a[i] / 255) ** 2;
  console.log(id, made.size.join('x'), `${(made.data.length / 1024).toFixed(0)} KB`, `mean ${(mean / (a.length / 4)).toFixed(2)}`, `${Date.now() - start} ms`);
}
