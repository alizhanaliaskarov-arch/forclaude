// Reads the player's car models without a browser and measures them.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

globalThis.self ??= globalThis;

export async function loadModel(name) {
  const file = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  return gltf.scene;
}

/** Every painted or black outer point below the door mirrors, [z, |x|]. Handles are left out. */
export async function bodyPoints(name) {
  const scene = await loadModel(name);
  const body = scene.getObjectByName('body');
  const top = body.userData.mirror_side[1] - 0.1;
  const pts = [];
  const v = new THREE.Vector3();
  body.traverse((m) => {
    if (!m.isMesh || !/^(paint|trim|plate|lamp_glass|tail_glass|underbody)/.test(m.material.name)) return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (v.y > 0.3 && v.y < top) pts.push([v.z, Math.abs(v.x)]);
    }
  });
  return pts;
}

/** The outer hull of those points from nose to tail, thinned until nothing sticks out more than a few millimetres. */
export async function outlineOf(name, tolerance = 0.006) {
  const pts = (await bodyPoints(name)).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const hull = [];
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (const p of pts) {
    while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
    hull.push(p);
  }
  const front = hull.findIndex((p) => p[1] > 0.25);
  const line = hull.slice(front).filter((p) => p[1] > 0.25);
  for (;;) { // drop the point that matters least
    let best = [tolerance, 0];
    for (let i = 1; i < line.length - 1; i++) {
      const [a, b, c] = [line[i - 1], line[i], line[i + 1]];
      const h = Math.abs(cross(a, b, c)) / Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (h < best[0]) best = [h, i];
    }
    if (!best[1]) break;
    line.splice(best[1], 1);
  }
  return line.map((p) => p.map((n) => Math.round(n * 1000) / 1000));
}
