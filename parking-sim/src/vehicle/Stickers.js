// Stickers on the bodywork and words on the glass. They are drawn once on a canvas and laid over the
// paint in the shader, seen from the side and from above, so they follow every curve, door and dent,
// come off with the paint where it is scratched, and lie under the dirt.
// The canvas holds no colours but two masks: red = the chosen colour, green = the one that goes with it.
import * as THREE from 'three';
import { BRAND, FITTING } from './styling.js';

const W = 1024;
const SIDE = { y0: 0.25, h: 0.8, px: 184 }; // metres of the car's side, and pixels in the picture
const TOP = { half: 0.8, px: 368 };
const H = SIDE.px * 2 + TOP.px;
const FONT = '"Sofia Sans Condensed", "Arial Narrow", Arial, sans-serif';
const MAIN = '#ff0000';
const SECOND = '#00ff00';

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
const nothing = () => {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  return t;
};

/** Words fitted into a box around x, y; `wide` is the most they may take. */
function words(g, text, x, y, size, wide, style = '800') {
  g.font = `${style} 100px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const k = Math.min(size / 100, wide / g.measureText(text).width);
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillText(text, 0, 6);
  g.restore();
}

/** Tongues of fire that start at s = 0 and run back along the car, between y0 and y1. */
function fire(g, y0, y1, long) {
  const n = 5;
  const step = (y1 - y0) / n;
  const reach = [0.72, 1, 0.8, 0.94, 0.62];
  g.beginPath();
  g.moveTo(-0.1, y0);
  for (let i = 0; i < n; i++) {
    const y = y0 + i * step;
    const tip = long * reach[i];
    const lick = i % 2 ? -0.5 : 0.5;
    g.bezierCurveTo(tip * 0.4, y - step * 0.1, tip * 0.62, y + step * (0.5 + lick), tip, y + step * (0.5 + lick * 0.5));
    if (i < n - 1) g.bezierCurveTo(tip * 0.7, y + step * 1.05, long * 0.3, y + step * 1.2, long * 0.24, y + step);
    else g.bezierCurveTo(tip * 0.6, y + step * 0.95, long * 0.3, y1, -0.1, y1);
  }
  g.closePath();
  g.fill();
}

// s = metres behind the nose, y = metres above the road (side) or from the middle (top)
const DESIGNS = {
  stripes: {
    top(g, { L }) {
      for (const side of [-1, 1]) {
        g.fillRect(0, side * 0.17 - 0.1, L, 0.2);
        g.fillRect(0, side * 0.31 - 0.011, L, 0.022);
      }
    },
  },
  sport: {
    side(g, { brand, from, to, clear: [y0, y1, low], text }) {
      const lean = 0.05;
      const slab = (a, b, y0, y1) => {
        g.beginPath();
        g.moveTo(a, y0);
        g.lineTo(b, y0);
        g.lineTo(b + lean, y1);
        g.lineTo(a + lean, y1);
        g.fill();
      };
      slab(from, to - 0.34, low, low + 0.055);
      for (let i = 0; i < 4; i++) slab(to - 0.3 + i * 0.085, to - 0.25 + i * 0.085, low, low + 0.055);
      text(brand.toUpperCase(), (from + to) / 2, (y0 + y1) / 2, (y1 - y0) * 1.3, to - from - 0.25, 'italic 800');
    },
  },
  checker: {
    side(g, { L }) {
      const a = 0.075;
      for (let row = 0; row < 2; row++) for (let i = row; i * a < L; i += 2) g.fillRect(i * a, 0.54 + row * a, a, a);
    },
  },
  rally: {
    side(g, { L, from, clear: [y0, y1], number, text }) {
      const s = from + 0.46;
      const y = (y0 + y1) / 2;
      const r = (y1 - y0) / 2 + 0.025;
      for (const d of [-0.045, 0.015]) {
        g.fillRect(0, y + d, s - r - 0.05, 0.03);
        g.fillRect(s + r + 0.05, y + d, L, 0.03);
      }
      g.beginPath();
      g.arc(s, y, r, 0, 7);
      g.fill();
      g.strokeStyle = SECOND;
      g.lineWidth = 0.012;
      g.beginPath();
      g.arc(s, y, r * 0.89, 0, 7);
      g.stroke();
      g.fillStyle = SECOND;
      text(number, s, y, r * 1.42, r * 1.5);
    },
  },
  flames: {
    side(g, { from }) {
      g.translate(0.12, 0);
      fire(g, 0.42, 0.86, from + 1.0);
    },
    top(g) {
      g.translate(0.08, 0);
      fire(g, -0.72, -0.02, 1.15);
      g.scale(1, -1);
      fire(g, -0.72, -0.02, 1.15);
    },
  },
};

function drawWrap(name, id, dims, k) {
  const c = document.createElement('canvas');
  c.width = Math.round(W * k);
  c.height = Math.round(H * k);
  const g = c.getContext('2d');
  const L = dims.length;
  const design = DESIGNS[name];
  const axle = L / 2 - dims.frontAxleZ;
  const info = { L, brand: FITTING[id].brand, number: FITTING[id].number, clear: FITTING[id].side, from: axle + 0.4, to: axle + dims.wheelbase - 0.42 };
  const [sx, sy, st] = [W / L, SIDE.px / SIDE.h, TOP.px / (2 * TOP.half)];
  const part = (y, h, draw) => {
    g.setTransform(k, 0, 0, k, 0, 0);
    g.save();
    g.beginPath();
    g.rect(0, y, W, h);
    g.clip();
    g.fillStyle = MAIN;
    draw();
    g.restore();
  };
  if (design.side) {
    for (const right of [0, 1]) {
      part(right * SIDE.px, SIDE.px, () => {
        // the left side has the nose on the left of the picture, the right side on the right
        const foot = (right + 1) * SIDE.px;
        const at = (s) => (right ? W - s * sx : s * sx);
        const text = (t, s, y, size, wide, style) => {
          g.save();
          g.setTransform(k * sx, 0, 0, k * sy, k * at(s), k * (foot - (y - SIDE.y0) * sy));
          words(g, t, 0, 0, size, wide, style);
          g.restore();
        };
        g.transform(right ? -sx : sx, 0, 0, -sy, right ? W : 0, foot + SIDE.y0 * sy);
        design.side(g, { ...info, text });
      });
    }
  }
  if (design.top) {
    part(2 * SIDE.px, TOP.px, () => {
      g.transform(sx, 0, 0, st, 0, 2 * SIDE.px + TOP.px / 2);
      design.top(g, info);
    });
  }
  return texture(c);
}

const BAND = { w: 1.16, h: 0.13 }; // metres on the glass
const REAR = { w: 0.96, h: 0.1 };

function drawBanner(text) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = MAIN;
  // each half of the picture is one window; its pixels are not square on the glass
  for (const [y, { w, h }] of [[64, BAND], [192, REAR]]) {
    g.save();
    g.translate(512, y);
    g.scale(1024 / w, 128 / h);
    words(g, text.toUpperCase(), 0, 0, h * 1.15, w * 0.96);
    g.restore();
  }
  return texture(c);
}

const PARS = 'varying vec3 vStickN;';
const PAINT_PARS = `${PARS}
uniform sampler2D uWrap;
uniform vec3 uWrapA, uWrapB;
uniform vec2 uWrapOn; // switched on, length of the car`;
const PAINT = `float stick = 0.0;
  if (uWrapOn.x > 0.5) {
    vec3 n = normalize(vStickN);
    float along = vBody.z / uWrapOn.y;
    float up = (vBody.y - ${SIDE.y0}) / ${SIDE.h};
    // sampled both, so that the filter has clean gradients
    vec2 fromSide = texture2D(uWrap, vec2(vBody.x > 0.0 ? 0.5 - along : 0.5 + along, 1.0 - (vBody.x > 0.0 ? 1.0 - up : 2.0 - up) * ${(SIDE.px / H).toFixed(5)})).rg;
    vec2 fromTop = texture2D(uWrap, vec2(0.5 - along, (0.5 - vBody.x / ${(2 * TOP.half).toFixed(2)}) * ${(TOP.px / H).toFixed(5)})).rg;
    float side = step(0.35, abs(n.x)) * step(0.005, up) * step(up, 0.995);
    vec2 mask = mix(fromTop * step(0.4, n.y) * step(abs(vBody.x), ${TOP.half - 0.01}), fromSide, side);
    stick = clamp(mask.r + mask.g, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(uWrapA, uWrapB, clamp(mask.g / max(stick, 0.01), 0.0, 1.0)), stick);
  }`;
const GLASS_PARS = `${PARS}
uniform sampler2D uBanner;
uniform vec3 uBannerInk, uBandFront, uBandRear; // height at the middle, how much the edge bends, height of the strip
uniform float uBannerOn;`;
const GLASS = `float stick = 0.0;
  if (uBannerOn > 0.5) {
    vec3 n = normalize(vStickN);
    float bend = vBody.x * vBody.x;
    float down = (uBandFront.x - uBandFront.y * bend - vBody.y) / uBandFront.z;
    float up = (vBody.y - uBandRear.x + uBandRear.y * bend) / uBandRear.z;
    vec2 a = vec2(vBody.x / ${BAND.w} + 0.5, 1.0 - 0.5 * clamp(down, 0.0, 1.0));
    vec2 b = vec2(0.5 - vBody.x / ${REAR.w}, 0.5 * clamp(up, 0.0, 1.0));
    float ink = texture2D(uBanner, a).r, inkRear = texture2D(uBanner, b).r;
    if (abs(n.x) < 0.6 && n.z > 0.12 && down > -0.5) { // not on a glass roof
      stick = 1.0 - smoothstep(1.0 - fwidth(down), 1.0, down);
      ink *= step(0.0, a.x) * step(a.x, 1.0);
      diffuseColor = mix(diffuseColor, vec4(mix(vec3(0.012), uBannerInk, ink), 1.0), stick);
    } else if (abs(n.x) < 0.6 && n.z < -0.12) {
      stick = inkRear * step(0.0, b.x) * step(b.x, 1.0) * step(0.0, up) * step(up, 1.0);
      diffuseColor = mix(diffuseColor, vec4(uBannerInk, 1.0), stick);
    }
  }`;

/** Goes on after coat(): what is put in last comes first in the shader, so dirt and scratches lie on top. */
function stick(material, uniforms, pars, code) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    const after = (which, chunk, text) => (sh[which] = sh[which].replace(`#include <${chunk}>`, `#include <${chunk}>\n${text}`));
    after('vertexShader', 'common', PARS);
    after('vertexShader', 'begin_vertex', 'vStickN = normal;');
    after('fragmentShader', 'common', pars);
    after('fragmentShader', 'color_fragment', code);
    after('fragmentShader', 'metalnessmap_fragment', 'metalnessFactor *= 1.0 - stick;');
  };
  material.customProgramCacheKey = () => `${key}-stick`;
}

const DARK = 0x0c0d0f;
const LIGHT = 0xf0f0ec;

export class Stickers {
  /** @param materials of one car, already coated */
  constructor(id, dims, materials, detail) {
    Object.assign(this, { id, dims, scale: detail === 'high' ? 2 : 1.25, wrap: 'plain', banner: '' });
    this.none = nothing();
    const strip = (yMid, ySide, high, long, size) => {
      const steep = high / long;
      return new THREE.Vector3(yMid, (yMid - ySide) / 0.3025, size * (steep / Math.hypot(1, steep)));
    };
    const { front: f, rear: r } = FITTING[id];
    const rear = strip(r[1], r[2], r[0] - r[1], r[3], REAR.h);
    rear.x += rear.z * 0.35; // clear of the rubber at the foot of the window
    this.paint = { uWrap: { value: this.none }, uWrapA: { value: new THREE.Color() }, uWrapB: { value: new THREE.Color() }, uWrapOn: { value: new THREE.Vector2(0, dims.length) } };
    this.glass = { uBanner: { value: this.none }, uBannerInk: { value: new THREE.Color() }, uBannerOn: { value: 0 }, uBandFront: { value: strip(f[0], f[1], f[0] - f[2], f[3], BAND.h) }, uBandRear: { value: rear } };
    stick(materials.paint, this.paint, PAINT_PARS, PAINT);
    stick(materials.glass, this.glass, GLASS_PARS, GLASS);
  }

  /** @param wrap id from WRAPS @param color number @param text on the glass */
  set({ wrap, wrapColor, banner }) {
    const { paint, glass } = this;
    paint.uWrapA.value.set(wrapColor);
    paint.uWrapB.value.set(paint.uWrapA.value.getHSL({}).l < 0.25 ? LIGHT : DARK);
    glass.uBannerInk.value.set(wrapColor === DARK ? 0x9aa0a6 : wrapColor); // black on black says nothing
    if (wrap !== this.wrap) {
      this.wrap = wrap;
      this.swap(paint.uWrap, wrap in DESIGNS && drawWrap(wrap, this.id, this.dims, this.scale));
      paint.uWrapOn.value.x = wrap in DESIGNS ? 1 : 0;
    }
    if (banner !== this.banner) {
      this.banner = banner;
      this.swap(glass.uBanner, banner && drawBanner(banner === BRAND ? FITTING[this.id].brand : banner));
      glass.uBannerOn.value = banner ? 1 : 0;
    }
  }

  swap(uniform, fresh) {
    if (uniform.value !== this.none) uniform.value.dispose();
    uniform.value = fresh || this.none;
  }

  dispose() {
    this.swap(this.paint.uWrap);
    this.swap(this.glass.uBanner);
    this.none.dispose();
  }
}
