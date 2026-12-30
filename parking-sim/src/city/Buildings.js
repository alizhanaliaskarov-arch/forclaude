// The houses of the city: closed street fronts with shops, office towers, family houses, the
// shopping centre and the filling station. Flats come from world/City.js. One set of meshes per
// block, so blocks behind the camera cost nothing.
import * as THREE from 'three';
import { CELL, Quads, WALLS, litWindows } from '../world/City.js';
import { shine } from '../world/ambience.js';
import { Batch } from '../world/geometry.js';
import { finish, fractalNoise, makeCanvas, mulberry32 } from '../world/textures.js';
import { drawWorks } from './Industry.js';
import { drawVillage } from './Village.js';
import { Glass, curtainWall, skyscraper } from './Skyscrapers.js';
import { BLOCK, BUILDINGS, DIR, FENCES, LAWN_Y, STATIONS } from './plan.js';

const SHOPS = [
  ['ХЛЕБ', '#7a3b1d'], ['КОФЕЙНЯ', '#3b2a22'], ['АПТЕКА', '#1c7a48'], ['ЦВЕТЫ', '#8b2f5a'], ['КНИГИ', '#1f3f63'], ['ПРОДУКТЫ', '#a32a22'], ['ОПТИКА', '#22565e'], ['ПЕКАРНЯ', '#8a5a1c'],
  ['ОДЕЖДА', '#26282b'], ['РЕМОНТ ОБУВИ', '#5a4433'], ['САЛОН КРАСОТЫ', '#6a3a6e'], ['ИГРУШКИ', '#c2571b'], ['ЗООТОВАРЫ', '#3f6b2a'], ['АВТОЗАПЧАСТИ', '#1b57b5'], ['СПОРТТОВАРЫ', '#14532f'], ['СТОЛОВАЯ', '#9a2f2f'],
  ['ТОРГОВЫЙ ЦЕНТР', '#173a5e'], ['ЗАПРАВКА', '#0f5c3a'], ['АВТОСЕРВИС', '#1b57b5'], ['МАГАЗИН', '#0f5c3a'],
];
const S = 1024;
/** Pixel rectangle of the atlas as [u0, v0, u1, v1]. */
const uvOf = (x, y, w, h) => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
export const SIGN = SHOPS.map((_, i) => uvOf((i % 4) * 256, 704 + Math.floor(i / 4) * 64, 256, 64));
export const FRONT = Array.from({ length: 4 }, (_, i) => uvOf(i * 256, 0, 256, 256)); // shop windows, the last one with the door
export const GLASS = Array.from({ length: 4 }, (_, i) => uvOf(i * 256, 256, 256, 256)); // storey-high office glazing
export const BRICK = uvOf(0, 512, 256, 192);
export const PLASTER = uvOf(256, 512, 256, 192);
export const GATE = uvOf(512, 512, 256, 192);
const BANK = uvOf(768, 512, 256, 192);

let street = null;
let glass = null;
const streetMaterial = (size, anisotropy) => (street ??= litWindows(new THREE.MeshStandardMaterial({ ...streetAtlas(size, anisotropy), vertexColors: true, roughness: 1 })));
const glassMaterial = () => (glass ??= curtainWall());

function streetAtlas(size, anisotropy) {
  const rnd = mulberry32(8080);
  const col = makeCanvas(size);
  const rough = makeCanvas(size);
  const g = col.getContext('2d');
  const r = rough.getContext('2d');
  g.scale(size / S, size / S);
  r.scale(size / S, size / S);
  g.fillStyle = '#e4e0d8';
  r.fillStyle = '#e0e0e0';
  g.fillRect(0, 0, S, S);
  r.fillRect(0, 0, S, S);
  const glass = (x, y, w, h, top, low) => {
    const f = g.createLinearGradient(0, y, 0, y + h);
    f.addColorStop(0, top);
    f.addColorStop(1, low);
    g.fillStyle = f;
    g.fillRect(x, y, w, h);
    r.fillStyle = '#141414';
    r.fillRect(x, y, w, h);
  };
  const solid = (color, x, y, w, h, gloss = '#707070') => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
    r.fillStyle = gloss;
    r.fillRect(x, y, w, h);
  };
  const goods = ['#c8402f', '#e0a52e', '#3f7fb5', '#5f9c46', '#e8e2d2', '#d8662c', '#7b4b8f', '#f0d34a', '#2f5f8f', '#b5b0a4'];
  for (let i = 0; i < 4; i++) {
    const x = i * 256;
    solid('#55504a', x, 0, 256, 256);
    solid('#8d877e', x, 214, 256, 42, '#d0d0d0'); // plinth
    glass(x + 14, 18, 228, i === 3 ? 230 : 194, '#6c7a80', '#2a2c2c');
    // light and shelves behind the glass
    g.fillStyle = 'rgba(255,226,170,0.5)';
    for (let k = 0; k < 4; k++) g.fillRect(x + 26 + k * 56, 26 + (k % 2) * 6, 36, 5);
    for (let k = 0; k < 2; k++) {
      const y = 112 + k * 48;
      g.fillStyle = 'rgba(70,60,48,0.9)';
      g.fillRect(x + 20, y + 34, 216, 5);
      let p = x + 24;
      while (p < x + 226) {
        const [w, h] = [7 + rnd() * 16, 12 + rnd() * 20];
        g.fillStyle = goods[Math.floor(rnd() * goods.length)];
        g.globalAlpha = 0.72;
        g.fillRect(p, y + 34 - h, w, h);
        g.globalAlpha = 1;
        p += w + 2 + rnd() * 9;
      }
    }
    const shine = g.createLinearGradient(x, 0, x + 256, 214);
    shine.addColorStop(0.25, 'rgba(210,228,240,0)');
    shine.addColorStop(0.45, 'rgba(210,228,240,0.26)');
    shine.addColorStop(0.55, 'rgba(210,228,240,0.05)');
    shine.addColorStop(0.7, 'rgba(210,228,240,0.18)');
    shine.addColorStop(0.72, 'rgba(210,228,240,0)');
    g.fillStyle = shine;
    g.fillRect(x + 14, 18, 228, 194);
    for (const m of i === 1 ? [0.5] : i === 2 ? [0.33, 0.67] : [0.36]) solid('#33302c', x + 14 + 228 * m - 3, 18, 6, 194);
    solid('#33302c', x + 14, 62, 228, 5);
    if (i === 3) {
      solid('#3a322b', x + 104, 66, 104, 190);
      glass(x + 114, 78, 84, 150, '#5e6c72', '#22292b');
      solid('#c9ccd0', x + 118, 150, 5, 42, '#303030');
    }
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = [i * 256, 256];
    solid('#3a444c', x, y, 256, 256, '#505050');
    for (let k = 0; k < 2; k++) {
      const tone = ['#7f97a8', '#6f8798', '#8ba3b2', '#5f7688'][(i + k * 3) % 4];
      glass(x + 5 + k * 128, y + 6, 118, 176, tone, '#33434f');
      if (rnd() < 0.6) {
        g.fillStyle = 'rgba(226,226,218,0.55)';
        g.fillRect(x + 5 + k * 128, y + 6, 118, 20 + rnd() * 90);
      }
    }
    glass(x + 5, y + 190, 246, 60, '#33424d', '#2b3740');
  }
  // bricks, plaster, a roller shutter, stone
  solid('#a8a29a', 0, 512, 256, 192, '#e8e8e8');
  for (let y = 0; y < 24; y++) {
    for (let x = -1; x < 8; x++) {
      const v = 196 + rnd() * 50;
      g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.94})`;
      g.fillRect(x * 32 + (y % 2) * 16 + 1, 512 + y * 8 + 1, 30, 6.4);
    }
  }
  solid('#e6e3dc', 256, 512, 256, 192, '#eaeaea');
  solid('#b9bdc0', 512, 512, 256, 192, '#808080');
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 24; y++) g.fillRect(512, 512 + y * 8, 256, 2);
  solid('#cfc8ba', 768, 512, 256, 192, '#c0c0c0');
  g.fillStyle = 'rgba(60,50,40,0.3)';
  for (let y = 0; y < 4; y++) {
    g.fillRect(768, 512 + y * 48, 256, 2);
    for (let x = 0; x < 3; x++) g.fillRect(768 + x * 96 + (y % 2) * 48, 512 + y * 48, 2, 48);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SHOPS.forEach(([name, color], i) => {
    const [x, y] = [(i % 4) * 256, 704 + Math.floor(i / 4) * 64];
    solid(color, x, y, 256, 64, '#606060');
    g.fillStyle = '#f6f2e6';
    g.font = '700 38px "Arial Narrow", Arial, sans-serif';
    g.fillText(name, x + 128, y + 34, 232);
  });
  // a little dirt over everything
  const n = fractalNoise(256, 4, 811);
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0, p = 0; p < size * size; p++, i += 4) {
    const k = 0.9 + 0.2 * n[(((p / size) | 0) % 256) * 256 + ((p % size) % 256)];
    for (let c = 0; c < 3; c++) img.data[i + c] *= k;
  }
  g.putImageData(img, 0, 0);
  return { map: finish(col, { srgb: true, anisotropy }), roughnessMap: finish(rough, { anisotropy }) };
}

/** A roof with two slopes; the ridge runs along x. */
export function gable(w, d, h, over = 0.5) {
  const [a, b] = [w / 2 + over, d / 2 + over];
  const drop = (h / (d / 2)) * over;
  const t = 0.14;
  const g = new THREE.BufferGeometry();
  const pos = [];
  const quad = (p, q, r, s) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (const k of [1, -1]) {
    const e = [[-a * k, -drop, b * k], [a * k, -drop, b * k], [a * k, h, 0], [-a * k, h, 0]];
    const up = e.map(([x, y, z]) => [x, y + t, z]);
    quad(...up);
    quad(e[3], e[2], e[1], e[0]);
    quad(e[0], e[1], up[1], up[0]);
    quad(e[1], e[2], up[2], up[1]);
    quad(e[3], e[0], up[0], up[3]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}
export function triangle(w, h) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, h, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
  g.computeVertexNormals();
  return g;
}

export class TownBuildings {
  /** @param flats (walls, building, colour) builds a house with flats into the current batches */
  constructor(quality, anisotropy, facade, flats, matte) {
    this.matte = matte;
    this.group = new THREE.Group();
    this.group.name = 'town';
    this.solids = [];
    this.rnd = mulberry32(6060);
    this.facade = facade;
    this.flats = flats;
    this.frontMaterial = streetMaterial(quality.textureSize, anisotropy);
    this.sign = 0;
    this.canopies = [];
    this.meshes = []; // {id, mesh}
    this.glassMaterial = glassMaterial();
    this.named = []; // signs for Boards: [x, y, z, w, h, yaw]
    this.beacons = []; // red lights on the highest roofs
  }

  /** @param batches {matte, metal} of this block, also used by the street furniture */
  block(id, batches) {
    this.b = batches;
    this.sea = BLOCK[id].sea;
    this.floor = BLOCK[id].rural ? 0 : LAWN_Y;
    this.walls = new Quads();
    this.fronts = new Quads();
    this.glass = new Glass();
    let n = 0;
    for (const h of BUILDINGS) {
      if (h.block !== id || h.kind === 'deck' || h.kind === 'salon') continue; // CarParks.js, Showroom.js
      if (h.kind === 'flats') this.flats(this.walls, h, WALLS[n++ % WALLS.length], batches);
      else if (h.round) {
        drawWorks(this, h);
        this.solids.push({ type: 'pole', x: h.x, z: h.z, r: h.w / 2 + 0.2, h: h.h });
      } else {
        if (h.kind === 'works') drawWorks(this, h);
        else if (BLOCK[id].rural) drawVillage(this, h);
        else this[h.kind](h);
        const [x0, z0, x1, z1] = h.rect;
        this.solids.push({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: h.floors * CELL + 1.4, wall: true });
      }
    }
    const b = BLOCK[id];
    for (const f of FENCES) if (f.x > b.x0 && f.x < b.x1 && f.z > b.z0 && f.z < b.z1) this.fence(f);
    if (STATIONS[id]) this.filling(STATIONS[id]);
    for (const [quads, mat, name] of [[this.walls, this.facade, 'facades'], [this.fronts, this.frontMaterial, 'fronts'], [this.glass, this.glassMaterial, 'glass']]) {
      if (!(quads.pos || quads.data.position).length) continue;
      const mesh = new THREE.Mesh(quads.geometry(), mat);
      mesh.name = `${name}-${id}`;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.meshes.push({ id, mesh });
    }
  }

  sky(h) {
    skyscraper(h, this.glass, this.b, this.beacons);
    shine(h.x + DIR[h.side][0] * (h.d / 2 + 2), h.z + DIR[h.side][1] * (h.d / 2 + 2), { power: 0.9, h: 5, color: [1, 0.9, 0.75] });
  }

  /** Local frame of a building: a along its front, b out of it. */
  frame({ x, z, side }) {
    const n = DIR[side];
    const u = [n[1], -n[0]];
    const at = (a, b) => [x + u[0] * a + n[0] * b, z + u[1] * a + n[1] * b];
    const ry = Math.atan2(n[0], n[1]);
    const box = (kind, color, a, y, b, w, h, d) => {
      const [px, pz] = at(a, b);
      this.b[kind].box(color, px, y, pz, w, h, d, ry);
    };
    return { n, u, at, ry, box };
  }

  /** Calls fn(p, dir, normal, width, faceName) for the four walls. */
  sides({ w, d }, { u, n, at }, fn) {
    const neg = ([p, q]) => [-p, -q];
    fn(at(-w / 2, d / 2), u, n, w, 'front');
    fn(at(w / 2, -d / 2), neg(u), neg(n), w, 'back');
    fn(at(w / 2, d / 2), neg(n), u, d, 'right');
    fn(at(-w / 2, -d / 2), n, neg(u), d, 'left');
  }

  /** A house in a closed row: shops below, flats or offices above. */
  street(h) {
    const { rnd } = this;
    const f = this.frame(h);
    const { box } = f;
    const { w, d, floors } = h;
    const G = 3.9; // ground floor
    const H = G + (floors - 1) * CELL;
    let tone = [0xe6d6bb, 0xd9c3a0, 0xc9d0d2, 0xe2c2a8, 0xd2d9cc, 0xb98a6c, 0xe9e2d4, 0xc4b8a8, 0xa9654c][Math.floor(rnd() * 9)];
    let trim = rnd() < 0.7 ? 0xece7dc : 0x8b847a;
    const style = Math.floor(rnd() * 8);
    if (this.sea) [tone, trim] = [[0xf4efe4, 0xf1dcc0, 0xf2d2c0, 0xe3ecec, 0xf3e6b8, 0xe9c3b0, 0xf6f3ec, 0xdbe6dc][(style * 5 + floors + Math.round(w)) % 8], 0xfaf7f0];
    const brick = tone === 0xa9654c || tone === 0xb98a6c;
    this.sides(h, f, (p, dir, n, len, face) => {
      const cols = Math.round(len / CELL);
      const cw = len / cols;
      for (let c = 0; c < cols; c++) {
        const at = (y) => [p[0] + dir[0] * c * cw, y, p[1] + dir[1] * c * cw];
        if (face === 'front') {
          const door = c % 4 === 1;
          this.fronts.panel(at(0), dir, cw, 3.1, n, FRONT[door ? 3 : (c * 7 + style) % 3], 0xffffff);
        } else this.fronts.panel(at(0), dir, cw, G, n, brick ? BRICK : BANK, brick ? tone : 0xd8d2c6);
        for (let k = 1; k < floors; k++) {
          const y = G + (k - 1) * CELL;
          const blind = (face === 'left' || face === 'right') && c % 3 === 1;
          this.walls.cell(at(y), dir, cw, CELL, n, blind ? 13 : (style + ((c * 5 + k * 3) % 4)) % 8, tone);
        }
      }
    });
    // sign band over the shops: every shop is two to four windows wide
    const cols = Math.round(w / CELL);
    for (let c = 0; c < cols;) {
      const span = Math.min(cols - c, cols - c < 6 ? cols - c : 3 + Math.floor(rnd() * 2));
      const i = this.sign++ % 16;
      const a0 = -w / 2 + c * CELL;
      const color = parseInt(SHOPS[i][1].slice(1), 16);
      box('matte', 0x3a3734, a0 + (span * CELL) / 2, 3.1, d / 2, span * CELL - 0.3, 0.75, 0.24);
      const wide = Math.min(span * CELL - 1, 5.2);
      const [px, pz] = f.at(a0 + (span * CELL - wide) / 2, d / 2 + 0.135);
      this.fronts.panel([px, 3.14, pz], f.u, wide, 0.66, f.n, SIGN[i], 0xffffff);
      if (rnd() < 0.5) { // awning
        const g = new THREE.BoxGeometry(span * CELL - 0.8, 0.04, 1.25);
        const [qx, qz] = f.at(a0 + (span * CELL) / 2, d / 2 + 0.68);
        this.b.matte.add(g, color, qx, 2.92, qz, f.ry, 0.26);
      }
      c += span;
      if (c < cols) box('matte', trim, a0 + span * CELL, 0, d / 2 + 0.02, 0.42, G, 0.3);
    }
    for (const s of [-1, 1]) box('matte', trim, s * (w / 2 - 0.16), 0, d / 2 + 0.02, 0.34, H, 0.22);
    box('matte', trim, 0, G - 0.06, d / 2 + 0.04, w, 0.22, 0.3);
    if (floors > 4) box('matte', trim, 0, G + (floors - 2) * CELL - 0.1, d / 2 + 0.03, w, 0.18, 0.22);
    // balconies on some of the fronts
    if (style < 4 && floors > 2) {
      for (let c = 1; c < cols - 1; c += 3) {
        for (let k = 2; k < floors; k++) {
          const a = -w / 2 + (c + 0.5) * CELL;
          const y = G + (k - 1) * CELL + 0.45;
          box('matte', trim, a, y - 0.12, d / 2 + 0.42, 2.1, 0.12, 0.84);
          for (let q = 0; q < 8; q++) box('metal', 0x2b2e31, a - 0.98 + q * 0.28, y, d / 2 + 0.81, 0.025, 0.8, 0.025);
          box('metal', 0x2b2e31, a, y + 0.8, d / 2 + 0.81, 2.06, 0.04, 0.05);
          for (const s of [-1, 1]) box('metal', 0x2b2e31, a + s * 1.02, y + 0.8, d / 2 + 0.42, 0.04, 0.04, 0.8);
        }
      }
    }
    this.roof(f, w, d, H, trim, style);
  }

  roof(f, w, d, H, trim, style) {
    const { box } = f;
    const { rnd } = this;
    box('matte', 0x5f6163, 0, H - 0.04, 0, w, 0.06, d);
    box('matte', trim, 0, H - 0.25, d / 2 + 0.14, w + 0.1, 0.3, 0.56); // cornice
    for (const s of [-1, 1]) {
      box('matte', trim, 0, H, s * (d / 2 - 0.13), w, 0.75, 0.26);
      box('matte', trim, s * (w / 2 - 0.13), H, 0, 0.26, 0.75, d);
    }
    if ((style % 3 === 0 || (this.sea && style % 3 === 1)) && w > 12) { // attic with a slate roof behind the parapet
      const g = gable(w - 1.2, d - 1.6, 2.6, 0.1);
      const [px, pz] = f.at(0, 0);
      this.b.matte.add(g, this.sea ? 0xb0573a : [0x6b4034, 0x474d54, 0x59423a][Math.floor(rnd() * 3)], px, H + 0.55, pz, f.ry);
    } else {
      box('matte', 0xbab4a8, -w / 4, H, -1, 3, 2.2, 3.2);
      box('metal', 0x8f959b, w / 5, H, 1, 1.5, 0.9, 1);
      box('metal', 0x8f959b, w / 5 + 1.8, H, -1.5, 0.7, 1.2, 0.7);
    }
    for (let i = 0; i < 2; i++) box('matte', 0x9a6450, (rnd() - 0.5) * (w - 3), H, -d / 2 + 2, 0.7, 3.4, 0.7);
  }

  /** Office tower: glass from top to bottom with thin ribs. */
  tower(h) {
    const f = this.frame(h);
    const { box } = f;
    const { w, d, floors } = h;
    const F = 3.6;
    const H = floors * CELL;
    const n0 = Math.round(H / F);
    const fh = H / n0;
    const tint = [0xffffff, 0xd5e6ee, 0xe9dfcf][floors % 3];
    this.sides(h, f, (p, dir, n, len) => {
      const cols = Math.round(len / 3);
      const cw = len / cols;
      for (let c = 0; c < cols; c++) {
        for (let k = 0; k < n0; k++) this.fronts.panel([p[0] + dir[0] * c * cw, k * fh, p[1] + dir[1] * c * cw], dir, cw, fh, n, k ? GLASS[(c * 3 + k * 5 + ((c * k) % 3)) % 4] : FRONT[c % 3], tint);
      }
      for (let c = 0; c <= cols; c++) {
        const [px, pz] = [p[0] + dir[0] * c * cw + n[0] * 0.07, p[1] + dir[1] * c * cw + n[1] * 0.07];
        this.b.metal.box(0x59626a, px, 3.6, pz, 0.12, H - 3.6, 0.12);
      }
    });
    box('matte', 0xd9d9d4, 0, fh - 0.2, 0, w + 0.5, 0.4, d + 0.5);
    box('matte', 0xd9d9d4, 0, H, 0, w + 0.4, 0.9, d + 0.4);
    box('matte', 0x55595d, 0, H + 0.82, 0, w - 0.6, 0.1, d - 0.6);
    box('metal', 0x9aa0a6, -2, H + 0.9, 1, w * 0.45, 3, d * 0.4);
    box('metal', 0x7d848a, w * 0.3, H + 0.9, -d * 0.2, 2.4, 1.6, 2.4);
    box('matte', 0xcfcfca, 0, 2.95, d / 2 + 1.5, 8, 0.25, 3.2); // canopy over the entrance
    for (const s of [-1, 1]) box('metal', 0x9aa0a6, s * 3.6, 0, d / 2 + 2.8, 0.16, 2.95, 0.16);
  }

  /** Hotel by the sea: a glass hall, white balconies on every floor, a terrace on the roof. */
  hotel(h) {
    const f = this.frame(h);
    const { box, at } = f;
    const { w, d, floors } = h;
    const H = floors * CELL;
    const G = 4.2;
    const fh = (H - G) / (floors - 1);
    const tone = [0xf7f5ef, 0xf3e7d3][floors % 2];
    const accent = [0x2f8f9f, 0xd98a4a][floors % 2];
    this.sides(h, f, (p, dir, n, len, face) => {
      const cols = Math.round(len / CELL);
      const cw = len / cols;
      const long = face === 'front' || face === 'back';
      for (let c = 0; c < cols; c++) {
        const p2 = (y) => [p[0] + dir[0] * c * cw, y, p[1] + dir[1] * c * cw];
        this.fronts.panel(p2(0), dir, cw, G, n, long ? FRONT[face === 'front' && Math.abs(c - (cols - 1) / 2) < 1 ? 3 : c % 3] : BANK, long ? 0xffffff : tone);
        for (let k = 0; k < floors - 1; k++) this.walls.cell(p2(G + k * fh), dir, cw, fh, n, long ? 8 + ((c * 5 + k * 3) % 4) : c === 2 ? 12 : 13, tone);
      }
    });
    for (const s of [1, -1]) {
      for (let k = 0; k < floors - 1; k++) {
        const y = G + k * fh;
        box('matte', 0xffffff, 0, y - 0.16, s * (d / 2 + 0.75), w, 0.2, 1.5);
        box('matte', k % 3 === 1 ? accent : 0xf4f6f6, 0, y + 0.1, s * (d / 2 + 1.44), w - 0.1, 0.78, 0.05);
        box('metal', 0xc9ced2, 0, y + 0.98, s * (d / 2 + 1.44), w - 0.1, 0.05, 0.08);
      }
      for (let a = -w / 2; a <= w / 2 + 0.01; a += 2 * CELL) box('matte', 0xffffff, a, G - 0.1, s * (d / 2 + 0.74), 0.16, H - G + 0.3, 1.46);
    }
    box('matte', 0xffffff, 0, H, 0, w + 0.6, 0.35, d + 3.2);
    for (const s of [-1, 1]) {
      box('matte', 0xf4f6f6, 0, H + 0.35, s * (d / 2 + 1.5), w + 0.6, 0.8, 0.12);
      box('matte', 0xf4f6f6, s * (w / 2 + 0.24), H + 0.35, 0, 0.12, 0.8, d + 3);
    }
    box('matte', 0xe9e6de, -w * 0.18, H + 0.35, -1.5, w * 0.4, 3.2, d * 0.5);
    box('matte', 0xffffff, -w * 0.18, H + 3.5, -1.5, w * 0.4 + 1.2, 0.2, d * 0.5 + 1.2);
    box('matte', 0x58b7c9, w * 0.26, H + 0.35, 1, w * 0.26, 0.12, 5);
    for (let i = 0; i < 3; i++) {
      const [px, pz] = at(w * 0.13 + i * 3.4, 6);
      this.b.matte.pole([0xc3402f, 0xe0a52e, 0x2a6fb0][i], px, H + 2.2, pz, 1.3, 0.4, 8, 0.05);
      this.b.metal.pole(0xe9ecee, px, H + 0.35, pz, 0.03, 2, 5);
    }
    // a roof over the entrance on the side of the car park
    box('matte', 0xffffff, 0, 3.4, -d / 2 - 3.4, 13, 0.3, 6);
    box('matte', accent, 0, 3.7, -d / 2 - 3.4, 13.1, 0.14, 6.1);
    for (const a of [-5.6, 5.6]) {
      box('metal', 0xc9ced2, a, 0, -d / 2 - 5.9, 0.2, 3.4, 0.2);
      const [px, pz] = at(a, -d / 2 - 5.9);
      this.solids.push({ type: 'pole', x: px, z: pz, r: 0.15, h: 3.4 });
    }
    shine(...at(0, -d / 2 - 3.4), { power: 0.7, h: 4 });
  }

  /** Family house with a pitched roof, porch and chimney. */
  house(h) {
    const { rnd } = this;
    const f = this.frame(h);
    const { box, at, ry } = f;
    const { w, d, floors } = h;
    let wall = [0xf0e8d6, 0xe3d2b4, 0xd8dcd6, 0xc98f6e, 0xe9dcc8, 0xb7c3c0][Math.floor(rnd() * 6)];
    let tiles = [0x8a3d2b, 0x5b3a30, 0x4a4f55, 0x6e4a34][Math.floor(rnd() * 4)];
    if (this.sea) [wall, tiles] = [[0xf7f3ea, 0xf3e2cc, 0xe8eeee, 0xf4dcc6][Math.round(w * 2 + h.x) % 4], [0xb0573a, 0xa34c33, 0xbd6a48][Math.round(d * 2 + h.z) % 3]];
    const base = 0.4;
    const H = base + floors * CELL;
    this.sides(h, f, (p, dir, n, len, face) => {
      const cols = Math.max(2, Math.round(len / 3.2));
      const cw = len / cols;
      for (let c = 0; c < cols; c++) {
        const at2 = (y) => [p[0] + dir[0] * c * cw, y, p[1] + dir[1] * c * cw];
        this.fronts.panel(at2(0), dir, cw, base, n, BRICK, 0xa59a8c);
        for (let k = 0; k < floors; k++) {
          const door = face === 'front' && k === 0 && c === Math.floor(cols / 2);
          this.walls.cell(at2(base + k * CELL), dir, cw, CELL, n, door ? 14 : (face === 'left' || face === 'right') && c === 0 ? 13 : [0, 1, 4, 3][(c + k) % 4], wall);
        }
      }
    });
    const rise = d * 0.36;
    const [px, pz] = at(0, 0);
    this.b.matte.add(gable(w, d, rise, 0.55), tiles, px, H, pz, ry);
    for (const s of [-1, 1]) {
      const [gx, gz] = at((s * w) / 2, 0);
      this.b.matte.add(triangle(d, rise), wall, gx, H, gz, ry + (s * Math.PI) / 2);
    }
    box('matte', 0x9a6450, w * 0.24, H + rise * 0.35, -d * 0.18, 0.65, rise * 0.95, 0.65);
    box('matte', 0x77716a, w * 0.24, H + rise * 1.3, -d * 0.18, 0.8, 0.12, 0.8);
    // porch in front of the door
    const cols = Math.max(2, Math.round(w / 3.2));
    const a = -w / 2 + (Math.floor(cols / 2) + 0.5) * (w / cols);
    box('matte', 0xa8a49b, a, LAWN_Y, d / 2 + 0.75, 2.4, 0.3, 1.5);
    box('matte', tiles, a, base + 2.5, d / 2 + 0.85, 2.7, 0.14, 1.9);
    for (const s of [-1, 1]) box('matte', 0xf0ece2, a + s * 1.1, 0.3, d / 2 + 1.55, 0.13, base + 2.2, 0.13);
    if (rnd() < 0.5) { // garage at the side
      const g = a > 0 ? -1 : 1;
      const c = g * (w / 2 + 1.75);
      if (Math.abs(c) + 1.7 < 10) {
        box('matte', wall, c, 0, 0.6, 3.4, 2.7, 6);
        box('matte', tiles, c, 2.7, 0.6, 3.7, 0.16, 6.3);
        const [qx, qz] = at(c - 1.35, 3.62);
        this.fronts.panel([qx, 0.12, qz], f.u, 2.7, 2.2, f.n, GATE, 0xffffff);
        const [sx, sz] = at(c, 0.6);
        const sideways = Math.abs(f.n[0]) > 0.5;
        this.solids.push({ type: 'box', x: sx, z: sz, w: sideways ? 6 : 3.4, d: sideways ? 3.4 : 6, h: 2.8, wall: true });
      }
    }
  }

  fence({ x, z, w, d, h, hedge }) {
    if (hedge) {
      this.b.matte.box(0x3c5a2c, x, this.floor, z, Math.max(w, 0.6), h, Math.max(d, 0.6));
      this.solids.push({ type: 'box', x, z, w: Math.max(w, 0.6), d: Math.max(d, 0.6), h });
      return;
    }
    const long = Math.max(w, d);
    const alongX = w > d;
    const n = Math.round(long / 0.32);
    const paint = [0xb9a68a, 0x7c5a3c, 0xd9d4c8][Math.abs(Math.round(x / 22)) % 3];
    for (const y of [0.3, 0.95]) this.b.matte.box(paint, x, this.floor + y, z, alongX ? long : 0.05, 0.08, alongX ? 0.05 : long);
    for (let i = 0; i <= n; i += 1) {
      const k = -long / 2 + (i * long) / n;
      this.b.matte.box(paint, x + (alongX ? k : 0), this.floor, z + (alongX ? 0 : k), alongX ? 0.13 : 0.03, h, alongX ? 0.03 : 0.13);
    }
    this.solids.push({ type: 'box', x, z, w: Math.max(w, 0.15), d: Math.max(d, 0.15), h });
  }

  /** The shopping centre: one tall storey behind glass, with a slanted roof over the entrance. */
  mall(h) {
    const f = this.frame(h);
    const { box, at } = f;
    const { w, d } = h;
    const H = h.named ? 13 : 9;
    const accent = h.named ? 0x5a2350 : 0x173a5e;
    this.sides(h, f, (p, dir, n, len, face) => {
      const cols = Math.round(len / 4);
      const cw = len / cols;
      for (let c = 0; c < cols; c++) {
        const at2 = (y) => [p[0] + dir[0] * c * cw, y, p[1] + dir[1] * c * cw];
        const open = face === 'front';
        const door = open && Math.abs(c - (cols - 1) / 2) < 2;
        if (open) {
          this.fronts.panel(at2(0), dir, cw, 4, n, FRONT[door ? 3 : c % 3], 0xffffff);
          for (let y = 4; y < H - 1; y += 4.5) this.fronts.panel(at2(y), dir, cw, Math.min(4.5, H - y), n, c % 5 ? GLASS[(c + Math.floor(y)) % 4] : PLASTER, 0xe4e7e8);
          continue;
        }
        // the other sides: a stone foot, metal cladding in bays, a strip of windows, gates for the lorries
        const gate = face === 'back' && c % 9 === 4;
        const bay = Math.floor(c / 3) % 2;
        const tone = bay ? 0x7d878f : 0xd3d8da;
        this.fronts.panel(at2(0), dir, cw, 1.1, n, gate ? GATE : BANK, gate ? 0x8d969c : 0x8f8a82);
        this.fronts.panel(at2(1.1), dir, cw, 3.1, n, gate || bay ? GATE : PLASTER, gate ? 0x8d969c : tone);
        this.fronts.panel(at2(4.2), dir, cw, 2.9, n, bay ? GATE : PLASTER, tone);
        this.fronts.panel(at2(7.1), dir, cw, 1.4, n, GLASS[c % 4], 0xc8d2d8);
        this.fronts.panel(at2(8.5), dir, cw, Math.min(H, 9) - 8.5, n, PLASTER, tone);
        if (H > 9) for (const [y, piece, high] of [[9, bay ? GATE : PLASTER, 1.6], [10.6, GLASS[(c + 2) % 4], 1.6], [12.2, PLASTER, 0.8]]) this.fronts.panel(at2(y), dir, cw, high, n, piece, tone);
        const mid = [p[0] + dir[0] * (c + 0.5) * cw, p[1] + dir[1] * (c + 0.5) * cw];
        const [bx, bz] = dir[0] ? [cw, 0.12] : [0.12, cw];
        this.b.matte.box(accent, mid[0] + n[0] * 0.06, 4.1, mid[1] + n[1] * 0.06, bx, 0.22, bz);
        if (gate) this.b.matte.box(0x3a4046, mid[0] + n[0] * 0.8, 4.3, mid[1] + n[1] * 0.8, dir[0] ? cw + 0.4 : 1.6, 0.2, dir[0] ? 1.6 : cw + 0.4);
        if (c % 3 === 0) this.b.metal.box(0x59626a, at2(0)[0] + n[0] * 0.08, 0, at2(0)[2] + n[1] * 0.08, 0.16, H, 0.16);
      }
    });
    box('matte', 0x5b6166, 0, H - 0.05, 0, w, 0.08, d);
    for (const s of [-1, 1]) {
      box('matte', accent, 0, H, s * (d / 2 - 0.15), w + 0.2, 0.9, 0.4);
      box('matte', accent, s * (w / 2 - 0.15), H, 0, 0.4, 0.9, d);
    }
    box('matte', accent, 0, 0, d / 2 + 0.6, 26, H + 2.4, 1.6);
    box('matte', 0xe8e6df, 0, 4.1, d / 2 + 2.6, 26, 0.3, 5);
    for (const a of [-12, -4, 4, 12]) box('metal', 0xb9bfc4, a, 0, d / 2 + 4.6, 0.3, 4.1, 0.3);
    const [px, pz] = at(-10, d / 2 + 1.42);
    if (h.named) {
      const [sx, sz] = at(0, d / 2 + 1.43);
      this.named.push([sx, 8.4, sz, 20, 4, f.ry]);
    } else this.fronts.panel([px, 5.6, pz], f.u, 20, 4.6, f.n, SIGN[16], 0xffffff);
    for (let i = 0; i < 4; i++) {
      const [qx, qz] = at(-7.2 + i * 3.6, d / 2 + 1.41);
      this.fronts.panel([qx, 0, qz], f.u, 3.6, 4, f.n, FRONT[i === 1 || i === 2 ? 3 : 0], 0xffffff);
    }
    for (const [a, b] of [[-30, -8], [-14, 6], [8, -12], [28, 4], [36, -16]]) box('metal', 0x9aa0a6, a, H, b, 4, 1.8, 3);
  }

  /** Who looks from above sees the pumps. */
  update({ x, y, z }) {
    for (const { at, group } of this.canopies) group.visible = y < 5 || Math.abs(x - at.x) > 24 || Math.abs(z - at.z) > 34;
  }

  /** Filling station: canopy, pumps, a shop and a workshop. */
  filling(station) {
    const { matte, metal } = this.b;
    const { x, z, pumps, canopy: [cw, cl], shop, wash } = station;
    const green = 0x0f5c3a;
    // on its own, so that it can step aside for a camera above it
    const roof = new Batch();
    const front = new Quads();
    roof.box(0xf1efe8, x, 5.1, z, cw, 0.35, cl);
    roof.box(green, x, 5.35, z, cw + 0.3, 0.75, cl + 0.3);
    roof.box(0xf1c531, x, 5.32, z, cw + 0.34, 0.12, cl + 0.34);
    for (const dx of [-4.5, 4.5]) for (const dz of [-9, 0, 9]) {
      roof.box(0xfffbe8, x + dx, 5.06, z + dz, 1.6, 0.05, 0.6);
      shine(x + dx, z + dz, { power: 0.55, h: 5, color: [1, 0.95, 0.85] });
    }
    for (const s of [1, -1]) {
      const [px, pz] = [x + (s * (cw + 0.36)) / 2, z + s * 3.4];
      front.panel([px, 5.44, pz], [0, -s], 6.8, 0.62, [s, 0], SIGN[17], 0xffffff);
    }
    const canopy = new THREE.Group();
    const signs = new THREE.Mesh(front.geometry(), this.frontMaterial);
    canopy.add(roof.mesh(this.matte, 'canopy'), signs);
    this.group.add(canopy);
    this.canopies.push({ at: { x, z }, group: canopy });
    for (const p of pumps) {
      matte.box(0xb9b5ac, p.x, 0, p.z, 1.1, 0.16, 5);
      for (const k of [-1.9, 1.9]) {
        metal.box(0xc9ced2, p.x, 0.16, p.z + k, 0.34, 4.95, 0.34);
        matte.pole(0xf1c531, p.x, 0.16, p.z + k * 1.23, 0.06, 0.9, 8);
      }
      matte.box(0xf4f3ee, p.x, 0.16, p.z, 0.55, 1.75, 1);
      matte.box(green, p.x, 1.7, p.z, 0.58, 0.4, 1.04);
      matte.box(0x16191c, p.x, 1.2, p.z, 0.57, 0.36, 0.7);
      for (const s of [-1, 1]) {
        matte.box(0x1b1d20, p.x + s * 0.3, 0.75, p.z + 0.28, 0.08, 0.3, 0.1);
        matte.box(0xc3202a, p.x + s * 0.3, 0.75, p.z - 0.28, 0.08, 0.3, 0.1);
      }
      this.solids.push({ type: 'box', x: p.x, z: p.z, w: 0.7, d: 4.6, h: 1.9 }, { type: 'box', x: p.x, z: p.z, w: 1.1, d: 5, h: 0.16 });
    }
    for (const [k, sign, glazed] of [[shop, 19, true], [wash, 18, false]]) {
      const f = this.frame({ ...k, side: 'e' });
      const b = { w: k.d, d: k.w }; // the front looks at the pumps
      this.sides(b, f, (p, dir, n, len, face) => {
        const cols = Math.round(len / 3.3);
        const step = len / cols;
        for (let c = 0; c < cols; c++) {
          const q = [p[0] + dir[0] * c * step, 0, p[1] + dir[1] * c * step];
          const uv = face !== 'front' ? PLASTER : glazed ? FRONT[c === 3 ? 3 : c % 3] : c === 1 || c === 2 ? GATE : PLASTER;
          this.fronts.panel(q, dir, step, 3.6, n, uv, face === 'front' && glazed ? 0xffffff : 0xe8ebec);
        }
      });
      f.box('matte', green, 0, 3.6, 0, b.w + 0.3, 0.8, b.d + 0.3);
      f.box('matte', 0x5b6166, 0, 4.36, 0, b.w, 0.06, b.d);
      const [px, pz] = f.at(-3.2, b.d / 2 + 0.17);
      this.fronts.panel([px, 3.66, pz], f.u, 6.4, 0.68, f.n, SIGN[sign], 0xffffff);
      this.solids.push({ type: 'box', x: k.x, z: k.z, w: k.w, d: k.d, h: 4.4, wall: true });
    }
  }
}

export const newBatches = () => ({ matte: new Batch(), metal: new Batch() });
