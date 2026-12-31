// Street furniture: lamps, traffic signs, trolley shelters, benches, bins, bollards.
// Everything goes into shared batches, so hundreds of objects cost a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch } from './geometry.js';
import { KERB, LOT, PLAN, ROAD, STREET, WALK, perimeterLamps } from './layout.js';
import { ROUND, SIGN_ROWS, signAtlas, signCell } from './signs.js';
import { makeCanvas } from './textures.js';
import { share, shine } from './ambience.js';

const TOP = KERB.height - 0.02; // sidewalk level
const STEEL = 0x8f959b;
const DARK = 0x33373b;

/** Boxes in the colour of warm light (red at its maximum, nearly as much green) are lamps: they shine at night. */
function glowing(material) {
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', 'if (vColor.r > 0.99 && vColor.g > 0.8) totalEmissiveRadiance += vColor * (0.25 + 5.0 * uNight);');
  };
  return material;
}

/** Two shared materials; the colour comes from the vertices. */
let materials = null;
export function propMaterials() {
  return (materials ??= {
    matte: glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.85 }),
  });
}

function wireTexture() {
  const c = makeCanvas(64);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.fillStyle = '#c9ced3';
  for (let i = 0; i < 4; i++) {
    g.fillRect(i * 16, 0, 4, 64);
    g.fillRect(0, i * 16, 64, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** A quad through four points, uvs in units of `tile` metres. */
function quad(a, b, c, d, tile = 0.2) {
  const [va, vb, vc, vd] = [a, b, c, d].map((p) => new THREE.Vector3(...p));
  const g = new THREE.BufferGeometry().setFromPoints([va, vb, vc, va, vc, vd]);
  const w = va.distanceTo(vb) / tile;
  const h = va.distanceTo(vd) / tile;
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, w, 0, w, h, 0, 0, w, h, 0, h], 2));
  g.computeVertexNormals();
  return g;
}

export class Props {
  /** @param batches {matte, metal} filled by several builders */
  constructor(batches, anisotropy, { empty = false } = {}) {
    this.b = batches;
    this.solids = [];
    this.signQuads = [];
    this.wires = [];
    this.glows = []; // where the lamps are, for the glare at night
    this.signMaterial = new THREE.MeshStandardMaterial({ map: signAtlas(anisotropy), alphaTest: 0.5, roughness: 0.45 });
    this.wireMaterial = new THREE.MeshStandardMaterial({ map: wireTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.35, metalness: 0.7 });
    if (empty) return; // only the tools, without the things around the first car park
    this.trolley = this.makeTrolley();

    this.lamps();
    this.signs();
    PLAN.cells.filter((c) => c.kind === 'trolleys').forEach((c) => this.shelter(c));
    this.sidewalkFurniture();
  }

  /** Lets `fn` put its things into other batches (one set per city block). */
  into(batches, fn) {
    const own = this.b;
    this.b = batches;
    fn();
    this.b = own;
  }

  // ---------------------------------------------------------------- lamps
  /** @param arms unit vectors of the directions it shines in */
  lamp(x, z, y, arms, h = 8) {
    const { matte, metal } = this.b;
    matte.pole(0x9b978f, x, y - 0.02, z, 0.27, 0.42, 12, 0.23);
    metal.pole(0x5b6167, x, y + 0.38, z, 0.095, h - 0.4, 10, 0.055);
    metal.pole(0x5b6167, x, y + 0.38, z, 0.13, 0.55, 10, 0.12);
    matte.box(0x3a3e42, x + 0.1, y + 0.62, z, 0.03, 0.2, 0.09);
    for (const [dx, dz] of arms) {
      const at = (r, up) => [x + dx * r, y + h + up, z + dz * r];
      metal.bar(0x5b6167, at(0, -0.35), at(0.55, 0.02), 0.035);
      metal.bar(0x5b6167, at(0.52, 0), at(1.35, 0.1), 0.035);
      const ry = Math.atan2(dx, dz);
      const tilt = -0.08;
      metal.box(0x4b5056, x + dx * 1.72, y + h + 0.07, z + dz * 1.72, 0.3, 0.07, 0.86, ry, tilt);
      metal.box(0x3b4045, x + dx * 1.6, y + h + 0.135, z + dz * 1.6, 0.2, 0.05, 0.44, ry, tilt);
      matte.box(0xfff6e2, x + dx * 1.76, y + h + 0.055, z + dz * 1.76, 0.24, 0.02, 0.68, ry, tilt);
      this.glows.push([x + dx * 1.76, y + h + 0.03, z + dz * 1.76]);
      shine(x + dx * 2.2, z + dz * 2.2, { h });
    }
    this.solids.push({ type: 'pole', x, z, r: 0.24, h });
  }

  lamps() {
    const lamp = (...a) => this.lamp(...a);
    for (const l of perimeterLamps()) lamp(l.x, l.z, TOP, [l.dir]);
    for (const l of PLAN.lamps) lamp(l.x, l.z, 0, [[0, 1], [0, -1]], 8.6);
    for (let z = LOT.depth / 2 + 18, i = 0; z < STREET.z - 14; z += 26, i++) {
      const s = i % 2 ? 1 : -1;
      lamp(s * (ROAD.half + 0.9), z, -0.03, [[-s, 0]]);
    }
    for (let x = 24; x < 130; x += 32) {
      for (const s of [-1, 1]) lamp(s * x, STREET.z + STREET.half + KERB.width + 0.6, TOP, [[0, -1]]);
    }
  }

  // ---------------------------------------------------------------- signs
  /** heading 0 faces south, towards drivers going north; it grows anticlockwise. */
  sign(names, x, z, heading, { y = TOP, h = 2.25, size = 0.62 } = {}) {
    const { matte, metal } = this.b;
    const list = [].concat(names);
    metal.pole(STEEL, x, y, z, 0.03, h + size * list.length + 0.04, 8);
    const [nx, nz] = [Math.sin(heading), Math.cos(heading)];
    list.forEach((name, i) => {
      const cy = y + h + size * (list.length - 1 - i) * 1.04 + size / 2;
      const d = 0.045;
      if (ROUND.has(name)) {
        const g = new THREE.CylinderGeometry(size / 2, size / 2, 0.02, 24);
        g.rotateX(Math.PI / 2);
        matte.add(g, 0x6d7276, x + nx * d, cy, z + nz * d, heading);
      } else if (name === 'giveway' || name === 'mainroad') {
        metal.box(STEEL, x + nx * d, cy - 0.02, z + nz * d, size * 0.45, 0.04, 0.02, heading);
      } else if (name.startsWith('bend')) {
        matte.box(0x6d7276, x + nx * d, cy - size * 0.34, z + nz * d, size * 0.96, size * 0.68, 0.02, heading);
      } else {
        matte.box(0x6d7276, x + nx * d, cy - size / 2, z + nz * d, size, size, 0.02, heading);
      }
      const [cx, row] = signCell(name);
      const q = new THREE.PlaneGeometry(size, size);
      const uv = q.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setXY(k, (cx + uv.getX(k)) / 4, 1 - (row + 1 - uv.getY(k)) / SIGN_ROWS);
      q.rotateY(heading);
      q.translate(x + nx * (d + 0.013), cy, z + nz * (d + 0.013));
      this.signQuads.push(q);
    });
    this.solids.push({ type: 'pole', x, z, r: 0.05, h });
  }

  signs() {
    const HD = LOT.depth / 2;
    const NORTH = STREET.z - STREET.half;
    const r = ROAD.half + KERB.width + 0.45;
    this.sign(['parking', 'speed10'], r, HD + 14, 0, { y: -0.05 });
    this.sign('crosswalk', r, HD + 10.4, 0, { y: -0.05 });
    this.sign('crosswalk', -r, HD + 5.2, Math.PI);
    this.sign('stop', -r, NORTH - 7.5, Math.PI, { y: -0.05 });
    for (const [x, face] of [[14.8, -Math.PI / 2], [19.2, Math.PI / 2]]) {
      this.sign('crosswalk', x, face < 0 ? STREET.z + STREET.half + 0.75 : NORTH - 0.75, face);
    }
    this.sign('speed40', -34, STREET.z + STREET.half + 0.75, -Math.PI / 2);
    this.sign('mainroad', 38, NORTH - 0.75, Math.PI / 2);
    this.sign('mainroad', -26, STREET.z + STREET.half + 0.75, -Math.PI / 2);
    for (const c of PLAN.cells) if (c.kind === 'accessible') this.sign('wheelchair', c.x, -HD - 0.15, 0, { h: 1.5, size: 0.42 });

    // one-way aisles: an arrow where you may turn in, "no entry" where cars come out
    PLAN.aisles.forEach((a, i) => {
      const island = PLAN.islands.filter((q) => Math.abs(q.z - PLAN.doubles[i].mid) < 0.1);
      for (const q of island) {
        const side = Math.sign(q.x);
        const entry = side !== a.dir; // cars enter on the side opposite to where they are going
        const name = entry ? (a.dir > 0 ? 'onewayRight' : 'onewayLeft') : 'noentry';
        const z = q.z - q.halfL + 0.55;
        // the arrow is read by drivers in the side lane, the ban by those who look into the aisle
        if (entry) this.sign(name, q.x + side * 0.2, z, side < 0 ? 0 : 0, { y: KERB.height, h: 1.55, size: 0.5 });
        else this.sign(name, q.x + side * 0.2, z, (side * Math.PI) / 2, { y: KERB.height, h: 1.55, size: 0.5 });
      }
    });
  }

  // ---------------------------------------------------------------- shopping trolleys
  makeTrolley() {
    const metal = new Batch();
    const matte = new Batch();
    const C = 0xb9bfc5;
    for (const s of [-1, 1]) {
      metal.bar(C, [s * 0.24, 0.13, -0.4], [s * 0.15, 0.13, 0.44], 0.013, 5);
      metal.bar(C, [s * 0.24, 0.13, -0.4], [s * 0.255, 0.99, -0.5], 0.014, 5);
      metal.bar(C, [s * 0.255, 0.92, -0.44], [s * 0.19, 0.86, 0.46], 0.009, 4);
      metal.bar(C, [s * 0.21, 0.45, -0.38], [s * 0.16, 0.52, 0.38], 0.008, 4);
      for (const [x, z] of [[0.24, -0.38], [0.15, 0.42]]) {
        const w = new THREE.CylinderGeometry(0.06, 0.06, 0.028, 10);
        w.rotateZ(Math.PI / 2);
        matte.add(w, 0x1b1c1e, s * x, 0.06, z);
      }
    }
    metal.bar(C, [-0.19, 0.86, 0.46], [0.19, 0.86, 0.46], 0.009, 4);
    const grip = new THREE.CylinderGeometry(0.019, 0.019, 0.54, 8);
    grip.rotateZ(Math.PI / 2);
    matte.add(grip, 0x1f8a4c, 0, 0.99, -0.5);
    matte.box(0x1f8a4c, 0, 0.9, -0.462, 0.42, 0.07, 0.012);
    const [A, B, D, E] = [[-0.25, 0.92, -0.44], [0.25, 0.92, -0.44], [0.19, 0.86, 0.46], [-0.19, 0.86, 0.46]];
    const [a, b, d, e] = [[-0.21, 0.45, -0.38], [0.21, 0.45, -0.38], [0.16, 0.52, 0.38], [-0.16, 0.52, 0.38]];
    const wire = mergeGeometries([quad(a, e, E, A), quad(d, b, B, D), quad(e, d, D, E), quad(b, a, A, B), quad(a, b, d, e)]);
    return { metal: metal.geometry(), matte: matte.geometry(), wire };
  }

  /** Nested trolleys: `n` of them, pushed together along their heading. */
  trolleyRow(x, z, heading, n, y = 0) {
    const [dx, dz] = [Math.sin(heading), Math.cos(heading)];
    for (let i = 0; i < n; i++) {
      const px = x + dx * i * 0.24;
      const pz = z + dz * i * 0.24;
      this.b.metal.stamp(this.trolley.metal, px, y, pz, heading);
      this.b.matte.stamp(this.trolley.matte, px, y, pz, heading);
      const w = this.trolley.wire.clone();
      w.rotateY(heading);
      w.translate(px, y, pz);
      this.wires.push(w);
    }
  }

  /** A roofed bay for trolleys that takes up one stall, open towards the aisle. */
  shelter(c) {
    const { matte, metal } = this.b;
    const [w, l, h] = [1.08, 2.2, 2.05];
    const cz = c.z + c.nose * 0.1;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 0, 1]) metal.pole(STEEL, c.x + sx * w, 0, cz + sz * l, 0.032, h, 8);
      for (const y of [0.35, 0.95]) metal.bar(STEEL, [c.x + sx * w, y, cz - l], [c.x + sx * w, y, cz + l], 0.024);
      metal.bar(STEEL, [c.x + sx * w, h, cz - l - 0.15], [c.x + sx * w, h, cz + l + 0.15], 0.03);
    }
    // arched roof in eight strips
    const pts = Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI * (0.12 + (0.76 * i) / 8);
      return [c.x - Math.cos(a) * 1.24, h - 0.34 + Math.sin(a) * 0.62];
    });
    for (let i = 0; i < 8; i++) {
      const [[xa, ya], [xb, yb]] = [pts[i], pts[i + 1]];
      const len = Math.hypot(xb - xa, yb - ya) + 0.004;
      matte.box(i % 2 ? 0xa9c4c6 : 0xb3cccd, (xa + xb) / 2, (ya + yb) / 2, cz, len, 0.012, 2 * l + 0.3, 0, 0, Math.atan2(yb - ya, xb - xa));
    }
    const heading = c.nose > 0 ? 0 : Math.PI;
    for (const sx of [-0.52, 0.02, 0.56]) this.trolleyRow(c.x + sx, cz - c.nose * (0.2 + 0.35 * Math.abs(sx)), heading, 7 - Math.round(Math.abs(sx) * 4));
    this.sign('carts', c.x + w, cz - c.nose * (l + 0.05), heading ? 0 : Math.PI, { y: 0, h: 2.1, size: 0.42 });
    this.solids.push({ type: 'box', x: c.x, z: cz + c.nose * 0.3, w: 2 * w + 0.06, d: 2 * l - 0.6, h: 1.1 });
  }

  // ---------------------------------------------------------------- benches, bins, bollards
  bench(x, z, heading, y = TOP) {
    const { matte, metal } = this.b;
    const b = new Batch();
    for (let i = 0; i < 4; i++) b.box(0x8a5a34, 0, 0.43, -0.17 + i * 0.115, 1.7, 0.032, 0.095);
    for (let i = 0; i < 3; i++) b.box(0x8a5a34, 0, 0.55 + i * 0.125, -0.27 - i * 0.026, 1.7, 0.1, 0.03, 0, -0.2);
    matte.stamp(b.geometry(), x, y, z, heading);
    const f = new Batch();
    for (const s of [-0.65, 0.65]) {
      f.box(DARK, s, 0, 0.1, 0.05, 0.43, 0.05);
      f.box(DARK, s, 0, -0.2, 0.05, 0.43, 0.05);
      f.box(DARK, s, 0.4, -0.03, 0.05, 0.035, 0.46);
      f.box(DARK, s, 0.42, -0.26, 0.045, 0.45, 0.03, 0, -0.2);
    }
    metal.stamp(f.geometry(), x, y, z, heading);
    this.solids.push({ type: 'box', x, z, w: 1.7, d: 0.55, h: 0.85, rot: heading });
  }

  bin(x, z, y = TOP) {
    const { matte, metal } = this.b;
    matte.pole(0x3d4a44, x, y, z, 0.2, 0.78, 14, 0.22);
    metal.pole(STEEL, x, y + 0.78, z, 0.232, 0.05, 14);
    matte.pole(0x101112, x, y + 0.825, z, 0.15, 0.012, 14);
    this.solids.push({ type: 'pole', x, z, r: 0.22, h: 0.85 });
  }

  bollard(x, z, y = TOP) {
    this.b.metal.pole(0xb4babf, x, y, z, 0.055, 0.86, 10);
    this.b.matte.pole(0xc3202a, x, y + 0.7, z, 0.0565, 0.09, 10);
    this.b.matte.pole(0x24272a, x, y + 0.86, z, 0.057, 0.035, 10, 0.045);
    this.solids.push({ type: 'pole', x, z, r: 0.06, h: 0.9 });
  }

  sidewalkFurniture() {
    const hw = LOT.width / 2 + KERB.width + WALK / 2 + 0.75;
    const hd = LOT.depth / 2 + KERB.width + WALK / 2 + 0.75;
    for (const s of [-1, 1]) {
      for (const z of [-11, 11]) {
        this.bench(s * hw, z, (-s * Math.PI) / 2);
        this.bin(s * hw, z + 1.5);
      }
      for (const x of [16, 33]) this.bench(s * x, hd, Math.PI);
      this.bin(s * 17.6, hd);
    }
    // no cars on the sidewalk in front of the shop
    for (let x = -11.7; x <= 11.7; x += 1.8) if (Math.abs(x) > 1.3) this.bollard(x, -LOT.depth / 2 - 0.62);
  }

  build(group) {
    const signs = new THREE.Mesh(mergeGeometries(this.signQuads), this.signMaterial);
    signs.name = 'signs';
    const wires = new THREE.Mesh(mergeGeometries(this.wires), this.wireMaterial);
    wires.name = 'trolley-wires';
    wires.castShadow = true;
    for (const m of [signs, wires]) {
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }
}
