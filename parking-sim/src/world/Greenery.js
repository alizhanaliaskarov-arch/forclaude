// Lawns, trees, bushes, hedges and grass tufts.
import * as THREE from 'three';
import { share } from './ambience.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { barkTextures, bladesTexture, foliageTexture, grassTextures, mulberry32, noiseTexture } from './textures.js';
import { ASPHALT, KERB, LOT, ROAD, STREET, WALK, builtUp } from './layout.js';
import { BLOCK, BOX, COAST, HALF, LAWN_Y, NODES, PLAZA, POND, SITE, TOWN, TOWN2, TOWN3, TOWN4, TOWN5, TOWNS, TREES, gateBox, inEast } from '../city/plan.js';
import { CROSS, LAKE, LAKE_ROAD, FIELD_ROAD, FOREST_ROAD, LINKS, ROADS, SLIPS } from '../city/highway.js';
import { roadsideTrees } from '../city/HighwayScene.js';
import { countryTrees } from '../city/Country.js';
import { FIELDS, VILLAGE_POND } from '../city/country.js';
import { buildPalms } from '../city/Palms.js';
import { REGIONS, REGION_GLSL, TALL } from './regions.js';
import { GRASS_Y } from '../physics/PhysicsWorld.js';

const UP = new THREE.Vector3(0, 1, 0);
/** Between the cities the lawn follows the highways and the shore of the lake. */
const BETWEEN = [TOWN.x1 + BOX, -560, TOWN2.x0 - BOX, 690];
/** The same for the two roads of the country: a strip for each, wide enough for its bends. */
const MEADOWS = { south: [-200, TOWN5.z1 + BOX, -40, TOWN.z0 - BOX], east: [TOWN5.x1 + BOX, -640, BETWEEN[0], -420] };
/** Where the big lawn has holes: the paved parts of the site and the whole city around it. */
const PAVED = (() => {
  const [x0, z0, x1, z1] = [TOWN.x0 - HALF, TOWN.z0 - HALF, TOWN.x1 + HALF, TOWN.z1 + HALF];
  const s = SITE;
  return [
    ...ASPHALT.filter((r) => r[3] <= s.z1), // the car park and the access road
    [x0, z0, x1, s.z0], [x0, s.z0, s.x0, s.z1], [s.x1, s.z0, x1, s.z1], [x0, s.z1, x1, z1],
    ...NODES.filter((n) => Math.abs(n.x) === 150 && (n.z === -180 || n.z === 161)).map((n) => [n.x - BOX, n.z - BOX, n.x + BOX, n.z + BOX]),
    [TOWN2.x0 - HALF, TOWN2.z0 - HALF, TOWN2.x1 + HALF, TOWN2.z1 + HALF],
    ...TOWNS.slice(0, 2).flatMap((t) => t.gates.map((gate) => gateBox(t, gate))),
    BETWEEN, MEADOWS.south, MEADOWS.east,
    [TOWN5.x0 - HALF, TOWN5.z0 - HALF, TOWN5.x1 + HALF, TOWN5.z1 + HALF],
    ...TOWNS[4].gates.map((gate) => gateBox(TOWNS[4], gate)),
    [COAST.sand, -2500, 2500, 2500],
  ];
})();
const CLUMPS = 5; // balls of leaves per tree
/** Drier and lusher patches of the lawn; `at` = metres / 10. The blades of grass read the same. */
const PATCHES = `
float big = texture2D(patchMap, at * 0.043).r;
float mid = texture2D(patchMap, at * 0.31 + 0.37).r;
diffuseColor.rgb *= 0.74 + 0.34 * big + 0.22 * mid;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 1.08, 0.8), smoothstep(0.45, 0.9, mid * 0.6 + big * 0.5));`;

/** Leaves are thin: their back is lit like the front. (three.js would flip the normal there.) */
export function litBothSides(material) {
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // against the sun the leaves glow: light comes through them
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.0, 1.05, 0.45) * pow(max(0.0, dot(-geometryViewDir, directLight.direction)), 3.0) * 0.3;
        #endif`);
  };
  return material;
}

/** Tufts of leaves scattered over a ball; lit as one round shape, so the crown looks full. */
export function crownGeometry(tufts, seed, low = 1.75) {
  const rnd = mulberry32(seed);
  const parts = [];
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const v = new THREE.Vector3();
  for (let i = 0; i < tufts; i++) {
    // even spread (golden spiral), a little more leaves on top than underneath
    const y = 1 - ((i + 0.5) / tufts) * low;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    n.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const g = new THREE.PlaneGeometry(1.3, 1.3);
    // tilted at random, otherwise tufts at the outline would be seen edge-on
    const tilt = n.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2.2)).normalize();
    q.setFromUnitVectors(Z, tilt);
    g.rotateZ(rnd() * 6.28);
    g.applyQuaternion(q);
    g.translate(n.x * 0.62, n.y * 0.62, n.z * 0.62);
    const p = g.attributes.position;
    const nrm = g.attributes.normal;
    const shade = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      // less light gets inside the crown and under it
      const open = Math.min(1, 0.2 + 0.5 * v.length() + 0.24 * (v.y + 0.5));
      shade.fill(open, k * 3, k * 3 + 3);
      v.y += 0.25;
      v.normalize();
      nrm.setXYZ(k, v.x, v.y, v.z);
    }
    g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

/**
 * The open country between the cities, with gaps where a road, the lake or the business district lies.
 * @param put (x, z) is called for the corners of the triangles
 */
function landBetween(put) {
  /** Where a curve [[x, z], ...] that runs to the east crosses a meridian. */
  const crossing = (line) => (x) => {
    let i = 1;
    while (i < line.length - 1 && line[i][0] < x) i++;
    const [a, b] = [line[i - 1], line[i]];
    return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  };
  const gaps = [];
  for (const road of [...ROADS, FOREST_ROAD]) {
    const edge = (k, s0, s1, n = Math.ceil((s1 - s0) / 2)) => crossing(Array.from({ length: n + 1 }, (_, i) => {
      const s = s0 + ((s1 - s0) * i) / n;
      const y = road.y(s);
      const p = road.at(s, k * (road.edge - 0.1 + (y > 0.01 ? 0.7 + 1.7 * y : 0)));
      return [p.x, p.z];
    }));
    const pieces = road.bridge ? [[BOX, road.bridge[0]], [road.bridge[1], road.length - BOX]] : [[BOX, road.length - BOX]];
    for (const [s0, s1] of pieces) gaps.push({ from: road.at(s0).x, to: road.at(s1).x, north: edge(-1, s0, s1), south: edge(1, s0, s1) });
  }
  const shore = (k) => (x) => LAKE.z + k * LAKE.b * Math.sqrt(Math.max(0, 1 - ((x - LAKE.x) / LAKE.a) ** 2));
  gaps.push({ from: LAKE.x - LAKE.a, to: LAKE.x + LAKE.a, north: shore(-1), south: shore(1) });
  const box = (a, n, b, s) => gaps.push({ from: a, to: b, north: () => n, south: () => s });
  for (const t of TOWNS.slice(2)) {
    box(t.x0 - HALF, t.z0 - HALF, t.x1 + HALF, t.z1 + HALF);
    for (const g of t.gates) box(...gateBox(t, g));
  }
  // the interchange: its slip roads, the road to the works, the two junctions
  for (const r of SLIPS) {
    const edge = (k) => crossing(Array.from({ length: Math.ceil(r.length / 3) + 1 }, (_, i) => {
      const p = r.at((r.length * i) / Math.ceil(r.length / 3), k * (r.edge - 0.1));
      return [p.x, p.z];
    }));
    gaps.push({ from: r.from[0], to: r.to[0], north: edge(-1), south: edge(1) });
  }
  const e = LINKS[0].edge - 0.1;
  for (const r of LINKS) for (const [s0, s1] of r.bridge ? [[BOX, r.bridge[0]], [r.bridge[1], r.length - BOX]] : [[BOX, r.length - BOX]]) box(CROSS.x - e, r.at(s1).z, CROSS.x + e, r.at(s0).z);
  for (const z of [CROSS.south, CROSS.north]) box(CROSS.x - BOX, z - BOX, CROSS.x + BOX, z + BOX);

  columns(BETWEEN, gaps, put);
  columns(MEADOWS.east, gaps, put);
  // the road through the fields runs from north to south: the same with x and z exchanged
  const side = (k) => crossing(Array.from({ length: 121 }, (_, i) => {
    const p = FIELD_ROAD.at(BOX + ((FIELD_ROAD.length - 2 * BOX) * i) / 120, k * (FIELD_ROAD.edge - 0.1));
    return [p.z, p.x];
  }));
  const [a0, b0, a1, b1] = MEADOWS.south;
  let corner = [];
  columns([b0, a0, b1, a1], [{ from: b0, to: b1, north: side(1), south: side(-1) }], (z, x) => {
    corner.push([x, z]);
    if (corner.length < 3) return;
    for (const p of corner.reverse()) put(...p); // exchanged, a triangle would look down
    corner = [];
  });
}

/** Fills a rectangle in columns from north to south; gaps = [{from, to, north(x), south(x)}]. */
function columns([x0, z0, x1, z1], gaps, put) {
  const xs = [...new Set([x0, x1, ...gaps.flatMap((g) => [g.from, g.to])])].filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    const n = Math.ceil((xs[i] - xs[i - 1]) / 6);
    for (let k = 0; k < n; k++) {
      const [a, b] = [k, k + 1].map((j) => xs[i - 1] + ((xs[i] - xs[i - 1]) * j) / n);
      if (b - a < 1e-6) continue;
      const m = (a + b) / 2;
      const here = [];
      for (const g of gaps.filter((q) => q.from < m && q.to > m).sort((p, q) => p.north(m) - q.north(m))) {
        const last = here.at(-1);
        if (!last || g.north(m) > last.south(m) + 0.05) here.push(g);
        else here[here.length - 1] = { north: last.north, south: (x) => Math.max(last.south(x), g.south(x)) }; // they touch: one gap
      }
      const lines = [() => z0, ...here.flatMap((g) => [g.north, g.south]), () => z1];
      for (let j = 0; j < lines.length; j += 2) {
        const [top, low] = [lines[j], lines[j + 1]];
        if (low(m) - top(m) < 0.02) continue;
        const at = (x, t) => [x, top(x) + (low(x) - top(x)) * t];
        const steps = [0, 0.04, 0.2, 0.5, 0.8, 0.96, 1];
        for (let q = 1; q < steps.length; q++) {
          const [p1, p2, p3, p4] = [at(a, steps[q - 1]), at(a, steps[q]), at(b, steps[q]), at(b, steps[q - 1])];
          for (const p of [p1, p2, p3, p1, p3, p4]) put(...p);
        }
      }
    }
  }
}

export class Greenery {
  /** @param planted {soil, bushes, trees} from the car park and the shop */
  constructor(quality, anisotropy, planted) {
    this.group = new THREE.Group();
    this.group.name = 'greenery';
    this.solids = [];
    this.rnd = mulberry32(2024);
    this.leaves = litBothSides(new THREE.MeshStandardMaterial({ map: foliageTexture(quality.textureSize / 2), alphaTest: 0.5, vertexColors: true, roughness: 0.85 }));

    this.buildLawn(quality, anisotropy, planted.soil);
    this.fineTrees = quality.name === 'high' ? 45 : 18;
    this.buildTrees(quality, planted.trees, quality.townTrees ?? 1);
    const palms = buildPalms(litBothSides);
    this.palms = palms.group;
    this.group.add(palms.group);
    this.solids.push(...palms.solids);
    this.buildBushes([...planted.bushes, ...this.hedges()]);
    this.buildTufts(quality.tufts);
  }

  buildLawn(quality, anisotropy, soil) {
    const mat = new THREE.MeshStandardMaterial({ ...grassTextures(quality.textureSize, anisotropy), roughness: 1, color: 0xf2e8d2 });
    mat.map.repeat.setScalar(2.5);
    mat.normalMap.repeat.setScalar(2.5);
    // two scales of noise hide the repeating tile and add drier patches
    const noise = (this.patches = noiseTexture(128, 91));
    mat.onBeforeCompile = (sh) => {
      share(sh);
      sh.uniforms.patchMap = { value: noise };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D patchMap;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 at = vMapUv * 0.4;
          ${PATCHES}`);
    };
    // One 5 km quad under the asphalt looks fine from most angles, but depth is interpolated
    // so coarsely across it that the grass can win over the road. So the lawn is tiled, with
    // small tiles nearby, and has real holes where the ground is paved.
    const lines = (from, a, b) => [...new Set([...from, ...PAVED.flatMap((r) => [r[a], r[b]])])].sort((x, y) => x - y);
    const xs = lines([-2500, -1100, -600, -240, -120, 120, 240, 600, 1100, 1600, 2500], 0, 2);
    const zs = lines([-2500, -1100, -500, -240, -120, 70, 110, 240, 500, 1100, 2500], 1, 3);
    const pos = [];
    const uv = [];
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < zs.length - 1; j++) {
        const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
        const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        if (PAVED.some((r) => cx > r[0] && cx < r[2] && cz > r[1] && cz < r[3])) continue;
        for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
          pos.push(x, GRASS_Y, z);
          uv.push(x / 10, z / 10);
        }
      }
    }
    landBetween((x, z) => {
      pos.push(x, GRASS_Y, z);
      uv.push(x / 10, z / 10);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(mergeGeometries([geo, ...soil]), mat);
    mesh.receiveShadow = true;
    mesh.name = 'grass';
    this.group.add(mesh);
    this.ground = [mesh];
  }

  buildTrees(quality, planted, share) {
    let count = quality.trees;
    const rnd = this.rnd;
    const crowns = [crownGeometry(19, 5), crownGeometry(7, 6)]; // near, far
    const parts = [new THREE.LatheGeometry([[0.34, 0], [0.23, 0.05], [0.185, 0.2], [0.16, 0.6], [0.11, 1.05]].map(([r, y]) => new THREE.Vector2(r, y)), 9)];
    for (let i = 0; i < parts[0].attributes.uv.count; i++) parts[0].attributes.uv.setXY(i, parts[0].attributes.uv.getX(i) * 2, parts[0].attributes.position.getY(i) * 2);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.CylinderGeometry(0.03, 0.075, 0.5, 5);
      g.translate(0, 0.24, 0);
      g.rotateZ(0.7);
      g.rotateY(i * 1.7);
      g.translate(0, 0.72 + i * 0.05, 0);
      parts.push(g);
    }
    const trunk = mergeGeometries(parts);

    const list = planted.map((t) => ({ ...t, low: true }));
    // an avenue along the access road and the street
    const row = (x, z) => list.push({ x: x + (rnd() - 0.5) * 0.6, z: z + (rnd() - 0.5) * 1.5, h: 3 + rnd(), crown: 1.9 + rnd() * 0.5 });
    for (let z = LOT.depth / 2 + 16; z < STREET.z - 18; z += 11) for (const s of [-1, 1]) row(s * (ROAD.half + 3.4), z);
    for (let x = 22; x < 134; x += 15) for (const s of [-1, 1]) row(s * x, STREET.z - STREET.half - KERB.width - WALK - 1.6);
    // a belt of trees outside the ring road
    for (const s of [-1, 1]) {
      for (let v = -290; v < 300; v += 13) {
        const out = 9 + rnd() * 9;
        row((v / 295) * 300, s < 0 ? TOWN.z0 - out : TOWN.z1 + out);
        row(s < 0 ? TOWN.x0 - out : TOWN.x1 + out, 125 + (v / 295) * 300);
      }
    }
    count += 180;
    let tries = 0;
    while (list.length < count && tries++ < count * 20) {
      // denser near the car park, sparse further out
      const r = 62 + Math.pow(rnd(), 1.6) * (tries % 2 ? 360 : 700);
      const a = rnd() * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      if (builtUp(x, z, 3.2)) continue;
      const tall = rnd() < 0.24;
      list.push(tall ? { x, z, h: 2.2 + rnd(), crown: 1.1 + rnd() * 0.35, tall } : { x, z, h: 3 + rnd() * 3.5, crown: 1.7 + rnd() * 1.6 });
    }

    // a group per city block and one for the rest: what is out of sight is not drawn, and what is
    // far away gets lighter crowns
    const bark = new THREE.MeshStandardMaterial({ ...barkTextures(quality.textureSize / 4), roughness: 0.95 });
    this.groves = [];
    const town = TREES.filter((_, i) => (i * 0.618) % 1 < share).map((t) => ({ y: LAWN_Y - 0.02, ...t }));
    const inside = (b) => (t) => t.x > b.x0 && t.x < b.x1 && t.z > b.z0 && t.z < b.z1;
    const near = list.filter(inside(SITE));
    const wild = list.filter((t) => !near.includes(t) && !inEast(t.x, t.z, 4));
    const groups = [near, ...Object.values(BLOCK).map((b) => town.filter(inside(b)))];
    for (const s of [-1, 1]) for (const k of [-1, 1]) groups.push(wild.filter((t) => (t.x < 0 ? -1 : 1) === s && (t.z < 125 ? -1 : 1) === k));
    // beside the highway, and a belt around the second city
    const road = roadsideTrees(share);
    const belt = (x, z) => {
      if (!inEast(x, z, 4)) road.push({ x: x + (rnd() - 0.5) * 3, z: z + (rnd() - 0.5) * 4, h: 2.8 + rnd() * 1.6, crown: 1.8 + rnd() * 0.8 });
    };
    for (let x = TOWN2.x0 - 10; x < TOWN2.x1 - 6; x += 13) for (const z of [TOWN2.z0 - 14, TOWN2.z1 + 14]) belt(x, z);
    for (let z = TOWN2.z0; z < TOWN2.z1 + 6; z += 13) belt(TOWN2.x0 - 14, z);
    for (let x = 615; x < 1055; x += 13) for (const z of [TOWN3.z0 - 15, TOWN3.z1 + 15]) belt(x, z);
    for (let z = TOWN3.z0; z < TOWN3.z1 + 6; z += 13) for (const x of [TOWN3.x0 - 15, TOWN3.x1 + 15]) belt(x, z);
    for (let x = 615; x < 1055; x += 13) for (const z of [TOWN4.z0 - 15, TOWN4.z1 + 15]) belt(x, z);
    for (let z = TOWN4.z0; z < TOWN4.z1 + 6; z += 13) for (const x of [TOWN4.x0 - 15, TOWN4.x1 + 15]) belt(x, z);
    for (let x = 300; x < 1900; x += 220) for (const [n, s] of [[-900, -110], [-110, 215], [215, 900]]) groups.push(road.filter((t) => t.x >= x && t.x < x + 220 && t.z > n && t.z <= s));
    const country = countryTrees(share);
    for (let x = -500; x < 640; x += 190) for (const [n, s] of [[-900, -470], [-470, -180]]) groups.push(country.filter((t) => t.x >= x && t.x < x + 190 && t.z > n && t.z <= s));
    for (const g of groups) if (g.length) this.grove(g, trunk, bark, crowns);
  }

  grove(list, trunk, bark, geometries) {
    const rnd = this.rnd;
    const n = list.length;
    const trunks = new THREE.InstancedMesh(trunk, bark, n);
    const crowns = new THREE.InstancedMesh(geometries[0], this.leaves, n * CLUMPS);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const col = new THREE.Color();
    list.forEach((t, i) => {
      const y = t.y ?? (t.low ? KERB.height - 0.05 : GRASS_Y);
      const thick = 0.75 + t.crown * 0.22;
      m.compose(p.set(t.x, y, t.z), q.setFromAxisAngle(UP, rnd() * 6.28), s.set(thick, t.h * 1.12, thick));
      trunks.setMatrixAt(i, m);
      this.solids.push({ type: 'pole', x: t.x, z: t.z, r: 0.17 * thick, h: t.h });
      const hue = 0.19 + rnd() * 0.07;
      const [sat, light] = [0.16 + rnd() * 0.14, (t.tall ? 0.28 : 0.35) + rnd() * 0.1];
      const turn = rnd() * 6.28;
      for (let k = 0; k < CLUMPS; k++) {
        const cr = t.crown;
        q.setFromAxisAngle(UP, rnd() * 6.28);
        if (t.tall) {
          const sc = cr * [0.9, 1, 0.88, 0.68, 0.42][k];
          m.compose(p.set(t.x, y + t.h + cr * [0.1, 1.15, 2.2, 3.2, 4.1][k], t.z), q, s.set(sc, sc * 1.35, sc));
        } else {
          // three boughs around the trunk at different heights, one ball in the middle, one on top
          const out = cr * (k < 3 ? 0.52 + rnd() * 0.2 : k === 3 ? 0.1 : 0.16);
          const a = turn + k * 2.1 + rnd() * 0.5;
          const sc = cr * [0.66, 0.62, 0.58, 0.8, 0.6][k] * (0.9 + rnd() * 0.22);
          m.compose(p.set(t.x + Math.cos(a) * out, y + t.h + cr * ([0.1, 0.42, 0.66, 0.6, 1.25][k] + rnd() * 0.12), t.z + Math.sin(a) * out), q, s.set(sc, sc * 0.84, sc));
        }
        crowns.setMatrixAt(i * CLUMPS + k, m);
        col.setHSL(hue + rnd() * 0.015, sat, light + rnd() * 0.05);
        crowns.setColorAt(i * CLUMPS + k, col);
      }
    });
    trunks.castShadow = crowns.castShadow = crowns.receiveShadow = true;
    trunks.name = 'tree-trunks';
    crowns.name = 'tree-crowns';
    this.group.add(trunks, crowns);
    // the light copy shares the positions; its few tufts are bigger, so the crown keeps its size
    const far = new THREE.InstancedMesh(geometries[1], this.leaves, n * CLUMPS);
    far.instanceMatrix = crowns.instanceMatrix;
    far.instanceColor = crowns.instanceColor;
    far.castShadow = far.receiveShadow = true;
    far.name = 'tree-crowns-far';
    far.visible = false;
    this.group.add(far);
    const box = new THREE.Box2();
    for (const t of list) box.expandByPoint(new THREE.Vector2(t.x, t.z));
    this.groves.push({ box, trunks, crowns, far });
  }

  /** Light crowns for the groves that are far from the camera. */
  update(eye) {
    const p = new THREE.Vector2(eye.x, eye.z);
    for (const { box, trunks, crowns, far } of this.groves) {
      const d = box.distanceToPoint(p);
      const light = d + Math.max(0, eye.y - 20) > this.fineTrees;
      crowns.visible = !light;
      far.visible = light && d < 750;
      trunks.visible = d < 260;
    }
    this.palms.visible = TOWN2.x0 - eye.x < 650;
  }

  /** Clipped hedges behind the sidewalk on the east and west side of the car park. */
  hedges() {
    const out = [];
    const x = LOT.width / 2 + KERB.width + WALK + 0.75;
    for (const s of [-1, 1]) {
      for (let z = -LOT.depth / 2 - 2; z <= LOT.depth / 2 + 2; z += 0.72) {
        out.push({ x: s * x + (this.rnd() - 0.5) * 0.08, y: GRASS_Y, z, size: 0.62, hedge: true });
      }
      this.solids.push({ type: 'box', x: s * x, z: 0, w: 0.7, d: LOT.depth + 4, h: 0.9 });
    }
    return out;
  }

  buildBushes(list) {
    const rnd = this.rnd;
    const geo = crownGeometry(15, 9, 1.35);
    const mesh = new THREE.InstancedMesh(geo, this.leaves, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    list.forEach((b, i) => {
      const sx = b.size * (b.hedge ? 1 : 0.9 + rnd() * 0.3);
      m.compose(new THREE.Vector3(b.x, b.y + b.size * (b.hedge ? 0.42 : 0.3), b.z), q.setFromAxisAngle(UP, rnd() * 6.28), new THREE.Vector3(sx, b.size * 0.92, sx));
      mesh.setMatrixAt(i, m);
      if (b.hedge) col.setHSL(0.25, 0.24, 0.25 + rnd() * 0.05);
      else if (rnd() < 0.22) col.setHSL(0.09 + rnd() * 0.05, 0.5, 0.36); // a few shrubs with warm leaves
      else col.setHSL(0.22 + rnd() * 0.06, 0.2 + rnd() * 0.14, 0.3 + rnd() * 0.1);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'bushes';
    this.group.add(mesh);
  }

  /** Longer grass where nobody mows: along the sidewalks and the access road. */
  buildTufts(count) {
    const rnd = this.rnd;
    const planes = [0, 1.05, 2.1].map((a) => {
      const g = new THREE.PlaneGeometry(1, 1);
      g.translate(0, 0.5, 0);
      g.rotateY(a);
      const n = g.attributes.normal;
      for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // lit like the ground it grows from
      return g;
    });
    const mat = litBothSides(new THREE.MeshStandardMaterial({ map: bladesTexture(128), alphaTest: 0.45, roughness: 1 }));
    const mesh = new THREE.InstancedMesh(mergeGeometries(planes), mat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    const [hw, hd] = [LOT.width / 2 + KERB.width + WALK, LOT.depth / 2 + KERB.width + WALK];
    let n = 0;
    let tries = 0;
    while (n < count && tries++ < count * 8) {
      const out = Math.pow(rnd(), 1.7) * 13 + 0.15;
      let x;
      let z;
      if (rnd() < 0.42) {
        x = (rnd() < 0.5 ? -1 : 1) * (ROAD.half + KERB.width + out);
        z = hd + rnd() * (STREET.z - hd - 12);
      } else if (rnd() < 0.55) {
        x = (rnd() < 0.5 ? -1 : 1) * (hw + out + 1.2);
        z = (rnd() - 0.5) * 2 * (hd + 6);
      } else {
        x = (rnd() - 0.5) * 2 * (hw + 6);
        z = hd + out;
      }
      if (builtUp(x, z, 0.1)) continue;
      const w = 0.3 + rnd() * 0.35;
      m.compose(new THREE.Vector3(x, GRASS_Y - 0.01, z), q.setFromAxisAngle(UP, rnd() * 3), new THREE.Vector3(w, 0.14 + rnd() * 0.2, w));
      mesh.setMatrixAt(n, m);
      col.setHSL(0.17 + rnd() * 0.06, 0.2 + rnd() * 0.14, 0.34 + rnd() * 0.12);
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    mesh.receiveShadow = true;
    mesh.name = 'grass-tufts';
    this.group.add(mesh);
  }

  /**
   * Blades of grass on every lawn around the camera. There is one square full of tufts; each tuft shows up
   * at the copy of its place that is nearest to the camera, and only where the map of the town says lawn.
   * @param covers meshes that lie on the ground: no grass grows through them @param solids what stands on it
   */
  sow({ grass: { count, span, map } }, covers, solids) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [map, map * TALL];
    const g = c.getContext('2d', { willReadFrequently: false });
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    for (const r of REGIONS) this.paintLand(g, r, c, covers, solids);
    const land = new THREE.CanvasTexture(c);
    land.generateMipmaps = false;
    land.minFilter = THREE.LinearFilter;
    land.flipY = false;
    this.blades = this.growBlades(count, span, land);
  }

  /** One of the pieces of the map that says where grass grows. */
  paintLand(g, area, c, covers, solids) {
    const [top, tall] = [area.v0 * c.height, (area.v1 - area.v0) * c.height];
    g.save();
    g.beginPath();
    g.rect(0, top, c.width, tall);
    g.clip();
    g.transform(c.width / area.w, 0, 0, tall / area.d, (-area.x0 * c.width) / area.w, top - (area.z0 * tall) / area.d);
    const triangles = (geo, color, grow) => {
      const p = geo.attributes.position;
      const n = geo.attributes.normal;
      const idx = geo.index;
      const total = idx ? idx.count : p.count;
      g.lineWidth = grow;
      for (let i = 0; i < total; i += 3) {
        const [a, b, d] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
        if (n.getY(a) < 0.7) continue;
        const xs = [p.getX(a), p.getX(b), p.getX(d)];
        const zs = [p.getZ(a), p.getZ(b), p.getZ(d)];
        if (Math.max(...xs) < area.x0 || Math.min(...xs) > area.x0 + area.w || Math.max(...zs) < area.z0 || Math.min(...zs) > area.z0 + area.d) continue;
        g.fillStyle = g.strokeStyle = color(p.getY(a));
        g.beginPath();
        g.moveTo(xs[0], zs[0]);
        g.lineTo(xs[1], zs[1]);
        g.lineTo(xs[2], zs[2]);
        g.closePath();
        g.fill();
        g.stroke();
      }
    };
    // green: lawn, red: how high it lies
    triangles(this.ground[0].geometry, (y) => y > 0.3 ? '#000' : `rgb(${Math.round(((y + 0.1) / 0.4) * 255)},255,0)`, 0.35);
    for (const m of covers) if (['slabs', 'asphalt', 'kerbs', 'soil'].includes(m.name)) triangles(m.geometry, () => '#000', 0.5);
    g.fillStyle = '#000';
    for (const { rect: [x0, z0, x1, z1] } of FIELDS) g.fillRect(x0, z0, x1 - x0, z1 - z0);
    for (const s of solids) {
      if (s.type !== 'box' || s.h < 0.3 || s.y < 0 || s.y > 1) continue;
      g.save();
      g.translate(s.x, s.z);
      g.rotate(-(s.rot || 0));
      g.fillRect(-s.w / 2 - 0.2, -s.d / 2 - 0.2, s.w + 0.4, s.d + 0.4);
      g.restore();
    }
    for (const [x, z, a, b] of [[POND.x, POND.z, POND.a + 1, POND.b + 1], [PLAZA.x, PLAZA.z, PLAZA.r + 0.3, PLAZA.r + 0.3], [VILLAGE_POND.x, VILLAGE_POND.z, VILLAGE_POND.a, VILLAGE_POND.b]]) {
      g.beginPath();
      g.ellipse(x, z, a, b, 0, 0, 7);
      g.fill();
    }
    g.restore();
  }

  growBlades(count, span, land) {
    const { rnd } = this;
    const tuft = mergeGeometries([0.3, 1.9].map((a) => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(a)));
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = tuft.index;
    for (const k of ['position', 'uv']) geo.setAttribute(k, tuft.attributes[k]);
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(tuft.attributes.position.count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const spots = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) spots.set([rnd() * span, rnd() * span, rnd() * 6.28, 0.75 + rnd() * 0.6], i * 4);
    geo.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spots, 4));
    geo.instanceCount = count;
    const mat = new THREE.MeshStandardMaterial({ map: bladesTexture(128), alphaTest: 0.4, roughness: 1, side: THREE.DoubleSide, color: 0xa09c70 });
    mat.onBeforeCompile = (sh) => {
      share(sh);
      Object.assign(sh.uniforms, { land: { value: land }, patchMap: { value: this.patches } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aSpot;\nuniform sampler2D land;\nuniform float uTime;\nvarying vec2 vField;\n' + REGION_GLSL)
        .replace('#include <begin_vertex>', `
          const float SPAN = ${span.toFixed(1)};
          vec2 spot = mod(aSpot.xy - cameraPosition.xz + SPAN * 0.5, SPAN) - SPAN * 0.5 + cameraPosition.xz;
          vec2 place = regionAt(spot);
          vec4 lawn = place.x < 0.0 ? vec4(0.0) : texture2D(land, place);
          float grown = aSpot.w * step(0.97, lawn.g) * smoothstep(0.5, 0.36, length(spot - cameraPosition.xz) / SPAN);
          vec2 turn = vec2(cos(aSpot.z), sin(aSpot.z));
          vec3 transformed = position * vec3(0.62, 0.15, 0.62) * grown;
          transformed.xz = mat2(turn, -turn.y, turn.x) * transformed.xz;
          transformed.xz += spot + position.y * grown * 0.022 * sin(uTime * 1.9 + spot.x * 0.6 + spot.y * 0.4);
          transformed.y += lawn.r * 0.4 - 0.105;
          vField = spot;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D patchMap;\nvarying vec2 vField;')
        .replace('#include <map_fragment>', `#include <map_fragment>\nvec2 at = vField * 0.1;\n${PATCHES}`)
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; // its place is decided in the shader
    mesh.receiveShadow = true;
    mesh.name = 'grass-blades';
    this.group.add(mesh);
    tuft.dispose();
    return mesh;
  }
}
