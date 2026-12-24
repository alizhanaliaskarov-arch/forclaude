// Procedural textures (generated at start-up, so the project ships no image files).
import * as THREE from 'three';
import { mulberry32 } from './random.js';

export { mulberry32 };

export function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

/** Tileable value noise with a few octaves, values 0..1. */
export function fractalNoise(size, octaves, seed) {
  const rnd = mulberry32(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = 4 << o;
    const grid = new Float32Array(cells * cells);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    const step = size / cells;
    for (let y = 0; y < size; y++) {
      const gy = y / step;
      const y0 = Math.floor(gy) % cells;
      const y1 = (y0 + 1) % cells;
      let fy = gy - Math.floor(gy);
      fy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = x / step;
        const x0 = Math.floor(gx) % cells;
        const x1 = (x0 + 1) % cells;
        let fx = gx - Math.floor(gx);
        fx = fx * fx * (3 - 2 * fx);
        const a = grid[y0 * cells + x0] + (grid[y0 * cells + x1] - grid[y0 * cells + x0]) * fx;
        const b = grid[y1 * cells + x0] + (grid[y1 * cells + x1] - grid[y1 * cells + x0]) * fx;
        out[y * size + x] += (a + (b - a) * fy) * amp;
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

export function normalFromHeight(height, size, strength) {
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function finish(canvas, { srgb = false, repeat = 1, anisotropy = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Asphalt: colour, normal and roughness maps from one shared height field. */
export function asphaltTextures(size, anisotropy) {
  const coarse = fractalNoise(size, 5, 11);
  const rnd = mulberry32(12);
  // fine aggregate: per-pixel grains on top of the coarse wear pattern
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = coarse[i] * 0.35 + rnd() * 0.65;

  const col = makeCanvas(size);
  const g = col.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < height.length; i++) {
    const wear = coarse[i];
    const grain = height[i];
    const v = 78 + wear * 12 + (grain - 0.5) * 30;
    const stone = rnd() < 0.03 ? 26 : 0; // light stones in the mix
    img.data[i * 4] = v + 3 + stone;
    img.data[i * 4 + 1] = v + 1 + stone;
    img.data[i * 4 + 2] = v - 2 + stone;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const rough = makeCanvas(size);
  const rg = rough.getContext('2d');
  const rimg = rg.createImageData(size, size);
  for (let i = 0; i < height.length; i++) {
    const v = 200 + (1 - coarse[i]) * 50; // worn (lighter) parts are a bit smoother
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = Math.min(255, v);
    rimg.data[i * 4 + 3] = 255;
  }
  rg.putImageData(rimg, 0, 0);

  return {
    map: finish(col, { srgb: true, anisotropy }),
    normalMap: finish(normalFromHeight(height, size, 1.2), { anisotropy }),
    roughnessMap: finish(rough, { anisotropy }),
  };
}

/** Concrete paving slabs, 4 x 4 per tile, each a little different. */
export function slabTexture(size, anisotropy) {
  const n = fractalNoise(size, 5, 41);
  const rnd = mulberry32(42);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const tone = Array.from({ length: 16 }, () => [(rnd() - 0.5) * 11, (rnd() - 0.5) * 5]);
  const cell = size / 4;
  const joint = Math.max(1, size / 200);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const [t, warm] = tone[Math.floor(y / cell) * 4 + Math.floor(x / cell)];
      const edge = Math.min(x % cell, y % cell, cell - (x % cell), cell - (y % cell));
      let v = 128 + t + n[i] * 30 + (rnd() - 0.5) * 16;
      if (edge < joint) v *= 0.62;
      else if (edge < joint * 2.4) v *= 0.9;
      img.data[i * 4] = v + warm;
      img.data[i * 4 + 1] = v - 1;
      img.data[i * 4 + 2] = v - 7 - warm;
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return finish(c, { srgb: true, anisotropy });
}

/** Kerb stones: one tile is 1 m long and 0.5 m high, with a joint at the end. */
export function kerbTexture(size, anisotropy) {
  const n = fractalNoise(size, 5, 51);
  const rnd = mulberry32(52);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const up = 1 - y / size; // dirt collects at the bottom
      let v = 138 + n[i] * 40 + (rnd() - 0.5) * 16 - Math.max(0, 0.16 - up) * 330;
      if (x < size * 0.012) v *= 0.42;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v - 2;
      img.data[i * 4 + 2] = v - 7;
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return finish(c, { srgb: true, anisotropy });
}

export function concreteTexture(size, anisotropy) {
  const n = fractalNoise(size, 5, 21);
  const rnd = mulberry32(22);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    const v = 150 + n[i] * 40 + (rnd() - 0.5) * 14;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v - 2;
    img.data[i * 4 + 2] = v - 6;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // paving joints every quarter tile
  g.strokeStyle = 'rgba(70,66,60,0.55)';
  g.lineWidth = Math.max(1, size / 256);
  for (let i = 0; i <= 4; i++) {
    const p = (i * size) / 4;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, size);
    g.moveTo(0, p);
    g.lineTo(size, p);
    g.stroke();
  }
  return finish(c, { srgb: true, anisotropy });
}

/** A mown lawn seen from above: short blades in every direction, some of them dry. */
export function grassTextures(size, anisotropy) {
  const n = fractalNoise(size, 6, 31);
  const rnd = mulberry32(32);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  g.fillStyle = '#43502c';
  g.fillRect(0, 0, size, size);
  const N = size * 34;
  for (let i = 0; i < N; i++) {
    const [x, y] = [rnd() * size, rnd() * size];
    const k = n[(y | 0) * size + (x | 0)];
    const lift = 0.62 + 0.55 * k + rnd() * 0.3 + (i / N) * 0.12;
    const dry = rnd() < 0.1 ? 1 : 0;
    g.strokeStyle = `rgb(${(74 + dry * 38 + k * 18) * lift},${(90 + dry * 14) * lift},${(44 + dry * 14) * lift})`;
    g.lineWidth = 1 + rnd() * 0.6;
    const a = rnd() * 6.28;
    const l = (0.006 + rnd() * 0.012) * size;
    g.beginPath();
    for (const wx of x < l ? [0, size] : x > size - l ? [0, -size] : [0]) {
      for (const wy of y < l ? [0, size] : y > size - l ? [0, -size] : [0]) {
        g.moveTo(x + wx, y + wy);
        g.lineTo(x + wx + Math.cos(a) * l, y + wy + Math.sin(a) * l);
      }
    }
    g.stroke();
  }
  const { data } = g.getImageData(0, 0, size, size);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = data[i * 4 + 1] / 255;
  return { map: finish(c, { srgb: true, anisotropy }), normalMap: finish(normalFromHeight(height, size, 3.2), { anisotropy }) };
}

/** A few twigs full of leaves with a ragged, see-through edge (use with alphaTest). */
export function foliageTexture(size) {
  const rnd = mulberry32(77);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  // leaves are neutral in hue: each tree tints them with its own colour. The backdrop is
  // leaf-coloured too, so mipmaps do not bleed a dark outline into the edges.
  const leaf = (x, y, a, l, v) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    for (const side of [-1, 1]) { // the two halves of a leaf catch the light differently
      const w = v * (side > 0 ? 1.1 : 0.84);
      g.fillStyle = `rgb(${w * 0.95}, ${w}, ${w * 0.6})`;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(l * 0.5, side * l * 0.52, l, 0);
      g.closePath();
      g.fill();
    }
    g.restore();
  };
  const twigs = 34;
  for (let t = 0; t < twigs; t++) {
    const layer = t / twigs; // later twigs lie on top and catch more light
    let a = t * 2.39996 + rnd() * 0.5;
    const reach = (t < 12 ? 0.44 : 0.24 + rnd() * 0.2) * size;
    let [x, y] = [size / 2 + (rnd() - 0.5) * 0.12 * size, size / 2 + (rnd() - 0.5) * 0.12 * size];
    const steps = 15;
    for (let k = 0; k < steps; k++) {
      a += (rnd() - 0.5) * 0.4;
      x += (Math.cos(a) * reach) / steps;
      y += (Math.sin(a) * reach) / steps;
      const l = (0.05 + rnd() * 0.028) * size * (1 - 0.35 * (k / steps));
      const v = 70 + layer * 92 + rnd() * 58 + (k / steps) * 18;
      for (const s of [-1, 1]) leaf(x, y, a + s * (0.6 + rnd() * 0.7), l, v);
      if (k === steps - 1) leaf(x, y, a, l, v + 16);
    }
  }
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] > 8) continue;
    img.data[i] = 122;
    img.data[i + 1] = 130;
    img.data[i + 2] = 78;
  }
  g.putImageData(img, 0, 0);
  const t = finish(c, { srgb: true, anisotropy: 4 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Furrowed bark, tileable around the trunk. */
export function barkTextures(size) {
  const n = fractalNoise(size, 6, 61);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      // the noise squeezed sideways gives long furrows
      const furrow = Math.abs(2 * n[(((y >> 2) % size) * size + ((x * 2 + Math.floor(n[i] * 18)) % size))] - 1);
      const h = Math.min(1, furrow * 3.4);
      height[i] = h;
      const v = 0.42 + 0.58 * h + (n[i] - 0.5) * 0.3;
      img.data.set([118 * v, 106 * v, 92 * v, 255], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
  return { map: finish(c, { srgb: true, anisotropy: 2 }), normalMap: finish(normalFromHeight(height, size, 1.6), { anisotropy: 2 }) };
}

/** The edge of a wood from afar: crowns behind crowns, clear above them. Tileable sideways. */
export function woodTexture(width) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = width / 8;
  const g = c.getContext('2d');
  const rnd = mulberry32(303);
  const H = c.height;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 46; i++) {
      const x = rnd() * width;
      const top = H * (0.1 + row * 0.2 + rnd() * 0.24);
      const r = H * (0.17 + rnd() * 0.13);
      const tint = rnd();
      for (let k = 0; k < 90; k++) {
        const a = rnd() * 6.28;
        const d = Math.sqrt(rnd()) * r;
        const [dx, dy] = [Math.cos(a) * d, Math.sin(a) * d * 1.25];
        const v = (0.55 + 0.5 * (0.5 - dy / (2.5 * r)) + rnd() * 0.22) * (0.72 + row * 0.14);
        g.fillStyle = `rgb(${(66 + tint * 26) * v},${(86 + tint * 14) * v},${48 * v})`;
        for (const wrap of [-width, 0, width]) {
          if (x + dx + wrap < -9 || x + dx + wrap > width + 9) continue;
          g.beginPath();
          g.arc(x + dx + wrap, top + r + dy, r * (0.1 + rnd() * 0.09), 0, 7);
          g.fill();
        }
      }
    }
  }
  const f = g.createLinearGradient(0, H * 0.62, 0, H);
  f.addColorStop(0, 'rgba(38,48,28,0)');
  f.addColorStop(0.45, 'rgba(38,48,28,1)');
  g.fillStyle = f;
  g.fillRect(0, H * 0.62, width, H);
  const img = g.getImageData(0, 0, width, H);
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] < 9) img.data.set([62, 78, 44], i);
  g.putImageData(img, 0, 0);
  const t = finish(c, { srgb: true, anisotropy: 4 });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Wooded hills seen from far away. */
export function canopyTexture(size) {
  const rnd = mulberry32(304);
  const n = fractalNoise(size, 4, 305);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  g.fillStyle = '#3a4a2c';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, (0.008 + rnd() * 0.012) * size];
    const open = n[(y | 0) * size + (x | 0)] > 0.6; // meadows between the woods
    const v = 0.8 + rnd() * 0.35;
    for (const [dx, dy, k] of [[r * 0.35, r * 0.4, 0.62], [0, 0, 1]]) {
      g.fillStyle = open ? `rgb(${112 * v},${118 * v},${66 * v})` : `rgb(${74 * v * k},${92 * v * k},${52 * v * k})`;
      for (const wx of [0, x < r * 2 ? size : -size]) for (const wy of [0, y < r * 2 ? size : -size]) {
        g.beginPath();
        g.arc(x + dx + wx, y + dy + wy, r, 0, 7);
        g.fill();
      }
    }
  }
  return finish(c, { srgb: true, anisotropy: 4 });
}

/** A clump of grass blades on a clear background (use with alphaTest). */
export function bladesTexture(size) {
  const rnd = mulberry32(88);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = (0.08 + rnd() * 0.84) * size;
    const h = (0.35 + rnd() * 0.6) * size;
    const lean = (rnd() - 0.5) * 0.36 * size;
    const w = (0.01 + rnd() * 0.012) * size;
    const v = 120 + rnd() * 90;
    const root = g.createLinearGradient(0, size, 0, size - h); // darker down between the blades
    root.addColorStop(0, `rgb(${v * 0.64}, ${v * 0.7}, ${v * 0.38})`);
    root.addColorStop(0.7, `rgb(${v * 0.9}, ${v}, ${v * 0.52})`);
    g.fillStyle = root;
    g.beginPath();
    g.moveTo(x - w, size);
    g.quadraticCurveTo(x - w * 0.6 + lean * 0.3, size - h * 0.6, x + lean, size - h);
    g.quadraticCurveTo(x + w * 0.8 + lean * 0.3, size - h * 0.6, x + w, size);
    g.fill();
  }
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] > 8) continue;
    img.data[i] = 120;
    img.data[i + 1] = 140;
    img.data[i + 2] = 74;
  }
  g.putImageData(img, 0, 0);
  const t = finish(c, { srgb: true, anisotropy: 2 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Soft grey noise, for breaking up large repeated surfaces. */
export function noiseTexture(size, seed) {
  const n = fractalNoise(size, 5, seed);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = Math.min(255, Math.max(0, (n[i] - 0.5) * 420 + 128));
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c);
}
