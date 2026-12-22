// Everything around the lot: grass, street lamps, trees, distant buildings and hills.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grassTexture, facadeTexture, foliageTexture } from './textures.js';
import { LOT, ROAD } from './ParkingLot.js';
import { GRASS_Y } from '../physics/PhysicsWorld.js';

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LAMP_DIRS = { 0: [1, 0], 1: [0, 1], 2: [-1, 0], '-1': [0, -1] };

export class Surroundings {
  constructor(scene, lot, quality, anisotropy) {
    this.group = new THREE.Group();
    this.group.name = 'surroundings';
    scene.add(this.group);
    this.rnd = mulberry32(2024);
    this.solids = []; // collision shapes, see PhysicsWorld

    this.buildGround(quality, anisotropy);
    this.buildLamps(lot.lampSpots);
    this.buildTrees(quality.trees);
    this.buildBuildings();
    this.buildHills();
    // invisible fence before the hills
    const E = 1200;
    for (const [x, z, w, d] of [[E, 0, 2, 2 * E], [-E, 0, 2, 2 * E], [0, E, 2 * E, 2], [0, -E, 2 * E, 2]]) {
      this.solids.push({ type: 'box', x, z, w, d, h: 30 });
    }
  }

  /** true if (x, z) is on the lot, its sidewalk or the access road (plus a margin) */
  blocked(x, z, margin) {
    const hw = LOT.width / 2 + 4 + margin;
    const hd = LOT.depth / 2 + 4 + margin;
    if (Math.abs(x) < hw && Math.abs(z) < hd) return true;
    if (Math.abs(x) < 6 + margin && z > 0 && z < LOT.depth / 2 + 125) return true;
    return false;
  }

  buildGround(quality, anisotropy) {
    const tex = grassTexture(quality.textureSize / 2, anisotropy);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, color: 0xc9cfbd });
    // One 5 km quad under the asphalt looks fine from most angles, but depth is interpolated
    // so coarsely across it that the grass can win over the road. So the lawn is tiled, with
    // small tiles nearby, and has real holes where the ground is paved.
    const hw = LOT.width / 2;
    const hd = LOT.depth / 2;
    const xs = [-2500, -1100, -500, -240, -120, -hw, -ROAD.half, ROAD.half, hw, 120, 240, 500, 1100, 2500];
    const zs = [-2500, -1100, -500, -240, -120, -hd, hd, 70, 110, hd + ROAD.length, 240, 500, 1100, 2500];
    const pos = [];
    const uv = [];
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < zs.length - 1; j++) {
        const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
        const onLot = x0 >= -hw && x1 <= hw && z0 >= -hd && z1 <= hd;
        const onRoad = x0 >= -ROAD.half && x1 <= ROAD.half && z0 >= hd && z1 <= hd + ROAD.length;
        if (onLot || onRoad) continue;
        for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
          pos.push(x, 0, z);
          uv.push(x / 10, z / 10);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = GRASS_Y;
    mesh.receiveShadow = true;
    mesh.name = 'grass';
    this.group.add(mesh);
  }

  buildLamps(spots) {
    const pole = new THREE.CylinderGeometry(0.08, 0.12, 8, 10);
    pole.translate(0, 4, 0);
    const base = new THREE.CylinderGeometry(0.22, 0.26, 0.5, 10);
    base.translate(0, 0.25, 0);
    const arm = new THREE.BoxGeometry(1.6, 0.08, 0.1);
    arm.translate(0.75, 7.9, 0);
    const head = new THREE.BoxGeometry(0.8, 0.14, 0.38);
    head.translate(1.45, 7.86, 0);
    const lens = new THREE.BoxGeometry(0.66, 0.02, 0.3);
    lens.translate(1.45, 7.78, 0);

    const metal = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.45, metalness: 0.8 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, emissive: 0xfff3d6, emissiveIntensity: 0.25 });
    const body = new THREE.InstancedMesh(mergeGeometries([pole, base, arm, head]), metal, spots.length);
    const glass = new THREE.InstancedMesh(lens, lensMat, spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    spots.forEach((s, i) => {
      const [dx, dz] = LAMP_DIRS[s.face];
      q.setFromAxisAngle(up, Math.atan2(-dz, dx));
      m.compose(new THREE.Vector3(s.x, 0.13, s.z), q, one);
      body.setMatrixAt(i, m);
      glass.setMatrixAt(i, m);
      this.solids.push({ type: 'pole', x: s.x, z: s.z, r: 0.2, h: 8 });
    });
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = 'lamps';
    this.group.add(body, glass);
  }

  /** Tufts of leaves scattered over a ball; lit as one round shape, so the crown looks full. */
  crownGeometry(tufts) {
    const rnd = mulberry32(5);
    const parts = [];
    const n = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const Z = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < tufts; i++) {
      // even spread (golden spiral), a little more leaves on top than underneath
      const y = 1 - ((i + 0.5) / tufts) * 1.75;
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
      const v = new THREE.Vector3();
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k);
        v.y += 0.25;
        v.normalize();
        nrm.setXYZ(k, v.x, v.y, v.z);
      }
      parts.push(g);
    }
    return mergeGeometries(parts);
  }

  buildTrees(count) {
    const rnd = this.rnd;
    const crown = this.crownGeometry(26);
    const trunk = new THREE.CylinderGeometry(0.14, 0.24, 1, 7);
    trunk.translate(0, 0.5, 0);

    const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x4f453a, roughness: 0.95 }), count);
    const leaves = new THREE.MeshStandardMaterial({ map: foliageTexture(256), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
    const crowns = new THREE.InstancedMesh(crown, leaves, count * 2);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    let n = 0;
    let tries = 0;
    while (n < count && tries < count * 20) {
      tries++;
      // denser near the lot, sparse further out
      const r = 62 + Math.pow(rnd(), 1.6) * 360;
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (this.blocked(x, z, 3)) continue;
      const h = 3 + rnd() * 3.5;
      const cr = 1.6 + rnd() * 1.6;
      m.compose(new THREE.Vector3(x, 0, z), q.identity(), s.set(1, h, 1));
      trunks.setMatrixAt(n, m);
      this.solids.push({ type: 'pole', x, z, r: 0.22, h });
      for (let k = 0; k < 2; k++) {
        const ox = (rnd() - 0.5) * cr * 0.7;
        const oz = (rnd() - 0.5) * cr * 0.7;
        const sc = cr * (k ? 0.75 : 1);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
        m.compose(new THREE.Vector3(x + ox * k, h + cr * (0.55 + 0.5 * k), z + oz * k), q, s.set(sc, sc, sc));
        crowns.setMatrixAt(n * 2 + k, m);
        col.setHSL(0.24 + rnd() * 0.08, 0.26 + rnd() * 0.16, 0.27 + rnd() * 0.1);
        crowns.setColorAt(n * 2 + k, col);
      }
      n++;
    }
    trunks.count = n;
    crowns.count = n * 2;
    trunks.castShadow = crowns.castShadow = true;
    crowns.receiveShadow = true;
    trunks.name = 'tree-trunks';
    crowns.name = 'tree-crowns';
    this.group.add(trunks, crowns);
  }

  buildBuildings() {
    const rnd = this.rnd;
    const textures = [1, 2, 3, 4, 5].map((k) => facadeTexture(k * 17));
    const mats = textures.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 }));
    const byMat = mats.map(() => []);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rnd() * 0.08;
      const r = 480 + rnd() * 420;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (x > -30 && x < 30 && z > 0) continue; // keep the view down the access road open
      const w = 24 + rnd() * 40;
      const d = 20 + rnd() * 34;
      const h = 14 + Math.pow(rnd(), 2) * 90;
      const g = new THREE.BoxGeometry(w, h, d);
      // scale uvs so one texture tile = 8 floors x 8 windows (about 26 m)
      const uv = g.attributes.uv;
      const nrm = g.attributes.normal;
      for (let k = 0; k < uv.count; k++) {
        const horizontal = Math.abs(nrm.getY(k)) > 0.5;
        const span = Math.abs(nrm.getX(k)) > 0.5 ? d : w;
        if (horizontal) uv.setXY(k, 0, 0);
        else uv.setXY(k, (uv.getX(k) * span) / 26, (uv.getY(k) * h) / 26);
      }
      g.rotateY(-a);
      g.translate(x, h / 2, z);
      this.solids.push({ type: 'box', x, z, w, d, h, rot: -a });
      byMat[i % mats.length].push(g);
    }
    byMat.forEach((list, i) => {
      if (!list.length) return;
      // roofs get uv (0,0): a plain wall-coloured texel, which reads fine at this distance
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[i]);
      mesh.name = 'buildings';
      this.group.add(mesh);
      list.forEach((g) => g.dispose());
    });
  }

  buildHills() {
    const rnd = this.rnd;
    const mat = new THREE.MeshStandardMaterial({ color: 0x55704a, roughness: 1, flatShading: false });
    const geos = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rnd() * 0.2;
      const r = 1500 + rnd() * 500;
      const g = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(220 + rnd() * 260, 50 + rnd() * 90, 220 + rnd() * 260);
      g.translate(Math.cos(a) * r, -8, Math.sin(a) * r);
      geos.push(g);
    }
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.name = 'hills';
    this.group.add(mesh);
    geos.forEach((g) => g.dispose());
  }
}
