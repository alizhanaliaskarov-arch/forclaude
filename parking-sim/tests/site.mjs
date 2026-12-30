// The complete site without a browser: scenery and car shapes, for tests.
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// the scenery paints its textures on canvases; here they only have to exist
const pen = new Proxy({}, {
  get: (o, k) => {
    if (k in o) return o[k];
    if (k === 'createImageData' || k === 'getImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
    if (k === 'measureText') return () => ({ width: 10 });
    return () => ({ addColorStop() {} });
  },
  set: (o, k, v) => ((o[k] = v), true),
});
globalThis.self ??= globalThis;
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) };

export async function loadSite() {
  await RAPIER.init();
  const { World } = await import('../src/world/World.js');
  const { carShapes } = await import('../src/world/ParkedCars.js');
  const world = new World(new THREE.Scene(), { name: 'low', textureSize: 16, trees: 330, tufts: 1, grass: { count: 1, span: 10, map: 16 }, parkedCars: 96 }, 1);
  const file = readFileSync(new URL('../public/models/parked.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  return { RAPIER, solids: world.solids, shapes: carShapes(gltf.scene) };
}

/** The new city, the same way. @returns {RAPIER, solids, shapes, site: MetroSite, metro} */
export async function loadMetro() {
  await RAPIER.init();
  const { Metro } = await import('../src/metro/Metro.js');
  const { MetroSite } = await import('../src/metro/site.js');
  const { carShapes } = await import('../src/world/ParkedCars.js');
  const metro = new Metro(new THREE.Scene(), { name: 'low', textureSize: 16 }, 1);
  const file = readFileSync(new URL('../public/models/parked.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  return { RAPIER, solids: metro.solids, shapes: carShapes(gltf.scene), metro, site: new MetroSite(metro) };
}
