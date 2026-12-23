// Lawns, trees, bushes, hedges and grass tufts.
import * as THREE from 'three';
import { share } from './ambience.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bladesTexture, foliageTexture, grassTexture, mulberry32, noiseTexture } from './textures.js';
import { ASPHALT, KERB, LOT, ROAD, STREET, WALK, builtUp } from './layout.js';
import { BLOCK, BOX, HALF, LAWN_Y, NODES, SITE, TOWN, TREES } from '../city/plan.js';
import { GRASS_Y } from '../physics/PhysicsWorld.js';

const UP = new THREE.Vector3(0, 1, 0);
/** Where the big lawn has holes: the paved parts of the site and the whole city around it. */
const PAVED = (() => {
  const [x0, z0, x1, z1] = [TOWN.x0 - HALF, TOWN.z0 - HALF, TOWN.x1 + HALF, TOWN.z1 + HALF];
  const s = SITE;
  return [
    ...ASPHALT.filter((r) => r[3] <= s.z1), // the car park and the access road
    [x0, z0, x1, s.z0], [x0, s.z0, s.x0, s.z1], [s.x1, s.z0, x1, s.z1], [x0, s.z1, x1, z1],
    ...NODES.filter((n) => Math.abs(n.x) === 150 && (n.z === -180 || n.z === 161)).map((n) => [n.x - BOX, n.z - BOX, n.x + BOX, n.z + BOX]),
  ];
})();
const CLUMPS = 3; // balls of leaves per tree

/** Leaves are thin: their back is lit like the front. (three.js would flip the normal there.) */
function litBothSides(material) {
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  return material;
}

/** Tufts of leaves scattered over a ball; lit as one round shape, so the crown looks full. */
function crownGeometry(tufts, seed, low = 1.75) {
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
    const g = new THREE.PlaneGeometry(1.25, 1.25);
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
      const open = Math.min(1, 0.36 + 0.38 * v.length() + 0.22 * (v.y + 0.6));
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

export class Greenery {
  /** @param planted {soil, bushes, trees} from the car park and the shop */
  constructor(quality, anisotropy, planted) {
    this.group = new THREE.Group();
    this.group.name = 'greenery';
    this.solids = [];
    this.rnd = mulberry32(2024);
    this.leaves = litBothSides(new THREE.MeshStandardMaterial({ map: foliageTexture(256), alphaTest: 0.5, vertexColors: true, roughness: 0.85 }));

    this.buildLawn(quality, anisotropy, planted.soil);
    this.fineTrees = quality.name === 'high' ? 45 : 18;
    this.buildTrees(quality.trees, planted.trees, quality.townTrees ?? 1);
    this.buildBushes([...planted.bushes, ...this.hedges()]);
    this.buildTufts(quality.tufts);
  }

  buildLawn(quality, anisotropy, soil) {
    const mat = new THREE.MeshStandardMaterial({ map: grassTexture(quality.textureSize / 2, anisotropy), roughness: 1, color: 0xe2dcc4 });
    // two scales of noise hide the repeating tile and add drier patches
    const noise = noiseTexture(128, 91);
    mat.onBeforeCompile = (sh) => {
      share(sh);
      sh.uniforms.patchMap = { value: noise };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D patchMap;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float big = texture2D(patchMap, vMapUv * 0.043).r;
          float mid = texture2D(patchMap, vMapUv * 0.31 + 0.37).r;
          diffuseColor.rgb *= 0.74 + 0.34 * big + 0.22 * mid;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.32, 1.1, 0.78), smoothstep(0.5, 0.9, mid * 0.6 + big * 0.5));`);
    };
    // One 5 km quad under the asphalt looks fine from most angles, but depth is interpolated
    // so coarsely across it that the grass can win over the road. So the lawn is tiled, with
    // small tiles nearby, and has real holes where the ground is paved.
    const lines = (from, a, b) => [...new Set([...from, ...PAVED.flatMap((r) => [r[a], r[b]])])].sort((x, y) => x - y);
    const xs = lines([-2500, -1100, -600, -240, -120, 120, 240, 600, 1100, 2500], 0, 2);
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

  buildTrees(count, planted, share) {
    const rnd = this.rnd;
    const crowns = [crownGeometry(26, 5), crownGeometry(9, 6)]; // near, far
    const parts = [new THREE.CylinderGeometry(0.1, 0.2, 1, 7)];
    parts[0].translate(0, 0.5, 0);
    for (let i = 0; i < 3; i++) {
      const g = new THREE.CylinderGeometry(0.03, 0.07, 0.42, 5);
      g.translate(0, 0.2, 0);
      g.rotateZ(0.75);
      g.rotateY(i * 2.1);
      g.translate(0, 0.78 + i * 0.05, 0);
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
    const bark = new THREE.MeshStandardMaterial({ color: 0x55493c, roughness: 0.95 });
    this.groves = [];
    const town = TREES.filter((_, i) => (i * 0.618) % 1 < share).map((t) => ({ ...t, y: LAWN_Y - 0.02 }));
    const inside = (b) => (t) => t.x > b.x0 && t.x < b.x1 && t.z > b.z0 && t.z < b.z1;
    const near = list.filter(inside(SITE));
    const wild = list.filter((t) => !near.includes(t));
    const groups = [near, ...Object.values(BLOCK).map((b) => town.filter(inside(b)))];
    for (const s of [-1, 1]) for (const k of [-1, 1]) groups.push(wild.filter((t) => (t.x < 0 ? -1 : 1) === s && (t.z < 125 ? -1 : 1) === k));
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
      const hue = 0.2 + rnd() * 0.075;
      const [sat, light] = [0.26 + rnd() * 0.14, (t.tall ? 0.24 : 0.3) + rnd() * 0.09];
      const turn = rnd() * 6.28;
      for (let k = 0; k < CLUMPS; k++) {
        const cr = t.crown;
        q.setFromAxisAngle(UP, rnd() * 6.28);
        if (t.tall) {
          const sc = cr * [1, 0.86, 0.55][k];
          m.compose(p.set(t.x, y + t.h + cr * [0.6, 2.1, 3.7][k], t.z), q, s.set(sc, sc * 1.7, sc));
        } else {
          // a wide one below, two smaller ones leaning out to either side above it
          const out = k ? cr * (0.34 + rnd() * 0.22) : 0;
          const a = turn + k * 2.7;
          const sc = cr * [0.95, 0.78, 0.66][k] * (0.92 + rnd() * 0.16);
          m.compose(p.set(t.x + Math.cos(a) * out, y + t.h + cr * [0.35, 0.95, 1.2][k], t.z + Math.sin(a) * out), q, s.set(sc, sc * 0.86, sc));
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
    this.groves.push({ box, crowns, far });
  }

  /** Light crowns for the groves that are far from the camera. */
  update(eye) {
    const p = new THREE.Vector2(eye.x, eye.z);
    for (const { box, crowns, far } of this.groves) {
      const light = box.distanceToPoint(p) + Math.max(0, eye.y - 20) > this.fineTrees;
      crowns.visible = !light;
      far.visible = light;
    }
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
      if (b.hedge) col.setHSL(0.27, 0.32, 0.2 + rnd() * 0.05);
      else if (rnd() < 0.22) col.setHSL(0.09 + rnd() * 0.05, 0.5, 0.36); // a few shrubs with warm leaves
      else col.setHSL(0.24 + rnd() * 0.07, 0.3 + rnd() * 0.15, 0.25 + rnd() * 0.1);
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
      col.setHSL(0.2 + rnd() * 0.07, 0.3 + rnd() * 0.15, 0.32 + rnd() * 0.12);
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    mesh.receiveShadow = true;
    mesh.name = 'grass-tufts';
    this.group.add(mesh);
  }
}
