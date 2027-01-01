// The towers of the business district. Each is a pile of storeys lofted from one outline to the next,
// hung with glass: panes, frames, the floors between them and the lights at night come from a shader,
// so that a tower with four thousand windows is a few hundred triangles.
import * as THREE from 'three';
import { CELL } from '../world/City.js';
import { share } from '../world/ambience.js';
import { DIR } from './sides.js';

const PANE = 1.5; // metres between the frames
const LOBBY = 6.4; // height of the entrance hall
/** Colour of the glass, of the frames, and how much of the frames there is. */
const GLASSES = [
  { glass: 0x5a7486, frame: 0xb9c2c9 },
  { glass: 0x5b7a78, frame: 0x3d454b },
  { glass: 0x40566a, frame: 0xe3e6e6 },
  { glass: 0x7a7468, frame: 0xd8d0c0 },
  { glass: 0x8a6844, frame: 0x3a322b },
  { glass: 0x2f363c, frame: 0xc4c8ca },
];

/** Glass from the pavement to the roof. uv = panes and storeys, colour = the glass, aFrame = the frames, aGlow = a band of light. */
export function curtainWall() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.55, envMapIntensity: 1.25 });
  material.defines = { USE_UV: '' };
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFrame; attribute float aGlow; varying vec3 vFrame; varying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFrame = aFrame; vGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFrame; varying float vGlow;
        uniform float uWindows, uNight;
        float paneHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 pane = floor(vUv), inPane = fract(vUv), blur = max(fwidth(vUv), vec2(1e-4));
        float hazy = clamp(max(blur.x, blur.y) * 1.6 - 0.3, 0.0, 1.0); // from afar the grid melts into one tone
        vec2 rim = min(inPane, 1.0 - inPane);
        float bars = max(1.0 - smoothstep(0.035, 0.035 + blur.x, rim.x), 1.0 - smoothstep(0.02, 0.02 + blur.y, rim.y));
        float sill = 1.0 - smoothstep(0.2 - blur.y, 0.2 + blur.y, inPane.y); // the floor behind its own darker pane
        bars = mix(bars, 0.12, hazy);
        sill = mix(sill, 0.2, hazy);
        float own = paneHash(pane);
        float clear = (1.0 - bars) * (1.0 - sill);
        diffuseColor.rgb *= mix(0.78 + 0.44 * own, 1.0, hazy);
        diffuseColor.rgb *= 1.0 - 0.45 * sill;
        diffuseColor.rgb = mix(diffuseColor.rgb, vFrame, bars);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.3, sill), 0.45, bars);')
      .replace('#include <normal_fragment_maps>', `
        // no two panes hang quite the same: each shows another piece of the sky
        vec2 lean = (vec2(own, paneHash(pane + 17.0)) - 0.5) * 0.035 * (1.0 - hazy);
        normal = normalize(normal + (viewMatrix * vec4(lean.x, lean.y, lean.x, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `
        // offices are lit in rows: whoever works late has a neighbour who does
        float late = 0.55 * paneHash(vec2(floor(pane.x / 4.0) + 3.0, pane.y)) + 0.45 * own;
        float lit = 1.0 - smoothstep(uWindows * 0.8 - 0.02, uWindows * 0.8 + 0.02, late);
        lit = mix(lit, uWindows * 0.3, hazy);
        vec3 bulb = mix(vec3(1.0, 0.68, 0.36), vec3(0.95, 0.86, 0.7), step(0.55, paneHash(vec2(pane.y, floor(pane.x / 9.0)))));
        totalEmissiveRadiance += bulb * lit * clear * (0.12 + 0.42 * fract(own * 31.7)) * (0.55 + 0.45 * smoothstep(0.2, 0.9, inPane.y)) * step(0.001, uWindows);
        totalEmissiveRadiance += vGlow * uNight * vec3(0.75, 0.88, 1.0) * 1.5;`);
  };
  return material;
}

const rect = (w, d, cut = 0) => {
  const [a, b] = [w / 2, d / 2];
  return cut
    ? [[-a + cut, b], [a - cut, b], [a, b - cut], [a, -b + cut], [a - cut, -b], [-a + cut, -b], [-a, -b + cut], [-a, b - cut]]
    : [[-a, b], [a, b], [a, -b], [-a, -b]];
};
const oval = (w, d, n = 32) => Array.from({ length: n }, (_, i) => {
  const t = Math.PI / 2 - ((i + 0.5) / n) * Math.PI * 2;
  return [(Math.cos(t) * w) / 2, (Math.sin(t) * d) / 2];
});
const scaled = (pts, k) => pts.map(([x, z]) => [x * k, z * k]);

export class Glass {
  constructor() {
    this.data = { position: [], normal: [], uv: [], color: [], aFrame: [], aGlow: [] };
    this.offset = 0;
  }

  /** Walls between the outline `low` at height y0 and `high` at y1 (a number, or one for each corner). */
  loft(put, low, high, y0, y1, look, { round = false, glow = 0 } = {}) {
    const d = this.data;
    const [glass, frame] = [new THREE.Color(look.glass), new THREE.Color(look.frame)];
    const n = low.length;
    const top = (i) => (Array.isArray(y1) ? y1[i] : y1);
    let along = (this.offset += 40);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const long = Math.hypot(low[j][0] - low[i][0], low[j][1] - low[i][1]);
      const [u0, u1] = [along, along + Math.max(1, Math.round(long / PANE))].map((u) => (round ? u : u));
      along = u1;
      const p = [[low[i], y0], [low[j], y0], [high[j], top(j)], [high[i], top(i)]].map(([[x, z], y]) => put(x, y, z));
      const e1 = new THREE.Vector3().subVectors(p[1], p[0]);
      const e2 = new THREE.Vector3().subVectors(p[3], p[0]);
      const flat = e1.cross(e2).normalize();
      const radial = (k) => put(low[k][0], 0, low[k][1]).sub(put(0, 0, 0)).setY(0).normalize();
      const normals = round ? [radial(i), radial(j), radial(j), radial(i)] : [flat, flat, flat, flat];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        d.position.push(p[k].x, p[k].y, p[k].z);
        d.normal.push(normals[k].x, normals[k].y, normals[k].z);
        d.uv.push(k === 1 || k === 2 ? u1 : u0, p[k].y / CELL);
        d.color.push(glass.r, glass.g, glass.b);
        d.aFrame.push(frame.r, frame.g, frame.b);
        d.aGlow.push(glow);
      }
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(this.data)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'uv' ? 2 : name === 'aGlow' ? 1 : 3));
    return g;
  }
}

/** A flat lid or a slab with any outline. */
function slab(put, pts, y, h) {
  const pos = [];
  const push = (...ps) => ps.forEach((p) => pos.push(p.x, p.y, p.z));
  const n = pts.length;
  const c = put(0, y + h, 0);
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % n]];
    const [a0, b0, a1, b1] = [put(a[0], y, a[1]), put(b[0], y, b[1]), put(a[0], y + h, a[1]), put(b[0], y + h, b[1])];
    push(a0, b0, b1, a0, b1, a1, c, a1, b1, put(0, y, 0), b0, a0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * One tower of plan.js. @param glass Glass of its block @param b {matte, metal} @param beacons gets the red lights: [x, y, z]
 * @param front (a, y, b, w, h, kind) puts a piece of the entrance hall up
 */
export function skyscraper(h, glass, b, beacons) {
  const n = DIR[h.side];
  const u = [n[1], -n[0]];
  const put = (x, y, z) => new THREE.Vector3(h.x + u[0] * x + n[0] * z, y, h.z + u[1] * x + n[1] * z);
  const { w, d, style } = h;
  const H = h.floors * CELL;
  const look = GLASSES[h.glass];
  const stone = [0xd9dcdc, 0x53595e, 0xe7e6e1, 0xd6cab4, 0x6b5a48, 0xdadcdd][h.glass];
  const plate = (pts, y, t, color = stone) => b.matte.add(slab(put, pts, y, t), color);
  const lid = (pts, y) => { // parapet and roof
    plate(scaled(pts, 1.012), y - 0.3, 1.5);
    plate(scaled(pts, 0.93), y + 1.1, 0.14, 0x5d6266);
  };
  const box = (kind, color, x, y, z, bw, bh, bd) => {
    const p = put(x, y, z);
    b[kind].box(color, p.x, y, p.z, bw, bh, bd, Math.atan2(n[0], n[1]));
  };
  const plant = (y, k = 1) => { // machines on the roof
    box('metal', 0x9aa0a6, -w * 0.12, y, d * 0.06, w * 0.34 * k, 2.6, d * 0.3 * k);
    box('metal', 0x7d848a, w * 0.2 * k, y, -d * 0.16 * k, 2.6, 1.8, 2.6);
    box('matte', 0xb9b7b0, w * 0.18 * k, y, d * 0.2 * k, 3.2, 2.2, 2.2);
  };
  const beacon = (x, y, z) => {
    const p = put(x, y, z);
    b.matte.box(0xc3202a, p.x, y, p.z, 0.4, 0.5, 0.4);
    beacons.push([p.x, y + 0.4, p.z]);
  };

  const plan = style === 'round' ? oval(w, d) : style === 'spire' ? rect(w, d, 7) : rect(w, d, style === 'slab' ? 1.4 : 0);
  const round = style === 'round';
  // the entrance hall stands back behind columns
  glass.loft(put, scaled(plan, 0.93), scaled(plan, 0.93), 0, LOBBY, { ...look, frame: stone }, { round });
  plate(plan, LOBBY - 0.5, 0.9);
  plate(scaled(plan, 1), 0, 0.16, 0xa9a59c);
  if (!round) {
    for (let i = 0; i < plan.length; i++) {
      const [p, q] = [plan[i], plan[(i + 1) % plan.length]];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const m = Math.max(1, Math.round(long / 6));
      for (let k = 0; k < m; k++) {
        const t = k / m;
        const at = put((p[0] + (q[0] - p[0]) * t) * 0.975, 0, (p[1] + (q[1] - p[1]) * t) * 0.975);
        b.matte.pole(stone, at.x, 0.1, at.z, 0.42, LOBBY - 0.5, 10);
      }
    }
  } else for (let i = 0; i < plan.length; i += 2) {
    const at = put(plan[i][0] * 0.97, 0, plan[i][1] * 0.97);
    b.matte.pole(stone, at.x, 0.1, at.z, 0.36, LOBBY - 0.5, 10);
  }
  box('matte', stone, 0, 4.1, d / 2 + 1.2, 9, 0.3, 3.4); // canopy
  const y0 = LOBBY + 0.4;

  /** Thin ribs from bottom to top on the straight sides. */
  const ribs = (pts, from, to, every, color, deep = 0.35) => {
    for (let i = 0; i < pts.length; i++) {
      const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (long < 5) continue;
      const m = Math.round(long / every);
      const ry = Math.atan2(n[0], n[1]) + (Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? 0 : Math.PI / 2);
      for (let k = 0; k <= m; k++) {
        const at = put(p[0] + ((q[0] - p[0]) * k) / m, 0, p[1] + ((q[1] - p[1]) * k) / m);
        b.metal.box(color, at.x, from, at.z, 0.2, to - from, 2 * deep, ry);
      }
    }
  };

  if (style === 'steps') {
    const tiers = [[1, 0, 0.5], [0.8, 0.5, 0.8], [0.58, 0.8, 1]];
    for (const [k, a, z] of tiers) {
      const pts = rect(w * k, d * k);
      const [low, high] = [Math.max(y0, a * H), z * H];
      glass.loft(put, pts, pts, low, high, look);
      ribs(pts, low, high, 6, look.frame);
      lid(pts, high);
    }
    plant(H + 1.2, 0.5);
    for (const x of [-1, 1]) beacon(x * w * 0.27, H + 1.2, d * 0.27);
  } else if (style === 'slab') {
    glass.loft(put, plan, plan, y0, H, look);
    ribs(plan, y0, H + 2.4, 3, look.frame, 0.5);
    lid(plan, H);
    plant(H + 1.2);
    for (let f = 10; f < h.floors - 3; f += 10) plate(scaled(plan, 1.015), f * CELL - 0.4, 0.9);
    for (const x of [-1, 1]) beacon(x * w * 0.45, H + 1.2, 0);
  } else if (style === 'cut') {
    // the roof falls from one side to the other
    const tops = plan.map(([x]) => (x < 0 ? H + 14 : H - 6));
    glass.loft(put, plan, plan, y0, tops, look);
    const roof = new THREE.BufferGeometry();
    const [p0, p1, p2, p3] = plan.map(([x, z], i) => put(x, tops[i] - 0.1, z));
    roof.setAttribute('position', new THREE.Float32BufferAttribute([p0, p1, p2, p0, p2, p3].flatMap((p) => [p.x, p.y, p.z]), 3));
    roof.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    roof.computeVertexNormals();
    b.metal.add(roof, 0x8b949b);
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) b.metal.bar(look.frame, put(plan[i][0], tops[i], plan[i][1]).toArray(), put(plan[j][0], tops[j], plan[j][1]).toArray(), 0.35, 6);
    for (const [x, z] of plan) b.metal.box(look.frame, put(x, 0, z).x, y0, put(x, 0, z).z, 0.7, (x < 0 ? H + 14 : H - 6) - y0, 0.7);
    for (const z of [-1, 1]) beacon(-w * 0.48, H + 14.2, z * d * 0.48);
  } else if (style === 'round') {
    glass.loft(put, plan, plan, y0, H, look, { round });
    for (let f = 5; f < h.floors - 1; f += 4) plate(scaled(plan, 1.03), f * CELL - 0.25, 0.5);
    lid(plan, H);
    const crown = scaled(plan, 0.7);
    glass.loft(put, crown, crown, H + 1.2, H + 6, look, { round, glow: 0.5 });
    plate(scaled(crown, 1.04), H + 6, 0.5);
    beacon(0, H + 6.5, 0);
  } else { // 'spire': the tallest one grows thinner towards its needle
    const steps = [[1, y0], [0.97, 0.34 * H], [0.86, 0.66 * H], [0.7, 0.88 * H], [0.52, H]];
    for (let i = 1; i < steps.length; i++) {
      const [low, high] = [scaled(plan, steps[i - 1][0]), scaled(plan, steps[i][0])];
      glass.loft(put, low, high, steps[i - 1][1], steps[i][1] - 1.2, look);
      glass.loft(put, high, high, steps[i][1] - 1.2, steps[i][1], look, { glow: 1 }); // a belt of light
      for (let k = 0; k < plan.length; k++) b.metal.bar(look.frame, put(low[k][0], steps[i - 1][1], low[k][1]).toArray(), put(high[k][0], steps[i][1], high[k][1]).toArray(), 0.4, 6);
    }
    const top = scaled(plan, 0.52);
    lid(top, H);
    const tip = scaled(plan, 0.12);
    glass.loft(put, scaled(top, 0.82), tip, H + 1.2, H + 22, look, { glow: 0.18 });
    const c = put(0, 0, 0);
    b.metal.pole(0xd5dade, c.x, H + 20, c.z, 1, 34, 10, 0.12);
    beacon(0, H + 54, 0);
    beacon(w * 0.25, H + 1.2, d * 0.25);
    beacon(-w * 0.25, H + 1.2, -d * 0.25);
  }
}
