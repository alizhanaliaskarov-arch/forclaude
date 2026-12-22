// Procedural textures (generated at start-up, so the project ships no image files).
import * as THREE from 'three';

export function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

export function grassTexture(size, anisotropy) {
  const n = fractalNoise(size, 6, 31);
  const rnd = mulberry32(32);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    const k = n[i];
    const blade = (rnd() - 0.5) * 26;
    img.data[i * 4] = 70 + k * 26 + blade * 0.5;
    img.data[i * 4 + 1] = 92 + k * 30 + blade * 0.8;
    img.data[i * 4 + 2] = 50 + k * 12 + blade * 0.3;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c, { srgb: true, anisotropy });
}

/** A tuft of leaves with a ragged, see-through edge (use with alphaTest). */
export function foliageTexture(size) {
  const rnd = mulberry32(77);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  // leaves are neutral in hue: each tree tints them with its own colour. The backdrop is
  // leaf-coloured too, so mipmaps do not bleed a dark outline into the edges.
  const N = 900;
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 0.47;
    const lobes = 0.8 + 0.2 * Math.sin(a * 5 + 1.3) * Math.cos(a * 3);
    const x = (0.5 + Math.cos(a) * d * lobes) * size;
    const y = (0.5 + Math.sin(a) * d * lobes) * size;
    const layer = i / N; // later leaves lie on top and catch more light
    const v = 105 + layer * 95 + rnd() * 45;
    g.fillStyle = `rgb(${v * 0.92}, ${v}, ${v * 0.62})`;
    g.save();
    g.translate(x, y);
    g.rotate(rnd() * Math.PI * 2);
    const l = (0.018 + rnd() * 0.016) * size;
    g.beginPath();
    g.ellipse(0, 0, l, l * 0.48, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] > 8) continue;
    img.data[i] = 138;
    img.data[i + 1] = 150;
    img.data[i + 2] = 93;
  }
  g.putImageData(img, 0, 0);
  const t = finish(c, { srgb: true, anisotropy: 4 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A clump of grass blades on a clear background (use with alphaTest). */
export function bladesTexture(size) {
  const rnd = mulberry32(88);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const x = (0.12 + rnd() * 0.76) * size;
    const h = (0.45 + rnd() * 0.5) * size;
    const lean = (rnd() - 0.5) * 0.4 * size;
    const w = (0.018 + rnd() * 0.02) * size;
    const v = 120 + rnd() * 90;
    g.fillStyle = `rgb(${v * 0.86}, ${v}, ${v * 0.5})`;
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

/** Windows grid for distant buildings. */
export function facadeTexture(seed) {
  const rnd = mulberry32(seed);
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  const base = ['#8c96a0', '#b3ab9d', '#7d6a5c', '#9aa4ad', '#c8c1b4'][Math.floor(rnd() * 5)];
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const lit = rnd();
      g.fillStyle = lit < 0.15 ? '#9fb4c8' : lit < 0.6 ? '#3e4d5c' : '#2c3844';
      g.fillRect(x * 32 + 6, y * 32 + 7, 20, 18);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
