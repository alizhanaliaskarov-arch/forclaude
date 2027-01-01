// The works north of the highway: warehouses, a factory with a saw-tooth roof, a power station, a tank
// farm, a container yard and a concrete plant. Built from many small parts in the shared batches.
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { shared, shine } from '../world/ambience.js';
import { mulberry32 } from '../world/random.js';
import { BRICK, FRONT, GATE, GLASS, PLASTER, gable, triangle } from './Buildings.js';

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
