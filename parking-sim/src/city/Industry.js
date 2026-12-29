// The works north of the highway: warehouses, a factory with a saw-tooth roof, a power station, a tank
// farm, a container yard and a concrete plant. Built from many small parts in the shared batches.
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { shared, shine } from '../world/ambience.js';
import { mulberry32 } from '../world/random.js';
import { BRICK, FRONT, GATE, GLASS, PLASTER, gable, triangle } from './Buildings.js';
import { YARDS } from './plan.js';

const Y = 0.13; // the yards lie as high as the sidewalks
const STEEL = 0x9aa0a6;
const DARK = 0x33383d;

/** Walls of equal panels; `pick(c, r, face, cols)` gives [uv, colour]. */
function clad(t, h, f, H, tall, wide, pick) {
  t.sides(h, f, (p, dir, n, len, face) => {
    const cols = Math.round(len / wide);
    const cw = len / cols;
    const rows = Math.round(H / tall);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const what = pick(c, r, face, cols, rows);
      if (what) t.fronts.panel([p[0] + dir[0] * c * cw, (r * H) / rows, p[1] + dir[1] * c * cw], dir, cw, H / rows, n, what[0], what[1]);
    }
  });
}
const local = (f, kind, t) => (geo, color, a, y, b, turn = 0) => {
  const [x, z] = f.at(a, b);
  t.b[kind].add(geo, color, x, y, z, f.ry + turn);
};

const DRAW = {
  /** A warehouse of light panels with roller gates along its front. */
  shed(t, h) {
    const f = t.frame(h);
    const { box, at, u, n } = f;
    const { w, d, tone, trim, gates, docks } = h;
    const H = h.h;
    clad(t, h, f, H, 2.9, 3.4, (c, r, face, cols, rows) => (r === rows - 2 && face !== 'front' && c % 3 === 1 ? [GLASS[c % 4], 0xffffff] : [GATE, r === rows - 1 ? trim : tone]));
    box('matte', 0x77797a, 0, 0, 0, w + 0.24, 0.9, d + 0.24);
    // gates with rubber around them, bumpers and a lamp each
    const step = w / (gates + 0.6);
    const [gw, gh] = docks ? [3.4, 4.2] : [4, 4.6];
    for (let i = 0; i < gates; i++) {
      const a = (i - (gates - 1) / 2) * step;
      const [x, z] = at(a - gw / 2, d / 2 + 0.2);
      t.fronts.panel([x, 0.15, z], u, gw, gh - 0.15, n, GATE, i % 5 === 3 ? 0x8f9499 : 0xe9ecee);
      for (const s of [-1, 1]) {
        box('matte', docks ? 0x1c1e20 : trim, a + s * (gw / 2 + 0.22), 0, d / 2 + 0.3, 0.44, gh + 0.4, docks ? 0.62 : 0.3);
        if (docks) box('matte', 0xffc928, a + s * (gw / 2 - 0.3), 0.55, d / 2 + 0.5, 0.26, 0.5, 0.3);
        else {
          const [px, pz] = at(a + s * (gw / 2 + 0.7), d / 2 + 1.1);
          t.b.matte.pole(0xffc928, px, 0, pz, 0.1, 1.1, 10);
          t.solids.push({ type: 'pole', x: px, z: pz, r: 0.1, h: 1.1 });
        }
      }
      box('matte', docks ? 0x1c1e20 : trim, a, gh, d / 2 + 0.3, gw + 0.88, 0.5, docks ? 0.7 : 0.3);
      box('matte', 0xfff2cc, a, gh + 0.75, d / 2 + 0.42, 0.7, 0.14, 0.3);
      if (i % 2 === 0) shine(...at(a, d / 2 + 3), { power: 0.6, h: 5, color: [1, 0.9, 0.74] });
    }
    box('metal', 0xc9ced2, 0, gh + 1.25, d / 2 + 1.1, w - 1, 0.14, 2.2);
    if (d < 30) {
      const rise = d * 0.1;
      const [x, z] = at(0, 0);
      t.b.matte.add(gable(w, d, rise, 0.45), 0x7f868b, x, H, z, f.ry);
      for (const s of [-1, 1]) t.b.matte.add(triangle(d, rise), tone, ...((p) => [p[0], H, p[1]])(at(s * (w / 2), 0)), f.ry + (s * Math.PI) / 2);
      const ridge = Math.floor(w / 9);
      for (let i = 0; i < ridge; i++) {
        const g = new THREE.CylinderGeometry(0.55, 0.55, 0.7, 12);
        local(f, 'metal', t)(g, STEEL, (i - (ridge - 1) / 2) * 9, H + rise + 0.45, 0);
      }
    } else {
      // a flat roof: parapet, rows of rooflights, machines
      box('matte', 0x6a7075, 0, H - 0.1, 0, w - 0.4, 0.15, d - 0.4);
      for (const s of [-1, 1]) {
        box('matte', trim, 0, H - 0.2, s * (d / 2), w + 0.3, 0.95, 0.3);
        box('matte', trim, s * (w / 2), H - 0.2, 0, 0.3, 0.95, d + 0.3);
      }
      for (let i = 0; i < Math.floor(w / 13); i++) for (const b of [-d * 0.3, 0, d * 0.3]) {
        const a = (i - (Math.floor(w / 13) - 1) / 2) * 13;
        box('matte', 0xd9dde0, a, H, b, 5.4, 0.35, 2.4);
        box('metal', 0xbcd0da, a, H + 0.35, b, 5, 0.18, 2);
      }
      for (const [a, b] of [[-w * 0.36, d * 0.14], [w * 0.1, -d * 0.16], [w * 0.38, d * 0.15]]) {
        box('metal', STEEL, a, H, b, 3.4, 1.7, 2.2);
        const g = new THREE.CylinderGeometry(0.7, 0.7, 0.2, 14);
        local(f, 'matte', t)(g, DARK, a, H + 1.75, b);
      }
    }
    for (const s of [-1, 1]) for (const k of [-1, 1]) box('metal', 0xb7bcc0, s * (w / 2 - 0.5), 0.2, k * (d / 2 + 0.12), 0.16, H - 0.3, 0.16); // pipes for the rain
    if (docks) { // the office at the end of the row
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        const [x, z] = at(-w / 2 + 0.5 + c * 1.9, d / 2 + 0.14);
        t.fronts.panel([x, r * 3.6 + 0.9, z], u, 1.8, 2.7, n, GLASS[(c + r) % 4], 0xffffff);
      }
    }
  },

  /** Brick halls in a row, each with a slope and a wall of glass on its roof. */
  sawtooth(t, h) {
    const f = t.frame(h);
    const { box, at } = f;
    const { w, d } = h;
    const H = h.h;
    const red = 0xb0644a;
    clad(t, h, f, H, 3.2, 3.6, (c, r, face, cols, rows) => (r && r < rows ? (c % 3 ? [GLASS[(c + r) % 4], 0xf2efe6] : [BRICK, red]) : [BRICK, r ? 0xc9b9a5 : red]));
    t.sides(h, f, (p, dir, n, len) => { // pillars of brick between the windows
      const cols = Math.round(len / 3.6);
      const cw = len / cols;
      for (let c = 0; c <= cols; c += 1.5) {
        const m = Math.min(c, cols) * cw;
        t.b.matte.box(0x9c5842, p[0] + dir[0] * m + n[0] * 0.12, 0, p[1] + dir[1] * m + n[1] * 0.12, dir[0] ? 0.6 : 0.34, H + 0.2, dir[0] ? 0.34 : 0.6);
      }
    });
    for (const s of [-1, 1]) box('matte', 0xcfc4b0, 0, H - 0.1, s * (d / 2 + 0.05), w + 0.5, 0.45, 0.5);
    const teeth = Math.round(w / 10);
    const tw = w / teeth;
    const rise = 4.3;
    for (let i = 0; i < teeth; i++) {
      const a = -w / 2 + i * tw;
      const shape = new THREE.Shape([[0, 0], [tw, 0], [0.5, rise], [0, rise]].map((q) => new THREE.Vector2(...q)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: d - 0.6, bevelEnabled: false }).translate(0, 0, -(d - 0.6) / 2);
      local(f, 'matte', t)(g, i % 2 ? 0x82878a : 0x797f83, a, H + 0.05, 0);
      const cells = Math.round((d - 1.4) / 3);
      const cw = (d - 1.4) / cells;
      const dir = f.n;
      for (let c = 0; c < cells; c++) {
        const [x, z] = at(a - 0.05, -(d - 1.4) / 2 + c * cw);
        t.fronts.panel([x, H + 0.55, z], dir, cw, rise - 0.9, [-f.u[0], -f.u[1]], GLASS[(c + i) % 4], 0xe6f0ee);
      }
      const p = new THREE.CylinderGeometry(0.4, 0.4, 1.6, 12);
      local(f, 'metal', t)(p, STEEL, a + tw * 0.45, H + rise * 0.62, i % 2 ? d * 0.2 : -d * 0.24);
    }
    // the big gate and its rails
    const [x, z] = at(-3, d / 2 + 0.36);
    t.fronts.panel([x, 0, z], f.u, 6, 5.4, f.n, GATE, 0x5e7f8f);
    box('matte', 0x3f5863, 0, 5.4, d / 2 + 0.4, 6.8, 0.5, 0.5);
    shine(...at(0, d / 2 + 4), { power: 1, h: 5, color: [1, 0.88, 0.7] });
  },

  /** The hall where the power station makes its current. */
  turbines(t, h) {
    const f = t.frame(h);
    const { box } = f;
    const { w, d } = h;
    const H = h.h;
    clad(t, h, f, H, 3.5, 3.4, (c, r, face, cols, rows) => {
      if (!r) return [face === 'front' && c % 6 === 2 ? GATE : PLASTER, 0xb9b6ad];
      return c % 4 === 1 || c % 4 === 2 ? (r < rows - 1 ? [GLASS[(c + r) % 4], 0xffffff] : [PLASTER, 0xd8d3c6]) : [PLASTER, 0xd8d3c6];
    });
    t.sides(h, f, (p, dir, n, len) => {
      const cols = Math.round(len / 3.4);
      const cw = len / cols;
      for (let c = 0; c <= cols; c += 4) t.b.matte.box(0xc6c0b1, p[0] + dir[0] * Math.min(c + 0.98, cols) * cw + n[0] * 0.2, 0, p[1] + dir[1] * Math.min(c + 0.98, cols) * cw + n[1] * 0.2, dir[0] ? 0.8 : 0.6, H + 0.4, dir[0] ? 0.6 : 0.8);
    });
    box('matte', 0xe2ddd0, 0, H, 0, w + 0.8, 0.8, d + 0.8);
    box('matte', 0x5b6166, 0, H + 0.75, 0, w - 0.8, 0.1, d - 0.8);
    box('matte', 0xd8d3c6, 0, H, -1, w - 14, 3.4, d * 0.45);
    box('metal', 0x7d8b94, 0, H + 3.4, -1, w - 13.4, 0.35, d * 0.5);
    for (let i = 0; i < 6; i++) box('metal', STEEL, (i - 2.5) * 13, H + 3.75, -1, 2.2, 1.4, 2.2);
    // ducts to the chimney behind the hall
    for (const a of [34, 40]) {
      const g = new THREE.CylinderGeometry(1.4, 1.4, 34, 16).rotateX(Math.PI / 2);
      local(f, 'metal', t)(g, 0xaab0b5, a, 12, -d / 2 - 16);
      for (const b of [-6, -20, -32]) box('metal', DARK, a, 0, -d / 2 + b + 2, 0.4, 10.6, 0.4);
    }
  },

  /** A tower that cools water: a shell of concrete on slanting legs. */
  cooling(t, { x, z, h }) {
    const { matte } = t.b;
    const legs = 5.2;
    const r = (y) => 12.6 + 7.4 * ((Math.max(0, 43 - y) / 38) ** 1.55) + 1.1 * (Math.max(0, y - 43) / 15) ** 1.4;
    const wall = (from, to, color, seg = 40) => {
      const n = 10;
      const pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(r(from + ((to - from) * i) / n), from + ((to - from) * i) / n));
      matte.add(new THREE.LatheGeometry(pts, seg), color, x, 0, z);
    };
    wall(legs, 30, 0xc4c0b5);
    wall(30, h - 4, 0xb9b5aa);
    wall(h - 4, h, 0xb0483a);
    const pts = [[r(h), h], [r(h) + 0.35, h], [r(h) + 0.35, h - 0.8]].map((p) => new THREE.Vector2(...p));
    matte.add(new THREE.LatheGeometry(pts, 40), 0xd8d5cc, x, 0, z);
    // inside
    const inner = Array.from({ length: 8 }, (_, i) => { const y = h - (i / 7) * (h - 20); return new THREE.Vector2(r(y) - 0.45, y); });
    matte.add(new THREE.LatheGeometry(inner, 32), 0x55534d, x, 0, z);
    matte.add(new THREE.RingGeometry(r(h) - 0.45, r(h) + 0.02, 40).rotateX(-Math.PI / 2), 0xd8d5cc, x, h, z);
    matte.add(new THREE.CircleGeometry(r(20) - 0.4, 32).rotateX(-Math.PI / 2), 0x3a3936, x, 21, z);
    const n = 22;
    for (let i = 0; i < n; i++) {
      const at = (k, rad, y) => { const a = (k / n) * Math.PI * 2; return [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad]; };
      for (const s of [-0.5, 0.5]) matte.bar(0xbdb9ae, at(i, r(0) + 0.9, 0), at(i + s, r(legs), legs + 0.1), 0.36, 6);
    }
    matte.pole(0xa7a49a, x, 0, z, r(0) + 1.7, 0.9, 40);
    matte.pole(0x23323a, x, 0.9, z, r(legs) - 2.5, 4, 28);
    t.beacons.push([x + r(h), h + 0.5, z], [x - r(h), h + 0.5, z]);
    (t.steam ||= []).push({ x, y: h - 1, z, r: r(h) * 0.75 });
  },

  chimney(t, { x, z, w, h }) {
    const { matte, metal } = t.b;
    const n = 9;
    const r = (y) => (w / 2) * (1 - 0.42 * (y / h));
    for (let i = 0; i < n; i++) {
      const [a, b] = [(h * i) / n, (h * (i + 1)) / n];
      const red = i >= n - 5 && (n - i) % 2;
      matte.pole(red ? 0xb93a2c : i >= n - 5 ? 0xe9e6dd : w > 5 ? 0xb9b4a8 : 0xa5604a, x, a, z, r(a), b - a, 24, r(b));
    }
    matte.pole(0x1a1b1c, x, h - 0.6, z, r(h) - 0.3, 0.62, 16);
    for (const y of w > 5 ? [h * 0.45, h * 0.72, h - 2.5] : [h - 2.5]) {
      metal.pole(DARK, x, y, z, r(y) + 1, 0.12, 24);
      for (let i = 0; i < 16; i++) {
        const [p, q] = [i, i + 1].map((k) => [x + Math.cos((k * Math.PI) / 8) * (r(y) + 0.95), y + 1.1, z + Math.sin((k * Math.PI) / 8) * (r(y) + 0.95)]);
        metal.bar(0xd8b13a, p, q, 0.035, 4);
        metal.bar(0xd8b13a, [p[0], y, p[2]], p, 0.03, 4);
      }
    }
    for (const s of [-0.22, 0.22]) metal.bar(DARK, [x + s, 1, z + r(1) + 0.18], [x + s, h - 2.4, z + r(h) + 0.18], 0.03, 4);
    t.beacons.push([x, h + 0.6, z]);
    if (w > 5) (t.steam ||= []).push({ x, y: h, z, r: 1.6, thin: true });
  },

  /** A tank for oil with a stair that winds around it. */
  tank(t, { x, z, w, h }) {
    const { matte, metal } = t.b;
    const r = w / 2;
    matte.pole(0x9c998f, x, 0, z, r + 0.5, 0.4, 40);
    matte.pole(0xe4e6e3, x, 0.4, z, r, h - 1.2, 44);
    const roof = new THREE.ConeGeometry(r + 0.05, 1.2, 44);
    matte.add(roof, 0xd6d9d7, x, h - 0.2, z);
    for (const y of [2.6, 5, 7.4, 9.8]) matte.pole(0xc8cbc8, x, y, z, r + 0.04, 0.09, 44);
    matte.pole(0x2a6fb0, x, h - 2.2, z, r + 0.05, 1, 44);
    const at = (a, rad, y) => [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad];
    const steps = 34;
    const angle = (i) => 0.6 + (i / steps) * 2.1;
    const height = (i) => 0.5 + (i / steps) * (h - 1.4);
    for (let i = 0; i < steps; i++) {
      const a = angle(i);
      const [px, , pz] = at(a, r + 0.55, 0);
      metal.box(0x8f959b, px, height(i), pz, 0.95, 0.06, 0.55, -a);
      if (i % 2) continue;
      metal.bar(0xd8b13a, at(a, r + 1, height(i)), at(a, r + 1, height(i) + 1), 0.025, 4);
      metal.bar(0xd8b13a, at(a, r + 1, height(i) + 1), at(angle(Math.min(steps, i + 2)), r + 1, height(Math.min(steps, i + 2)) + 1), 0.03, 4);
    }
    for (let i = 0; i < 28; i++) {
      const [a, b] = [(i / 28) * Math.PI * 2, ((i + 1) / 28) * Math.PI * 2];
      metal.bar(0xd8b13a, at(a, r - 0.15, h + 0.2), at(b, r - 0.15, h + 0.2), 0.03, 4);
      metal.bar(0xd8b13a, at(a, r - 0.15, h - 0.8), at(a, r - 0.15, h + 0.2), 0.025, 4);
    }
    for (const [a, rr] of [[4.2, 0.35], [4.5, 0.25]]) {
      metal.bar(0xb9bfc4, at(a, r - 0.2, 1.1), at(a, r + 1.8, 1.1), rr, 12);
      metal.bar(0xb0483a, at(a, r + 1.0, 1.1), at(a, r + 1.35, 1.1), rr + 0.16, 12);
    }
  },

  /** For cement: a cylinder that ends in a funnel, on four legs. */
  silo(t, { x, z, w, h }) {
    const { matte, metal } = t.b;
    const r = w / 2 - 0.2;
    matte.pole(0xd9dcda, x, 7, z, r, h - 8.4, 24);
    metal.add(new THREE.CylinderGeometry(r, 0.45, 3.4, 24), 0xb7bcc0, x, 5.3, z);
    metal.add(new THREE.CylinderGeometry(0.6, r, 1.4, 24), 0xc3c8cb, x, h - 0.7, z);
    for (const y of [9.4, 11.8, 14.2].filter((q) => q < h - 1.6)) metal.pole(0xb7bcc0, x, y, z, r + 0.05, 0.12, 24);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      metal.box(0x5a6066, x + sx * r * 0.7, 0, z + sz * r * 0.7, 0.32, 7.6, 0.32);
      metal.bar(0x5a6066, [x + sx * r * 0.7, 0.6, z + sz * r * 0.7], [x - sx * r * 0.7, 5.4, z + sz * r * 0.7], 0.07, 5);
    }
    metal.pole(DARK, x + 0.8, h, z, 0.35, 1.2, 10);
  },
};
/** @param t TownBuildings with the batches of the block @param h entry of BUILDINGS */
export const drawWorks = (t, h) => DRAW[h.type](t, h);

// ---------------------------------------------------------------- what stands in the yards
/** Side view of a lorry's cab as an outline [z, y], extruded across. */
const CAB = [[-1.05, 0.95], [1.05, 0.95], [1.16, 1.25], [1.14, 2.0], [0.98, 2.95], [0.72, 3.18], [-1.05, 3.24]];
const extrude = (outline, width, bevel = 0.07) => {
  const s = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  return g.translate(0, 0, -(width - 2 * bevel) / 2).rotateY(-Math.PI / 2);
};
const wheel = (b, x, z, r = 0.5, w = 0.32) => {
  b.matte.add(new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2), 0x1b1c1e, x, r, z);
  b.metal.add(new THREE.CylinderGeometry(r * 0.56, r * 0.5, w + 0.03, 12).rotateZ(Math.PI / 2), 0xb9bfc4, x, r, z);
};

/** One ribbed container, its middle at the origin, along z. */
function containerShape(color, length) {
  const b = new Batch();
  const [w, h] = [2.44, 2.59];
  const ribs = Math.round(length / 0.85);
  const step = (length - 0.3) / ribs;
  const side = [];
  for (let i = 0; i < ribs; i++) for (const [k, deep] of [[0, 0], [0.42, 0], [0.55, 0.07], [0.87, 0.07]]) side.push([-length / 2 + 0.15 + (i + k) * step, deep]);
  side.push([length / 2 - 0.15, 0]);
  for (const s of [-1, 1]) {
    const pos = [];
    for (let i = 1; i < side.length; i++) {
      const [p, q] = [side[i - 1], side[i]].map(([z, deep]) => [s * (w / 2 - 0.02 - deep), z]);
      const c = [[p[0], 0.14, p[1]], [q[0], 0.14, q[1]], [q[0], h - 0.1, q[1]], [p[0], h - 0.1, p[1]]];
      for (const k of s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(...c[k]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    b.add(g, color);
  }
  const frame = new THREE.Color(color).multiplyScalar(0.72).getHex();
  b.box(frame, 0, 0, 0, w, 0.16, length).box(color, 0, h - 0.12, 0, w - 0.04, 0.1, length - 0.04);
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) b.box(frame, s * (w / 2 - 0.07), 0, k * (length / 2 - 0.07), 0.16, h, 0.16);
    b.box(frame, s * (w / 2 - 0.05), h - 0.14, 0, 0.12, 0.14, length);
    b.box(color, 0, 0.1, s * (length / 2 - 0.08), w - 0.2, h - 0.2, 0.06);
    b.box(frame, 0, h - 0.14, s * (length / 2 - 0.07), w, 0.14, 0.14);
  }
  for (const x of [-0.75, -0.35, 0.35, 0.75]) b.box(0xc3c8cb, x, 0.2, length / 2, 0.05, h - 0.4, 0.05);
  return b.geometry();
}

export class Yards {
  constructor() {
    this.rnd = mulberry32(3434);
    this.long = [0xa8402f, 0x2f5f94, 0x3f7f5f, 0xc27a2c, 0xd9d9d4, 0x51606b].map((c) => containerShape(c, 12.19));
    this.short = [0x8f3a4a, 0x2a6fb0, 0xd2a52e, 0x6f7f3a].map((c) => containerShape(c, 6.06));
  }

  /** @param props Props, already writing into the batches of the block */
  furnish(id, props) {
    this.p = props;
    this[id]?.();
    const [x0, z0, x1, z1] = YARDS[id];
    if (id === 'P1' || id === 'Q1') this.fence(x0 + 0.4, z0 + 0.4, x1 - 0.4, z1 - 0.4, id === 'P1' ? 706 : 835);
  }

  /** A wire fence around a yard, with a gate of nine metres in the south. */
  fence(x0, z0, x1, z1, gate) {
    const { p } = this;
    const { metal } = p.b;
    const h = 2.3;
    for (const [a, b] of [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [gate + 4.5, z1]], [[gate - 4.5, z1], [x0, z1]], [[x0, z1], [x0, z0]]]) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.round(l / 3);
      for (let i = 0; i <= n; i++) metal.pole(0x6d757c, a[0] + ((b[0] - a[0]) * i) / n, Y, a[1] + ((b[1] - a[1]) * i) / n, 0.04, h + 0.1, 6);
      for (const y of [0.1, h]) metal.bar(0x6d757c, [a[0], Y + y, a[1]], [b[0], Y + y, b[1]], 0.025, 4);
      const g = new THREE.BufferGeometry();
      const c = [[a[0], Y, a[1]], [b[0], Y, b[1]], [b[0], Y + h, b[1]], [a[0], Y + h, a[1]]];
      const uv = [[0, 0], [l / 0.45, 0], [l / 0.45, h / 0.45], [0, h / 0.45]];
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((k) => c[k]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((k) => uv[k]), 2));
      g.computeVertexNormals();
      p.wires.push(g);
      p.solids.push({ type: 'box', x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: Math.abs(b[0] - a[0]) + 0.1, d: Math.abs(b[1] - a[1]) + 0.1, h: 2.4 });
    }
  }

  pipe(points, r = 0.28, color = 0xb9bfc4) {
    const { metal } = this.p.b;
    for (let i = 1; i < points.length; i++) {
      metal.bar(color, points[i - 1], points[i], r, 10);
      if (i < points.length - 1) metal.add(new THREE.SphereGeometry(r * 1.02, 10, 8), color, ...points[i]);
    }
  }

  /** Pipes side by side on a row of trestles. */
  rack(x0, x1, z, y = 4.4) {
    const { metal, matte } = this.p.b;
    for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / Math.round((x1 - x0) / 9)) {
      for (const s of [-1.3, 1.3]) metal.box(0x5a6066, x, Y, z + s, 0.26, y, 0.26);
      metal.box(0x5a6066, x, y - 0.2, z, 0.26, 0.26, 3.3);
      matte.box(0xa9a69e, x, 0, z, 0.8, 0.35, 3.6);
      this.p.solids.push({ type: 'box', x, z, w: 0.4, d: 3, h: 3 });
    }
    [[-1.1, 0.3, 0xc9ced2], [-0.35, 0.2, 0xd8b13a], [0.25, 0.24, 0xc9ced2], [1, 0.34, 0x4f8f6a]].forEach(([dz, r, c]) => this.pipe([[x0 - 1, y + 0.06 + r, z + dz], [x1 + 1, y + 0.06 + r, z + dz]], r, c));
  }

  /** @param load 'box' | 'container' | 'tank' | 'mixer' | null; (x, z) = the middle of the whole lorry, yaw = where it looks */
  truck(x, z, yaw, color, load = 'box', y = Y) {
    const b = { matte: new Batch(), metal: new Batch() };
    const short = load === 'mixer';
    const back = short ? -3.6 : -7.6; // rear end
    const front = short ? 3.4 : 6.6;
    const cz = front - 1.25;
    const dark = 0x1d2226;
    b.matte.add(extrude(CAB, 2.44, 0.14), color, 0, 0, cz);
    b.matte.add(extrude([[-0.95, 3.2], [0.62, 3.14], [0.2, 3.5], [-0.35, 3.82], [-0.95, 3.88]], 2.3, 0.12), color, 0, 0, cz); // shield against the wind
    b.matte.box(0x2a2e32, 0, 0.62, cz - 0.95, 2.36, 0.5, 0.5);
    b.matte.add(extrude([[0.7, 0.36], [1.24, 0.36], [1.34, 0.52], [1.34, 0.86], [1.2, 1.0], [0.7, 1.0]], 2.46, 0.08), 0x2a2e32, 0, 0, cz); // bumper
    b.metal.add(new THREE.PlaneGeometry(2.1, 0.98).rotateX(-0.166).translate(0, 2.47, cz + 1.235), 0x18222a);
    b.matte.box(dark, 0, 3.06, cz + 1.0, 2.2, 0.06, 0.34); // sun visor
    for (const s of [-1, 1]) {
      // side window, door with its handle and gaps, arch, step, mirror, lamps
      const pane = new THREE.ShapeGeometry(new THREE.Shape([[-0.42, 2.02], [0.86, 2.02], [0.72, 2.82], [-0.42, 2.86]].map((q) => new THREE.Vector2(...q)))).rotateY(s > 0 ? -Math.PI / 2 : -Math.PI / 2);
      if (s > 0) { const i = pane.index.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; pane.computeVertexNormals(); }
      b.metal.add(pane, 0x18222a, s * 1.232, 0, cz);
      for (const g of [-0.52, 0.94]) b.matte.box(dark, s * 1.215, 1.12, cz + g, 0.02, 1.76, 0.02);
      b.matte.box(dark, s * 1.225, 1.72, cz - 0.3, 0.04, 0.05, 0.2);
      b.matte.add(new THREE.TorusGeometry(0.6, 0.09, 8, 16, Math.PI).rotateY(Math.PI / 2), dark, s * 1.16, 0.5, cz + 0.05);
      b.metal.box(0x8f959b, s * 1.12, 0.5, cz + 0.78, 0.2, 0.06, 0.34);
      b.matte.box(0xf4f1e4, s * 0.88, 0.62, cz + 1.4, 0.44, 0.17, 0.08);
      b.matte.box(0xe08a1e, s * 1.16, 0.64, cz + 1.38, 0.1, 0.13, 0.1);
      b.matte.box(dark, s * 1.42, 2.0, cz + 0.98, 0.14, 0.66, 0.1).box(dark, s * 1.3, 2.66, cz + 0.98, 0.26, 0.05, 0.05);
      wheel(b, s * 1.05, cz + 0.05);
      for (const w of short ? [-1.2, -2.45] : [cz - 3.3, back + 1.5, back + 2.75, back + 4]) {
        wheel(b, s * 0.98, w, 0.5, 0.5);
        b.matte.box(dark, s * 1.0, 1.05, w, 0.5, 0.04, 1.1); // mudguard
      }
      if (!short) {
        b.metal.add(new THREE.CylinderGeometry(0.33, 0.33, 1.15, 16).rotateX(Math.PI / 2), 0xb9bfc4, s * 0.92, 0.66, cz - 1.85); // fuel tank
        b.matte.box(0xc9ced2, s * 1.2, 0.5, (back + 4.6 + cz - 4) / 2, 0.05, 0.62, cz - 4 - back - 4.6); // skirts
        b.metal.box(0x5a6066, s * 0.8, 0.02, cz - 4.6, 0.12, 1.1, 0.12); // legs of the trailer
      }
      b.matte.box(0xb32a22, s * 0.95, 0.85, back - 0.02, 0.36, 0.14, 0.06);
    }
    b.metal.box(0x8f959b, 0, 0.5, back + 0.12, 2.3, 0.12, 0.1);
    for (let i = 0; i < 5; i++) b.matte.box(dark, 0, 1.16 + i * 0.12, cz + 1.3, 1.6, 0.07, 0.05);
    b.metal.box(0xd8dcdf, 0, 1.82, cz + 1.3, 0.5, 0.05, 0.05);
    b.metal.box(0x3a4046, 0, 0.88, (back + cz) / 2, 0.95, 0.24, cz - back);
    if (load === 'box' || load === 'container') {
      const l = 12.19;
      if (load === 'container') b.matte.stamp(this.long[Math.floor(this.rnd() * this.long.length)], 0, 1.14, back + l / 2 + 0.1, 0);
      else {
        b.matte.box(0xe9ebea, 0, 1.12, back + l / 2 + 0.1, 2.5, 2.75, l);
        b.matte.box(color, 0, 2.2, back + l / 2 + 0.1, 2.53, 0.5, l - 1);
        for (const s of [-1, 1]) {
          b.metal.box(0xb9bfc4, s * 1.25, 1.12, back + l / 2 + 0.1, 0.05, 0.14, l).box(0xb9bfc4, s * 1.24, 3.75, back + l / 2 + 0.1, 0.06, 0.12, l);
          for (let i = 1; i < 8; i++) b.matte.box(0xd3d6d6, s * 1.25, 1.2, back + 0.1 + (l * i) / 8, 0.04, 2.6, 0.04);
        }
        for (const s of [-0.3, 0.3]) b.metal.box(0x8f959b, s, 1.2, back + 0.08, 0.05, 2.5, 0.05);
      }
    } else if (load === 'tank') {
      b.metal.add(new THREE.CapsuleGeometry(1.16, 9.6, 8, 20).rotateX(Math.PI / 2), 0xd3d8da, 0, 2.3, back + 6.1);
      for (const k of [2, 5, 8.2, 10.4]) b.metal.add(new THREE.TorusGeometry(1.17, 0.05, 6, 20), 0x9aa0a6, 0, 2.3, back + k);
      b.metal.box(0x8f959b, 0, 3.48, back + 6.1, 0.6, 0.06, 7);
    } else if (short) {
      const drum = [[0.05, -2.3], [0.75, -2.2], [1.2, -0.6], [1.2, 0.6], [0.8, 1.9], [0.5, 2.3], [0.42, 2.32]].map((q) => new THREE.Vector2(...q));
      b.matte.add(new THREE.LatheGeometry(drum, 20).rotateX(-Math.PI / 2 - 0.2), 0xd8d5cc, 0, 2.45, -0.9);
      b.matte.add(new THREE.CylinderGeometry(1.22, 1.22, 0.5, 20).rotateX(-Math.PI / 2 - 0.2), color, 0, 2.45, -0.9);
      b.metal.box(0x5a6066, 0, 1.1, 0.9, 1.5, 1.2, 0.3).box(0x5a6066, 0, 1.1, -2.7, 1.3, 1.5, 0.3);
    }
    for (const k of ['matte', 'metal']) this.p.b[k].stamp(b[k].geometry(), x, y, z, yaw);
    const l = front - back;
    const m = (front + back) / 2;
    this.p.solids.push({ type: 'box', x: x + Math.sin(yaw) * m, z: z + Math.cos(yaw) * m, w: 2.5, d: l, h: 3.8, rot: yaw });
  }

  mast(x, z, h = 14) {
    this.p.lamp(x, z, Y, [[1, 0], [-1, 0], [0, 1], [0, -1]], h);
  }

  P1() {
    this.rack(660, 752, -465);
    for (const [x, z, k] of [[671, -486, 1], [705, -486, 1], [739, -486, 1], [671, -444, -1], [705, -444, -1]]) {
      const a = k > 0 ? z + 12.6 : z - 12.6;
      this.pipe([[x - 4, 1, a], [x - 4, 1, -465 - k * 2.2], [x - 4, 4.9, -465 - k * 2.2], [x - 4, 4.9, -465]], 0.25);
    }
    // small tanks for gas, lying
    const { matte, metal } = this.p.b;
    for (const z of [-451, -446, -441]) {
      matte.add(new THREE.CapsuleGeometry(1.5, 12, 8, 24).rotateZ(Math.PI / 2), 0xe8eae7, 742, 2.6, z);
      matte.add(new THREE.CylinderGeometry(1.52, 1.52, 1, 24).rotateZ(Math.PI / 2), 0xb93a2c, 742, 2.6, z);
      for (const dx of [-4.5, 4.5]) matte.box(0xa9a69e, 742 + dx, Y, z, 0.7, 1.6, 2.6);
      metal.pole(STEEL, 742, 4, z, 0.35, 0.5, 12);
      this.p.solids.push({ type: 'box', x: 742, z, w: 15, d: 3, h: 4 });
    }
    // low walls around the tanks, in case one leaks
    for (const z of [-501.5, -469.8, -460.2, -428.8]) {
      const [a, b] = z < -465 ? [655, 754.5] : [655, 721];
      matte.box(0xb1aea5, (a + b) / 2, Y, z, b - a, 0.8, 0.35);
      this.p.solids.push({ type: 'box', x: (a + b) / 2, z, w: b - a, d: 0.35, h: 0.95 });
    }
    this.truck(700, -420.5, Math.PI / 2, 0x2a6fb0, 'tank');
    this.truck(668, -405, 0, 0xc9ced2, 'tank');
    this.mast(728, -428);
    this.mast(657, -421);
  }

  Q1() {
    const { matte, metal } = this.p.b;
    // transformers with their coolers, insulators and wires
    for (let i = 0; i < 4; i++) {
      const [x, z] = [798 + i * 14 + (i > 1 ? 18 : 0), -400];
      matte.box(0xa9a69e, x, 0, z, 6.4, 0.45, 4.6);
      matte.box(0x7c8a86, x, 0.45, z, 4.2, 2.7, 2.2);
      for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) metal.box(0x6f7d79, x + k * 0.55, 0.8, z + s * 1.5, 0.12, 2, 0.7);
      metal.add(new THREE.CylinderGeometry(0.45, 0.45, 3, 14).rotateZ(Math.PI / 2), 0x7c8a86, x, 3.9, z - 0.6);
      for (const k of [-1.3, 0, 1.3]) {
        for (let q = 0; q < 4; q++) matte.pole(0x7a3b26, x + k, 3.15 + q * 0.26, z + 0.6, 0.17, 0.14, 10, 0.1);
        metal.pole(STEEL, x + k, 3.1, z + 0.6, 0.05, 1.5, 6);
        metal.bar(0x3a4046, [x + k, 4.6, z + 0.6], [x + k * 0.8, 12, -409.6], 0.025, 4);
      }
      this.p.solids.push({ type: 'box', x, z, w: 6, d: 4.4, h: 3.4 });
    }
    // water for the towers
    this.pipe([[803, 1.4, -462], [803, 1.4, -446], [803, 1.4, -438.5]], 0.8, 0x4f7f94);
    this.pipe([[849, 1.4, -462], [849, 1.4, -446], [849, 1.4, -438.5]], 0.8, 0x4f7f94);
    this.p.solids.push({ type: 'box', x: 803, z: -451, w: 1.6, d: 24, h: 2 }, { type: 'box', x: 849, z: -451, w: 1.6, d: 24, h: 2 });
    this.mast(826, -448);
    this.mast(874, -404, 11);
    this.mast(790, -406, 11);
  }

  R1() {
    const { matte, metal } = this.p.b;
    const { rnd } = this;
    // two fields of containers with a lane between them for lorries, a crane above everything
    for (const [z0, rows] of [[-499.5, 5], [-473.5, 4]]) {
      for (let c = 0; c < 6; c++) {
        const x = 921 + c * 13.3;
        for (let r = 0; r < rows; r++) {
          const high = Math.floor(rnd() * 3.7);
          const z = z0 + r * 2.75;
          const two = rnd() < 0.3;
          for (let k = 0; k < high; k++) {
            if (two) for (const s of [-1, 1]) matte.stamp(this.short[Math.floor(rnd() * 4)], x + s * 3.08, Y + k * 2.6, z, Math.PI / 2);
            else matte.stamp(this.long[Math.floor(rnd() * 6)], x, Y + k * 2.6, z, Math.PI / 2);
          }
          if (high) this.p.solids.push({ type: 'box', x, z, w: 12.2, d: 2.5, h: high * 2.6, wall: true });
        }
      }
    }
    const blue = 0xe0a21e;
    const [xa, xb, z0, z1, H] = [955, 965, -503, -459.5, 17];
    for (const x of [xa, xb]) {
      for (const [z, s] of [[z0, 1], [z1, -1]]) {
        metal.box(blue, x, 0.9, z, 0.9, H, 0.9);
        metal.bar(blue, [x, H, z + s * 0.4], [x, H - 5, z], 0.2, 6);
        this.p.solids.push({ type: 'box', x, z, w: 1.4, d: 1.2, h: H });
        for (const k of [-0.8, 0.8]) metal.add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14).rotateX(Math.PI / 2), DARK, x + k, 0.55, z);
        matte.box(0x1b1d20, x, 0.7, z, 2.6, 0.5, 0.7);
      }
      metal.box(blue, x, H, (z0 + z1) / 2, 1.2, 1.7, z1 - z0 + 5);
      for (const y of [H + 2.7]) for (const s of [-0.7, 0.7]) metal.bar(0xd8d5cc, [x + s, y, z0 - 2], [x + s, y, z1 + 2], 0.035, 4);
    }
    for (const z of [z0, z1]) {
      metal.box(blue, (xa + xb) / 2, H - 0.4, z, xb - xa, 1, 0.8);
      metal.box(blue, (xa + xb) / 2, 5, z, xb - xa, 0.6, 0.6);
      metal.bar(blue, [xa, 5.4, z], [xb, H - 0.6, z], 0.16, 6);
      metal.box(0x6d757c, 960, Y - 0.02, z, 104, 0.12, 0.14);
    }
    matte.box(0x5a6066, 960, H + 1.7, -484, 9, 1.6, 4);
    matte.box(0xf1efe8, 957, H - 3, -481, 2.2, 2.6, 2.4);
    metal.box(0x27333c, 957, H - 2.2, -481, 2.26, 1.2, 2.44);
    metal.box(0xd8b13a, 960, 11.2, -484, 11.8, 0.4, 2.2);
    for (const dx of [-3, 3]) for (const dz of [-0.8, 0.8]) metal.bar(DARK, [960 + dx, 11.5, -484 + dz], [960 + dx * 0.8, H + 1.8, -484 + dz], 0.03, 4);
    matte.stamp(this.long[1], 960, 8.6, -484, Math.PI / 2);
    this.truck(935, -484, Math.PI / 2, 0xb93a2c, 'container');
    this.truck(1000, -484, Math.PI / 2, 0xe8eae7, 'container');
    this.truck(930, -434, -Math.PI / 2, 0x2f5f94, 'container');
    this.truck(990, -434, -Math.PI / 2, 0x3f7f5f, null);
    for (const x of [935, 985]) this.mast(x, -445);
  }

  P2() {
    // lorries backed up to the gates
    [[-354, 0xb93a2c], [-340.4, 0xe8eae7], [-333.4, 0x2f5f94], [-312.4, 0xe0a21e], [-284, 0xe8eae7], [-270, 0x3f7f5f]].forEach(([z, c], i) => this.truck(727.6, z, Math.PI / 2, c, i % 3 === 2 ? 'container' : 'box'));
    this.mast(653.5, -300, 11);
  }

  Q2() {
    const { matte } = this.p.b;
    for (const [x, z] of [[850, -293], [853, -293], [850, -289.6], [856, -292]]) this.pallet(x, z);
    this.truck(790, -363, Math.PI / 2, 0xe0a21e, 'box');
    matte.box(0x51606b, 884, Y, -334, 5, 1.6, 2.2);
    this.p.solids.push({ type: 'box', x: 884, z: -334, w: 5, d: 2.2, h: 1.7 });
  }

  pallet(x, z) {
    const { matte } = this.p.b;
    for (const k of [-0.5, 0, 0.5]) matte.box(0x9a7448, x + k, Y, z, 0.12, 0.12, 1.2);
    for (let i = 0; i < 6; i++) matte.box(0xa9824f, x, Y + 0.12, z - 0.52 + i * 0.21, 1.2, 0.03, 0.13);
    const h = 0.8 + this.rnd();
    matte.box(0xc3a878, x, Y + 0.16, z, 1.1, h, 1.1);
    matte.box(0xe8eae7, x, Y + 0.16 + h * 0.4, z, 1.12, 0.1, 1.12);
    this.p.solids.push({ type: 'box', x, z, w: 1.2, d: 1.2, h: h + 0.3 });
  }

  R2() {
    const { matte, metal } = this.p.b;
    // sand and gravel between concrete walls
    [[922, 0xc9ad74], [936, 0x8d8a83], [950, 0x6f6c66]].forEach(([x, c], i) => {
      const g = new THREE.ConeGeometry(5.6, 4 + i * 0.4, 22, 4);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (1 + 0.07 * Math.sin(k * 5.1)), p.getY(k), p.getZ(k) * (1 + 0.07 * Math.cos(k * 3.7)));
      g.computeVertexNormals();
      matte.add(g, c, x, 2 + i * 0.2, -307);
      this.p.solids.push({ type: 'pole', x, z: -307, r: 4.6, h: 2.6 });
    });
    for (const x of [915, 929, 943, 957]) {
      matte.box(0xb1aea5, x, 0, -308, 0.6, 3, 12);
      this.p.solids.push({ type: 'box', x, z: -308, w: 0.6, d: 12, h: 3 });
    }
    matte.box(0xb1aea5, 936, 0, -314, 42.6, 3, 0.6);
    this.p.solids.push({ type: 'box', x: 936, z: -314, w: 42.6, d: 0.6, h: 3 });
    // the belt up to the mixer beside the silos
    const [a, b] = [[957, 2.2, -322], [957, 14, -350]];
    for (const s of [-0.7, 0.7]) {
      metal.bar(0xe0a21e, [a[0] + s, a[1], a[2]], [b[0] + s, b[1], b[2]], 0.12, 6);
      metal.bar(0xe0a21e, [a[0] + s, a[1] + 1.3, a[2]], [b[0] + s, b[1] + 1.3, b[2]], 0.08, 6);
    }
    for (let i = 0; i <= 10; i++) {
      const at = (y, s) => [a[0] + s, a[1] + ((b[1] - a[1]) * i) / 10 + y, a[2] + ((b[2] - a[2]) * i) / 10];
      for (const s of [-0.7, 0.7]) metal.bar(0xe0a21e, at(0, s), at(1.3, s), 0.05, 5);
      if (i % 4 === 2) for (const s of [-0.7, 0.7]) metal.bar(0x5a6066, at(0, s), [a[0] + s, 0, at(0, s)[2]], 0.12, 6);
    }
    const len = Math.hypot(b[1] - a[1], b[2] - a[2]);
    matte.add(new THREE.BoxGeometry(1.1, 0.08, len), 0x26282b, a[0], (a[1] + b[1]) / 2 + 0.3, (a[2] + b[2]) / 2, 0, Math.atan2(b[1] - a[1], -(b[2] - a[2])));
    matte.box(0xd9dcda, 957, 9.5, -353, 7, 7, 7);
    matte.box(0x14532f, 957, 15.8, -353, 7.1, 0.8, 7.1);
    for (const sx of [-3, 3]) for (const sz of [-3, 3]) {
      metal.box(0x5a6066, 957 + sx, 0, -353 + sz, 0.4, 9.5, 0.4);
      this.p.solids.push({ type: 'box', x: 957 + sx, z: -353 + sz, w: 0.5, d: 0.5, h: 9.5 });
    }
    this.truck(957, -353, Math.PI, 0xe0a21e, 'mixer');
    this.truck(966, -330, 0, 0xb93a2c, 'mixer');
    this.truck(917, -330, Math.PI / 2, 0xe8eae7, 'mixer');
    this.mast(941, -328, 12);
  }
}

// ---------------------------------------------------------------- steam
/** Clouds that rise from the cooling towers and drift away to the east. @param list [{x, y, z, r, thin?}] */
export function buildSteam(list) {
  const rnd = mulberry32(66);
  const [pos, more] = [[], []];
  for (const s of list) {
    const n = s.thin ? 14 : 34;
    for (let i = 0; i < n; i++) {
      const [a, k] = [rnd() * 6.28, Math.sqrt(rnd()) * s.r];
      pos.push(s.x + Math.cos(a) * k, s.y, s.z + Math.sin(a) * k);
      more.push((i + rnd() * 0.6) / n, s.thin ? 0.3 : 1, rnd());
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('more', new THREE.Float32BufferAttribute(more, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: shared.uTime, uNight: shared.uNight, uTall: { value: 800 } },
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec3 more; uniform float uTime; uniform float uTall; varying float vAge; varying float vSeed; varying float vThin;
      void main() {
        float age = fract(more.x + uTime * 0.016);
        vAge = age; vSeed = more.z; vThin = more.y;
        vec3 p = position;
        p.y += (age * 62.0 - age * age * 14.0) * mix(0.5, 1.0, more.y);
        p.x += age * age * 74.0 + sin(uTime * 0.2 + more.z * 6.3) * 2.0 * age;
        p.z += (more.z - 0.5) * 26.0 * age;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = min(420.0, (13.0 + age * 34.0) * more.y * uTall * projectionMatrix[1][1] * 0.5 / max(1.0, -mvPosition.z));
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uNight; varying float vAge; varying float vSeed; varying float vThin;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float lump = 0.5 + 0.09 * sin(atan(c.y, c.x) * 5.0 + vSeed * 40.0) + 0.05 * sin(atan(c.y, c.x) * 9.0 - vSeed * 17.0);
        float a = smoothstep(lump, 0.08, length(c)) * smoothstep(0.0, 0.05, vAge) * (1.0 - vAge) * (1.0 - vAge * 0.4) * 0.42;
        gl_FragColor = vec4(mix(vec3(0.8, 0.82, 0.85) * (0.86 - c.y * 0.35), vec3(0.055, 0.06, 0.075), uNight), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const points = new THREE.Points(g, material);
  points.name = 'steam';
  points.frustumCulled = false;
  points.matrixAutoUpdate = false;
  points.renderOrder = 3;
  points.onBeforeRender = (renderer) => {
    material.uniforms.uTall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
  };
  return points;
}
