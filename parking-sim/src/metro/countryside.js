// What closes the view outside the city: wooded hills all round, and fields in different colours.
import * as THREE from 'three';
import { GRASS_Y } from '../physics/PhysicsWorld.js';
import { share } from '../world/ambience.js';
import { mulberry32 } from '../world/random.js';
import { noiseTexture } from '../world/textures.js';
import { RIVER } from './map.js';

/** Where the flat land ends: half its width and depth. */
export const EDGE = { x: 2080, z: 1880 };
const DEEP = 520; // of the hills
const smooth = (t) => t * t * (3 - 2 * t);

/** Hills as one ring; rows go outwards. */
export function buildHills() {
  const rnd = mulberry32(77);
  const waves = Array.from({ length: 9 }, (_, i) => ({ n: 3 + i * 4 + Math.floor(rnd() * 3), p: rnd() * 6.28, a: 1 / (1 + i * 0.55) }));
  const lift = (a, k) => waves.reduce((s, w) => s + w.a * Math.sin(a * w.n + w.p + k * 1.7), 0) / 3.4;
  const [N, M] = [260, 9];
  const pos = [];
  const tone = [];
  const index = [];
  const c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const r = (Math.abs(ca) ** 5 + Math.abs(sa) ** 5) ** (-1 / 5); // between an ellipse and a rectangle
    for (let j = 0; j <= M; j++) {
      const k = j / M;
      const [x, z] = [ca * r * (EDGE.x + 30 + k * DEEP), sa * r * (EDGE.z + 30 + k * DEEP)];
      const gap = Math.min(1, Math.max(0, (Math.abs(RIVER.path.near(x, Math.max(-2050, Math.min(2050, z))).q) - 70) / 260)); // the river finds its way
      const h = (26 + 34 * (1 + lift(a, k))) * smooth(Math.min(1, k * 1.6)) * (0.8 + 0.35 * Math.sin(k * 7 + a * 11)) * smooth(gap);
      pos.push(x, GRASS_Y - 0.15 + Math.max(0, h), z);
      c.setHSL(0.235 + 0.03 * lift(a * 1.7, k), 0.42, 0.07 + 0.028 * (1 + lift(a * 2.3, k * 2)) * (1 - k * 0.3));
      if (!j) c.setRGB(0.11, 0.17, 0.05);
      tone.push(c.r, c.g, c.b);
      if (i < N && j < M) {
        const p = i * (M + 1) + j;
        index.push(p, p + 1, p + M + 1, p + 1, p + M + 2, p + M + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.length, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const grain = noiseTexture(128, 311);
  material.onBeforeCompile = (sh) => { // crowns of trees, seen from far away
    share(sh);
    sh.uniforms.grain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHill;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHill = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHill; uniform sampler2D grain;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tops = 0.6 * texture2D(grain, vHill.xz * 0.031).r + 0.4 * texture2D(grain, vHill.zx * 0.0117 + vHill.y * 0.02).r;
        float woods = smoothstep(0.36, 0.46, 0.75 * texture2D(grain, vHill.xz * 0.0011).r + 0.25 * texture2D(grain, vHill.xz * 0.013).r);
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.05, 0.98, 0.7), diffuseColor.rgb * vec3(0.8, 0.95, 0.9) * (0.1 + 1.5 * tops), woods);`);
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'hills';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export const CROPS = { wheat: [0.4, 0.29, 0.1], sunflowers: [0.36, 0.29, 0.03], plough: [0.13, 0.085, 0.05], clover: [0.1, 0.19, 0.035] };
/** @param fields [{x, z, yaw, w, d, crop}] */
export function buildFields(fields) {
  const pos = [];
  const tone = [];
  const uv = [];
  for (const f of fields) {
    const [s, c] = [Math.sin(f.yaw), Math.cos(f.yaw)];
    const corner = (a, b) => {
      pos.push(f.x + a * c + b * s, GRASS_Y + 0.012, f.z - a * s + b * c);
      uv.push(a, b);
      tone.push(...CROPS[f.crop]);
    };
    const [w, d] = [f.w / 2, f.d / 2];
    for (const [a, b] of [[-w, -d], [-w, d], [w, d], [-w, -d], [w, d], [w, -d]]) corner(a, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 12 });
  const grain = noiseTexture(128, 977);
  material.onBeforeCompile = (sh) => { // rows of plants that melt together in the distance
    share(sh);
    sh.uniforms.grain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRow = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRow; uniform sampler2D grain;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float far = clamp(fwidth(vRow.x) * 1.6, 0.0, 1.0);
        float row = mix(0.72 + 0.5 * abs(sin(vRow.x * 3.5)), 1.03, far);
        diffuseColor.rgb *= row * (0.62 + 0.55 * texture2D(grain, vRow * 0.21).r + 0.3 * texture2D(grain, vRow * 0.013).r);`);
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'fields';
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
