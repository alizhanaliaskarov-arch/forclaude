// What lies between the first city and the business district, and between that and the sea: a lake with a
// bridge over it, and a wooded hill with a tunnel through it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roofOver, share } from '../world/ambience.js';
import { sweep } from '../world/geometry.js';
import { GRASS_Y } from '../physics/PhysicsWorld.js';
import { mulberry32 } from '../world/random.js';
import { noiseTexture } from '../world/textures.js';
import { HILL, HILL_ROAD, LAKE, LAKE_ROAD, hillAt } from './highway.js';
import { beside, raise, strip } from './HighwayScene.js';

const [A0, A1] = LAKE_ROAD.bridge;
const [T0, T1] = HILL_ROAD.tunnel;
const shoulder = LAKE_ROAD.edge + 0.6;
const lakeBanks = () => banks(LAKE_ROAD, 40);
export { lakeBanks };
/** Triangles of four corners each, as grass that belongs to the lawn. */
function soil(quads) {
  const pos = quads.flatMap(([p, q, r, s]) => [...p, ...q, ...r, ...p, ...r, ...s]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : [pos[i] / 10, pos[i + 2] / 10])), 2));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- the lake
/** The banks that carry a road up to its bridge. @param start metres from its ends where it begins to climb */
export function banks(road, start) {
  const quads = [];
  const shoulder = road.edge + 0.6;
  const [A0, A1] = road.bridge;
  const at = (s, k, out, y) => {
    const p = road.at(s, k * out);
    return [p.x, y, p.z];
  };
  for (const [from, to] of [[start, A0], [A1, road.length - start]]) {
    const n = Math.round((to - from) / 4);
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((j) => from + ((to - from) * j) / n);
      for (const k of [-1, 1]) {
        const row = (s) => {
          const y = road.y(s);
          return [at(s, k, road.edge - 0.12, y - 0.03), at(s, k, shoulder, y - 0.05), at(s, k, shoulder + 1.7 * y, GRASS_Y)];
        };
        const [p, q] = [row(a), row(b)];
        for (let j = 0; j < 2; j++) quads.push(k > 0 ? [p[j], p[j + 1], q[j + 1], q[j]] : [p[j], q[j], q[j + 1], p[j + 1]]);
      }
    }
  }
  return soil(quads);
}

/** Bridge, shore, reeds. @param props Props, already writing into the batches of the lake */
export function furnishLake(props) {
  const { matte, metal } = props.b;
  const { solids } = props;
  const rnd = mulberry32(7117);
  const road = LAKE_ROAD;
  const concrete = 0xb8b5ac;
  // the deck: a slab with two beams below, closed by a cornice
  const e = shoulder;
  matte.add(raise(road, sweep(beside(road, 0, A0, A1), [[-e, -0.03], [-e, -0.65], [-6.6, -0.75], [-6, -1.5], [-4, -1.5], [-3.4, -0.75], [3.4, -0.75], [4, -1.5], [6, -1.5], [6.6, -0.75], [e, -0.65], [e, -0.03]].reverse())), concrete);
  for (const k of [-1, 1]) matte.add(raise(road, sweep(beside(road, k * (e - 0.32), A0, A1), [[-0.32, -0.02], [-0.32, 0.12], [0.32, 0.12], [0.32, -0.02]].reverse())), 0xcfccc4);
  // walls where the banks end
  for (const [s, k] of [[A0, 1], [A1, -1]]) {
    const y = road.y(s);
    const m = road.at(s);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-e - 1.7 * y - 0.5, -0.6], [e + 1.7 * y + 0.5, -0.6], [e + 0.1, y - 0.06], [-e - 0.1, y - 0.06]].map((p) => new THREE.Vector2(...p))), { depth: 0.8, bevelEnabled: false });
    g.translate(0, 0, -0.4);
    matte.add(g, 0xa9a69d, m.x + Math.sin(m.yaw) * 0.3 * k, 0, m.z + Math.cos(m.yaw) * 0.3 * k, m.yaw);
  }
  // pillars in pairs
  for (let s = A0 + 20; s < A1 - 8; s += 25) {
    const y = road.y(s);
    const p = road.at(s);
    matte.box(concrete, p.x, y - 2.3, p.z, 14.5, 0.85, 1.7, p.yaw);
    for (const k of [-5, 5]) {
      const c = road.at(s, k);
      matte.pole(concrete, c.x, -2, c.z, 0.85, y - 0.2, 16, 0.75);
      matte.pole(0x8f8c84, c.x, -2, c.z, 1.7, 1.75, 16);
    }
  }
  // two arches of steel with their hangers
  const mid = road.length / 2;
  const span = 52;
  const rise = 15;
  for (const k of [-1, 1]) {
    const at = (t) => { // -1..1
      const p = road.at(mid + t * span, k * (e + 0.55 - 0.2 * (1 - t * t)));
      return [p.x, road.y(mid + t * span) - 0.6 + rise * (1 - t * t), p.z];
    };
    const n = 26;
    for (let i = 0; i < n; i++) metal.bar(0xc9473a, at((2 * i) / n - 1), at((2 * (i + 1)) / n - 1), 0.42, 8);
    for (let i = 2; i < n - 1; i += 2) {
      const [x, y, z] = at((2 * i) / n - 1);
      if (y - road.y(mid) > 1.5) metal.bar(0xe4e6e6, [x, y, z], [x, road.y(mid), z], 0.05, 5);
    }
  }
  for (const t of [-0.42, 0, 0.42]) {
    const [p, q] = [-1, 1].map((k) => road.at(mid + t * span, k * (e + 0.4)));
    const y = road.y(mid) - 0.6 + rise * (1 - t * t);
    metal.bar(0xc9473a, [p.x, y, p.z], [q.x, y, q.z], 0.26, 8);
  }

  // the shore: boulders that also keep cars out of the water, reeds between them
  const stoneShape = [0, 1, 2].map(() => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    const seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
      if (!seen.has(key)) seen.set(key, 0.78 + rnd() * 0.4);
      const f = seen.get(key);
      p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.72, p.getZ(i) * f);
    }
    g.computeVertexNormals();
    return g;
  });
  const steps = 285;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const [x, z] = [LAKE.x + Math.cos(a) * (LAKE.a + 0.3), LAKE.z + Math.sin(a) * (LAKE.b + 0.3)];
    if (rnd() < 0.5) {
      for (let j = 0; j < 9; j++) {
        const [bx, bz] = [x - Math.cos(a) * (2.4 + rnd() * 1.6) + (rnd() - 0.5) * 1.8, z - Math.sin(a) * (2.4 + rnd() * 1.6) + (rnd() - 0.5) * 1.8];
        const h = 1.2 + rnd() * 0.9;
        const lean = [(rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4];
        matte.bar(rnd() < 0.5 ? 0x5f7a38 : 0x7c8a45, [bx, -0.6, bz], [bx + lean[0], h, bz + lean[1]], 0.022, 3);
        if (j % 3 === 0) matte.bar(0x5a3a22, [bx + lean[0] * 0.85, h * 0.84, bz + lean[1] * 0.85], [bx + lean[0], h * 1.02, bz + lean[1]], 0.05, 5);
      }
    }
    const r = 0.85 + rnd() * 0.5;
    matte.add(stoneShape[i % 3].clone().scale(r, r, r), [0x8d8a83, 0x7b786f, 0x9a958a][i % 3], x, 0.05, z, rnd() * 6);
    solids.push({ type: 'pole', x, z, r: 1.05, h: 1 });
  }
}

/** The water and the ground it lies on. */
export function buildLake() {
  const group = new THREE.Group();
  group.name = 'lake';
  const n = 96;
  const rim = (k, i) => {
    const a = (i / n) * Math.PI * 2;
    return [LAKE.x + Math.cos(a) * (LAKE.a + k), LAKE.z + Math.sin(a) * (LAKE.b + k)];
  };
  const pos = [];
  for (let i = 0; i < n; i++) {
    const [p, q, r, s] = [rim(1.2, i), rim(1.2, i + 1), rim(-4, i + 1), rim(-4, i)];
    pos.push(p[0], GRASS_Y - 0.02, p[1], r[0], -1.3, r[1], q[0], GRASS_Y - 0.02, q[1], p[0], GRASS_Y - 0.02, p[1], s[0], -1.3, s[1], r[0], -1.3, r[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const bank = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5d5138, roughness: 1 }));
  bank.receiveShadow = true;

  const grain = noiseTexture(128, 733);
  const material = new THREE.MeshStandardMaterial({ color: 0x173f45, roughness: 0.07, metalness: 0, envMapIntensity: 1.2 });
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.uniforms.grain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLake = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vLake; uniform sampler2D grain; uniform float uTime;
        float swell(vec2 p) {
          return texture2D(grain, p * 0.05 + vec2(uTime * 0.008, uTime * 0.005)).r + 0.4 * texture2D(grain, p * 0.19 + vec2(-uTime * 0.016, uTime * 0.012)).r;
        }`)
      .replace('#include <map_fragment>', `
        vec2 across = (vLake - vec2(${LAKE.x.toFixed(1)}, ${LAKE.z.toFixed(1)})) / vec2(${LAKE.a.toFixed(1)}, ${LAKE.b.toFixed(1)});
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.27, 0.16), smoothstep(0.82, 1.0, length(across)) * 0.7);`)
      .replace('#include <normal_fragment_maps>', `
        float away = length(vViewPosition);
        vec2 e = vec2(0.3 + away * 0.005, 0.0);
        float h0 = swell(vLake);
        vec2 tilt = vec2(swell(vLake + e.xy) - h0, swell(vLake + e.yx) - h0) / e.x * 0.16 / (1.0 + away * 0.012);
        normal = normalize((viewMatrix * vec4(normalize(vec3(-tilt.x, 1.0, -tilt.y)), 0.0)).xyz);`);
  };
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 80).rotateX(-Math.PI / 2).scale(LAKE.a - 0.6, 1, LAKE.b - 0.6).translate(LAKE.x, -0.42, LAKE.z), material);
  water.receiveShadow = true;
  for (const m of [bank, water]) {
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  return group;
}

// ---------------------------------------------------------------- the hill
/** Rows of points across the road, from one side of the hill to the other, for every part of it. */
function hillGrid(ds, dq) {
  const { wide, cut } = HILL;
  const L = HILL_ROAD.length;
  const parts = [];
  const line = (s, q, open) => {
    const p = HILL_ROAD.at(s, q);
    return [p.x, GRASS_Y - 0.03 + hillAt(s, q, open), p.z];
  };
  const steps = (a, b, d) => {
    const n = Math.round((b - a) / d);
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  };
  const side = steps(cut, wide, dq);
  for (const [a, b, open] of [[HILL.from, T0, true], [T0, T1, false], [T1, L - HILL.from, true]]) {
    for (const qs of open ? [side.map((q) => -q).reverse(), side] : [steps(-wide, wide, dq)]) {
      parts.push(steps(a, b, ds).map((s) => qs.map((q) => line(s, q, open))));
    }
  }
  return parts;
}

/** The hill as a part of the lawn. */
export function hillSoil() {
  const quads = [];
  for (const rows of hillGrid(5, 4)) {
    for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) quads.push([rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]]);
  }
  const g = soil(quads);
  // one smooth hill, not a heap of facets
  const [p, n] = [g.attributes.position, g.attributes.normal];
  const sum = new Map();
  const key = (i) => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i)) || new THREE.Vector3();
    sum.set(key(i), v.add(new THREE.Vector3().fromBufferAttribute(n, i)));
  }
  for (const v of sum.values()) v.normalize();
  for (let i = 0; i < p.count; i++) n.setXYZ(i, ...sum.get(key(i)).toArray());
  return g;
}

/** The same for the wheels. */
function hillSolid() {
  const points = [];
  const index = [];
  for (const rows of hillGrid(6, 6)) {
    const base = points.length / 3;
    const n = rows[0].length;
    rows.forEach((row) => row.forEach((p) => points.push(...p)));
    for (let i = 1; i < rows.length; i++) {
      for (let j = 1; j < n; j++) {
        const [a, b, c, d] = [(i - 1) * n + j - 1, i * n + j - 1, i * n + j, (i - 1) * n + j].map((k) => base + k);
        index.push(a, b, c, a, c, d);
      }
    }
  }
  return { type: 'land', points: new Float32Array(points), index: new Uint32Array(index), x: 0, z: 0 };
}

const INSIDE = 10.1; // half width of the tunnel
const arch = (grow = 0) => { // [q, y] from one foot over the top to the other
  const pts = [[-INSIDE - grow, -0.1], [-INSIDE - grow, 4.2]];
  for (let i = 1; i < 14; i++) {
    const a = Math.PI - (i / 14) * Math.PI;
    pts.push([Math.cos(a) * (INSIDE + grow), 4.2 + Math.sin(a) * (3.3 + grow)]);
  }
  return [...pts, [INSIDE + grow, 4.2], [INSIDE + grow, -0.1]];
};

/** Portals, vault and lights. @param panels Panels @returns the lamps of the tunnel, a mesh that always shines */
export function furnishHill(props, panels) {
  const { matte, metal } = props.b;
  const { solids } = props;
  const road = HILL_ROAD;
  const concrete = 0xbab7ae;
  solids.push(hillSolid());
  const line = beside(road, 0, T0 - 0.7, T1 + 0.7, 5);
  const vault = arch();
  matte.add(sweep(line, vault.reverse()), 0xc4c1b8);
  matte.add(sweep(line, arch(0.5)), 0x8f8c84); // keeps the sun out
  for (const k of [-1, 1]) {
    // light tiles along the walls, a kerb below them, a rail of cables above
    matte.add(sweep(beside(road, k * (INSIDE - 0.03), T0, T1, 5), k > 0 ? [[0, 0.4], [0, 3]] : [[0, 3], [0, 0.4]]), 0xe6e8e4);
    matte.add(sweep(beside(road, k * (INSIDE - 0.05), T0, T1, 5), k > 0 ? [[0, 3], [0, 3.16]] : [[0, 3.16], [0, 3]]), 0x2a6fb0);
    for (let s = T0 + 3; s < T1 - 6; s += 6) {
      const [a, b] = [road.at(s, k * (INSIDE - 0.3)), road.at(s + 6, k * (INSIDE - 0.3))];
      metal.bar(0x7a8086, [a.x, 4.3, a.z], [b.x, 4.3, b.z], 0.07, 5);
    }
    for (let s = T0 + 45; s < T1 - 20; s += 50) { // doors to the way out, and fans
      const p = road.at(s, k * (INSIDE - 0.1));
      matte.box(0x1f8a4c, p.x, 0, p.z, 0.14, 2.2, 1.2, p.yaw);
      const f = road.at(s + 20, k * 3.4);
      for (const [r, c, h] of [[0.42, 0x8f959b, 2.6]]) {
        const g = new THREE.CylinderGeometry(r, r, h, 14).rotateX(Math.PI / 2);
        metal.add(g, c, f.x, 6.45, f.z, f.yaw);
      }
    }
    for (let s = T0 + 6.5; s < T1 - 4; s += 6) {
      const p = road.at(s, k * 4.4);
      roofOver(p.x, p.z, 8.4);
    }
    matte.add(strip(road, k > 0 ? 9.2 : -INSIDE, k > 0 ? INSIDE : -9.2, T0 - 0.5, T1 + 0.5, 0.03, 5), 0x9a978e);
  }
  // portals
  for (const [s, k] of [[T0, -1], [T1, 1]]) {
    const m = road.at(s);
    const top = [];
    for (let q = -26; q <= 26; q += 2) top.push([q, hillAt(s, q, false) + 0.7]);
    const shape = new THREE.Shape([[-26, -0.5], ...top, [26, -0.5]].map((p) => new THREE.Vector2(...p)));
    shape.holes.push(new THREE.Path(arch(-0.2).map((p) => new THREE.Vector2(...p))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false }).translate(0, 0, k > 0 ? -0.1 : -0.8);
    matte.add(g, concrete, m.x, 0, m.z, m.yaw);
    // a collar around the opening and a coping on the wall
    const face = (d) => [m.x + Math.sin(m.yaw) * d * k, m.z + Math.cos(m.yaw) * d * k];
    const right = [Math.cos(m.yaw), -Math.sin(m.yaw)];
    const ring = arch(0.35);
    const [cx, cz] = face(0.95);
    for (let i = 1; i < ring.length; i++) {
      const [p, q] = [ring[i - 1], ring[i]];
      matte.bar(0xd8d5cc, [cx + right[0] * p[0], p[1], cz + right[1] * p[0]], [cx + right[0] * q[0], q[1], cz + right[1] * q[0]], 0.36, 8);
    }
    const [tx, tz] = face(0.4);
    for (let i = 1; i < top.length; i++) {
      const [p, q] = [top[i - 1], top[i]];
      const [a, b] = [[tx + right[0] * p[0], p[1], tz + right[1] * p[0]], [tx + right[0] * q[0], q[1], tz + right[1] * q[0]]];
      matte.bar(0xd8d5cc, a, b, 0.3, 6);
      metal.bar(0x6d757c, [a[0], a[1] + 1.1, a[2]], [b[0], b[1] + 1.1, b[2]], 0.04, 5);
      metal.pole(0x6d757c, a[0], a[1], a[2], 0.04, 1.1, 5);
    }
    const [sx, sz] = face(1);
    panels.add('tunnel', sx, 9.55, sz, 4.4, 2.0, m.yaw + (k > 0 ? 0 : Math.PI));
    for (const e of [-1, 1]) solids.push({ type: 'box', x: m.x + right[0] * e * 18.1, z: m.z + right[1] * e * 18.1, w: 15.8, d: 1, h: 9.6, rot: m.yaw, wall: true });
    solids.push({ type: 'box', x: m.x, z: m.z, w: 52, d: 0.4, h: 1.6, y: 10, rot: m.yaw });
  }

  const strips = [];
  for (const k of [-1, 1]) {
    for (let s = T0 + 2.5; s < T1 - 2; s += 6) {
      const p = road.at(s, k * 4.4);
      strips.push(new THREE.BoxGeometry(0.34, 0.08, 3.4).rotateY(p.yaw).translate(p.x, 7.0, p.z));
      metal.box(0x8f959b, p.x, 7.04, p.z, 0.5, 0.16, 3.6, p.yaw);
    }
  }
  const lamps = new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.9, 2.3), fog: false }));
  lamps.name = 'tunnel-lamps';
  lamps.matrixAutoUpdate = false;
  return lamps;
}

/** The hill's flat shadow for the map: its outline. */
export const hillOutline = () => [...beside(HILL_ROAD, -HILL.wide * 0.8, HILL.from + 15, HILL_ROAD.length - HILL.from - 15, 12), ...beside(HILL_ROAD, HILL.wide * 0.8, HILL.from + 15, HILL_ROAD.length - HILL.from - 15, 12).reverse()];
