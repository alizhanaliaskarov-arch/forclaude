// The country: two lanes of asphalt between gravel verges, fields of wheat and sunflowers that sway in the
// wind, hay bales, a windmill, a pond, poles with wires, and the wood along the road to the works.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, worldUV } from '../world/geometry.js';
import { streetUV } from '../world/groundMaps.js';
import { PAINT_Y } from '../world/Paving.js';
import { share } from '../world/ambience.js';
import { finish, fractalNoise, makeCanvas, mulberry32 } from '../world/textures.js';
import { FIELDS, MILL, VILLAGE_POND, inCountry, inField } from './country.js';
import { roadSolids, strip } from './HighwayScene.js';
import { BOX, DRIVES, STOP_LINE, TOWN4 } from './plan.js';
import { FIELD_ROAD, FOREST_ROAD, TRACKS, nearHighway } from './highway.js';

/** Asphalt and lines of the two roads. */
export function buildTracks(paving) {
  const white = (g) => paving.add('white', worldUV(g, 2.3));
  for (const r of TRACKS) {
    const [s0, s1] = [BOX, r.length - BOX];
    for (const [a, b] of [[-r.edge, -2.5], [-2.5, 0], [0, 2.5], [2.5, r.edge]]) {
      const g = strip(r, a, b, s0, s1, 0, 5);
      const p = g.attributes.position;
      const wear = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const { s, q } = r.near(p.getX(i), p.getZ(i));
        g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
        wear.set(streetUV(s, Math.max(-5.8, Math.min(5.8, q))), i * 2);
      }
      g.setAttribute('aWear', new THREE.BufferAttribute(wear, 2));
      paving.add('asphalt', g);
    }
    roadSolids(paving, r, s0, s1);
    for (const k of [-1, 1]) white(strip(r, k * 4.9 - 0.06, k * 4.9 + 0.06, s0 + 2, s1 - 2, PAINT_Y, 5));
    for (let s = STOP_LINE + 14; s < r.length - STOP_LINE - 14; s += 9) white(strip(r, -0.06, 0.06, s, s + 3, PAINT_Y, 3));
    for (let s = 30, i = 0; s < r.length - 30; s += 17, i++) {
      const p = r.at(s, i % 2 ? 2.8 : -2.8);
      paving.age([p.x - 2.6, p.z - 2.6, p.x + 2.6, p.z + 2.6], 45);
    }
  }
}

// ---------------------------------------------------------------- bare soil, gravel, stubble
const TONES = { wheat: 0xb08d49, sunflowers: 0x6b5a34, potatoes: 0x5f4530, stubble: 0xb89c5a, gravel: 0x9a9182 };

function soilTexture(size, anisotropy) {
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const n = fractalNoise(size, 6, 3601);
  const img = g.createImageData(size, size);
  const rnd = mulberry32(3602);
  for (let i = 0; i < size * size; i++) {
    const v = 150 + n[i] * 110 + (rnd() - 0.5) * 46;
    img.data.set([v, v * 0.985, v * 0.96, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  return finish(c, { srgb: true, anisotropy });
}

/** Everything bare on the ground, in one mesh. */
export function buildSoil(quality, anisotropy) {
  const parts = [];
  const colour = new THREE.Color();
  const add = (g, hex, y) => {
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    colour.set(hex);
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + y);
      g.attributes.uv.setXY(i, p.getX(i) / 3.5, p.getZ(i) / 3.5);
      colour.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  const flat = ([x0, z0, x1, z1], hex, y, step = 40) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) / step), Math.ceil((z1 - z0) / step));
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    add(g, hex, y);
  };
  for (const { rect, crop } of FIELDS) flat(rect, TONES[crop], -0.035);
  for (const r of DRIVES) flat(r, TONES.gravel, 0.045, 60);
  // the yard of the farm
  flat([0, -518.5, 50, -476], TONES.gravel, 0.045);
  for (const r of TRACKS) for (const k of [-1, 1]) add(strip(r, k > 0 ? 5.6 : -7.3, k > 0 ? 7.3 : -5.6, BOX, r.length - BOX, 0, 6), TONES.gravel, -0.03);
  const mat = new THREE.MeshStandardMaterial({ map: soilTexture(Math.min(512, quality.textureSize), anisotropy), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mesh = new THREE.Mesh(mergeGeometries(parts), mat);
  mesh.name = 'soil';
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// ---------------------------------------------------------------- crops
/** How a crop is painted and planted: metres covered by the picture, height, distance between rows and across them. */
const CROPS = {
  wheat: { wide: 2.4, high: 0.92, rows: 1.15, cross: 3.4 },
  sunflowers: { wide: 3.2, high: 1.75, rows: 1.9, cross: 3.6 },
  potatoes: { wide: 2.2, high: 0.46, rows: 1.5, cross: 0 },
};
const PAINT = {
  wheat(g, w, h, rnd) {
    for (let i = 0; i < 330; i++) {
      const x = rnd() * w;
      const top = h * (0.04 + rnd() * 0.26);
      const lean = (rnd() - 0.5) * w * 0.05;
      const v = 0.72 + rnd() * 0.4;
      g.strokeStyle = `rgb(${196 * v},${160 * v},${84 * v})`;
      g.lineWidth = w / 230;
      g.beginPath();
      g.moveTo(x, h);
      g.quadraticCurveTo(x, h * 0.5, x + lean, top);
      g.stroke();
      g.lineWidth = w / 82; // the ear
      g.strokeStyle = `rgb(${224 * v},${186 * v},${102 * v})`;
      g.beginPath();
      g.moveTo(x + lean, top);
      g.lineTo(x + lean * 1.25, top + h * 0.14);
      g.stroke();
    }
    g.fillStyle = 'rgb(150,120,62)';
    for (let i = 0; i < 140; i++) g.fillRect(rnd() * w, h * (0.55 + rnd() * 0.3), w / 120, h * 0.5);
  },
  sunflowers(g, w, h, rnd) {
    for (let i = 0; i < 9; i++) {
      const x = ((i + 0.3 + rnd() * 0.4) / 9) * w;
      const top = h * (0.13 + rnd() * 0.12);
      g.strokeStyle = '#5c7a35';
      g.lineWidth = w / 110;
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x, top);
      g.stroke();
      for (let k = 0; k < 8; k++) {
        const y = h * (0.34 + k * 0.085);
        const s = k % 2 ? 1 : -1;
        const v = 0.75 + rnd() * 0.4;
        g.fillStyle = `rgb(${84 * v},${124 * v},${48 * v})`;
        g.beginPath();
        g.ellipse(x + s * w * 0.045, y, w * 0.052, h * 0.05, s * 0.5, 0, 7);
        g.fill();
      }
      const r = h * 0.085;
      g.fillStyle = '#e8b51e';
      for (let k = 0; k < 15; k++) {
        const a = (k / 15) * 6.283;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r, top + Math.sin(a) * r, r * 0.62, r * 0.24, a, 0, 7);
        g.fill();
      }
      g.fillStyle = '#4a2f18';
      g.beginPath();
      g.arc(x, top, r * 0.72, 0, 7);
      g.fill();
    }
  },
  potatoes(g, w, h, rnd) {
    for (let i = 0; i < 150; i++) {
      const c = Math.floor(rnd() * 5);
      const x = ((c + 0.5) / 5) * w + (rnd() - 0.5) * w * 0.17;
      const v = 0.6 + rnd() * 0.6;
      g.fillStyle = `rgb(${70 * v},${112 * v},${48 * v})`;
      g.beginPath();
      g.ellipse(x, h * (0.26 + rnd() * 0.72), w * 0.026, h * 0.1, rnd() * 3, 0, 7);
      g.fill();
    }
  },
};

function cropMaterial(crop, size, anisotropy) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [size, size / 2];
  const g = c.getContext('2d');
  const rnd = mulberry32(3610 + crop.length);
  // three times side by side, so that nothing is cut off where the picture repeats
  const list = [];
  const chance = () => (list.push(rnd()), list.at(-1));
  let i = 0;
  PAINT[crop](g, c.width, c.height, chance);
  for (const s of [-1, 1]) {
    i = 0;
    g.save();
    g.translate(s * c.width, 0);
    PAINT[crop](g, c.width, c.height, () => list[i++]);
    g.restore();
  }
  const map = finish(c, { srgb: true, anisotropy });
  map.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    share(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float gust = sin(uTime * 1.3 + position.x * 0.11 + position.z * 0.07) + 0.5 * sin(uTime * 2.9 + position.x * 0.43 - position.z * 0.31);
        transformed.xz += vec2(0.05, 0.035) * gust * uv.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  m.customProgramCacheKey = () => 'crop';
  return m;
}

/** Rows of standing plants: one mesh per field. */
export function buildCrops(quality, anisotropy) {
  const materials = {};
  const spare = quality.name === 'high' ? 1 : 1.5; // fewer rows on a phone
  return FIELDS.filter((f) => CROPS[f.crop]).map(({ rect: [x0, z0, x1, z1], crop, alongX }) => {
    const { wide, high, rows, cross } = CROPS[crop];
    const [pos, uv, idx] = [[], [], []];
    const rnd = mulberry32(Math.round(x0 * 7 + z0));
    const card = (ax, az, bx, bz) => {
      const n = pos.length / 3;
      const u = rnd();
      const l = Math.hypot(bx - ax, bz - az) / wide;
      const h = high * (0.92 + rnd() * 0.16);
      pos.push(ax, -0.05, az, bx, -0.05, bz, bx, h, bz, ax, h, az);
      uv.push(u, 0, u + l, 0, u + l, 1, u, 1);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const line = (along, gap) => {
      if (!gap) return;
      // long rows are cut in pieces that the light and the fog can follow
      const [a0, a1, b0, b1] = along ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
      const cuts = Math.ceil((a1 - a0) / 30);
      for (let b = b0 + gap / 2; b < b1; b += gap) for (let k = 0; k < cuts; k++) {
        const [p, q] = [k, k + 1].map((i) => a0 + ((a1 - a0) * i) / cuts);
        if (along) card(p, b, q, b);
        else card(b, p, b, q);
      }
    };
    line(alongX, rows * spare);
    line(!alongX, cross * spare);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, (materials[crop] ??= cropMaterial(crop, quality.textureSize, anisotropy)));
    mesh.name = `crop-${crop}`;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  });
}

// ---------------------------------------------------------------- what stands there
/** Bales, the windmill's tower, poles and wires, posts, signs. @param props Props, writing into the batches of this place */
export function furnishCountry(props, panels) {
  const { matte, metal } = props.b;
  const { solids } = props;
  const rnd = mulberry32(3620);
  // bales on the stubble
  const [x0, z0, x1, z1] = FIELDS.find((f) => f.crop === 'stubble').rect;
  for (let i = 0; i < 46; i++) {
    const [x, z] = [x0 + 8 + rnd() * (x1 - x0 - 16), z0 + 8 + rnd() * (z1 - z0 - 16)];
    const turn = rnd() * 3.14;
    const g = new THREE.CylinderGeometry(0.78, 0.78, 1.25, 18);
    g.rotateZ(Math.PI / 2);
    matte.add(g, [0xc9a657, 0xbd9a4e, 0xd2b066][i % 3], x, 0.72, z, turn);
    for (const s of [-1, 1]) {
      const ring = new THREE.CylinderGeometry(0.5, 0.5, 0.02, 14);
      ring.rotateZ(Math.PI / 2);
      matte.add(ring, 0xa8873f, x + Math.cos(turn) * s * 0.63, 0.72, z - Math.sin(turn) * s * 0.63, turn);
    }
    solids.push({ type: 'box', x, z, w: 1.25, d: 1.5, h: 1.45, rot: turn });
  }

  mill(props);

  // reflector posts, power poles
  for (const r of TRACKS) {
    for (let s = 26; s < r.length - 24; s += 24) for (const k of [-1, 1]) {
      const p = r.at(s, k * 6.5);
      matte.box(0xf2f0e8, p.x, -0.06, p.z, 0.1, 0.95, 0.14, p.yaw);
      matte.box(0x1b1d20, p.x, 0.62, p.z, 0.11, 0.16, 0.15, p.yaw);
      matte.box(0xff7a2a, p.x, 0.66, p.z, 0.12, 0.08, 0.06, p.yaw);
    }
    const q = r === FIELD_ROAD ? -13.5 : 11.5;
    const n = Math.round((r.length - 50) / 42);
    let last = null;
    for (let i = 0; i <= n; i++) {
      const p = r.at(25 + ((r.length - 50) * i) / n, q);
      if (inField(p.x, p.z, 0.5) || (r === FOREST_ROAD && p.x > TOWN4.x0 - 24)) {
        last = null;
        continue;
      }
      matte.pole(0x6f5a44, p.x, -0.06, p.z, 0.15, 8.2, 8, 0.11);
      solids.push({ type: 'pole', x: p.x, z: p.z, r: 0.17, h: 8 });
      const side = [Math.cos(p.yaw), -Math.sin(p.yaw)];
      matte.box(0x6f5a44, p.x, 7.45, p.z, 1.7, 0.12, 0.12, p.yaw);
      const tips = [-0.75, 0, 0.75].map((e) => [p.x + side[0] * e, e ? 7.72 : 8.3, p.z + side[1] * e]);
      for (const t of tips) matte.pole(0xe9e6dc, t[0], t[1] - 0.17, t[2], 0.045, 0.17, 6);
      if (last) for (let k = 0; k < 3; k++) {
        const [a, b] = [last[k], tips[k]];
        const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 3.6 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
        for (let j = 0; j < 6; j++) metal.bar(0x2a2c2e, at(j / 6), at((j + 1) / 6), 0.014, 3);
      }
      last = tips;
    }
  }
  // names and arrows
  const board = (r, s, k, name, w = 2.46, h = 1.22) => {
    const p = r.at(s, k * 7.9);
    const face = p.yaw + (k > 0 ? Math.PI : 0);
    const [ux, uz] = [Math.cos(face), -Math.sin(face)];
    for (const e of [-1, 1]) metal.pole(0x8f959b, p.x + ux * e * w * 0.37, -0.06, p.z + uz * e * w * 0.37, 0.04, 1.75 + h, 8);
    matte.box(0x5a6066, p.x + Math.sin(face) * 0.06, 1.73, p.z + Math.cos(face) * 0.06, w + 0.04, h + 0.04, 0.04, face);
    panels.add(name, p.x + Math.sin(face) * 0.09, 1.75 + h / 2, p.z + Math.cos(face) * 0.09, w, h, face);
    solids.push({ type: 'pole', x: p.x, z: p.z, r: 0.1, h: 2.5 });
  };
  const [L, M] = TRACKS.map((r) => r.length);
  board(FIELD_ROAD, 48, -1, 'town5');
  board(FIELD_ROAD, L - 44, 1, 'town1');
  board(FIELD_ROAD, L - 62, -1, 'toVillage');
  board(FOREST_ROAD, 50, -1, 'town5');
  board(FOREST_ROAD, M - 42, 1, 'town4');
  board(FOREST_ROAD, 74, 1, 'toWorks');
  board(FOREST_ROAD, M - 74, -1, 'toVillage');
  for (const [r, s, k, name] of [[FIELD_ROAD, L - 30, -1, 'speed60'], [FIELD_ROAD, 34, 1, 'speed60'], [FIELD_ROAD, 62, -1, 'speed40'], [FOREST_ROAD, 34, 1, 'speed60'], [FOREST_ROAD, 64, -1, 'speed40'], [FOREST_ROAD, M - 30, -1, 'speed60']]) {
    const p = r.at(s, k * 7.2);
    props.sign(name, p.x, p.z, p.yaw + (k > 0 ? Math.PI : 0), { y: -0.06 });
  }
  yards(props);
}

function yards(props) {
  const { matte, metal } = props.b;
  const { solids } = props;
  // the well on the shop's lawn
  const [wx, wz] = [-98, -536];
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
    matte.box(0x7a5230, wx + s * 0.62, k * 0.22, wz, 0.18, 0.2, 1.5);
    matte.box(0x8a5c34, wx, 0.1 + k * 0.22, wz + s * 0.62, 1.5, 0.2, 0.18);
  }
  for (const s of [-1, 1]) matte.box(0x6e4a2e, wx + s * 0.72, 0, wz, 0.14, 2.3, 0.14);
  matte.bar(0x8a5c34, [wx - 0.72, 1.45, wz], [wx + 0.72, 1.45, wz], 0.12, 10);
  metal.bar(0x3a3e42, [wx + 0.72, 1.45, wz], [wx + 1.05, 1.45, wz], 0.03);
  matte.box(0x3f5a48, wx, 2.28, wz + 0.5, 2.1, 0.06, 1.3, 0, 0.62);
  matte.box(0x3f5a48, wx, 2.28, wz - 0.5, 2.1, 0.06, 1.3, 0, -0.62);
  solids.push({ type: 'box', x: wx, z: wz, w: 1.6, d: 1.6, h: 1.2 });
  for (const [x, z, face] of [[-113, -536.4, 0], [-139, -536.4, 0], [-94, -533, Math.PI / 2]]) props.bench(x, z, face, 0.03);

  // the water tower of the farm: a slim steel tube with a wide head
  const [tx, tz] = [8, -454];
  metal.pole(0x8f9a9f, tx, 0, tz, 0.75, 9, 20);
  metal.pole(0x8f9a9f, tx, 9, tz, 0.75, 1.3, 20, 1.55);
  metal.pole(0x8f9a9f, tx, 10.3, tz, 1.55, 3.4, 20);
  metal.pole(0x7d888d, tx, 13.7, tz, 1.6, 0.9, 20, 0.15);
  for (let i = 0; i < 30; i++) metal.box(0x5b6167, tx, 0.4 + i * 0.42, tz + (i < 21 ? 0.86 : 1.66), 0.42, 0.035, 0.035);
  solids.push({ type: 'pole', x: tx, z: tz, r: 0.9, h: 14 });

  // a tractor with its trailer in the yard of the farm
  tractor(props, 18, -498, 1.9);
  // greenhouses in the garden
  for (const x of [-47, -41.5]) {
    const arch = Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 1.7, Math.sin((i / 8) * Math.PI) * 2.1]);
    for (let k = 0; k <= 6; k++) for (let i = 1; i < 9; i++) metal.bar(0xd9dde0, [x + arch[i - 1][0], arch[i - 1][1], -476 + k * 2], [x + arch[i][0], arch[i][1], -476 + k * 2], 0.03, 5);
    const pos = [];
    for (let i = 1; i < 9; i++) {
      const [a, b] = [arch[i - 1], arch[i]];
      pos.push(a[0], a[1], 0, a[0], a[1], 12, b[0], b[1], 12, a[0], a[1], 0, b[0], b[1], 12, b[0], b[1], 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    matte.add(g, 0xcfe0dc, x, 0, -476);
    solids.push({ type: 'box', x, z: -470, w: 3.4, d: 12, h: 2 });
  }
}

function tractor(props, x, z, turn) {
  const b = new Batch();
  const [blue, dark] = [0x2a6fb0, 0x1c1e20];
  b.box(blue, 0, 0.85, 0.95, 0.72, 0.75, 1.75);
  b.box(0xe9ecee, 0, 0.95, 1.84, 0.62, 0.55, 0.05);
  b.box(dark, 0, 0.65, 0.2, 0.5, 0.35, 2.9);
  b.box(blue, 0, 0.95, -0.55, 1.35, 0.75, 1.25);
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(blue, s * 0.62, 1.65, -0.55 + e * 0.58, 0.07, 1, 0.07);
  b.box(0x9fb3bd, 0, 1.68, 0.05, 1.18, 0.9, 0.02);
  b.box(0xf1efe8, 0, 2.62, -0.55, 1.45, 0.1, 1.45);
  b.pole(dark, 0.24, 1.6, 1.35, 0.05, 0.95, 8);
  const wheel = (wx, wz, r, w) => {
    const tyre = new THREE.CylinderGeometry(r, r, w, 24);
    tyre.rotateZ(Math.PI / 2);
    b.add(tyre, dark, wx, r, wz);
    const rim = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.03, 16);
    rim.rotateZ(Math.PI / 2);
    b.add(rim, 0xd8a52e, wx, r, wz);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      b.box(dark, wx, r + Math.cos(a) * r - 0.04, wz + Math.sin(a) * r, w, 0.08, 0.07, 0, a);
    }
  };
  for (const s of [-1, 1]) {
    wheel(s * 0.82, -0.7, 0.78, 0.42);
    wheel(s * 0.7, 1.45, 0.42, 0.24);
    b.box(blue, s * 0.84, 1.58, -0.7, 0.5, 0.06, 1.2);
    wheel(s * 0.95, -3.9, 0.42, 0.26);
  }
  b.box(0x5a4a38, 0, 0.75, -3.6, 1.95, 0.1, 3.3);
  for (const s of [-1, 1]) b.box(0x7a5a3a, s * 0.96, 0.85, -3.6, 0.06, 0.6, 3.3);
  for (const s of [-1, 1]) b.box(0x7a5a3a, 0, 0.85, -3.6 + s * 1.63, 1.95, 0.6, 0.06);
  b.box(0xc9a657, 0, 0.95, -3.6, 1.8, 0.75, 3.1);
  b.bar(dark, [0, 0.62, -1.2], [0, 0.72, -2], 0.05);
  props.b.matte.stamp(b.geometry(), x, 0, z, turn);
  const at = (l) => [x + Math.sin(turn) * l, z + Math.cos(turn) * l];
  for (const [l, d, w] of [[0.35, 3.3, 2.1], [-3.6, 3.4, 2.2]]) props.solids.push({ type: 'box', x: at(l)[0], z: at(l)[1], w, d, h: 1.7, rot: turn });
}

/** The tower; its sails are made by buildSails(). */
function mill({ b: { matte }, solids }) {
  const { x, z, r } = MILL;
  matte.pole(0x9a948a, x, -0.06, z, r + 0.25, 1, 8);
  const rows = 15;
  for (let k = 0; k < rows; k++) { // boards that overlap, eight sides
    const [a, b] = [k, k + 1].map((i) => r - (r - 1.95) * (i / rows));
    matte.pole(k % 2 ? 0x7f6a50 : 0x776248, x, 0.9 + k * 0.6, z, a + 0.07, 0.62, 8, b);
  }
  const top = 0.9 + rows * 0.6;
  matte.pole(0x5a4a38, x, top, z, 2.2, 0.25, 8);
  matte.pole(0x4f4334, x, top + 0.25, z, 2.15, 1.9, 8, 0.25);
  matte.box(0x4a3826, x, 0.9, z + r - 0.22, 1.1, 2.1, 0.2, 0, -0.14);
  for (const [y, k] of [[4.2, 0.72], [7, 0.44]]) {
    matte.box(0xf4f1e8, x, y, z + 1.95 + (r - 1.95) * k - 0.2, 0.9, 0.9, 0.12, 0, -0.14);
    matte.box(0x2a333a, x, y + 0.12, z + 1.95 + (r - 1.95) * k - 0.14, 0.66, 0.66, 0.1, 0, -0.14);
  }
  matte.bar(0x4a3826, [x, top - 0.2, z], [x, top + 0.1, z + 3.5], 0.16, 8);
  solids.push({ type: 'pole', x, z, r: r + 0.2, h: 9 });
}

/** Four sails that turn slowly. */
export function buildSails(material) {
  const b = new Batch();
  b.box(0x3a2c1e, 0, -0.35, 0, 0.7, 0.7, 0.4);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const at = (x, y) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    const beam = (x0, y0, x1, y1, r, z = 0) => b.bar(0x6e5a42, [...at(x0, y0), z], [...at(x1, y1), z], r, 5);
    beam(0, 0, 0, 7.4, 0.1);
    beam(1.55, 1.5, 1.55, 7.3, 0.045);
    for (let y = 1.5; y < 7.4; y += 0.64) beam(-0.25, y, 1.55, y, 0.035);
    const cloth = new THREE.PlaneGeometry(1.5, 5.6);
    cloth.translate(0.8, 4.4, -0.06);
    cloth.rotateZ(a);
    b.add(cloth.clone(), 0xe6dcc4);
    cloth.rotateY(0);
    const idx = cloth.index.array;
    for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
    cloth.attributes.normal.array.forEach((_, k, l) => (l[k] = -l[k]));
    b.add(cloth, 0xd6ccb4);
  }
  const mesh = b.mesh(material, 'sails');
  mesh.matrixAutoUpdate = true;
  mesh.position.set(MILL.x, 9.95, MILL.z + 3.55);
  return mesh;
}

export function pondWater() {
  const { x, z, a, b } = VILLAGE_POND;
  const g = new THREE.CircleGeometry(1, 48);
  g.rotateX(-Math.PI / 2);
  g.scale(a, 1, b);
  g.translate(x, -0.02, z);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1d3a3c, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.name = 'village-pond';
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  return m;
}
/** Reeds and stones around the pond, and what keeps a car out of it. */
export function furnishPond({ b: { matte }, solids }) {
  const rnd = mulberry32(3630);
  const { x, z, a, b } = VILLAGE_POND;
  for (let i = 0; i < 260; i++) {
    const t = rnd() * 6.283;
    const k = 0.93 + rnd() * 0.12;
    const [px, pz, h] = [x + Math.cos(t) * a * k, z + Math.sin(t) * b * k, 0.8 + rnd() * 0.9];
    if (Math.sin(t * 3) < -0.1) continue;
    matte.bar(rnd() < 0.7 ? 0x6f8a45 : 0x8a9450, [px, -0.1, pz], [px + (rnd() - 0.5) * 0.4, h, pz + (rnd() - 0.5) * 0.4], 0.022, 3);
  }
  for (let i = 0; i < 34; i++) {
    const t = (i / 34) * 6.283;
    const s = 0.25 + rnd() * 0.4;
    matte.add(new THREE.IcosahedronGeometry(s, 0), [0x8d8a82, 0x7a776f, 0x9c978c][i % 3], x + Math.cos(t) * (a + 0.5), 0, z + Math.sin(t) * (b + 0.5), rnd() * 6);
  }
  for (let i = 0; i < 16; i++) {
    const t = ((i + 0.5) / 16) * 6.283;
    solids.push({ type: 'pole', x: x + Math.cos(t) * (a - 2.4), z: z + Math.sin(t) * (b - 2.4), r: 3.4, h: 0.7 });
  }
}

/** Avenue along the road through the fields, the wood along the other one. @param share 0..1 */
export function countryTrees(share) {
  const rnd = mulberry32(3640);
  const out = [];
  const ok = (x, z, gap) => !nearHighway(x, z, 3.2) && !inCountry(x, z, 2) && !out.some((t) => Math.hypot(t.x - x, t.z - z) < gap);
  for (let s = 34, i = 0; s < FIELD_ROAD.length - 32; s += 14, i++) for (const k of [-1, 1]) {
    const p = FIELD_ROAD.at(s + k * 2, k * 10.2);
    if ((i * 7 + k) % 9 && ok(p.x, p.z, 4)) out.push({ x: p.x, z: p.z, h: 2.5 + rnd() * 0.6, crown: 1.35 + rnd() * 0.35, tall: true });
  }
  const goal = out.length + Math.round(500 * share);
  for (let n = 0; out.length < goal && n < 9000; n++) {
    const s = 250 + rnd() * (FOREST_ROAD.length - 330);
    const q = (rnd() < 0.5 ? -1 : 1) * (12.5 + rnd() ** 1.35 * 74);
    const p = FOREST_ROAD.at(s, q);
    if (p.x > TOWN4.x0 - 26 || !ok(p.x, p.z, 4.6)) continue;
    const tall = rnd() < 0.55;
    out.push(tall ? { x: p.x, z: p.z, h: 2.6 + rnd() * 1.6, crown: 1.3 + rnd() * 0.6, tall } : { x: p.x, z: p.z, h: 3.4 + rnd() * 3, crown: 2 + rnd() * 1.4 });
  }
  // willows at the pond, a windbreak between two fields
  for (let i = 0; i < 9; i++) {
    const t = i * 0.7 + 0.2;
    out.push({ x: VILLAGE_POND.x + Math.cos(t) * 26, z: VILLAGE_POND.z + Math.sin(t) * 18, h: 2.2 + rnd(), crown: 2.2 + rnd() * 0.6 });
  }
  for (let z = -424; z < -228; z += 9) out.push({ x: 98 + (rnd() - 0.5) * 2, z, h: 2.6 + rnd(), crown: 1.3 + rnd() * 0.5, tall: rnd() < 0.6 });
  return out.filter((t) => !nearHighway(t.x, t.z, 2.5));
}
