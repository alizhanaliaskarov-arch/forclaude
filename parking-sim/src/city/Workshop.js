// The car workshop beside a filling station: two open bays with what belongs in them, and an office.
import * as THREE from 'three';
import { shine } from '../world/ambience.js';

const H = 3.6; // under the band with the sign
const BLUE = 0x1b57b5;
const RED = 0xb3262b;
/** The bays, along the front as one sees it from outside: [from, to]. */
const BAYS = [[-6.65, -2.45], [-2.05, 2.15]];
/** Where a car stands on the lift, seen from the middle of the building: along the front, towards it, how high. */
export const LIFT = { a: -4.55, b: -0.2, y: 1.55 };

/** @param f the frame of the building, from TownBuildings.frame() @param b how wide and deep it is */
export function drawWorkshop(t, f, b, { plaster, glass, door }) {
  const { box, at } = f;
  const { matte } = t.b;
  const [W, D] = [b.w / 2, b.d / 2];
  const round = (hex, a, y, b0, r, h, seg = 14) => {
    const [x, z] = at(a, b0);
    matte.add(new THREE.CylinderGeometry(r, r, h, seg), hex, x, y + h / 2, z);
  };
  /** A wheel without its car, lying or standing with its face to the front. */
  const tyre = (a, y, b0, standing) => {
    const [x, z] = at(a, b0);
    const g = new THREE.TorusGeometry(0.235, 0.1, 7, 16);
    const hub = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 12);
    if (standing) hub.rotateX(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    matte.add(g, 0x1c1d1f, x, y, z, f.ry).add(hub, 0x8d9297, x, y, z, f.ry);
  };

  // the shell: outside plaster, inside a light lining with a blue foot
  t.sides(b, f, (p, dir, n, len, face) => {
    if (face === 'front') return;
    const cols = Math.round(len / 3.3);
    for (let c = 0; c < cols; c++) t.fronts.panel([p[0] + (dir[0] * c * len) / cols, 0, p[1] + (dir[1] * c * len) / cols], dir, len / cols, H, n, plaster, 0xe8ebec);
  });
  const lining = (a, b0, w, d) => {
    box('matte', BLUE, a, 0, b0, w + 0.01, 1.1, d + 0.01);
    box('matte', 0xe9ebe8, a, 1.1, b0, w, H - 1.1, d);
  };
  lining(-2.2, -D + 0.12, 8.9, 0.14);
  lining(-W + 0.12, 0, 0.14, b.d - 0.1);
  lining(2.3, 0, 0.14, b.d - 0.1);
  box('matte', 0x8f9496, -2.25, 0.012, 0, 9.1, 0.02, b.d - 0.1);
  box('matte', 0xdfe2e0, -2.25, H - 0.05, 0, 9.1, 0.04, b.d - 0.1);
  for (const a of [-W + 0.17, -2.25, 2.32]) box('matte', 0xeceeec, a, 0, D - 0.15, a === -2.25 ? 0.4 : 0.36, H, 0.34);
  for (const [p, q] of BAYS) {
    const m = (p + q) / 2;
    const w = q - p;
    box('metal', 0xaab0b5, m, H - 0.42, D - 0.2, w, 0.42, 0.32); // the gate, rolled up
    box('matte', 0xf1c531, p + 0.25, 0.034, -0.1, 0.1, 0.004, b.d - 1.2);
    box('matte', 0xf1c531, q - 0.25, 0.034, -0.1, 0.1, 0.004, b.d - 1.2);
    // a bar across the way in: customers wait outside
    box('matte', 0xf4f3ee, m, 0.78, D - 0.12, w, 0.1, 0.06);
    for (let i = 0; i < 3; i++) box('matte', RED, p + (w * (i + 0.5)) / 3, 0.775, D - 0.12, 0.6, 0.11, 0.07);
    for (const s of [-1, 1]) box('metal', 0x8f959b, m, H - 0.12, s * 2.2, 1.5, 0.06, 0.24);
    for (const s of [-1, 1]) box('matte', 0xfffbe8, m, H - 0.14, s * 2.2, 1.4, 0.03, 0.18);
    const [x, z] = at(m, D - 2.5);
    shine(x, z, { power: 0.8, h: 3.3, color: [0.96, 0.98, 1] });
  }

  // the lift in the first bay
  for (const s of [-1, 1]) {
    const a = LIFT.a + s * 1.55;
    box('matte', BLUE, a, 0, LIFT.b, 0.28, 3.15, 0.34);
    box('matte', 0x2a2d31, a + s * 0.02, 0, LIFT.b, 0.5, 0.06, 0.9);
    box('matte', 0xf1c531, a - s * 0.16, LIFT.y - 0.05, LIFT.b, 0.14, 0.34, 0.4);
    for (const k of [-1, 1]) {
      const [p, q] = [at(a - s * 0.2, LIFT.b + k * 0.1), at(LIFT.a + s * 0.62, LIFT.b + k * 1.15)];
      matte.bar(0xf1c531, [p[0], LIFT.y + 0.05, p[1]], [q[0], LIFT.y + 0.05, q[1]], 0.06);
      round(0x1b1d20, LIFT.a + s * 0.62, LIFT.y + 0.05, LIFT.b + k * 1.15, 0.08, 0.16, 10);
    }
  }
  box('matte', BLUE, LIFT.a, 3.12, LIFT.b, 3.4, 0.16, 0.24);

  // the second bay: bench and tools at the back, trolley, tyres, compressor
  const back = -D + 0.55;
  box('matte', 0x8a5a33, 0.05, 0.86, back, 3, 0.07, 0.7);
  for (const a of [-1.2, 1.3]) box('matte', RED, a - 0.05, 0.03, back, 0.55, 0.83, 0.6);
  for (let i = 0; i < 3; i++) for (const a of [-1.25, 1.25]) box('metal', 0xc9ced2, a, 0.25 + i * 0.22, back + 0.31, 0.3, 0.03, 0.03);
  box('matte', 0x37424c, 0.05, 1.25, -D + 0.22, 2.9, 1.1, 0.05); // the board with the tools
  for (let i = 0; i < 11; i++) box('metal', 0xd5d9dc, -1.2 + i * 0.25, 1.95 - 0.28 - (i % 4) * 0.09, -D + 0.26, 0.05, 0.3 + (i % 4) * 0.09, 0.03);
  for (let i = 0; i < 4; i++) box('matte', [RED, 0xf1c531, BLUE, 0x1b1d20][i], -0.9 + i * 0.6, 1.33, -D + 0.28, 0.16, 0.12, 0.06);
  box('matte', 0x2f3338, 0.5, 0.93, back, 0.16, 0.2, 0.34); // vice
  box('matte', RED, 1.55, 0.14, -2.3, 0.5, 0.78, 0.75);
  for (let i = 0; i < 4; i++) box('matte', 0x7c1a1e, 1.55, 0.24 + i * 0.17, -1.92, 0.44, 0.015, 0.02);
  box('matte', 0x1b1d20, 1.55, 0.92, -2.3, 0.52, 0.03, 0.77);
  for (const [a, b0, n] of [[-1.55, 2.6, 4], [-1.5, 1.75, 3], [-1.58, 0.9, 5]]) for (let i = 0; i < n; i++) tyre(a, 0.13 + i * 0.2, b0);
  for (const y of [0.75, 1.55]) { // tyres on the wall of the first bay, above each other
    box('metal', 0x8f959b, LIFT.a, y - 0.36, -D + 0.4, 3.6, 0.05, 0.5);
    for (let i = 0; i < 5; i++) tyre(LIFT.a - 1.45 + i * 0.72, y, -D + 0.42, true);
  }
  round(RED, 1.75, 0.1, 0.9, 0.24, 1.15);
  box('matte', 0x22262a, 1.75, 1.25, 0.9, 0.36, 0.3, 0.3);
  round(BLUE, 1.8, 0.03, 2.1, 0.28, 0.85); // oil
  round(0xd8dbdd, 1.8, 0.88, 2.1, 0.27, 0.02);

  // the office: a door and a shop window
  const step = (W - 2.48) / 2;
  const pane = (i, uv) => t.fronts.panel([at(2.48 + i * step, D)[0], 0, at(2.48 + i * step, D)[1]], f.u, step, H, f.n, uv, 0xffffff);
  pane(0, door);
  pane(1, glass);
  tyre(W - 0.5, 0.34, D + 0.35, true);
}
