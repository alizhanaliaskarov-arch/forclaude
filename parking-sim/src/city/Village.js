// The houses of the village: log cabins with carved window frames, painted and brick cottages, sheds,
// the shop, the club. Built from many small parts in the shared batches of a block.
import * as THREE from 'three';
import { shine } from '../world/ambience.js';
import { BRICK, FRONT, GATE, PLASTER, SIGN, gable, triangle } from './Buildings.js';

/** One pane out of the picture of the office windows: [u0, v0, u1, v1]. */
const PANE = Array.from({ length: 4 }, (_, i) => [(i * 256 + 8) / 1024, 1 - 436 / 1024, (i * 256 + 120) / 1024, 1 - 266 / 1024]);
const LOGS = [0x8a5c34, 0x7a5230, 0x9a6b3e, 0x6e4a2e];
const PAINT = [0x5f8f6a, 0xc9a24a, 0x4f7f9f, 0xa8553f, 0xd8cfb6, 0x7f9a58];
const ROOFS = [0x6e3b30, 0x3f5a48, 0x565b61, 0x7a4a34, 0x35506b];
const FRAMES = [0xf4f1e8, 0x3f7fb0, 0xe9eef0, 0x4f8a5a];

/** A window with its carved frame. `a` = along the front, `out` = depth of the wall there. */
function windowAt(t, f, face, a, y, i, frame, shutters) {
  const { at, u, n, ry, box } = face;
  const [w, h] = [0.95, 1.25];
  const [x, z] = at(a - w / 2, 0.1);
  t.fronts.panel([x, y, z], u, w, h, n, PANE[i % 4], 0xffffff);
  for (const s of [-1, 1]) box('matte', frame, a + s * (w / 2 + 0.07), y - 0.05, 0.08, 0.16, h + 0.1, 0.12);
  box('matte', frame, a, y - 0.14, 0.13, w + 0.42, 0.1, 0.22);
  box('matte', frame, a, y + h, 0.1, w + 0.44, 0.16, 0.16);
  for (const [dx, dy, dw, dh] of [[0, 0, 0.05, h], [0, h * 0.66, w, 0.05]]) box('matte', frame, a + dx, y + dy, 0.1, dw, dh, 0.05);
  const [gx, gz] = at(a, 0.16);
  t.b.matte.add(triangle(w + 0.4, 0.3), frame, gx, y + h + 0.15, gz, ry);
  if (shutters) for (const s of [-1, 1]) box('matte', shutters, a + s * (w / 2 + 0.42), y, 0.07, 0.46, h, 0.05);
}

/** The frames of the four walls: at(a, b) with b out of the wall. */
function faces(t, f, w, d) {
  const out = [];
  t.sides({ w, d }, f, (p, u, n, len, name) => {
    const ry = Math.atan2(n[0], n[1]);
    const at = (a, b) => [p[0] + u[0] * (len / 2 + a) + n[0] * b, p[1] + u[1] * (len / 2 + a) + n[1] * b];
    const box = (kind, color, a, y, b, bw, bh, bd) => {
      const [x, z] = at(a, b);
      t.b[kind].box(color, x, y, z, bw, bh, bd, ry);
    };
    out.push({ name, len, u, n, ry, at, box });
  });
  return out;
}

const DRAW = {
  cottage(t, h) {
    const f = t.frame(h);
    const { box, at, ry } = f;
    const { w, d, style, tone } = h;
    const [base, H] = [0.45, 3.05];
    const roof = ROOFS[tone % ROOFS.length];
    const frame = FRAMES[(tone * 3) % FRAMES.length];
    const log = LOGS[tone % LOGS.length];
    const wall = style < 2 ? log : style === 2 ? PAINT[tone % PAINT.length] : [0xa9654c, 0xd9cdb4][tone % 2];
    box('matte', 0x8d877c, 0, 0, 0, w + 0.24, base, d + 0.24);
    const sides = faces(t, f, w, d);
    if (style < 2) { // logs that cross at the corners
      box('matte', 0x4a3220, 0, base, 0, w - 0.1, H - base, d - 0.1);
      const rows = 10;
      const r = (H - base) / rows / 2;
      for (const s of sides) for (let k = 0; k < rows; k++) {
        const y = base + r * (2 * k + 1) + (s.name === 'left' || s.name === 'right' ? r * 0.5 : 0);
        const [a, b] = [s.at(-s.len / 2 - 0.22, -0.06), s.at(s.len / 2 + 0.22, -0.06)];
        t.b.matte.bar(k % 3 ? log : LOGS[(tone + 1) % LOGS.length], [a[0], y, a[1]], [b[0], y, b[1]], r * 1.12, 7);
      }
    } else if (style === 2) { // boards
      box('matte', wall, 0, base, 0, w - 0.02, H - base, d - 0.02);
      for (const s of sides) {
        for (let k = 0; k < 13; k++) s.box('matte', wall, 0, base + (k * (H - base)) / 13, 0.012, s.len, 0.165, 0.04);
        for (const e of [-1, 1]) s.box('matte', frame, e * (s.len / 2 - 0.06), base, 0.03, 0.16, H - base, 0.08);
      }
    } else {
      for (const s of sides) {
        const cols = Math.round(s.len / 2.6);
        for (let c = 0; c < cols; c++) {
          const [x, z] = s.at(-s.len / 2 + (c * s.len) / cols, 0);
          t.fronts.panel([x, base, z], s.u, s.len / cols, H - base, s.n, tone % 2 ? PLASTER : BRICK, wall);
        }
      }
    }
    // windows all round, the door in the porch at the side of the front
    const shutters = style === 0 || style === 2 ? [0x3f7fb0, 0x4f8a5a, 0x8a3d2b][tone % 3] : 0;
    for (const s of sides) {
      const count = s.name === 'back' || s.len < 8 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const a = ((i + 0.5) / count - 0.5) * (s.len - 0.8);
        if (s.name === 'front' && i === count - 1) continue;
        windowAt(t, f, s, a, 1.35, i + tone, frame, s.name === 'front' ? shutters : 0);
      }
    }
    const rise = d * 0.44;
    const [px, pz] = at(0, 0);
    t.b.matte.add(gable(w, d, rise, 0.55), roof, px, H, pz, ry);
    for (const s of [-1, 1]) {
      const [gx, gz] = at(s * (w / 2 + 0.01), 0);
      t.b.matte.add(triangle(d, rise), style === 3 ? 0xb08a5a : wall, gx, H, gz, ry + (s * Math.PI) / 2);
      const side = sides.find((q) => q.name === (s > 0 ? 'right' : 'left'));
      windowAt(t, f, { ...side }, 0, H + rise * 0.24, tone, frame, 0);
      // boards along the edge of the roof
      for (const k of [-1, 1]) {
        const [a, b] = [at(s * (w / 2 + 0.56), (k * d) / 2 * 1.13), at(s * (w / 2 + 0.56), 0)];
        t.b.matte.bar(frame, [a[0], H - rise * 0.1, a[1]], [b[0], H + rise + 0.05, b[1]], 0.07, 4);
      }
    }
    box('matte', 0x9a5a44, -w * 0.2, H + rise * 0.4, -d * 0.16, 0.6, rise * 0.95, 0.6);
    box('matte', 0x6f6a62, -w * 0.2, H + rise * 1.33, -d * 0.16, 0.76, 0.12, 0.76);
    // porch
    const count = sides[0].len < 8 ? 2 : 3;
    const a = ((count - 0.5) / count - 0.5) * (w - 0.8);
    box('matte', 0x8b7355, a, 0, d / 2 + 0.85, 2.1, base, 1.7);
    box('matte', 0x7a6448, a, 0, d / 2 + 1.95, 1.5, base * 0.5, 0.5);
    box('matte', [0x5a3a24, 0x2f5d3a, 0x3a5a7a][tone % 3], a, base, d / 2 + 0.08, 0.95, 2.05, 0.08);
    box('matte', frame, a, base + 2.05, d / 2 + 0.1, 1.2, 0.14, 0.14);
    for (const s of [-1, 1]) {
      box('matte', frame, a + s * 0.95, base, d / 2 + 1.58, 0.12, 2.15, 0.12);
      box('matte', frame, a + s * 0.95, base + 0.75, d / 2 + 0.85, 0.06, 0.07, 1.5);
      for (let i = 0; i < 5; i++) box('matte', frame, a + s * 0.95, base, d / 2 + 0.25 + i * 0.3, 0.05, 0.75, 0.05);
    }
    const [qx, qz] = at(a, d / 2 + 0.85);
    t.b.matte.add(gable(1.9, 2.2, 0.55, 0.2), roof, qx, base + 2.15, qz, ry + Math.PI / 2);
    const [lx, lz] = at(a, d / 2 + 2.2);
    shine(lx, lz, { power: 0.35, h: 3, color: [1, 0.72, 0.42] });
    // firewood under the eaves
    if (tone % 2) for (let k = 0; k < 4; k++) for (let i = 0; i < 9 - k; i++) {
      const [ax, az] = at(-w / 2 + 1 + (i + k / 2) * 0.24, -d / 2 - 0.12);
      const [bx, bz] = at(-w / 2 + 1 + (i + k / 2) * 0.24, -d / 2 - 0.6);
      t.b.matte.bar(0xb58a58, [ax, 0.12 + k * 0.21, az], [bx, 0.12 + k * 0.21, bz], 0.11, 6);
    }
  },

  /** A shed of grey boards in the garden, vegetable beds in front of it. */
  hut(t, h) {
    const f = t.frame(h);
    const { box, at, ry } = f;
    const { w, d, tone } = h;
    const wood = [0x8a8074, 0x7a6a55, 0x6f7568][tone % 3];
    box('matte', wood, 0, 0, 0, w, 2.1, d);
    for (const s of faces(t, f, w, d)) for (let a = -s.len / 2 + 0.2; a < s.len / 2; a += 0.42) s.box('matte', wood, a, 0, 0.015, 0.34, 2.1, 0.05);
    box('matte', 0x5a4a38, 0.6, 0, d / 2 + 0.06, 1, 1.85, 0.06);
    const [x, z] = at(0, 0);
    t.b.matte.add(gable(w, d, 1.1, 0.35), ROOFS[(tone + 2) % 5], x, 2.1, z, ry);
    for (const s of [-1, 1]) t.b.matte.add(triangle(d, 1.1), wood, ...((p) => [p[0], 2.1, p[1]])(at((s * w) / 2, 0)), ry + (s * Math.PI) / 2);
  },

  store(t, h) {
    const f = t.frame(h);
    const { box, at, u, n, ry } = f;
    const { w, d } = h;
    const H = 3.9;
    for (const s of faces(t, f, w, d)) {
      const cols = Math.round(s.len / 3);
      for (let c = 0; c < cols; c++) {
        const [x, z] = s.at(-s.len / 2 + (c * s.len) / cols, 0);
        const front = s.name === 'front';
        t.fronts.panel([x, 0, z], s.u, s.len / cols, H, s.n, front ? FRONT[c === 2 ? 3 : c % 3] : c === 1 && s.name === 'back' ? GATE : PLASTER, front ? 0xffffff : 0xe8dcc2);
      }
    }
    const [x, z] = at(0, 0);
    t.b.matte.add(gable(w, d, 2.2, 0.5), 0x35506b, x, H, z, ry);
    for (const s of [-1, 1]) t.b.matte.add(triangle(d, 2.2), 0xe8dcc2, ...((p) => [p[0], H, p[1]])(at((s * w) / 2, 0)), ry + (s * Math.PI) / 2);
    box('matte', 0x0f5c3a, 0, 3.2, d / 2 + 0.75, w, 0.16, 1.5);
    box('matte', 0x0f5c3a, 0, 3.36, d / 2 + 1.1, 7, 1.0, 0.12);
    const [px, pz] = at(-3.4, d / 2 + 1.17);
    t.fronts.panel([px, 3.42, pz], u, 6.8, 0.88, n, SIGN[19], 0xffffff);
    for (const a of [-8, -3.6, 3.6, 8]) box('matte', 0xe9e4d6, a, 0, d / 2 + 1.35, 0.16, 3.2, 0.16);
    box('matte', 0xa8a49b, 0, 0, d / 2 + 0.8, w, 0.16, 1.9);
  },

  /** The village club: plaster, a portico with columns, a broad pediment. */
  club(t, h) {
    const f = t.frame(h);
    const { box, at, ry } = f;
    const { w, d, tone } = h;
    const H = 6.2;
    const wall = 0xe6c98f;
    for (const s of faces(t, f, w, d)) {
      const cols = Math.round(s.len / 3.25);
      for (let c = 0; c < cols; c++) {
        const [x, z] = s.at(-s.len / 2 + (c * s.len) / cols, 0);
        t.fronts.panel([x, 0, z], s.u, s.len / cols, H, s.n, PLASTER, wall);
        const a = -s.len / 2 + ((c + 0.5) * s.len) / cols;
        if (s.name === 'front' && Math.abs(a) < 2) continue;
        for (const y of [1.1, 3.9]) {
          const [px, pz] = s.at(a - 0.6, 0.05);
          t.fronts.panel([px, y, pz], s.u, 1.2, 1.7, s.n, PANE[(c + (tone | 0)) % 4], 0xffffff);
          for (const [dx, dy, dw, dh] of [[-0.68, -0.06, 0.16, 1.82], [0.68, -0.06, 0.16, 1.82], [0, 1.7, 1.52, 0.16], [0, -0.16, 1.6, 0.12], [0, 0, 0.06, 1.7]]) s.box('matte', 0xfaf7f0, a + dx, y + dy, 0.06, dw, dh, 0.12);
        }
      }
    }
    box('matte', 0x9a958a, 0, 0, 0, w + 0.3, 0.6, d + 0.3);
    box('matte', 0xfaf7f0, 0, H - 0.1, 0, w + 0.7, 0.4, d + 0.7);
    const [x, z] = at(0, 0);
    t.b.matte.add(gable(w, d, 2.6, 0.5), 0x6e3b30, x, H + 0.3, z, ry);
    for (const s of [-1, 1]) t.b.matte.add(triangle(d, 2.6), wall, ...((p) => [p[0], H + 0.3, p[1]])(at((s * w) / 2, 0)), ry + (s * Math.PI) / 2);
    // the portico
    const b = d / 2 + 2.3;
    for (let i = 0; i < 3; i++) box('matte', 0xb5b0a4, 0, 0, b - 0.9 + (2 - i) * 0.35, 11.4, 0.2 * (i + 1), 2.6);
    for (const a of [-4.6, -1.7, 1.7, 4.6]) {
      const [cx, cz] = at(a, b - 0.1);
      t.b.matte.pole(0xfaf7f0, cx, 0.6, cz, 0.36, H - 1.1, 16, 0.3);
      box('matte', 0xfaf7f0, a, 0.55, b - 0.1, 0.9, 0.16, 0.9);
      box('matte', 0xfaf7f0, a, H - 0.62, b - 0.1, 0.84, 0.16, 0.84);
      t.solids.push({ type: 'pole', x: cx, z: cz, r: 0.4, h: 5 });
    }
    box('matte', 0xfaf7f0, 0, H - 0.46, b - 1, 10.8, 0.6, 3.2);
    const [tx, tz] = at(0, b + 0.5);
    t.b.matte.add(triangle(11.2, 1.9), wall, tx, H + 0.14, tz, ry);
    const [rx, rz] = at(0, b - 0.9);
    t.b.matte.add(gable(3.4, 10.8, 1.9, 0.2), 0x6e3b30, rx, H + 0.14, rz, ry + Math.PI / 2);
    box('matte', 0x5a3a24, 0, 0.6, d / 2 + 0.08, 2.2, 3, 0.12);
    for (const s of [-1, 1]) box('matte', 0x7a5230, s * 0.53, 0.75, d / 2 + 0.16, 0.9, 2.6, 0.06);
    const [lx, lz] = at(0, b + 2);
    shine(lx, lz, { power: 0.7, h: 5, color: [1, 0.85, 0.62] });
  },
};
export const drawVillage = (town, h) => DRAW[h.kind](town, h);
