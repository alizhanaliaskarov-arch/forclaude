// The supermarket north of the car park: cladding, glass front with a lit interior, entrance
// with a big sign, roof equipment, and the paved forecourt with trolleys and planters.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shine } from './ambience.js';
import { KERB, LOT, SHOP, WALK } from './layout.js';
import { finish, fractalNoise, makeCanvas, mulberry32 } from './textures.js';

const TOP = KERB.height - 0.02;
const GREEN = 0x1d6b43;
const DARK = 0x2b3034;
const LIGHT = 0xe4e3dc;

/** Composite panels: 2.4 m tile with two panels across and four up. */
export function claddingTexture(size, anisotropy) {
  const n = fractalNoise(size, 4, 121);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const [pw, ph] = [size / 2, size / 4];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const edge = Math.min(x % pw, pw - (x % pw), y % ph, ph - (y % ph));
      let v = 226 + (n[i] - 0.5) * 24 + ((Math.floor(x / pw) + Math.floor(y / ph)) % 2) * 5;
      if (edge < size / 170) v *= 0.45;
      else if (edge < size / 85) v *= 0.9;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return finish(c, { srgb: true, anisotropy });
}

/** What you see through the windows: ceiling lights, racks of goods, tills. */
function interiorTexture() {
  const rnd = mulberry32(140);
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  const wall = g.createLinearGradient(0, 0, 0, 256);
  wall.addColorStop(0, '#d9d3c4');
  wall.addColorStop(0.5, '#b9b2a2');
  wall.addColorStop(1, '#8d8779');
  g.fillStyle = wall;
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#fffdf4';
  for (let i = 0; i < 16; i++) g.fillRect(i * 64 + 8, 6 + (i % 2) * 9, 46, 5);
  const goods = ['#c8402f', '#e0a52e', '#3f7fb5', '#5f9c46', '#e8e2d2', '#d8662c', '#7b4b8f', '#f0d34a', '#2f5f8f', '#b5b0a4'];
  for (let r = 0; r < 8; r++) {
    const x0 = r * 128 + 6;
    g.fillStyle = '#4c4a46';
    g.fillRect(x0, 74, 112, 156);
    for (let s = 0; s < 6; s++) {
      const y = 80 + s * 25;
      let x = x0 + 3;
      while (x < x0 + 104) {
        const w = 3 + rnd() * 6;
        const h = 12 + rnd() * 8;
        g.fillStyle = goods[Math.floor(rnd() * goods.length)];
        g.fillRect(x, y + 20 - h, w, h);
        x += w + 1;
      }
      g.fillStyle = '#e9e6de';
      g.fillRect(x0, y + 20, 112, 3);
    }
    g.fillStyle = r % 2 ? '#1d6b43' : '#c8402f';
    g.fillRect(x0 + 18, 48, 76, 20);
    g.fillStyle = '#ffffff';
    g.font = '700 15px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(['ХЛЕБ', 'ФРУКТЫ', 'МОЛОКО', 'НАПИТКИ', 'ОВОЩИ', 'СЫРЫ', 'БАКАЛЕЯ', 'СЛАДОСТИ'][r], x0 + 56, 59);
  }
  g.fillStyle = '#c9c4b8';
  g.fillRect(0, 230, 1024, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Lettering and posters, one atlas: [x, y, w, h] in pixels of 1024 x 512. */
const PRINT = { name: [0, 0, 1024, 150], band: [0, 160, 1024, 56], sale: [0, 230, 180, 270], bread: [190, 230, 180, 270], hours: [380, 230, 180, 270], fruit: [570, 230, 180, 270], doors: [760, 230, 256, 90] };

function printTexture(anisotropy) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#1d6b43';
  g.fillRect(0, 0, 1024, 150);
  g.fillStyle = '#ffffff';
  g.font = '800 112px Arial, sans-serif';
  g.fillText('СУПЕРМАРКЕТ', 560, 82, 850);
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.strokeStyle = '#f0b41e';
  g.beginPath();
  g.moveTo(28, 44);
  g.lineTo(46, 44);
  g.lineTo(62, 98);
  g.lineTo(108, 98);
  g.moveTo(52, 60);
  g.lineTo(118, 60);
  g.stroke();
  g.fillStyle = '#f0b41e';
  for (const x of [68, 102]) {
    g.beginPath();
    g.arc(x, 118, 8, 0, 7);
    g.fill();
  }
  g.fillStyle = '#23282b';
  g.fillRect(0, 160, 1024, 56);
  g.fillStyle = '#f2efe6';
  g.font = '600 30px Arial, sans-serif';
  g.fillText('ФРУКТЫ   •   ОВОЩИ   •   ХЛЕБ   •   МЯСО   •   МОЛОКО   •   НАПИТКИ', 512, 190, 980);

  const poster = ([x, y, w, h], color, draw) => {
    g.save();
    g.translate(x, y);
    g.fillStyle = '#f7f4ea';
    g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    g.fillRect(7, 7, w - 14, h - 14);
    draw(w, h);
    g.restore();
  };
  const text = (t, x, y, size, color = '#ffffff', max = 160) => {
    g.fillStyle = color;
    g.font = `800 ${size}px Arial, sans-serif`;
    g.fillText(t, x, y, max);
  };
  poster(PRINT.sale, '#c8302a', (w) => { text('СКИДКИ', w / 2, 60, 38); text('−30%', w / 2, 140, 70, '#ffe14a'); text('на всё для кухни', w / 2, 214, 20); });
  poster(PRINT.bread, '#b9762c', (w) => {
    text('СВЕЖИЙ', w / 2, 48, 32);
    text('ХЛЕБ', w / 2, 88, 40);
    g.fillStyle = '#e9b765';
    g.beginPath();
    g.ellipse(w / 2, 168, 62, 34, 0, 0, 7);
    g.fill();
    g.strokeStyle = '#a8662a';
    g.lineWidth = 6;
    for (const d of [-30, 0, 30]) {
      g.beginPath();
      g.moveTo(w / 2 + d - 8, 146);
      g.lineTo(w / 2 + d + 8, 188);
      g.stroke();
    }
    text('каждый час', w / 2, 236, 22);
  });
  poster(PRINT.hours, '#1d4f8f', (w) => { text('24', w / 2, 98, 104); text('ЧАСА', w / 2, 178, 40); text('без выходных', w / 2, 230, 21); });
  poster(PRINT.fruit, '#4f8f3a', (w) => {
    for (const [dx, dy, color] of [[-34, 130, '#e2452f'], [30, 124, '#f0a01e'], [0, 160, '#e8d13a']]) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(w / 2 + dx, dy, 33, 0, 7);
      g.fill();
    }
    text('ФРУКТЫ', w / 2, 50, 35);
    text('прямо с фермы', w / 2, 230, 20);
  });
  g.save();
  g.translate(PRINT.doors[0], PRINT.doors[1]);
  g.fillStyle = '#1d6b43';
  g.fillRect(0, 0, 256, 90);
  text('ВХОД', 128, 48, 56, '#ffffff', 230);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

export class Shop {
  /** @param b shared batches: matte, metal, clad (wall panels) */
  constructor(paving, b, props, anisotropy) {
    this.b = b;
    this.solids = [];
    this.bushes = [];
    this.prints = [];
    this.glass = [];
    this.lit = [];
    this.materials = {
      print: new THREE.MeshStandardMaterial({ map: printTexture(anisotropy), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.12 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x86a0a6, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.3, envMapIntensity: 1.5, depthWrite: false }),
      lit: new THREE.MeshBasicMaterial({ map: interiorTexture(), color: 0xbdbdbd }),
    };
    this.materials.print.emissiveMap = this.materials.print.map;
    this.front();
    // what falls out through the glass and from under the canopy
    for (let x = -28; x <= 28; x += 7) shine(x, SHOP.front + 3, { power: 0.5, h: 4, color: [1, 0.9, 0.74] });
    this.entrance();
    this.hull();
    this.roof();
    this.forecourt(paving, props);
  }

  /** @param night 0..1 */
  setNight(night) {
    this.materials.print.emissiveIntensity = 0.12 + 0.75 * night;
    this.materials.lit.color.setScalar(0.74 + 0.5 * night);
  }

  print(cell, x, y, z, w, h, ry = 0) {
    const [cx, cy, cw, ch] = PRINT[cell];
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, (cx + uv.getX(i) * cw) / 1024, 1 - (cy + (1 - uv.getY(i)) * ch) / 512);
    g.rotateY(ry);
    g.translate(x, y, z);
    this.prints.push(g);
  }

  pane(x0, x1, y0, y1, z) {
    const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
    this.glass.push(g);
  }

  /** Wall between two points of the front, `t` thick, its face on z. */
  wall(kind, color, x0, x1, y0, y1, z, t = 0.3) {
    this.b[kind].box(color, (x0 + x1) / 2, y0, z - t / 2, x1 - x0, y1 - y0, t);
  }

  front() {
    const { matte, metal } = this.b;
    const F = SHOP.front;
    const H = SHOP.height;
    const W = SHOP.width / 2;
    this.wall('clad', LIGHT, -W, W, 4.05, H, F);
    this.wall('clad', DARK, -W, W, 3.4, 4.05, F);
    for (const s of [-1, 1]) {
      const X = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
      this.wall('clad', LIGHT, ...X(W - 1.6, W), TOP, 3.4, F);
      this.wall('matte', 0x5a5c5d, ...X(9, W - 1.6), TOP, 0.55, F);
      // five shop windows with piers and slim frames
      const bay = (W - 1.6 - 9) / 5;
      for (let i = 0; i < 5; i++) {
        const [a, b] = X(9 + i * bay, 9 + (i + 1) * bay);
        this.pane(a, b, 0.55, 3.4, F - 0.12);
        for (const x of [a, (a + b) / 2, b]) metal.box(0x3a3f44, x, 0.55, F - 0.1, 0.07, 2.85, 0.12);
        metal.box(0x3a3f44, (a + b) / 2, 0.55, F - 0.1, b - a, 0.06, 0.12);
        metal.box(0x3a3f44, (a + b) / 2, 2.72, F - 0.1, b - a, 0.05, 0.1);
        const poster = [['sale', 'bread'], ['fruit', 'hours']][s > 0 ? 0 : 1][i % 2];
        if (i !== 2) this.print(poster, (a + b) / 2 + (i % 2 ? 1.02 : -1.02), 1.72, F - 0.105, 1.15, 1.72);
      }
      // canopy over the windows with a printed fascia
      const [c0, c1] = X(9.05, W - 0.6);
      matte.box(0xd9d9d4, (c0 + c1) / 2, 3.5, F + 0.95, c1 - c0, 0.1, 1.9);
      metal.box(DARK, (c0 + c1) / 2, 3.46, F + 1.92, c1 - c0, 0.42, 0.06);
      this.solids.push({ type: 'box', x: (c0 + c1) / 2, z: F + 0.95, w: c1 - c0, d: 2, h: 0.5, y: 3.4, wall: true });
      this.print('band', (c0 + c1) / 2, 3.67, F + 1.955, Math.min(c1 - c0 - 0.4, 21), 0.38);
      for (let i = 0; i <= 5; i++) metal.bar(0x6b7177, [c0 + ((c1 - c0) * i) / 5, 4.7, F], [c0 + ((c1 - c0) * i) / 5, 3.85, F + 1.8], 0.02);
      for (let i = 0; i < 6; i++) matte.box(0xfff8e6, c0 + ((c1 - c0) * (i + 0.5)) / 6, 3.485, F + 0.95, 0.5, 0.014, 0.5);
      // warm wooden slats at the outer corner
      for (let i = 0; i < 12; i++) matte.box(0x9a673c, s * (W - 1.5 + i * 0.125), TOP, F + 0.05, 0.075, 3.25, 0.09);
    }
    // the shop behind the glass
    const back = new THREE.PlaneGeometry(2 * W - 1, 3.3);
    const uv = back.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * 4.4);
    back.translate(0, TOP + 1.65, F - 4.2);
    this.lit.push(back);
    matte.box(0xb8b2a6, 0, TOP - 0.02, F - 2.2, 2 * W - 1, 0.03, 4.1);
    matte.box(0xf2efe6, 0, 3.42, F - 2.2, 2 * W - 1, 0.03, 4.1);
    for (let i = 0; i < 13; i++) {
      const x = -29 + i * 4.85;
      if (Math.abs(x) < 8) continue;
      matte.box([0xc9c3b5, 0xa33a2c, 0x3f6f8f, 0xd2a33a][i % 4], x, TOP, F - 1.75, 1.7, 1.02 + (i % 3) * 0.22, 0.75);
      matte.box(0x5b5852, x, TOP + 1.02 + (i % 3) * 0.22, F - 1.75, 1.74, 0.04, 0.8);
    }
  }

  entrance() {
    const { matte, metal } = this.b;
    const F = SHOP.front;
    const Z = F + 2.4; // the entrance stands forward of the front
    const [w, h, open, openH] = [9, 8.7, 6.4, 3.35];
    this.b.clad.box(DARK, -(w + open) / 2, TOP, Z - 1.35, w - open, h - TOP, 2.7);
    this.b.clad.box(DARK, (w + open) / 2, TOP, Z - 1.35, w - open, h - TOP, 2.7);
    this.b.clad.box(DARK, 0, openH, Z - 1.35, 2 * open, h - openH, 2.7);
    metal.box(0xc9ced2, 0, h, Z - 1.35, 2 * w + 0.14, 0.1, 2.84);
    // frame around the opening
    for (const s of [-1, 1]) metal.box(0xc9ced2, s * open, TOP, Z + 0.02, 0.16, openH - TOP, 0.1);
    metal.box(0xc9ced2, 0, openH - 0.02, Z + 0.02, 2 * open + 0.16, 0.16, 0.1);
    // main sign on its own board
    matte.box(0x164f32, 0, 4.72, Z + 0.09, 14.5, 2.2, 0.16);
    this.print('name', 0, 5.82, Z + 0.175, 14.2, 2.05);
    for (let i = 0; i < 6; i++) {
      const x = -5.9 + i * 2.36;
      metal.bar(0x555b60, [x, 7.35, Z], [x, 7.5, Z + 0.6], 0.018);
      metal.box(0x3b4045, x, 7.44, Z + 0.62, 0.5, 0.07, 0.14, 0, 0.5);
    }
    // glass wall with sliding doors
    const G = F + 0.6;
    this.pane(-open, open, TOP, openH, G);
    for (let i = 0; i <= 8; i++) metal.box(0x3a3f44, -open + (i * open) / 4, TOP, G, 0.07, openH - TOP, 0.12);
    metal.box(0x3a3f44, 0, 2.35, G, 2 * open, 0.08, 0.13);
    metal.box(GREEN, 0, 2.43, G + 0.05, 3.2, 0.34, 0.18);
    this.print('doors', 0, 2.6, G + 0.145, 0.95, 0.31);
    for (const s of [-1, 1]) metal.box(0xc9ced2, s * 0.1, 0.9, G + 0.09, 0.035, 0.7, 0.035);
    matte.box(0x35393c, 0, TOP, Z - 0.75, 4.2, 0.012, 1.5); // door mat
    for (const x of [-4, 0, 4]) matte.box(0xfff8e6, x, openH - 0.02, Z - 1.1, 1.2, 0.02, 0.4);
    for (const s of [-1, 1]) this.print(s < 0 ? 'hours' : 'sale', s * 7.7, 1.75, Z + 0.012, 1.25, 1.88);
  }

  hull() {
    const { matte, metal, clad } = this.b;
    const { front: F, depth: D, height: H } = SHOP;
    const W = SHOP.width / 2;
    for (const s of [-1, 1]) {
      clad.box(LIGHT, s * (W - 0.15), 0, F - D / 2 - 0.15, 0.3, H, D - 0.3);
      clad.box(GREEN, s * (W + 0.01), H - 1.25, F - D / 2, 0.06, 0.7, D);
      matte.box(0x5a5c5d, s * (W + 0.02), 0, F - D / 2, 0.06, 0.5, D);
      // staff door, delivery gate, downpipes, ladder
      metal.box(0x6d7479, s * (W + 0.03), 0, F - 7, 0.06, 2.15, 1.05);
      matte.box(0x111315, s * (W + 0.07), 1.0, F - 6.62, 0.06, 0.05, 0.14);
      for (let i = 0; i < 9; i++) metal.box(i % 2 ? 0xa7adb2 : 0x9ba1a6, s * (W + 0.04), i * 0.36, F - 22, 0.08, 0.35, 4);
      for (const z of [F - 1, F - 15.5, F - D + 1]) metal.pole(0x8f959b, s * (W + 0.1), 0, z, 0.055, H - 0.2, 8);
      matte.box(0xfff2d6, s * (W + 0.1), 3.4, F - 7, 0.14, 0.14, 0.4);
    }
    clad.box(LIGHT, 0, 0, F - D + 0.15, 2 * W, H, 0.3);
    this.solids.push({ type: 'box', x: 0, z: F - D / 2, w: 2 * W, d: D, h: H, wall: true });
    this.solids.push({ type: 'box', x: 0, z: F + 1.1, w: 18, d: 2.6, h: 8.7, wall: true });
  }

  roof() {
    const { matte, metal } = this.b;
    const { front: F, depth: D, height: H } = SHOP;
    const W = SHOP.width / 2;
    matte.box(0x75767a, 0, H - 0.5, F - D / 2, 2 * W - 0.4, 0.06, D - 0.4);
    matte.box(0x75767a, 0, 8.2, F + 1.05, 17.6, 0.05, 2.5);
    for (const [x, z, w, d] of [[0, F - 0.15, 2 * W, 0.34], [0, F - D + 0.15, 2 * W, 0.34], [-W + 0.15, F - D / 2, 0.34, D], [W - 0.15, F - D / 2, 0.34, D]]) metal.box(0xb9bec3, x, H, z, w + 0.06, 0.07, d);
    const y = H - 0.44;
    [[-22, -8], [-14, -8], [6, -9], [14, -9], [-19, -22], [20, -21]].forEach(([x, dz], i) => {
      const z = F + dz;
      const [w, d] = i > 3 ? [4.4, 2.2] : [2.6, 2.0];
      metal.box(0xa9afb4, x, y + 0.15, z, w, 1.25, d);
      metal.box(0x6f757a, x, y, z, w - 0.2, 0.2, d - 0.2);
      for (let k = 0; k < (i > 3 ? 2 : 1); k++) {
        const fx = x + (i > 3 ? (k ? 1.05 : -1.05) : 0);
        metal.pole(0x53585d, fx, y + 1.4, z, 0.72, 0.14, 18);
        matte.pole(0x141516, fx, y + 1.545, z, 0.64, 0.01, 18);
        for (const a of [0, 0.785, 1.57, 2.356]) metal.box(0x7a8086, fx, y + 1.55, z, 1.3, 0.015, 0.05, a);
      }
      for (let k = 0; k < 5; k++) matte.box(0x4a4e52, x, y + 0.42 + k * 0.17, z + d / 2 + 0.005, w * 0.8, 0.05, 0.02);
    });
    metal.box(0x9fa5aa, -18, y + 0.3, F - 14, 0.6, 0.5, 9);
    metal.box(0x9fa5aa, 10, y + 0.3, F - 15, 14, 0.5, 0.6);
    for (let i = 0; i < 6; i++) matte.box(0xaec6cf, -25 + i * 10, y + 0.03, F - 28, 5, 0.35, 1.6, 0, 0.14);
  }

  forecourt(paving, props) {
    const F = SHOP.front;
    const Z0 = -LOT.depth / 2 - KERB.width - WALK;
    const X = SHOP.width / 2 + 5;
    paving.slab([[-X, Z0], [X, Z0], [X, F + 0.1], [-X, F + 0.1]]);
    paving.step(-X, F, X, Z0 + 0.1);
    // trolleys waiting beside the entrance, under the canopy
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) props.trolleyRow(s * (10.3 + i * 0.68), F + 1.15, -Math.PI / 2 + (s < 0 ? 0 : Math.PI), 1, TOP);
      for (let i = 0; i < 2; i++) props.trolleyRow(s * 12.9, F + 0.62 + i * 0.7, (s * Math.PI) / 2, 8, TOP);
      this.solids.push({ type: 'box', x: s * 12.6, z: F + 0.95, w: 5.4, d: 1.7, h: 1 });
      props.bench(s * 19.5, F + 0.75, 0);
      props.bench(s * 26, F + 0.75, 0);
      props.bin(s * 17.9, F + 0.7);
      props.bin(s * 7.8, F + 2.95);
      for (const x of [15.5, 22.5, 29.5]) this.planter(s * x, F + 5.9);
    }
  }

  planter(x, z) {
    const { matte } = this.b;
    matte.box(0xaaa59b, x, TOP, z, 2.6, 0.5, 0.9);
    matte.box(0x3b3128, x, TOP + 0.5, z, 2.36, 0.012, 0.66);
    for (let i = -2; i <= 2; i++) this.bushes.push({ x: x + i * 0.48, y: TOP + 0.48, z, size: 0.34 + 0.05 * ((i + 5) % 3) });
    this.solids.push({ type: 'box', x, z, w: 2.6, d: 0.9, h: 0.95 });
  }

  build(group) {
    for (const [key, list] of [['lit', this.lit], ['print', this.prints], ['glass', this.glass]]) {
      const mesh = new THREE.Mesh(mergeGeometries(list), this.materials[key]);
      mesh.name = 'shop-' + key;
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = key === 'print';
      group.add(mesh);
    }
  }
}
