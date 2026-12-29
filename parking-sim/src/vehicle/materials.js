// Materials and small painted textures shared by the player's car and the parked cars.
// Blender exports every surface with a material name; the names below are that contract.
import * as THREE from 'three';
import { mulberry32, makeCanvas, normalFromHeight } from '../world/textures.js';
import BMW_PICTURES from './bmwPictures.js';
import MERCEDES_PICTURES from './mercedesPictures.js';
import MUSTANG_PICTURES from './mustangPictures.js';
import { cabinOf } from './cabins.js';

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

/** Upholstery, 0.06 m per tile: perforated leather, woven cloth or ribbed vinyl. */
function fabricNormal(kind) {
  const N = 128;
  const h = new Float32Array(N * N).fill(1);
  const rnd = mulberry32(11);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (kind === 'leather') {
        const [i, j] = [Math.floor(x / 16), Math.floor(y / 16)];
        const d = Math.hypot((x % 16) - 7.5, (y % 16) - 7.5);
        h[y * N + x] = (i + j) % 2 ? 1 : 1 - 0.9 * Math.max(0, 1 - d / 3.2);
      } else if (kind === 'cloth') {
        const over = (Math.floor(x / 8) + Math.floor(y / 8)) % 2;
        const t = ((over ? x : y) % 8) / 8;
        h[y * N + x] = 0.55 + 0.45 * Math.sin(t * Math.PI) + 0.12 * rnd();
      } else {
        h[y * N + x] = 0.6 + 0.4 * Math.abs(Math.sin((x / 32) * Math.PI));
      }
    }
  }
  return canvasTexture(normalFromHeight(h, N, kind === 'vinyl' ? 2.4 : 1.5), { srgb: false, repeat: true });
}

/** What the band across the dashboard is made of; light grey, the material adds the colour. */
function decorTexture(kind) {
  const N = 256;
  const c = makeCanvas(N);
  const g = c.getContext('2d');
  const rnd = mulberry32(23);
  g.fillStyle = '#c4c4c4';
  g.fillRect(0, 0, N, N);
  if (kind === 'carbon') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const over = (x + y) % 4 < 2;
        const [px, py] = [x * 16, y * 16];
        const f = over ? g.createLinearGradient(px, 0, px + 16, 0) : g.createLinearGradient(0, py, 0, py + 16);
        const [lo, hi] = over ? ['#777', '#f4f4f4'] : ['#3c3c3c', '#8a8a8a'];
        f.addColorStop(0, lo);
        f.addColorStop(0.5, hi);
        f.addColorStop(1, lo);
        g.fillStyle = f;
        g.fillRect(px, py, 16, 16);
      }
    }
  } else if (kind === 'wood') {
    // long lines along the car's width that wander around a few knots
    const knots = Array.from({ length: 3 }, () => [rnd() * N, rnd() * N, 10 + rnd() * 14]);
    for (let i = 0; i < 150; i++) {
      const y0 = rnd() * N;
      const dark = rnd();
      g.strokeStyle = dark > 0.45 ? `rgba(30,18,10,${0.08 + 0.3 * rnd() ** 2})` : `rgba(255,240,215,${0.05 + 0.18 * rnd()})`;
      g.lineWidth = 0.6 + 2.4 * rnd() ** 2;
      for (const off of [-N, 0, N]) {
        g.beginPath();
        for (let x = 0; x <= N; x += 8) {
          let y = y0 + 5 * Math.sin((x / N) * Math.PI * 2 + y0 * 0.04);
          for (const [kx, ky, r] of knots) y += Math.sign(y0 - ky) * r * Math.exp(-(((x - kx) / 22) ** 2) - ((y0 - ky) / 30) ** 2);
          g.lineTo(x, y + off);
        }
        g.stroke();
      }
    }
  } else if (kind === 'metal') {
    for (let i = 0; i < 700; i++) {
      const v = 150 + Math.floor(rnd() * 105);
      g.fillStyle = `rgba(${v},${v},${v},.35)`;
      g.fillRect(0, rnd() * N, N, 1);
    }
  } else if (kind === 'vinyl') {
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.14)';
      g.fillRect(rnd() * N, rnd() * N, 1.5, 1.5);
    }
  }
  return canvasTexture(c, { repeat: true });
}
const DECOR = {
  wood: { roughness: 0.28, metalness: 0, size: 0.34, clearcoat: 1 },
  carbon: { roughness: 0.35, metalness: 0.35, size: 0.045, clearcoat: 1 },
  metal: { roughness: 0.42, metalness: 0.85, size: 0.12, clearcoat: 0 },
  lacquer: { roughness: 0.06, metalness: 0.1, size: 1, clearcoat: 1 },
  vinyl: { roughness: 0.7, metalness: 0, size: 0.08, clearcoat: 0 },
};

/** Short dense pile. */
function pileNormal() {
  const N = 128;
  const rnd = mulberry32(31);
  return canvasTexture(normalFromHeight(Float32Array.from({ length: N * N }, () => rnd()), N, 1.1), { srgb: false, repeat: true });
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

const PICTURES = { ...BMW_PICTURES, ...MERCEDES_PICTURES, ...MUSTANG_PICTURES };
const picture = (name, repeat = false, srgb = true) =>
  once('picture-' + name, () => {
    const t = new THREE.TextureLoader().load(PICTURES[name]);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });

/** Many small parts in one draw: colour, roughness and metal come with the points of the mesh. */
function plainMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 0.1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFinish;\nvarying vec2 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = aFinish;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor * (1.0 - vFinish.y); // light that bounces around the cabin');
  };
  m.customProgramCacheKey = () => 'plain';
  return m;
}

/**
 * @param {number} paintColor
 * @param {{plate: string, detail: 'high'|'low', shows?: Record<string, THREE.Texture>, id?: string}} o
 */
export function carMaterials(paintColor, { plate, detail, shows = {}, id = '' }) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const high = detail === 'high';
  const led = once('led', ledTexture);
  const grain = high ? once('grain', grainNormal) : null;
  const C = cabinOf(id);
  const fabric = once('fabric' + C.fabric, () => fabricNormal(C.fabric));
  const decor = DECOR[C.decor];
  const soft = { normalMap: grain, normalScale: new THREE.Vector2(0.3, 0.3), envMapIntensity: 0.75 };
  const glow = (map, k) => std({ color: 0x000000, roughness: 0.22, emissive: 0xffffff, emissiveMap: map ?? null, emissiveIntensity: k });
  const sidewall = once('sidewall', () => sidewallTexture(high ? 2048 : 1024));
  const paint = () => phys({ color: paintColor, metalness: 0.4, roughness: 0.46, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9 });
  const all = {
    paint: paint(),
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
    amber: std({ color: 0x000000, roughness: 1, envMapIntensity: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    taillight: phys({ color: 0x7a0a0c, roughness: 0.15, clearcoat: 1, emissive: 0xff1a14, emissiveMap: led, emissiveIntensity: 0.55 }),
    brake_light: phys({ color: 0x5a0608, roughness: 0.15, clearcoat: 1, map: led, emissive: 0xff1a10, emissiveMap: led, emissiveIntensity: 0 }),
    tail_glass: phys({ color: 0x3a0304, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 1.8, depthWrite: false }),
    reflector: phys({ color: 0x7c090c, roughness: 0.22, clearcoat: 1 }),
    reverse_light: phys({ color: 0xc6cbd0, roughness: 0.1, clearcoat: 1, map: led, emissive: 0xffffff, emissiveIntensity: 0 }),
    defroster: std({ color: 0x3a2018, roughness: 0.7 }),
    interior: std({ color: C.interior, roughness: 0.74, ...soft }),
    lower: std({ color: C.lower, roughness: 0.72, ...soft }),
    carpet: std({ color: C.carpet, roughness: 1, normalMap: high ? once('pile', pileNormal) : null, envMapIntensity: 0.6 }),
    stitch: std({ color: C.stitch, roughness: 0.8 }),
    decor: (decor.clearcoat && high ? phys : std)({ color: C.decorColor, map: once('decor' + C.decor, () => decorTexture(C.decor)), roughness: decor.clearcoat && !high ? 0.15 : decor.roughness, metalness: decor.metalness, ...(decor.clearcoat && high ? { clearcoat: 1, clearcoatRoughness: 0.04 } : {}) }),
    ambient: std({ color: 0x20242a, roughness: 0.4, emissive: C.ambient, emissiveIntensity: 0.3 }),
    headliner: std({ color: C.roof, roughness: 1, emissive: new THREE.Color(C.roof).multiplyScalar(0.2), envMapIntensity: 0.7 }),
    seat: std({ color: C.seat, roughness: C.fabric === 'cloth' ? 0.8 : 0.55, ...soft }),
    seat_insert: std({ color: C.insert, roughness: C.fabric === 'cloth' ? 0.95 : 0.6, normalMap: fabric, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.75 }),
    gauges: glow(shows.gauges, 1.25),
    screen: glow(shows.screen, 1.1),
    climate: glow(shows.climate, 0.9),
    shifter: glow(shows.shifter, 0.9),
    mirror: std({ color: 0xc4cbd2, roughness: 0.03, metalness: 1 }),
    tire: std({ color: 0x565759, roughness: 0.78, map: sidewall }),
    tread: std({ color: 0x232324, roughness: 0.95, normalMap: once('tread', treadNormal), normalScale: new THREE.Vector2(1.4, 1.4) }),
    rim: std({ color: 0xc9cdd2, roughness: 0.2, metalness: 1 }),
    rim_dark: std({ color: 0x1d1f22, roughness: 0.35, metalness: 0.75 }),
    brake_disc: std({ color: 0x8b8d90, roughness: 0.38, metalness: 1 }),
    caliper: std({ color: 0xb3241b, roughness: 0.4, metalness: 0.2 }),
    plain: plainMaterial(),
    ...(OWN[id] ?? OWN.landcruiser)({ std, phys, high, C, soft, paint }),
  };
  if (!ONE_SIDED.has(id)) for (const name of BOTH_SIDES) all[name].side = THREE.DoubleSide;
  if (id === 'etron') all.paint.side = THREE.FrontSide; // its sheet metal has two layers of its own, millimetres apart
  return all;
}
/** The faces of most downloaded models look either way. */
const ONE_SIDED = new Set(['bmw', 'mercedes']);
const BOTH_SIDES = ['paint', 'trim', 'chrome', 'plain', 'interior', 'lower', 'carpet', 'headliner', 'm_saddle', 'm_walnut', 'wheelwell', 'underbody', 'screen', 'gauges', 'frit', 'seat'];

/** What only one of the cars has; no other loads its pictures. */
const OWN = {
  bmw: ({ std, phys, high, C, soft }) => ({
    m_carbon: (high ? phys : std)({ color: 0xffffff, map: picture('carbon', true), roughness: 0.38, metalness: 0.5, ...(high ? { clearcoat: 1, clearcoatRoughness: 0.04 } : {}) }),
    m_badge: std({ color: 0xffffff, map: picture('badge'), roughness: 0.25, metalness: 0.2 }),
    m_leather: std({ color: C.seat, roughness: 0.56, ...soft }),
    m_perforated: std({ color: 0xffffff, map: picture('perforated', true), roughness: 0.62 }),
    m_suede: std({ color: 0xc9ced6, map: picture('suede', true), roughness: 1, envMapIntensity: 0.6 }),
    m_buttons: std({ color: 0xffffff, map: picture('buttons'), emissive: 0xffffff, emissiveMap: picture('buttons'), emissiveIntensity: 0.25, roughness: 0.3 }),
    m_laser: phys({ color: 0x16243a, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.55, clearcoat: 1 }),
    m_disc: std({ color: 0xffffff, map: picture('disc'), roughness: 0.32, metalness: 0.75 }),
  }),
  mercedes: ({ std, phys, high }) => {
    const hide = { map: picture('hide', true), ...(high ? { normalMap: picture('hideNormal', true, false), normalScale: new THREE.Vector2(0.8, -0.8) } : {}) };
    return {
      grille: std({ color: 0x4a4d50, roughness: 0.45, metalness: 0.3, map: once('honeycomb', honeycombTexture) }),
      m_hide: std({ color: 0xffffff, roughness: 0.55, envMapIntensity: 0.75, ...hide }),
      m_wood: (high ? phys : std)({ color: 0xffffff, map: picture('wood'), roughness: high ? 0.35 : 0.15, ...(high ? { clearcoat: 1, clearcoatRoughness: 0.05 } : {}) }),
      m_engine: std({ color: 0xffffff, map: picture('engine'), roughness: 0.6, metalness: 0.2 }),
      m_badge: std({ color: 0xffffff, map: picture('star'), roughness: 0.25, metalness: 0.5 }),
      m_buttons: std({ color: 0xffffff, map: picture('buttons', true), emissive: 0xffffff, emissiveMap: picture('buttons', true), emissiveIntensity: 0.12, roughness: 0.4 }),
    };
  },
};

/** Woven carbon on the outside, drawn like the band in the cabin. */
OWN.r8 = (kit) => ({
  ...OWN.landcruiser(kit),
  m_carbon: (kit.high ? kit.phys : kit.std)({ color: 0x7b8087, map: once('decorcarbon', () => decorTexture('carbon')), roughness: kit.high ? 0.32 : 0.2, metalness: 0.35, ...(kit.high ? { clearcoat: 1, clearcoatRoughness: 0.05 } : {}) }),
});
OWN.landcruiser = ({ std, phys, high, C, soft }) => ({
  m_saddle: std({ color: C.seat, roughness: 0.56, ...soft }),
  m_walnut: (high ? phys : std)({ color: C.decorColor, map: once('decor' + C.decor, () => decorTexture(C.decor)), roughness: high ? 0.28 : 0.15, metalness: DECOR[C.decor].metalness, ...(high ? { clearcoat: 1, clearcoatRoughness: 0.05 } : {}) }),
});

/** Black stripes lie on the paint of the bonnet and the tail, whatever colour that has. */
OWN.mustang = (kit) => ({
  ...OWN.landcruiser(kit),
  // bulbs behind red glass, no diodes
  taillight: kit.phys({ color: 0x960b0e, roughness: 0.15, clearcoat: 1, emissive: 0xff1a14, emissiveIntensity: 0.55 }),
  brake_light: kit.phys({ color: 0x8c0a0d, roughness: 0.15, clearcoat: 1, emissive: 0xff1a10, emissiveIntensity: 0 }),
  m_wing: kit.std({ color: 0x0b0c0e, roughness: 0.45, metalness: 0.1 }),
  m_louvre: kit.std({ color: 0x0b0c0e, roughness: 0.5, metalness: 0.1 }),
  m_decal: kit.std({ color: 0x08090a, alphaMap: picture('stripes', false, false), transparent: true, depthWrite: false, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
});

/** Prepares one exported mesh for its material: uvs and shadow flags. */
/** The big wing is painted like the body, but gives way to other spoilers: a surface of its own. */
OWN.supra = (kit) => ({
  ...OWN.landcruiser(kit),
  taillight: kit.phys({ color: 0x960b0e, roughness: 0.15, clearcoat: 1, emissive: 0xff1a14, emissiveIntensity: 0.55 }),
  brake_light: kit.phys({ color: 0x8c0a0d, roughness: 0.15, clearcoat: 1, emissive: 0xff1a10, emissiveIntensity: 0 }),
  m_wing: Object.assign(kit.paint(), { side: THREE.DoubleSide, userData: { painted: true } }),
});

const CASTERS = new Set(['paint', 'glass', 'frit', 'underbody', 'wheelwell', 'tire', 'm_carbon']); // the big surfaces are enough for a full shadow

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
    const k = extras.mesh ?? 7.5;
    projectUV(geo, (x, y) => [x * k, y * k]);
  } else if (['gauges', 'screen', 'climate'].includes(name)) {
    const [x0, x1, y0, y1] = extras[name];
    projectUV(geo, (x, y) => [(x1 - x) / (x1 - x0), (y - y0) / (y1 - y0)]);
  } else if (name === 'shifter') {
    const [x0, x1, z0, z1] = extras.shifter;
    projectUV(geo, (x, y, z) => [(x1 - x) / (x1 - x0), (z - z0) / (z1 - z0)]);
  } else if (name === 'seat_insert') {
    // comes with coordinates in metres
    const { uv } = geo.attributes;
    if (uv && !geo.userData.dressed) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.06, uv.getY(i) / 0.06);
    geo.userData.dressed = true;
  } else if (name === 'decor') {
    // the grain runs along the dashboard, along the doors and along the console
    const { size } = DECOR[extras.decor];
    const [, , back, ahead] = extras.shifter;
    projectUV(geo, (x, y, z) => {
      if (Math.abs(z - ahead - 0.13) < 0.024) return [x / size, (y + z) / size];
      return Math.abs(x) < 0.12 && z > back - 0.4 ? [z / size, (x + y) / size] : [z / size, (y + Math.abs(x)) / size];
    });
  } else if (['interior', 'lower', 'carpet', 'seat', 'm_leather', 'm_saddle'].includes(name)) {
    boxUV(geo, 0.055);
  } else if (name === 'm_carbon' && !geo.attributes.uv) {
    boxUV(geo, DECOR.carbon.size);
  } else if (name === 'm_walnut') {
    boxUV(geo, DECOR[extras.decor ?? 'wood'].size);
  } else if (['taillight', 'brake_light', 'amber', 'reverse_light'].includes(name)) {
    projectUV(geo, (x, y) => [x * 45, y * 45]);
  } else if (name === 'tread' && !geo.userData.dressed) {
    geo.userData.dressed = true;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 34);
  }
}
