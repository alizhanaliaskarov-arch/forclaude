// Apartment blocks around the car park, a hazy skyline further out and hills on the horizon.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCKS } from './layout.js';
import { DIR, TOWN2, TOWN3, TOWN4, inEast, inWest } from '../city/plan.js';
import { HIGHWAY } from '../city/highway.js';
import { share, shine } from './ambience.js';
import { canopyTexture, finish, fractalNoise, makeCanvas, mulberry32, woodTexture } from './textures.js';

export const CELL = 3; // metres per facade cell, both ways
const GRID = 4; // cells per side of the atlas
export const WALLS = [0xe6dcc8, 0xd5d9dc, 0xe2c9ae, 0xcfd8cd, 0xdcd3c9, 0xc9b6a4];

/** 16 facade cells: windows with different curtains, balcony doors, stair windows, plain wall, entrance. */
let facade = null;
/** The wall of flats with its windows: one material for everybody. */
export const facadeMaterial = (size, anisotropy) => (facade ??= litWindows(new THREE.MeshStandardMaterial({ ...facadeAtlas(size, anisotropy), vertexColors: true, roughness: 1, metalness: 0 })));

function facadeAtlas(size, anisotropy) {
  const rnd = mulberry32(300);
  const S = size / GRID;
  const col = makeCanvas(size);
  const g = col.getContext('2d');
  const rough = makeCanvas(size);
  const r = rough.getContext('2d');
  const noise = fractalNoise(256, 4, 301);
  g.fillStyle = '#e9e6e0';
  g.fillRect(0, 0, size, size);
  r.fillStyle = '#e8e8e8';
  r.fillRect(0, 0, size, size);
  const u = S / 100; // 1 u = 3 cm
  const pane = (x, y, w, h, kind) => {
    // frame, then glass with sky in the upper part, then whatever hangs behind it
    g.fillStyle = '#f4f3ef';
    g.fillRect(x - 2.5 * u, y - 2.5 * u, w + 5 * u, h + 5 * u);
    const s = g.createLinearGradient(0, y, 0, y + h);
    s.addColorStop(0, '#5d7387');
    s.addColorStop(0.55, '#34434f');
    s.addColorStop(1, '#222b33');
    g.fillStyle = s;
    g.fillRect(x, y, w, h);
    if (kind === 'curtain') {
      for (const side of [0, 1]) {
        const cw = w * (0.2 + rnd() * 0.16);
        const cx = side ? x + w - cw : x;
        g.fillStyle = ['#d8cdbb', '#c7b8a4', '#b9c2c6', '#cdb7ad'][Math.floor(rnd() * 4)];
        g.globalAlpha = 0.8;
        g.fillRect(cx, y, cw, h);
        g.fillStyle = 'rgba(0,0,0,0.16)';
        for (let i = 0; i < 4; i++) g.fillRect(cx + (i * cw) / 4, y, cw / 9, h);
        g.globalAlpha = 1;
      }
    } else if (kind === 'blind') {
      const bh = h * (0.3 + rnd() * 0.5);
      g.fillStyle = '#cfccc4';
      g.globalAlpha = 0.85;
      g.fillRect(x, y, w, bh);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(0,0,0,0.2)';
      for (let yy = y; yy < y + bh; yy += 3.2 * u) g.fillRect(x, yy, w, 0.8 * u);
    } else if (kind === 'lit') {
      g.fillStyle = 'rgba(255,214,140,0.5)';
      g.fillRect(x, y, w, h);
    }
    g.fillStyle = 'rgba(0,0,0,0.3)'; // shade of the reveal
    g.fillRect(x, y, w, 3 * u);
    g.fillRect(x, y, 2 * u, h);
    r.fillStyle = '#1c1c1c';
    r.fillRect(x, y, w, h);
  };
  const bars = (x, y, w, h, xs, ys = []) => {
    g.fillStyle = '#f4f3ef';
    r.fillStyle = '#d0d0d0';
    for (const k of xs) for (const c of [g, r]) c.fillRect(x + w * k - 1.3 * u, y, 2.6 * u, h);
    for (const k of ys) for (const c of [g, r]) c.fillRect(x, y + h * k - 1.2 * u, w, 2.4 * u);
  };
  const sill = (x, y, w) => {
    g.fillStyle = '#c9c5bc';
    g.fillRect(x - 4 * u, y, w + 8 * u, 3 * u);
    g.fillStyle = 'rgba(60,50,40,0.22)';
    g.fillRect(x - 3 * u, y + 3 * u, w + 6 * u, 3 * u);
  };
  const kinds = ['curtain', 'blind', 'plain', 'curtain', 'curtain', 'blind', 'lit', 'plain'];
  for (let i = 0; i < 16; i++) {
    g.save();
    r.save();
    for (const c of [g, r]) c.translate((i % GRID) * S, Math.floor(i / GRID) * S);
    g.fillStyle = 'rgba(70,62,54,0.35)'; // joints between the wall panels
    g.fillRect(0, 0, S, 1.4 * u);
    g.fillRect(0, 0, 1.2 * u, S);
    if (i < 8) {
      const w = i % 2 ? 46 * u : 58 * u;
      pane((S - w) / 2, 24 * u, w, 48 * u, kinds[i]);
      bars((S - w) / 2, 24 * u, w, 48 * u, i % 2 ? [0.5] : [0.33, 0.67], i % 3 ? [] : [0.28]);
      sill((S - w) / 2, 74.5 * u, w);
      if (i === 3 || i === 5) { // air conditioner beside the window
        g.fillStyle = '#dcdcd8';
        g.fillRect(80 * u, 56 * u, 17 * u, 14 * u);
        g.fillStyle = '#8a8c8c';
        g.beginPath();
        g.arc(87 * u, 63 * u, 5 * u, 0, 7);
        g.fill();
      }
    } else if (i < 12) {
      pane(16 * u, 20 * u, 24 * u, 72 * u, kinds[i - 8]); // balcony door and window
      pane(44 * u, 20 * u, 40 * u, 46 * u, kinds[i - 7]);
      bars(44 * u, 20 * u, 40 * u, 46 * u, [0.5]);
    } else if (i === 12) {
      pane(38 * u, 14 * u, 24 * u, 64 * u, 'plain'); // stairwell
      bars(38 * u, 14 * u, 24 * u, 64 * u, [0.5], [0.33, 0.66]);
    } else if (i === 14) {
      g.fillStyle = '#5c4a3c'; // entrance
      g.fillRect(28 * u, 24 * u, 44 * u, 76 * u);
      pane(34 * u, 32 * u, 14 * u, 40 * u, 'plain');
      pane(52 * u, 32 * u, 14 * u, 40 * u, 'plain');
    } else if (i === 15) {
      g.fillStyle = 'rgba(90,84,78,0.55)'; // plinth
      g.fillRect(0, 0, S, S);
      pane(34 * u, 40 * u, 32 * u, 16 * u, 'plain');
    }
    g.restore();
    r.restore();
  }
  // rain streaks and uneven plaster
  const img = g.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = noise[((y >> 1) % 256) * 256 + ((x * 2) % 256)];
      const k = 0.9 + n * 0.2;
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) img.data[i + c] *= k;
    }
  }
  g.putImageData(img, 0, 0);
  return { map: finish(col, { srgb: true, anisotropy }), roughnessMap: finish(rough, { anisotropy }) };
}

/**
 * Lights behind the windows at night. Glass is where the roughness map is dark; the attribute `aGlow`
 * says what is behind it: below 1 a flat (its own number, so some are lit and some are not), 2 a shop,
 * which is always lit, 3 a sign that shines as a whole.
 */
export function litWindows(material) {
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = aGlow;
        #ifdef USE_INSTANCING
          if (aGlow < 1.0) vGlow = fract(aGlow + instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071); // not the same windows in every copy
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform float uWindows;\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', `
        vec3 behind = texture2D(map, vMapUv).rgb;
        if (vGlow > 2.5) totalEmissiveRadiance += behind * behind * 2.6 * uNight;
        else {
          float pane = 1.0 - smoothstep(0.12, 0.3, texelRoughness.g);
          if (vGlow > 1.5) totalEmissiveRadiance += (behind * 1.9 + 0.12) * vec3(1.0, 0.8, 0.55) * pane * uNight;
          else if (vGlow < uWindows) {
            float kind = fract(vGlow * 91.7);
            vec3 lamp = kind < 0.62 ? vec3(1.0, 0.63, 0.3) : kind < 0.9 ? vec3(1.0, 0.84, 0.62) : vec3(0.5, 0.68, 1.0);
            totalEmissiveRadiance += (behind * 1.15 + 0.17) * lamp * pane * (0.55 + 0.9 * fract(vGlow * 37.3));
          }
        }`);
  };
  return material;
}

export class Quads {
  constructor() {
    this.glow = [];
    this.rnd = mulberry32(4711);
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.c = new THREE.Color();
  }

  /** Wall cell: lower left corner p, direction along the wall (ux, uz), size w x h, outward normal n. */
  cell(p, [ux, uz], w, h, n, index, hex, inset = 0.002) {
    const [cx, cy] = [index % GRID, Math.floor(index / GRID)];
    const at = (a, b) => [p[0] + ux * a, p[1] + b, p[2] + uz * a];
    const quad = [[0, 0], [w, 0], [w, h], [0, 0], [w, h], [0, h]];
    this.c.set(hex);
    const glow = this.rnd() * 0.999;
    for (const [a, b] of quad) {
      this.glow.push(glow);
      this.pos.push(...at(a, b));
      this.nor.push(n[0], 0, n[1]);
      const u = inset + (a / w) * (1 - 2 * inset);
      const v = inset + (b / h) * (1 - 2 * inset);
      this.uv.push((cx + u) / GRID, 1 - (cy + 1 - v) / GRID);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  /** Wall panel with a free piece of the texture: uv = [u0, v0, u1, v1], v growing upwards. */
  panel(p, [ux, uz], w, h, n, [u0, v0, u1, v1], hex) {
    this.c.set(hex);
    // see the atlas in city/Buildings.js: shop windows at the top, signs at the bottom, offices between
    const [shop, sign] = [v0 > 0.74, v1 < 0.32];
    const glow = shop ? 2 : sign ? 3 : this.rnd() * 0.999;
    if (shop) shine(p[0] + (ux * w) / 2 + n[0] * 2.4, p[2] + (uz * w) / 2 + n[1] * 2.4, { power: 0.05 * w, h: 3.2, color: [1, 0.82, 0.6] });
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      this.glow.push(glow);
      this.pos.push(p[0] + ux * a * w, p[1] + b * h, p[2] + uz * a * w);
      this.nor.push(n[0], 0, n[1]);
      this.uv.push(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    return g;
  }
}

export class City {
  constructor(quality, anisotropy, b) {
    this.group = new THREE.Group();
    this.group.name = 'city';
    this.solids = [];
    this.b = b;
    this.rnd = mulberry32(555);
    this.facade = facadeMaterial(quality.textureSize, anisotropy);

    const walls = new Quads();
    BLOCKS.forEach((k, i) => this.block(walls, k, WALLS[i % WALLS.length]));
    this.skyline(walls);
    const mesh = new THREE.Mesh(walls.geometry(), this.facade);
    mesh.name = 'facades';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    this.hills();
    this.woods(quality);
  }

  /** The same into other batches (of one city block). */
  blockInto(batches, ...args) {
    const own = this.b;
    this.b = batches;
    this.block(...args);
    this.b = own;
  }

  /** A slab of flats with balconies, stairwells, entrances and a roof. */
  block(walls, { x, z, w, d, floors, side: front }, wall) {
    const { rnd } = this;
    const { matte, metal } = this.b;
    const cols = Math.round(w / CELL);
    const ends = Math.round(d / CELL);
    const cw = w / cols;
    const cd = d / ends;
    const base = 0.9; // plinth
    const H = base + floors * CELL;
    // local frame: a runs along the long side, b across it
    const dirB = DIR[front]; // where the entrances look
    const dirA = [dirB[1], -dirB[0]];
    const at = (a, b) => [x + dirA[0] * a + dirB[0] * b, z + dirA[1] * a + dirB[1] * b];
    const neg = ([p, q]) => [-p, -q];
    const ry = Math.atan2(dirB[0], dirB[1]);
    const box = (kind, color, a, y, b, sa, h, sb) => {
      const [px, pz] = at(a, b);
      this.b[kind].box(color, px, y, pz, sa, h, sb, ry);
    };
    const accent = [0xb4634a, 0x6f8f9f, 0x7f9a6a, 0xc09552, 0x8a7f95][Math.floor(rnd() * 5)];
    for (const side of [1, -1]) {
      // walking along the wall with the outside on the right keeps the faces turned outwards
      const dir = side > 0 ? dirA : neg(dirA);
      const n = side > 0 ? dirB : neg(dirB);
      for (let c = 0; c < cols; c++) {
        const a0 = side > 0 ? -w / 2 + c * cw : w / 2 - c * cw;
        const [px, pz] = at(a0, (side * d) / 2);
        const stair = c % 7 === 3;
        const balcony = c % 7 === 1 || c % 7 === 5;
        walls.cell([px, 0, pz], dir, cw, base, n, 15, 0xb7b2aa);
        for (let f = 0; f < floors; f++) {
          let cell = Math.floor(rnd() * 8);
          if (stair) cell = f === 0 && side > 0 ? 14 : 12;
          else if (balcony) cell = 8 + Math.floor(rnd() * 4);
          walls.cell([px, base + f * CELL, pz], dir, cw, CELL, n, cell, stair ? accent : wall);
          if (balcony) {
            const am = a0 + (side * cw) / 2;
            const out = (side * d) / 2 + side * 0.62;
            const y = base + f * CELL + 0.12;
            box('matte', 0xcfcbc2, am, y - 0.14, out, cw - 0.1, 0.14, 1.24);
            box('matte', rnd() < 0.75 ? accent : 0xd9d6ce, am, y + 0.04, out + side * 0.6, cw - 0.1, 0.95, 0.05);
            for (const e of [-1, 1]) box('matte', 0xd9d6ce, am + (e * (cw - 0.14)) / 2, y + 0.04, out, 0.05, 0.95, 1.2);
            if (rnd() < 0.3) box('matte', 0x55656f, am, y + 1.0, out + side * 0.59, cw - 0.14, 1.5, 0.04); // glazed in
          }
        }
        if (stair && side > 0) {
          const am = a0 + cw / 2;
          box('matte', 0x9b978f, am, base + 2.45, d / 2 + 0.8, cw, 0.14, 1.7);
          box('matte', 0xa8a49b, am, 0, d / 2 + 0.75, 2.0, 0.45, 1.5);
          box('matte', 0xa8a49b, am, 0, d / 2 + 1.65, 2.0, 0.22, 0.4);
          for (const e of [-1, 1]) {
            const [qx, qz] = at(am + e * 1.2, d / 2 + 1.5);
            metal.pole(0x7a8086, qx, 0, qz, 0.05, base + 2.45, 6);
          }
        }
      }
      // gable walls
      const gdir = side > 0 ? neg(dirB) : dirB;
      const gn = side > 0 ? dirA : neg(dirA);
      for (let c = 0; c < ends; c++) {
        const [px, pz] = at((side * w) / 2, side > 0 ? d / 2 - c * cd : -d / 2 + c * cd);
        walls.cell([px, 0, pz], gdir, cd, base, gn, 15, 0xb7b2aa);
        for (let f = 0; f < floors; f++) walls.cell([px, base + f * CELL, pz], gdir, cd, CELL, gn, c === 1 || c === 2 ? 1 + 2 * (f % 2) : 13, c === 1 || c === 2 ? wall : accent);
      }
    }
    // roof: parapet, stair houses, vents, aerials
    box('matte', 0x6d6e70, 0, H - 0.05, 0, w, 0.06, d);
    for (const s of [-1, 1]) {
      box('matte', 0xc9c5bc, 0, H, (s * (d - 0.25)) / 2, w + 0.1, 0.7, 0.3);
      box('matte', 0xc9c5bc, (s * (w - 0.25)) / 2, H, 0, 0.3, 0.7, d);
    }
    for (let c = 3; c < cols; c += 7) {
      const am = -w / 2 + (c + 0.5) * cw;
      box('matte', 0xc3beb4, am, H, 0, 4.2, 2.3, 4.6);
      box('matte', 0x5f6163, am, H + 2.3, 0, 4.5, 0.12, 4.9);
      box('metal', 0x8f959b, am + 4.5, H, 2, 0.7, 1.1, 0.7);
      const [qx, qz] = at(am - 1.6, -1.5);
      metal.pole(0x8f959b, qx, H + 2.3, qz, 0.03, 3, 5);
      box('metal', 0x8f959b, am - 1.6, H + 4.7, -1.5, 1.3, 0.03, 0.03);
      box('metal', 0x8f959b, am - 1.6, H + 4.3, -1.5, 0.9, 0.03, 0.03);
    }
    const [bw, bd] = dirB[0] ? [d, w] : [w, d];
    this.solids.push({ type: 'box', x, z, w: bw, d: bd, h: H, wall: true });
  }

  /** Far away a handful of big cells per wall is enough: the haze does the rest. */
  skyline(walls) {
    const { rnd } = this;
    const { matte } = this.b;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 + rnd() * 0.08;
      let r = 430 + rnd() * 480;
      while (inWest(Math.cos(a) * r, Math.sin(a) * r, 45)) r += 30;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const cols = 7 + Math.floor(rnd() * 10);
      const ends = 5 + Math.floor(rnd() * 6);
      const floors = 5 + Math.floor(Math.pow(rnd(), 2) * 24);
      const [w, d, h] = [cols * CELL, ends * CELL, floors * CELL];
      const [c, s] = [Math.cos(-a), Math.sin(-a)];
      const wall = WALLS[Math.floor(rnd() * WALLS.length)];
      const kind = [0, 1, 2, 4, 5, 8][Math.floor(rnd() * 6)];
      if (inEast(x, z, 190)) continue;
      const turn = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c];
      const dir = (px, pz) => [px * c + pz * s, -px * s + pz * c];
      for (const [p, u, n, count] of [
        [[-w / 2, d / 2], [1, 0], [0, 1], cols],
        [[w / 2, -d / 2], [-1, 0], [0, -1], cols],
        [[w / 2, d / 2], [0, -1], [1, 0], ends],
        [[-w / 2, -d / 2], [0, 1], [-1, 0], ends],
      ]) {
        const step = 1;
        for (let k = 0; k < count; k += step) {
          for (let f = 0; f < floors; f++) {
            const [px, pz] = turn(p[0] + u[0] * k * CELL, p[1] + u[1] * k * CELL);
            walls.cell([px, f * CELL, pz], dir(...u), CELL, CELL, dir(...n), (kind + ((k * 5 + f * 3) % 3)) % 12, wall);
          }
        }
      }
      matte.box(0x74767a, x, h - 0.1, z, w, 0.3, d, -a);
      matte.box(0xb5b1a9, x, h, z, w * 0.3, 3, d * 0.4, -a);
      this.solids.push({ type: 'box', x, z, w, d, h, rot: -a, wall: true });
    }
  }

  hills() {
    const { rnd } = this;
    const geos = [];
    const v = new THREE.Vector3();
    // around the first city, and inland of the coast
    const more = [[560, -1650], [1050, -1500], [1500, -1800], [620, 1800], [1130, 1600], [1560, 1900]];
    for (let i = 0; i < 22 + more.length; i++) {
      const a = (i / 22) * Math.PI * 2 + rnd() * 0.2;
      const r = 1500 + rnd() * 600;
      const [x, z] = more[i - 22] || [Math.cos(a) * r, Math.sin(a) * r];
      const g = new THREE.SphereGeometry(1, 34, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = g.attributes.position;
      const [f1, f2, f3] = [rnd() * 9, rnd() * 9, rnd() * 9];
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k);
        const bump = 1 + 0.16 * Math.sin(v.x * 5 + f1) * Math.cos(v.z * 4 + f2) + 0.07 * Math.sin(v.x * 13 + f3) * Math.sin(v.z * 11 + f1);
        p.setXYZ(k, v.x * bump, v.y * bump, v.z * bump);
        g.attributes.uv.setXY(k, v.x * 1.6 + f1, v.z * 1.6 + f2);
      }
      const wide = 230 + rnd() * 280;
      g.scale(wide, 50 + rnd() * 100, 230 + rnd() * 280);
      if (i < 22 && x > 700) continue; // there lie the second city and the sea
      g.computeVertexNormals();
      g.translate(Math.min(x, 1760 - wide * 1.25), -8, z);
      geos.push(g);
    }
    const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: canopyTexture(512), roughness: 1 }));
    mesh.name = 'hills';
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    geos.forEach((g) => g.dispose());
  }

  /** The edges of woods between the city and the hills: long strips with trees painted on them. */
  woods(quality) {
    const { rnd } = this;
    const [pos, nor, uv] = [[], [], []];
    const length = 128; // metres covered by one tile of the picture
    const strip = (p, q, nx, nz) => {
      if ([p, q].some((v) => inEast(v.x, v.z, 40))) return;
      for (const [v, top] of [[p, 0], [q, 0], [q, 1], [p, 0], [q, 1], [p, 1]]) {
        pos.push(v.x, top ? v.h : -0.5, v.z);
        nor.push(nx * 0.45, 0.89, nz * 0.45);
        uv.push(v.u, top);
      }
    };
    for (const [r0, share] of [[545, 0.62], [720, 0.75], [980, 0.9]]) {
      const n = Math.round((2 * Math.PI * r0) / 22);
      let on = true;
      let last = null;
      for (let i = 0; i <= n; i++) {
        if (rnd() < 0.14) on = rnd() < share;
        const a = (i / n) * Math.PI * 2;
        const r = r0 + 34 * Math.sin(a * 5 + r0) + 16 * Math.sin(a * 13 + r0);
        const here = { x: Math.cos(a) * r, z: 125 + Math.sin(a) * r, h: 15 + 4 * Math.sin(a * 21 + r0), u: (a * r0) / length };
        if (on && last) strip(last, here, -Math.cos(a), -Math.sin(a));
        last = here;
      }
    }
    // along the highway on both sides, and behind the second city as far as the beach
    const lines = [];
    for (const [k, far, from, to] of [[-1, 105, 90, 1050], [1, 100, 60, 1040], [-1, 170, 30, 1080], [1, 175, 40, 1080]]) {
      lines.push(Array.from({ length: Math.round((to - from) / 20) }, (_, i) => {
        const s = from + i * 20;
        const p = HIGHWAY.at(s, k * (far + 16 * Math.sin(s / 37) + 9 * Math.sin(s / 13)));
        return [p.x, p.z, -k * -Math.cos(p.yaw), -k * Math.sin(p.yaw)];
      }));
    }
    for (const d of [70, 150]) {
      const [x0, z0, z1] = [TOWN2.x0 - d, TOWN2.z0 - d, TOWN2.z1 + d];
      const wave = (v) => 11 * Math.sin(v / 31 + d);
      lines.push(Array.from({ length: 21 }, (_, i) => [x0 + i * 22, z0 + wave(i * 22), 0, 1]), Array.from({ length: 21 }, (_, i) => [x0 + i * 22, z1 + wave(i * 25), 0, -1]));
      if (d < 100) lines.push(Array.from({ length: Math.round((z1 - z0) / 20) }, (_, i) => [x0 + wave(i * 20), z0 + i * 20, 1, 0]));
    }
    // around the business district, open where its two roads and the lake are
    const T = { x0: TOWN3.x0 - 62, x1: TOWN3.x1 + 62, z0: TOWN3.z0 - 62, z1: TOWN3.z1 + 62 };
    for (const d of [0, 75]) {
      const wave = (v) => 9 * Math.sin(v / 29 + d);
      const n = Math.round((T.x1 - T.x0) / 20);
      lines.push(Array.from({ length: n }, (_, i) => [T.x0 + i * 20, T.z1 + d + wave(i * 20), 0, -1]));
      lines.push(Array.from({ length: n }, (_, i) => [T.x0 + i * 20, T.z0 - d * 0.3 + wave(i * 23), 0, 1]));
    }
    // behind the works
    for (const d of [0, 85]) {
      const wave = (v) => 10 * Math.sin(v / 27 + d);
      lines.push(Array.from({ length: 27 }, (_, i) => [TOWN4.x0 - 65 + i * 20, TOWN4.z0 - 60 - d + wave(i * 20), 0, 1]));
      for (const [x, n] of [[TOWN4.x0 - 62 - d, 1], [TOWN4.x1 + 62 + d, -1]]) lines.push(Array.from({ length: 17 }, (_, i) => [x + wave(i * 22), TOWN4.z0 - 60 + i * 20, n, 0]));
    }
    // north of the village and west of its fields
    for (const d of [0, 90]) {
      const wave = (v) => 13 * Math.sin(v / 33 + d);
      lines.push(Array.from({ length: 42 }, (_, i) => [-520 + i * 20, -868 - d + wave(i * 20), 0, 1]));
      lines.push(Array.from({ length: 32 }, (_, i) => [-482 - d + wave(i * 23), -868 + i * 20, 1, 0]));
    }
    lines.push(Array.from({ length: 24 }, (_, i) => [320 + 12 * Math.sin(i * 0.9) + i * 12, -868 + i * 6, -0.4, 0.9]));
    lines.push(Array.from({ length: 13 }, (_, i) => [T.x1 + 9 * Math.sin(i), 470 + i * 20, -1, 0]));
    lines.forEach((line, k) => {
      let u = k * 0.37;
      let last = null;
      let on = true;
      for (const [x, z, nx, nz] of line) {
        if (last) u += Math.hypot(x - last.x, z - last.z) / length;
        const here = { x, z, h: 14 + 4 * Math.sin(u * 17 + k), u };
        if (rnd() < 0.16) on = rnd() < 0.8;
        if (on && last) strip(last, here, nx, nz);
        last = here;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: woodTexture(quality.textureSize * 2), alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide }));
    mesh.material.onBeforeCompile = (sh) => { // the same light on both sides
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    mesh.name = 'woods';
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
  }
}
