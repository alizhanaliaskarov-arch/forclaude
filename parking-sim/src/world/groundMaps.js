// Textures for the paved ground: a wear map of the whole site (stains, tyre tracks, patches, soft
// shade along the kerbs), worn road paint, and an atlas of painted symbols and manhole covers.
import { share } from './ambience.js';
import * as THREE from 'three';
import { LOT, PLAN, ROAD, STREET } from './layout.js';
import { fractalNoise, makeCanvas, mulberry32 } from './textures.js';

const NEUTRAL = 158; // this brightness leaves the asphalt as it is
const TILE = 120; // metres of road covered by one strip of the wear map

/** Where each part of the site lives in the wear map (as shares of its size). */
const S0 = LOT.width; // the car park fills the full width
const ROAD_Y = 0.735;
const STREET_Y = 0.86;
export const lotUV = (x, z) => [(x + S0 / 2) / S0, 1 - (z + LOT.depth / 2) / S0];
export const roadUV = (along, across) => [along / TILE, 1 - (ROAD_Y + (across + 6) / TILE)];
export const streetUV = (along, across) => [along / TILE, 1 - (STREET_Y + (across + 6) / TILE)];

export function wearMap(size, anisotropy) {
  const rnd = mulberry32(90210);
  const shade = makeCanvas(size);
  const gloss = makeCanvas(size);
  const g = shade.getContext('2d');
  const o = gloss.getContext('2d');
  g.fillStyle = `rgb(${NEUTRAL},${NEUTRAL},${NEUTRAL})`;
  g.fillRect(0, 0, size, size);
  o.fillStyle = '#000';
  o.fillRect(0, 0, size, size);

  const blob = (c, x, y, r, rgb, alpha) => {
    const s = c.createRadialGradient(x, y, r * 0.1, x, y, r);
    s.addColorStop(0, `rgba(${rgb},${alpha})`);
    s.addColorStop(0.6, `rgba(${rgb},${alpha * 0.55})`);
    s.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = s;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  /** Strokes a path a few times, wide to narrow: a soft line without canvas filters. */
  const soft = (width, alpha, rgb, draw) => {
    g.lineCap = 'butt';
    for (const k of [1.6, 1, 0.55]) {
      g.strokeStyle = `rgba(${rgb},${alpha})`;
      g.lineWidth = width * k;
      g.beginPath();
      draw(g);
      g.stroke();
    }
  };

  // ---- the car park, in metres
  const k = size / S0;
  const inLot = (fn) => {
    for (const c of [g, o]) {
      c.save();
      c.beginPath();
      c.rect(0, 0, size, LOT.depth * k);
      c.clip();
      c.scale(k, k);
      c.translate(S0 / 2, LOT.depth / 2);
    }
    fn();
    g.restore();
    o.restore();
  };
  inLot(() => {
    const [W, D] = [LOT.width / 2, LOT.depth / 2];
    // paving strips and repairs
    for (let x = -W + 4.6; x < W; x += 4.6) soft(0.05, 0.1, '20,20,22', (c) => { c.moveTo(x, -D); c.lineTo(x, D); });
    for (let i = 0; i < 16; i++) {
      const [w, d] = [1.2 + rnd() * 5, 0.9 + rnd() * 2.4];
      const [x, z] = [(rnd() - 0.5) * 90, (rnd() - 0.5) * 64];
      g.fillStyle = rnd() < 0.7 ? `rgba(40,40,44,${0.1 + rnd() * 0.14})` : 'rgba(215,212,205,0.12)';
      g.fillRect(x, z, w, d);
      g.strokeStyle = 'rgba(12,12,14,0.5)';
      g.lineWidth = 0.05;
      g.strokeRect(x, z, w, d);
    }
    // where cars drive: along the aisles, down both sides and across the entrance lane
    const track = (draw) => soft(0.42, 0.045, '18,18,20', draw);
    const inner = PLAN.x1 + 4.3;
    const south = PLAN.rows[PLAN.rows.length - 1].z1 + 6.4;
    PLAN.aisles.forEach(({ z }) => {
      for (const t of [-0.78, 0.78]) {
        for (const side of [-1, 1]) {
          track((c) => {
            c.moveTo(0, z + t);
            c.lineTo(side * (inner - 4), z + t);
            c.quadraticCurveTo(side * (inner - t), z + t, side * (inner - t), z + 5);
          });
        }
      }
    });
    for (const x of [-inner, inner]) for (const t of [-0.78, 0.78]) track((c) => { c.moveTo(x + t, -26); c.lineTo(x + t, south); });
    for (const z of [south - 3.2, south + 1.6]) for (const t of [-0.78, 0.78]) track((c) => { c.moveTo(-inner, z + t); c.lineTo(inner, z + t); });
    // a few hurried starts and stops
    for (let i = 0; i < 9; i++) {
      const [x, z] = [(rnd() - 0.5) * 80, [south - 2, south, -8.9, 8.5, -26.3][i % 5] + (rnd() - 0.5)];
      const [r, a, turn] = [5 + rnd() * 6, rnd() * 6.28, 0.35 + rnd() * 0.6];
      for (const t of [0, 1.5]) soft(0.13, 0.1, '8,8,9', (c) => c.arc(x + Math.cos(a) * r, z + Math.sin(a) * r, r + t, a + Math.PI, a + Math.PI + turn));
    }
    // oil under the engines, drips, and the marks of tyres in the stalls
    for (const s of PLAN.cells) {
      if (s.kind === 'crossing') continue;
      for (const t of [-0.78, 0.78]) soft(0.24, 0.03, '20,20,22', (c) => { c.moveTo(s.x + t, s.z - 2.3); c.lineTo(s.x + t, s.z + 2.3); });
      if (rnd() < 0.8) {
        const [x, z] = [s.x + (rnd() - 0.5) * 0.5, s.z + s.nose * (0.9 + rnd() * 0.6)];
        const [r, a] = [0.28 + rnd() * 0.55, 0.12 + rnd() * 0.3];
        blob(g, x, z, r, '10,10,11', a);
        blob(o, x, z, r * 0.8, '255,255,255', a * 1.4);
        for (let i = 0; i < 6; i++) blob(g, x + (rnd() - 0.5) * 1.1, z + (rnd() - 0.5) * 1.6, 0.04 + rnd() * 0.07, '6,6,7', 0.5);
      }
      soft(0.5, 0.07, '10,10,12', (c) => { c.moveTo(s.x - 0.95, s.stopZ); c.lineTo(s.x + 0.95, s.stopZ); });
    }
    // soft shade and dirt along the kerbs and around the islands
    const edge = (draw) => {
      for (const [w, a] of [[1.5, 0.07], [0.9, 0.09], [0.4, 0.14]]) {
        g.strokeStyle = `rgba(14,13,12,${a})`;
        g.lineWidth = w;
        g.beginPath();
        draw(g);
        g.stroke();
      }
    };
    edge((c) => c.rect(-W, -D, 2 * W, 2 * D));
    for (const i of [...PLAN.islands, ...PLAN.corners]) edge((c) => c.rect(i.x - i.halfW, i.z - i.halfL, 2 * i.halfW, 2 * i.halfL));
    for (const l of PLAN.lamps) blob(g, l.x, l.z, 0.8, '14,13,12', 0.35);
  });

  // ---- one 120 m strip each for the access road and the street
  const kr = size / TILE;
  const strip = (y, half, lanes) => {
    g.save();
    g.beginPath();
    g.rect(0, y * size, size, 12 * kr);
    g.clip();
    g.translate(0, y * size + 6 * kr);
    g.scale(kr, kr);
    for (const lane of lanes) {
      for (const t of [-0.8, 0.8]) soft(0.5, 0.05, '18,18,20', (c) => { c.moveTo(0, lane + t); c.lineTo(TILE, lane + t); });
      soft(0.5, 0.035, '8,8,9', (c) => { c.moveTo(0, lane); c.lineTo(TILE, lane); }); // oil in the middle of the lane
    }
    for (let i = 0; i < 9; i++) {
      const [x, w] = [rnd() * (TILE - 9), 2 + rnd() * 6];
      const z = lanes[i % 2] - 1.4 + rnd() * 0.6;
      g.fillStyle = `rgba(36,36,40,${0.12 + rnd() * 0.12})`;
      g.fillRect(x, z, w, 1.2 + rnd() * 1.4);
    }
    for (const side of [-1, 1]) {
      for (const [w, a] of [[1.4, 0.08], [0.8, 0.1], [0.4, 0.15]]) {
        g.strokeStyle = `rgba(16,15,13,${a})`;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(0, side * half);
        g.lineTo(TILE, side * half);
        g.stroke();
      }
    }
    g.restore();
  };
  strip(ROAD_Y, ROAD.half, [-2.5, 2.5]);
  strip(STREET_Y, STREET.half, [-2.5, 2.5]);

  // large soft patches of lighter and darker surface, then pack: red = brightness, green = gloss
  const N = 256;
  const noise = fractalNoise(N, 5, 61);
  const a = g.getImageData(0, 0, size, size);
  const b = o.getImageData(0, 0, size, size).data;
  for (let y = 0; y < size; y++) {
    const ny = ((y * 2 * N) / size) % N;
    const y0 = Math.floor(ny);
    const fy = ny - y0;
    for (let x = 0; x < size; x++) {
      const nx = ((x * 2 * N) / size) % N;
      const x0 = Math.floor(nx);
      const fx = nx - x0;
      const x1 = (x0 + 1) % N;
      const r0 = y0 * N;
      const r1 = ((y0 + 1) % N) * N;
      const top = noise[r0 + x0] + (noise[r0 + x1] - noise[r0 + x0]) * fx;
      const bot = noise[r1 + x0] + (noise[r1 + x1] - noise[r1 + x0]) * fx;
      const n = top + (bot - top) * fy;
      const i = (y * size + x) * 4;
      a.data[i] = a.data[i] * (0.78 + 0.44 * n);
      a.data[i + 1] = b[i];
      a.data[i + 2] = 0;
    }
  }
  g.putImageData(a, 0, 0);
  const t = new THREE.CanvasTexture(shade);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** Lets a standard material read the wear map through the attribute `aWear`. */
export function useWearMap(material, texture) {
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.uniforms.wearMap = { value: texture };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aWear;\nvarying vec2 vWear;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWear = aWear;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D wearMap;\nvarying vec2 vWear;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec4 wear = texture2D(wearMap, vWear);
        diffuseColor.rgb *= wear.r * ${(255 / NEUTRAL).toFixed(4)};`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - 0.6 * wear.g;');
  };
}

/** White paint that tyres and winters have worked on: chipped, with greyish patches. */
export function wornPaintTexture(size, anisotropy) {
  const n = fractalNoise(size, 6, 71);
  const rnd = mulberry32(72);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    const chip = (n[i] - 0.56) * 9 + (rnd() - 0.5) * 1.3; // > 0: paint gone
    const v = 246 - n[i] * 50 - rnd() * 12;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v - 5;
    img.data[i * 4 + 3] = 255 * Math.min(0.95, Math.max(0.12, 0.92 - chip * 0.8));
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** What years do to asphalt, four kinds in a square: two cracks sealed with tar, a repaired patch, crazed asphalt. */
export function decayAtlas(size, anisotropy) {
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const rnd = mulberry32(1987);
  const S = size / 2;
  g.lineCap = g.lineJoin = 'round';
  const crack = (x, y, a, length, width, style, fork = 0) => {
    const pts = [[x, y]];
    const step = S * 0.018;
    let turn = 0;
    for (let l = 0; l < length; l += step) {
      turn = turn * 0.6 + (rnd() - 0.5) * 0.9;
      const [px, py] = [pts[pts.length - 1][0] + Math.cos(a + turn) * step, pts[pts.length - 1][1] + Math.sin(a + turn) * step];
      if (px < 0.05 * S || px > 0.95 * S || py < 0.05 * S || py > 0.95 * S) break;
      pts.push([px, py]);
      if (fork > 0 && rnd() < 0.05) crack(px, py, a + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.6), length * 0.35, width * 0.8, style, fork - 1);
    }
    g.strokeStyle = style;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px, py));
    g.stroke();
  };
  const cell = (i, fn) => {
    g.save();
    g.translate((i % 2) * S, (i >> 1) * S);
    fn();
    g.restore();
  };
  cell(0, () => crack(0.07 * S, 0.5 * S, 0, S, S * 0.009, 'rgba(34,34,37,0.6)', 0));
  cell(1, () => {
    crack(0.2 * S, 0.08 * S, 1.1, S, S * 0.008, 'rgba(34,34,37,0.55)', 1);
    crack(0.75 * S, 0.1 * S, 1.8, S * 0.6, S * 0.004, 'rgba(22,22,24,0.6)', 0);
  });
  cell(2, () => {
    g.fillStyle = 'rgba(48,47,46,0.5)';
    g.fillRect(0.08 * S, 0.2 * S, 0.84 * S, 0.6 * S);
    for (let i = 0; i < 5000; i++) {
      const v = 34 + rnd() * 60;
      g.fillStyle = `rgba(${v + 2},${v + 1},${v},0.32)`;
      g.fillRect((0.08 + rnd() * 0.84) * S, (0.2 + rnd() * 0.6) * S, S / 180, S / 180);
    }
    g.strokeStyle = 'rgba(26,26,28,0.65)';
    g.lineWidth = S * 0.008;
    g.strokeRect(0.08 * S, 0.2 * S, 0.84 * S, 0.6 * S);
  });
  cell(3, () => {
    const at = Array.from({ length: 7 }, (_, y) => Array.from({ length: 7 }, (_, x) => [(0.14 + x * 0.12 + (rnd() - 0.5) * 0.08) * S, (0.14 + y * 0.12 + (rnd() - 0.5) * 0.08) * S]));
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      if (Math.hypot(x - 3, y - 3) > 2.6 + rnd()) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const to = at[y + dy]?.[x + dx];
        if (!to || rnd() < 0.12) continue;
        g.strokeStyle = 'rgba(24,24,26,0.55)';
        g.lineWidth = S * (0.0025 + rnd() * 0.003);
        g.beginPath();
        g.moveTo(...at[y][x]);
        g.lineTo((at[y][x][0] + to[0]) / 2 + (rnd() - 0.5) * S * 0.03, (at[y][x][1] + to[1]) / 2 + (rnd() - 0.5) * S * 0.03);
        g.lineTo(...to);
        g.stroke();
      }
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

// ---- painted symbols: cells of a 1024 x 512 atlas, [x, y, w, h] in pixels
const GLYPHS = '0123456789ABCDEFG';
export const SYMBOL = {
  wheelchair: [0, 128, 256, 256],
  speed: [256, 128, 256, 256],
  walker: [512, 128, 256, 256],
  cart: [768, 128, 256, 256],
  manhole: [0, 384, 128, 128],
  drain: [128, 384, 128, 128],
  hatch: [256, 384, 128, 128],
};
export const glyphCell = (ch) => [GLYPHS.indexOf(ch) * 60, 0, 60, 128];

export function symbolAtlas(anisotropy) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = g.strokeStyle = '#ecebe6';
  g.lineCap = g.lineJoin = 'round';
  g.font = '800 104px "Arial Narrow", Arial, sans-serif';
  [...GLYPHS].forEach((ch, i) => g.fillText(ch, i * 60 + 30, 68, 52));

  const at = (cell, fn) => {
    g.save();
    g.translate(cell[0], cell[1]);
    fn();
    g.restore();
  };
  const line = (w, pts) => {
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.stroke();
  };
  const disc = (x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  at(SYMBOL.wheelchair, () => {
    disc(104, 34, 19);
    line(22, [[106, 72], [112, 138], [168, 138], [192, 204], [216, 194]]);
    line(16, [[110, 100], [158, 100]]);
    g.lineWidth = 17;
    g.beginPath();
    g.arc(110, 164, 58, -2.2, 1.0, true);
    g.stroke();
  });
  at(SYMBOL.speed, () => {
    g.lineWidth = 18;
    g.beginPath();
    g.ellipse(128, 128, 92, 116, 0, 0, 7);
    g.stroke();
    g.font = '800 150px "Arial Narrow", Arial, sans-serif';
    g.fillText('10', 128, 136, 130);
  });
  at(SYMBOL.walker, () => {
    disc(136, 34, 20);
    line(26, [[132, 74], [124, 142]]);
    line(18, [[124, 142], [158, 186], [166, 236]]);
    line(18, [[124, 142], [104, 192], [70, 232]]);
    line(15, [[134, 82], [172, 118], [196, 112]]);
    line(15, [[128, 82], [92, 108], [84, 146]]);
  });
  at(SYMBOL.cart, () => {
    line(16, [[30, 56], [66, 56], [98, 168], [200, 168]]);
    line(12, [[74, 84], [218, 84], [200, 140], [92, 140]]);
    disc(112, 204, 17);
    disc(190, 204, 17);
  });
  at(SYMBOL.manhole, () => {
    g.fillStyle = '#3c3e41';
    disc(64, 64, 62);
    g.strokeStyle = '#1b1c1e';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(64, 64, 51, 0, 7);
    g.stroke();
    g.save();
    g.beginPath();
    g.arc(64, 64, 48, 0, 7);
    g.clip();
    g.fillStyle = '#54575b';
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if ((x + y) % 2) g.fillRect(x * 11, y * 11, 9, 9);
    g.restore();
  });
  at(SYMBOL.drain, () => {
    g.fillStyle = '#4a4d50';
    g.fillRect(4, 4, 120, 120);
    g.fillStyle = '#08090a';
    for (let i = 0; i < 7; i++) g.fillRect(14, 13 + i * 15, 100, 8);
    g.fillStyle = '#4a4d50';
    g.fillRect(58, 10, 12, 108);
  });
  at(SYMBOL.hatch, () => {
    g.fillStyle = '#5a5c5e';
    g.fillRect(2, 2, 124, 124);
    g.strokeStyle = '#222426';
    g.lineWidth = 4;
    g.strokeRect(8, 8, 112, 112);
    g.fillStyle = '#6c6f72';
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) g.fillRect(16 + x * 14, 16 + y * 14, 8, 8);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

/** A quad lying on the ground that shows one cell of the atlas; `heading` turns its top (0 = north). */
export function symbolQuad([cx, cy, cw, ch], x, z, w, d, heading, y) {
  const g = new THREE.PlaneGeometry(w, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, (cx + uv.getX(i) * cw) / 1024, 1 - (cy + (1 - uv.getY(i)) * ch) / 512);
  g.rotateX(-Math.PI / 2);
  g.rotateY(heading);
  g.translate(x, y, z);
  return g;
}
