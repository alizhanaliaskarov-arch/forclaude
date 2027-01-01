// Any .glb as FOLDER/scene.gltf + scene.bin with what the convert scripts read: positions, normals, colours, names.
// Run: node tools/cars/plain.mjs FILE.glb FOLDER
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

globalThis.self ??= globalThis;
const [, , from, to] = process.argv;
const raw = readFileSync(from);
const long = raw.readUInt32LE(12);
const json = JSON.parse(raw.subarray(20, 20 + long));
for (const m of json.materials) for (const k of ['pbrMetallicRoughness', 'extensions', 'emissiveTexture', 'normalTexture', 'occlusionTexture']) delete m[k];
delete json.textures;
delete json.images;
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
const head = Buffer.from(raw.subarray(0, 20));
head.writeUInt32LE(text.length, 12);
head.writeUInt32LE(raw.length - long + text.length, 8);
const file = Buffer.concat([head, text, raw.subarray(20 + long)]);
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
scene.updateMatrixWorld(true);

const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
const chunks = [];
let at = 0;
const put = (a, size) => {
  const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  out.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, target: size > 1 ? 34962 : 34963 });
  chunks.push(bytes);
  at += bytes.length;
  const acc = { bufferView: out.bufferViews.length - 1, componentType: size > 1 ? 5126 : 5125, count: a.length / size, type: size > 1 ? 'VEC3' : 'SCALAR' };
  if (size > 1) for (const [k, f] of [['min', Math.min], ['max', Math.max]]) acc[k] = [0, 1, 2].map((c) => { let v = a[c]; for (let i = c; i < a.length; i += 3) v = f(v, a[i]); return v; });
  return out.accessors.push(acc) - 1;
};
const plain = (a) => Float32Array.from({ length: a.count * 3 }, (_, i) => a.getComponent(Math.floor(i / 3), i % 3));
scene.traverse((m) => {
  if (!m.isMesh) return;
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) if (m.geometry.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(plain(m.geometry.attributes[k]), 3));
  const index = m.geometry.index ? Uint32Array.from(m.geometry.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(m.matrixWorld);
  if (m.matrixWorld.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  let mat = out.materials.findIndex((x) => x.name === m.material.name);
  if (mat < 0) mat = out.materials.push({ name: m.material.name }) - 1;
  const attributes = { POSITION: put(g.attributes.position.array, 3), NORMAL: put(g.attributes.normal.array, 3) };
  if (g.attributes.color) attributes.COLOR_0 = put(g.attributes.color.array, 3);
  out.meshes.push({ primitives: [{ attributes, indices: put(index, 1), material: mat }] });
  out.scenes[0].nodes.push(out.nodes.push({ name: m.name, mesh: out.meshes.length - 1 }) - 1);
});
const bin = Buffer.concat(chunks);
out.buffers = [{ uri: 'scene.bin', byteLength: bin.length }];
mkdirSync(to, { recursive: true });
writeFileSync(`${to}/scene.gltf`, JSON.stringify(out));
writeFileSync(`${to}/scene.bin`, bin);
