// The shore of the second city: balustrade, beach, sea, a pier with a lighthouse, boats; and the
// fountain in the park.
import * as THREE from 'three';
import { share, shine } from '../world/ambience.js';
import { noiseTexture } from '../world/textures.js';
import { mulberry32 } from '../world/random.js';
import { COAST, LAWN_Y, PLAZA, TOWN2 } from './plan.js';

const TOP = 0.13;
export const PIER = { z: 10, half: 3.2, end: 1866 };
const TOWER = { x: 1877, z: 10 };
const [Z0, Z1] = [TOWN2.z0 - 8, TOWN2.z1 + 8];
const FAR = 2500;

/** Solid and coloured things. @param props Props, already writing into the batches of the shore */
export function furnishCoast(props, panels) {
  const { matte, metal } = props.b;
  const { solids } = props;
  const rnd = mulberry32(3131);
  const stone = 0xe8e1d0;
  const x = COAST.walk;
  // balustrade along the promenade, with a gap for the pier
  for (const [a, b] of [[Z0, PIER.z - PIER.half], [PIER.z + PIER.half, Z1]]) {
    const [mid, long] = [(a + b) / 2, b - a];
    matte.box(stone, x, 0, mid, 0.42, 0.3, long);
    matte.box(stone, x, 0.92, mid, 0.4, 0.13, long);
    const n = Math.round(long / 0.62);
    for (let i = 0; i < n; i++) {
      const z = a + ((i + 0.5) * long) / n;
      if (i % 9 === 0) matte.box(stone, x, 0.3, z, 0.36, 0.72, 0.42);
      else matte.pole(stone, x, 0.3, z, 0.075, 0.62, 6, 0.05);
    }
    solids.push({ type: 'box', x, z: mid, w: 0.42, d: long, h: 1.05 });
  }
  for (let z = Z0 + 24; z < Z1 - 10; z += 28) if (Math.abs(z - PIER.z) > 9) props.bench(1803.4, z, Math.PI / 2, TOP);

  // the pier: boards on piles; one can drive out onto it
  const long = PIER.end - x;
  const mx = x + long / 2;
  matte.box(0x8d7355, mx, -0.05, PIER.z, long, 0.2, 2 * PIER.half);
  for (let i = 0; i < long / 0.5; i++) matte.box([0x9b8061, 0x846a4d, 0x937859][i % 3], x + 0.25 + i * 0.5, 0.15, PIER.z, 0.46, 0.012, 2 * PIER.half);
  for (let p = x + 6; p < PIER.end; p += 7) for (const s of [-1, 1]) matte.pole(0x5f4b36, p, -5, PIER.z + s * (PIER.half - 0.5), 0.2, 5, 8);
  for (const s of [-1, 1]) {
    const z = PIER.z + s * (PIER.half - 0.1);
    for (const y of [0.6, 1.05]) metal.bar(0xe9ecee, [x, y, z], [PIER.end, y, z], 0.03, 6);
    for (let p = x; p <= PIER.end; p += 2) metal.pole(0xe9ecee, p, 0.1, z, 0.035, 1, 6);
    solids.push({ type: 'box', x: mx, z, w: long, d: 0.12, h: 1.1 });
  }
  solids.push({ type: 'bump', x: mx, z: PIER.z, w: long + 0.6, d: 2 * PIER.half, h: 0.15, slope: 0.02 });
  solids.push({ type: 'box', x: PIER.end + 0.2, z: PIER.z, w: 0.3, d: 2 * PIER.half, h: 1.1 });
  metal.box(0xe9ecee, PIER.end, 1.02, PIER.z, 0.06, 0.06, 2 * PIER.half);
  for (const p of [x + 14, x + 34, PIER.end - 3]) props.lamp(p, PIER.z - PIER.half + 0.35, 0.15, [[0, 1]], 4.6);

  // the lighthouse on its rock
  const t = TOWER;
  matte.pole(0x7d7a72, t.x, -4, t.z, 10, 4.1, 14, 8.6);
  matte.pole(stone, t.x, 0.1, t.z, 4.2, 0.7, 24);
  for (let i = 0; i < 7; i++) matte.pole(i % 2 ? 0xc23a2c : 0xf3f1ea, t.x, 0.8 + i * 2.9, t.z, 2.7 - i * 0.18, 2.9, 24, 2.7 - (i + 1) * 0.18);
  matte.pole(0x2b2e31, t.x, 21.1, t.z, 2.1, 0.3, 24);
  for (let i = 0; i < 12; i++) metal.pole(0x2b2e31, t.x + Math.cos((i * Math.PI) / 6) * 2, 21.4, t.z + Math.sin((i * Math.PI) / 6) * 2, 0.03, 0.9, 5);
  metal.add(new THREE.TorusGeometry(2, 0.035, 6, 24).rotateX(Math.PI / 2), 0x2b2e31, t.x, 22.3, t.z);
  matte.pole(0xfff0c8, t.x, 21.4, t.z, 0.85, 1.9, 14);
  for (let i = 0; i < 8; i++) metal.pole(0x2b2e31, t.x + Math.cos((i * Math.PI) / 4) * 1.15, 21.4, t.z + Math.sin((i * Math.PI) / 4) * 1.15, 0.04, 2, 5);
  matte.pole(0xc23a2c, t.x, 23.4, t.z, 1.5, 1.3, 20, 0.1);
  props.glows.push([t.x, 22.4, t.z], [t.x - 0.9, 22.4, t.z]);
  shine(t.x - 14, t.z, { power: 0.5, h: 16 });

  // parasols and loungers
  const cloth = [0xc3402f, 0x2a6fb0, 0xe0a52e, 0xf0ece2, 0x2f8f78];
  for (let z = Z0 + 10; z < Z1 - 8; z += 8.5) {
    if (Math.abs(z - PIER.z) < 9 || rnd() < 0.25) continue;
    const [px, pz] = [1815.5 + rnd() * 6, z + rnd() * 3];
    const y = ground(px);
    const color = cloth[Math.floor(rnd() * 5)];
    matte.pole(0xf0ece2, px, y, pz, 0.03, 2.2, 6);
    matte.pole(color, px, y + 1.85, pz, 1.35, 0.42, 10, 0.05);
    for (const s of [-1, 1]) {
      const c = cloth[Math.floor(rnd() * 5)];
      matte.box(0xf0ece2, px + 0.3, y + 0.24, pz + s * 0.95, 1.5, 0.07, 0.6);
      matte.box(c, px + 0.3, y + 0.31, pz + s * 0.95, 1.45, 0.03, 0.52);
      matte.box(c, px - 0.62, y + 0.29, pz + s * 0.95, 0.62, 0.05, 0.56, 0, 0, -0.75);
      for (const e of [-0.4, 0.4]) matte.box(0xf0ece2, px + 0.3 + e * 1.6, y, pz + s * 0.95, 0.06, 0.26, 0.5);
    }
  }
  // boats at anchor
  for (const [bx, bz, yaw, big] of [[1925, -70, 0.5, 1], [1960, 60, -0.4, 1.25], [1908, 130, 1.1, 0.8], [2040, 210, 0.2, 1.4], [2100, -140, 2.2, 1.5]]) {
    const hull = new THREE.CylinderGeometry(1.5 * big, 0.8 * big, 1.5 * big, 14).scale(1, 1, 2.6);
    matte.add(hull, 0xf3f1ea, bx, -0.4, bz, yaw);
    matte.box(0x2a6fb0, bx, 0.12 * big, bz, 2.7 * big, 0.14, 5.4 * big, yaw);
    matte.box(0xf3f1ea, bx, 0.3 * big, bz, 1.5 * big, 0.6 * big, 2.2 * big, yaw);
    metal.pole(0xc9ced2, bx, 0.3, bz, 0.06 * big, 9.5 * big, 6);
    for (const [k, w, h] of [[1, 3, 8], [-1, 2.3, 6.4]]) {
      const sail = new THREE.BufferGeometry();
      const pts = [[0, 1.4, k * 0.15], [0, h, k * 0.1], [0.25 * k, 1.4, -k * w]];
      const [p, q, r] = pts.map((v) => v.map((c) => c * big));
      sail.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q, ...r, ...p, ...r, ...q], 3));
      sail.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
      sail.computeVertexNormals();
      matte.add(sail, 0xfaf8f2, bx, 0, bz, yaw);
    }
  }
  panels.add('hotelA', 1769.7, 41.6, -24, 11, 5.5, Math.PI / 2);
  panels.add('hotelB', 1769.7, 35.6, 188, 11, 5.5, Math.PI / 2);
  for (const [z, y] of [[-24, 38.85], [188, 32.85]]) {
    matte.box(0x3a4046, 1769.55, y, z, 0.2, 5.5, 11);
    for (const s of [-4, 0, 4]) metal.bar(0x3a4046, [1769.4, y + 3.6, z + s], [1766.4, y - 0.1, z + s], 0.07, 6);
  }

  // beyond the promenade one gets no further than the wet sand
  for (const [a, b] of [[-1200, PIER.z - PIER.half - 0.2], [PIER.z + PIER.half + 0.2, 1200]]) solids.push({ type: 'box', x: COAST.end, z: (a + b) / 2, w: 1, d: b - a, h: 30 });

  fountain(props);
}

function fountain({ b: { matte }, solids }) {
  const { x, z } = PLAZA;
  const stone = 0xd9d2c2;
  matte.add(new THREE.TorusGeometry(3, 0.24, 8, 32).rotateX(Math.PI / 2), stone, x, LAWN_Y + 0.52, z);
  const wall = new THREE.CylinderGeometry(3.15, 3.25, 0.5, 32, 1, true);
  matte.add(wall, stone, x, LAWN_Y + 0.25, z);
  matte.pole(0x5fa3b5, x, LAWN_Y, z, 2.95, 0.4, 28);
  matte.pole(stone, x, LAWN_Y, z, 0.42, 1.7, 14, 0.24);
  matte.pole(stone, x, LAWN_Y + 1.6, z, 0.35, 0.3, 20, 1.3);
  matte.pole(0x7fbccb, x, LAWN_Y + 1.88, z, 1.2, 0.03, 20);
  matte.pole(stone, x, LAWN_Y + 1.9, z, 0.16, 0.9, 10, 0.08);
  solids.push({ type: 'pole', x, z, r: 3.2, h: 1.2 });
}

/** How high the sand lies. */
const ground = (x) => (x < COAST.sand ? -0.04 : -0.04 - ((x - COAST.sand) / 30) * 1.05);

/** Sand and water. @returns {group, sea} */
export function buildSea() {
  const group = new THREE.Group();
  group.name = 'sea';
  const g = new THREE.PlaneGeometry(48, 2 * FAR, 6, 40).rotateX(-Math.PI / 2).translate(COAST.sand + 24 - 2.2, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, ground(p.getX(i)));
    g.attributes.uv.setXY(i, p.getX(i) / 9, p.getZ(i) / 9);
  }
  g.computeVertexNormals();
  const grain = noiseTexture(128, 733);
  const sand = new THREE.MeshStandardMaterial({ color: 0xd8bf92, roughness: 1 });
  sand.onBeforeCompile = (sh) => {
    share(sh);
    sh.uniforms.grain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSand;\nuniform sampler2D grain;')
      .replace('#include <map_fragment>', `diffuseColor.rgb *= 0.78 + 0.22 * texture2D(grain, vSand * 0.11).r + 0.18 * texture2D(grain, vSand * 0.93).r;
        diffuseColor.rgb *= mix(1.0, 0.55, smoothstep(${(COAST.water - 7).toFixed(1)}, ${(COAST.water - 1).toFixed(1)}, vSand.x)); // wet`);
  };
  const beach = new THREE.Mesh(g, sand);
  beach.name = 'beach';
  beach.receiveShadow = true;

  const water = new THREE.MeshStandardMaterial({ color: 0x0f4a55, roughness: 0.12, metalness: 0, envMapIntensity: 1.15 });
  water.onBeforeCompile = (sh) => {
    share(sh);
    sh.uniforms.grain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSea;
        uniform sampler2D grain;
        uniform float uTime;
        float swell(vec2 p) {
          return texture2D(grain, p * 0.021 + vec2(-uTime * 0.006, uTime * 0.002)).r * 1.5
            + texture2D(grain, p * vec2(0.075, 0.05) + vec2(-uTime * 0.017, -uTime * 0.008)).r * 0.55
            + texture2D(grain, p * 0.23 + vec2(uTime * 0.02, uTime * 0.03)).r * 0.16;
        }`)
      .replace('#include <map_fragment>', `
        float shallow = exp(-(vSea.x - ${COAST.water.toFixed(1)}) / 16.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.45, 0.42), clamp(shallow, 0.0, 1.0));
        // the waves run up the beach and leave foam
        float edge = vSea.x - ${(COAST.water - 1).toFixed(1)} - 1.5 * sin(uTime * 0.55 + vSea.y * 0.045);
        float lace = texture2D(grain, vSea * 0.16 + uTime * 0.01).r;
        float foam = smoothstep(2.6, 0.3, edge) * smoothstep(0.35, 0.6, lace) + 0.8 * smoothstep(0.55, 0.8, lace) * smoothstep(1.2, 0.0, abs(edge - 7.0 - 2.0 * sin(uTime * 0.4)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), clamp(foam, 0.0, 1.0));`)
      .replace('#include <normal_fragment_maps>', `
        float away = length(vViewPosition);
        float calm = 1.0 / (1.0 + away * 0.012);
        vec2 e = vec2(0.35 + away * 0.004, 0.0);
        float h0 = swell(vSea);
        vec2 tilt = vec2(swell(vSea + e.xy) - h0, swell(vSea + e.yx) - h0) / e.x * 0.42 * calm;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-tilt.x, 1.0, -tilt.y)), 0.0)).xyz);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.32, 1.0 - 1.0 / (1.0 + length(vViewPosition) * 0.006));');
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4200, 2 * FAR + 3000, 12, 16).rotateX(-Math.PI / 2).translate(COAST.water - 5 + 2100, -0.72, 0), water);
  sea.name = 'water';
  for (const m of [beach, sea]) {
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  return group;
}
