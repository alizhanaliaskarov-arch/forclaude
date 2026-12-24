// Materials and small painted textures shared by the player's car and the parked cars.
// Blender exports every surface with a material name; the names below are that contract.
import * as THREE from 'three';
import { mulberry32, makeCanvas, normalFromHeight } from '../world/textures.js';

function canvasTexture(c, { srgb = true, repeat = false, anisotropy = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** The painted textures are the same for every car: each is made once and kept. */
const made = new Map();
const once = (key, make) => made.get(key) ?? made.set(key, make()).get(key);

/** Draws one number plate into a 520 x 110 area. */
export function drawPlate(g, x, y, w, h, text) {
  const k = h / 112;
  g.save();
  g.translate(x, y);
  g.scale(w / 512, k);
  g.fillStyle = '#17181a';
  g.fillRect(0, 0, 512, 112);
  g.fillStyle = '#f4f4f0';
  g.fillRect(5, 5, 502, 102);
  g.strokeStyle = '#111';
  g.lineWidth = 3;
  g.strokeRect(11, 11, 490, 90);
  g.fillStyle = '#1d4fb0';
  g.fillRect(13, 13, 42, 86);
  g.fillStyle = '#ffffff';
  g.font = 'bold 22px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('KV', 34, 80);
  g.beginPath();
  g.arc(34, 42, 11, 0, 7);
  g.lineWidth = 3;
  g.strokeStyle = '#ffd84a';
  g.stroke();
  g.fillStyle = '#111';
  g.font = 'bold 82px "Arial Narrow", Arial, sans-serif';
  g.fillText(text, 280, 61);
  g.restore();
}

function plateTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  drawPlate(c.getContext('2d'), 0, 0, 512, 112, text);
  return canvasTexture(c);
}

function honeycombTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.fillStyle = '#040405';
  g.fillRect(0, 0, 128, 128);
  const r = 14.2;
  const h = 128 / 5; // five rows and six columns fit the tile exactly, so it repeats without seams
  const w = 128 / 6;
  g.lineWidth = 4;
  for (let row = -1; row <= 5; row++) {
    for (let col = -1; col <= 6; col++) {
      const cx = col * w;
      const cy = row * h + (Math.abs(col) % 2 ? h / 2 : 0);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.86);
      }
      g.closePath();
      g.strokeStyle = '#34373c';
      g.stroke();
    }
  }
  return canvasTexture(c, { repeat: true });
}

/** Rows of small light sources: lamps look like LED modules instead of flat stickers. */
function ledTexture() {
  const c = makeCanvas(64);
  const g = c.getContext('2d');
  g.fillStyle = '#5a5a5a';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      const cx = x * 32 + 16;
      const cy = y * 32 + 16;
      const s = g.createRadialGradient(cx, cy, 2, cx, cy, 17);
      s.addColorStop(0, '#ffffff');
      s.addColorStop(0.45, '#e2e2e2');
      s.addColorStop(1, 'rgba(90,90,90,0)');
      g.fillStyle = s;
      g.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  return canvasTexture(c, { repeat: true });
}

/** Tread blocks between the grooves. u runs around the tyre, v across it. */
function treadNormal() {
  const N = 128;
  const h = new Float32Array(N * N).fill(1);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const across = y / N;
      const lean = Math.abs(across - 0.5) * 60; // sipes sweep backwards towards the shoulders
      const p = (x + lean) % 64;
      const shoulder = across < 0.24 || across > 0.76;
      if (p < (shoulder ? 9 : 5)) h[y * N + x] = 0;
      else if (!shoulder && Math.abs(p - 34) < 1.6 && across > 0.3 && across < 0.7) h[y * N + x] = 0.35;
    }
  }
  return canvasTexture(normalFromHeight(h, N, 2.4), { srgb: false, repeat: true });
}

/** Raised lettering and rings on the side of a tyre. u runs around, v from the tread to the rim. */
function sidewallTexture(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size / 16;
  const k = size / 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#7a7a7a';
  g.fillRect(0, 0, c.width, c.height);
  g.scale(k, k);
  g.fillStyle = '#5c5c5c';
  g.fillRect(0, 118, 2048, 10);
  g.fillStyle = '#929292';
  for (const y of [6, 104]) g.fillRect(0, y, 2048, 3);
  // fine ribs near the shoulder
  g.fillStyle = '#6a6a6a';
  for (let x = 0; x < 2048; x += 8) g.fillRect(x, 10, 3, 12);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const write = (text, x, px, color) => {
    g.fillStyle = color;
    g.font = `800 ${px}px "Arial Black", Arial, sans-serif`;
    g.fillText(text, x, 64);
  };
  for (const x of [256, 1280]) {
    write('TREVIA', x, 58, '#c4c4c4');
    write('SPORT GT', x + 330, 34, '#a6a6a6');
    write('225/45 R18 95W', x + 660, 26, '#9c9c9c');
  }
  return canvasTexture(c, { repeat: true });
}

/** Perforated upholstery with stitched channels, 0.2 m per tile. */
function seatNormal() {
  const N = 256;
  const h = new Float32Array(N * N).fill(1);
  const dot = (cx, cy, r, depth) => {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d <= r) h[((cy + y + N) % N) * N + ((cx + x + N) % N)] = 1 - depth * (1 - d / (r + 1));
      }
    }
  };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) dot(x * 16 + 8 * (y % 2), y * 16 + 4, 3, 0.9);
  for (let i = 0; i < N; i++) {
    for (let w = -5; w <= 5; w++) {
      const k = 1 - Math.exp(-(w * w) / 8);
      const j = ((0 + w + N) % N) * N + i;
      h[j] = Math.min(h[j], k);
    }
  }
  return canvasTexture(normalFromHeight(h, N, 1.6), { srgb: false, repeat: true });
}

function grainNormal() {
  const N = 128;
  const rnd = mulberry32(5);
  const h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = rnd();
  const s = new Float32Array(h.length); // blurred once: soft-touch plastic, not sandpaper
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += h[((y + b + N) % N) * N + ((x + a + N) % N)];
      s[y * N + x] = v / 9;
    }
  }
  return canvasTexture(normalFromHeight(s, N, 1.4), { srgb: false, repeat: true });
}

/** Soft dark spot that sits under a car, where the sky light does not reach. */
export const contactShadowTexture = () => once('contact', paintContactShadow);

function paintContactShadow() {
  const W = 128;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const soft = (v) => {
    const k = Math.min(1, Math.max(0, v));
    return k * k * (3 - 2 * k);
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // distance to a rounded rectangle, in pixels
      const dx = Math.max(0, Math.abs(x - W / 2 + 0.5) - (W / 2 - 40));
      const dy = Math.max(0, Math.abs(y - H / 2 + 0.5) - (H / 2 - 40));
      const d = Math.hypot(dx, dy) / 38;
      const i = (y * W + x) * 4;
      img.data[i + 3] = 235 * soft(1 - d);
    }
  }
  g.putImageData(img, 0, 0);
  return canvasTexture(c, { anisotropy: 2 });
}

/** uv from a planar projection, so flat decals work on meshes exported without uvs */
export function projectUV(geo, fn) {
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [u, v] = fn(p.getX(i), p.getY(i), p.getZ(i));
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** uv from the side each vertex faces most: good enough for grain and stitching. */
export function boxUV(geo, metres) {
  const n = geo.attributes.normal;
  let i = 0;
  projectUV(geo, (x, y, z) => {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    i++;
    if (ax > ay && ax > az) return [z / metres, y / metres];
    if (ay > az) return [x / metres, z / metres];
    return [x / metres, y / metres];
  });
}

/**
 * @param {number} paintColor
 * @param {{plate: string, detail: 'high'|'low', gauges?: THREE.Texture, screen?: THREE.Texture}} o
 */
export function carMaterials(paintColor, { plate, detail, gauges = null, screen = null }) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const high = detail === 'high';
  const led = once('led', ledTexture);
  const grain = high ? once('grain', grainNormal) : null;
  const seat = once('seat', seatNormal);
  const sidewall = once('sidewall', () => sidewallTexture(high ? 2048 : 1024));
  return {
    paint: phys({ color: paintColor, metalness: 0.35, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9 }),
    glass: phys({ color: 0x0b1117, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.8 }),
    frit: std({ color: 0x050506, roughness: 0.08, metalness: 0.1 }),
    trim: std({ color: 0x0b0c0e, roughness: 0.38, metalness: 0.15 }),
    chrome: std({ color: 0xe2e5e9, roughness: 0.08, metalness: 1 }),
    underbody: std({ color: 0x0d0d0e, roughness: 0.95 }),
    wheelwell: std({ color: 0x070707, roughness: 1 }),
    grille: std({ color: 0xffffff, roughness: 0.4, metalness: 0.35, map: once('honeycomb', honeycombTexture) }),
    plate: std({ color: 0xffffff, roughness: 0.45, map: once('plate' + plate, () => plateTexture(plate)) }),
    headlight: phys({ color: 0x9fb0c0, metalness: 0.9, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xdfeaff, emissiveIntensity: 0.12, map: null }),
    lens: phys({ color: 0x9fb0c0, metalness: 0.9, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xdfeaff, emissiveIntensity: 0 }),
    lamp_glass: phys({ color: 0xdfe8ef, roughness: 0.02, transparent: true, opacity: 0.14, envMapIntensity: 2.2, depthWrite: false }),
    drl: std({ color: 0xffffff, emissive: 0xeaf3ff, emissiveIntensity: 1.8, roughness: 0.3 }),
    amber: phys({ color: 0x8a3b06, roughness: 0.18, clearcoat: 1, map: led }),
    taillight: phys({ color: 0x7a0a0c, roughness: 0.15, clearcoat: 1, emissive: 0xff1a14, emissiveMap: led, emissiveIntensity: 0.55 }),
    brake_light: phys({ color: 0x5a0608, roughness: 0.15, clearcoat: 1, map: led, emissive: 0xff1a10, emissiveMap: led, emissiveIntensity: 0 }),
    tail_glass: phys({ color: 0x3a0304, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 1.8, depthWrite: false }),
    reflector: phys({ color: 0x7c090c, roughness: 0.22, clearcoat: 1 }),
    reverse_light: phys({ color: 0xc6cbd0, roughness: 0.1, clearcoat: 1, map: led, emissive: 0xffffff, emissiveIntensity: 0 }),
    defroster: std({ color: 0x3a2018, roughness: 0.7 }),
    interior: std({ color: 0x2b2e33, roughness: 0.78, normalMap: grain, normalScale: new THREE.Vector2(0.3, 0.3) }),
    headliner: std({ color: 0x83878d, roughness: 1, emissive: 0x3b3e42 }),
    seat: std({ color: 0x1d1c1c, roughness: 0.62, normalMap: grain, normalScale: new THREE.Vector2(0.35, 0.35) }),
    seat_insert: std({ color: 0x3b332c, roughness: 0.7, normalMap: seat }),
    gauges: std({ color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveMap: gauges, emissiveIntensity: 1.25 }),
    screen: std({ color: 0x000000, roughness: 0.25, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 1.1 }),
    mirror: std({ color: 0xc4cbd2, roughness: 0.03, metalness: 1 }),
    tire: std({ color: 0x303030, roughness: 0.86, map: sidewall }),
    tread: std({ color: 0x141414, roughness: 0.95, normalMap: once('tread', treadNormal), normalScale: new THREE.Vector2(1.4, 1.4) }),
    rim: std({ color: 0xc9cdd2, roughness: 0.2, metalness: 1 }),
    rim_dark: std({ color: 0x1d1f22, roughness: 0.35, metalness: 0.75 }),
    brake_disc: std({ color: 0x8b8d90, roughness: 0.38, metalness: 1 }),
    caliper: std({ color: 0xb3241b, roughness: 0.4, metalness: 0.2 }),
  };
}

/** Prepares one exported mesh for its material: uvs and shadow flags. */
const CASTERS = new Set(['paint', 'underbody', 'wheelwell', 'tire']); // the big surfaces are enough for a full shadow

export function dress(mesh, name, materials, extras = {}) {
  const mat = materials[name];
  if (mat) mesh.material = mat;
  mesh.castShadow = CASTERS.has(name);
  mesh.receiveShadow = true;
  const geo = mesh.geometry;
  if (name === 'plate') {
    const f = extras.plate_f;
    const r = extras.plate_r;
    projectUV(geo, (x, y, z) =>
      z > 0 ? [(x + 0.26) / 0.52, (y - f[0]) / (f[1] - f[0])] : [(0.26 - x) / 0.52, (y - r[0]) / (r[1] - r[0])],
    );
  } else if (name === 'grille') {
    projectUV(geo, (x, y) => [x * 7.5, y * 7.5]);
  } else if (name === 'gauges' || name === 'screen') {
    const [x0, x1, y0, y1] = extras[name];
    projectUV(geo, (x, y) => [(x1 - x) / (x1 - x0), (y - y0) / (y1 - y0)]);
  } else if (name === 'seat_insert') {
    boxUV(geo, 0.2);
  } else if (name === 'interior' || name === 'seat') {
    boxUV(geo, 0.055);
  } else if (['taillight', 'brake_light', 'amber', 'reverse_light'].includes(name)) {
    projectUV(geo, (x, y) => [x * 45, y * 45]);
  } else if (name === 'tread' && !geo.userData.dressed) {
    geo.userData.dressed = true; // the tyre is shared by all cars
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 34);
  }
}
