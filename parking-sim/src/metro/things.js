// Single things of the new city, each drawn once at the origin: the monument, the stadium, the big wheel, the
// arch of the car market, playgrounds, fountains ... Every function gets the drawing table of Prefabs.
import * as THREE from 'three';
import { FRONT, GLASS, PLASTER } from '../city/Buildings.js';
import { shine } from '../world/ambience.js';
import { COURSE } from './course.js';

const STONE = 0xb8b2a6;
const lathe = (list, seg = 48) => new THREE.LatheGeometry(list.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Four walls of panels round the origin. */
function walls(t, w, d, y, h, wide, pick) {
  const f = t.frame({ x: 0, z: 0, side: 's' });
  t.sides({ w, d }, f, (p, dir, n, len, face) => {
    const cols = Math.max(1, Math.round(len / wide));
    const cw = len / cols;
    for (let c = 0; c < cols; c++) {
      const [uv, tone] = pick(face, c, cols);
      t.fronts.panel([p[0] + dir[0] * c * cw, y, p[1] + dir[1] * c * cw], dir, cw, h, n, uv, tone);
    }
  });
  return f;
}

export const THINGS = {
  /** The middle of the big roundabout: water, stone rings, a column with a globe. */
  monument(t) {
    const { matte, metal } = t.b;
    matte.add(lathe([[36, 0.12], [36, 0.42], [35.4, 0.42], [35.4, 0.1]], 72), STONE);
    for (const [r0, r1, y0, y1] of [[24, 23, 0.1, 0.75], [15, 14.2, 0.75, 1.5], [7.5, 6.8, 1.5, 2.6]]) matte.add(lathe([[r0, y0 - 0.1], [r0, y1], [r1, y1], [r1, y0 - 0.1]], 64), 0xc9c2b2);
    for (const [r, y] of [[23.2, 0.56], [14.4, 1.32], [7, 2.42]]) metal.add(new THREE.CircleGeometry(r, 56).rotateX(-Math.PI / 2), 0x4f8792, 0, y, 0);
    matte.pole(0xd2ccbe, 0, 2.3, 0, 3.4, 1.4, 24, 3);
    matte.pole(0xe2ddd0, 0, 3.6, 0, 1.5, 27, 28, 1.05);
    matte.pole(0xc9c2b2, 0, 30.4, 0, 1.9, 0.7, 28, 1.6);
    metal.add(new THREE.SphereGeometry(2.7, 32, 20), 0xc79a3c, 0, 33.8, 0);
    for (let i = 0; i < 3; i++) metal.add(new THREE.TorusGeometry(3.3, 0.09, 8, 56).rotateX(i * 1.05).rotateY(i * 0.7), 0xe2c06a, 0, 33.8, 0);
    for (let i = 0; i < 16; i++) { // jets of water
      const a = (i / 16) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * 18.6, Math.sin(a) * 18.6];
      metal.bar(0xdfeef2, [x, 0.6, z], [x * 0.86, 3.4, z * 0.86], 0.05, 5);
      metal.bar(0xdfeef2, [x * 0.86, 3.4, z * 0.86], [x * 0.72, 1.4, z * 0.72], 0.04, 5);
      if (i % 2) shine(x * 1.3, z * 1.3, { power: 0.6, h: 4, color: [0.85, 0.92, 1] });
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * 30, Math.sin(a) * 30];
      metal.pole(0xc9ced2, x, 0.1, z, 0.09, 13, 10, 0.06);
      matte.box([0x1f7fc0, 0xf2f2ee, 0x2f9a52][i % 3], x + 0.95, 11, z, 1.9, 1.6, 0.04);
    }
  },

  fountain(t) {
    const { matte, metal } = t.b;
    matte.add(new THREE.CylinderGeometry(13, 13, 0.1, 48), 0xbdb7aa, 0, 0, 0);
    matte.add(lathe([[6.5, 0], [6.6, 0.6], [6, 0.6], [5.9, 0.1]]), STONE);
    metal.add(new THREE.CircleGeometry(6, 40).rotateX(-Math.PI / 2), 0x4f8792, 0, 0.42, 0);
    matte.pole(0xcfc8b8, 0, 0.1, 0, 0.8, 1.7, 16, 0.5);
    matte.add(lathe([[0.4, 1.7], [2.2, 2.1], [2.3, 2.25], [0.2, 1.95]], 28), 0xcfc8b8);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      metal.bar(0xdfeef2, [0, 3.2, 0], [Math.cos(a) * 1.6, 2.7, Math.sin(a) * 1.6], 0.035, 4);
      metal.bar(0xdfeef2, [Math.cos(a) * 1.6, 2.7, Math.sin(a) * 1.6], [Math.cos(a) * 3.4, 0.5, Math.sin(a) * 3.4], 0.03, 4);
    }
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      matte.box(0x8a5a34, Math.cos(a) * 9.6, 0.42, Math.sin(a) * 9.6, 0.5, 0.08, 1.8, -a);
      metal.box(0x33373b, Math.cos(a) * 9.6, 0, Math.sin(a) * 9.6, 0.4, 0.42, 1.4, -a);
    }
    shine(0, 0, { power: 0.8, h: 5, color: [0.86, 0.93, 1] });
  },

  /** An oval bowl with stands, a roof on slanting beams, four masts with floodlights, the pitch in the middle. */
  stadium(t) {
    const { matte, metal } = t.b;
    const seg = 64;
    const [ax, az] = [46, 64];
    const oval = (k, y, a) => [(ax + k) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72, y, (az + k) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.72];
    const skin = (list, color, out = true, batch = matte) => {
      const pos = [];
      for (let i = 0; i < seg; i++) for (let j = 1; j < list.length; j++) {
        const [a, b] = [i, i + 1].map((k) => (k / seg) * Math.PI * 2);
        const [p, q, r, s] = [oval(...list[j - 1], a), oval(...list[j - 1], b), oval(...list[j], b), oval(...list[j], a)];
        pos.push(...(out ? [p, s, r, p, r, q] : [p, r, s, p, q, r]).flat());
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      g.computeVertexNormals();
      batch.add(g, color);
    };
    skin([[26, 0], [26, 4]], 0xcfcac0);
    skin([[26, 4], [27.5, 13]], 0xe6e8e9);
    skin([[27.5, 13], [28, 14.6]], 0x1f6fb0);
    skin([[28, 14.6], [26.4, 14.6]], 0xd9dcde);
    for (let k = 0; k < 9; k++) { // steps of the stands, in blocks of colour
      const [r, y] = [2 + k * 2.6, 1 + k * 1.35];
      skin([[r, y - 1.35], [r, y]], 0x8c9094, false);
      skin([[r, y], [r + 2.6, y]], [0x2f7fc4, 0xe9ecee, 0x2f7fc4][Math.floor(k / 3)], false);
    }
    skin([[25.4, 12], [25.4, 19]], 0xb9bfc4, false, metal);
    skin([[12, 20.6], [28.6, 19]], 0xeef0f1, false); // the roof, from above and from below
    skin([[12, 20.4], [28.6, 18.8]], 0xbfc4c8, true);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      metal.bar(0xdfe3e6, oval(29.4, 0, a), oval(28.4, 19, a), 0.32, 8);
      metal.bar(0xdfe3e6, oval(28.4, 19, a), oval(13, 22.4, a), 0.16, 6);
    }
    // pitch
    matte.add(new THREE.PlaneGeometry(2 * ax + 2, 2 * az + 2).rotateX(-Math.PI / 2), 0x9a4a34, 0, 0.02, 0);
    for (let i = 0; i < 12; i++) matte.box(i % 2 ? 0x3f7a34 : 0x4a8a3c, 0, 0.02, -48 + i * 8.75, 66, 0.03, 8.75);
    const line = (x, z, w, d) => matte.box(0xf2f2ec, x, 0.045, z, w, 0.02, d);
    for (const s of [-1, 1]) {
      line(s * 32, 0, 0.14, 100);
      line(0, s * 50, 64, 0.14);
      line(0, s * 33.5, 40, 0.14);
      for (const k of [-1, 1]) line(k * 20, s * 41.7, 0.14, 16.5);
      metal.bar(0xf4f4f4, [-3.6, 2.4, s * 50.3], [3.6, 2.4, s * 50.3], 0.07);
      for (const k of [-3.6, 3.6]) metal.pole(0xf4f4f4, k, 0, s * 50.3, 0.07, 2.4, 8);
    }
    line(0, 0, 64, 0.14);
    matte.add(new THREE.RingGeometry(9.05, 9.2, 48).rotateX(-Math.PI / 2), 0xf2f2ec, 0, 0.07, 0);
    for (const [x, z] of [[-60, -84], [60, -84], [-60, 84], [60, 84]]) {
      metal.pole(0x9aa0a6, x, 0, z, 0.7, 40, 12, 0.35);
      const yaw = Math.atan2(-x, -z);
      metal.box(0x3a4046, x, 38, z, 9, 6, 0.5, yaw);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) matte.box(0xfff6e2, x + Math.cos(yaw) * (i - 2) * 1.7 + Math.sin(yaw) * 0.3, 38.6 + j * 1.8, z - Math.sin(yaw) * (i - 2) * 1.7 + Math.cos(yaw) * 0.3, 1.2, 1.2, 0.2, yaw);
    }
    for (const s of [-1, 1]) {
      matte.box(0x1f6fb0, s * (ax + 28), 0, 0, 3, 6, 22);
      const x = s * (ax + 29.55);
      t.boards.add('arena', x + s * 0.03, 6.2, 0, 10.4, 2.6, (s * Math.PI) / 2);
      shine(s * (ax + 34), 0, { power: 1.4, h: 9 });
    }
    for (let z = -60; z <= 60; z += 24) shine(0, z, { power: 3, h: 26, color: [0.95, 0.97, 1] });
  },

  /** The stand of the big wheel; the wheel itself turns, see wheelParts. */
  wheel(t) {
    const { matte, metal } = t.b;
    matte.box(0xb8b2a6, 0, 0, 0, 34, 0.5, 14);
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) metal.bar(0xe9ecee, [k * 13, 0.4, s * 5], [0, 29, s * 1.8], 0.42, 10);
      metal.bar(0xe9ecee, [-7.6, 12, s * 3.6], [7.6, 12, s * 3.6], 0.2, 8);
    }
    metal.bar(0x8f959b, [0, 29, -2.4], [0, 29, 2.4], 0.7, 16);
    matte.box(0xc3402f, 13, 0.5, 5, 5, 3, 3);
    matte.box(0xf1efe8, 13, 3.5, 5, 5.8, 0.25, 3.8);
    shine(0, 8, { power: 1.4, h: 9, color: [1, 0.8, 0.9] });
    shine(0, -8, { power: 1.4, h: 9, color: [0.8, 0.85, 1] });
  },

  play(t) {
    const { matte, metal } = t.b;
    matte.add(new THREE.PlaneGeometry(21, 16).rotateX(-Math.PI / 2), 0xb5563f, 0, 0.03, 0);
    matte.add(new THREE.PlaneGeometry(9, 14).rotateX(-Math.PI / 2), 0x3f7f5f, 5, 0.045, 0);
    for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) metal.pole(0x2a6fb0, -5 + dx, 0, dz, 0.07, 3.3, 8);
    matte.box(0xe0a52e, -5, 1.5, 0, 1.9, 0.12, 1.9);
    matte.add(new THREE.ConeGeometry(1.7, 1.1, 4).rotateY(Math.PI / 4), 0xc3402f, -5, 3.8, 0);
    matte.box(0xd9b13a, -2.4, 0.84, 0, 3.7, 0.08, 0.8, 0, 0, -0.42);
    for (let i = 0; i < 5; i++) metal.box(0xb9bfc4, -6.1, 0.3 + i * 0.28, 0, 0.05, 0.05, 1.2);
    for (const s of [-1, 1]) for (const k of [-1, 1]) metal.bar(0x2f7d4a, [5 + s * 2, 0, k], [5 + s * 2, 2.7, 0], 0.06);
    metal.bar(0x2f7d4a, [2.8, 2.7, 0], [7.2, 2.7, 0], 0.06);
    for (const s of [-0.9, 0.9]) {
      for (const k of [-0.22, 0.22]) metal.bar(0x8f959b, [5 + s + k, 2.7, 0], [5 + s + k, 0.6, 0], 0.015, 4);
      matte.box(0x1f5f94, 5 + s, 0.55, 0, 0.5, 0.05, 0.26);
    }
    matte.pole(0x8a5a34, -3, 0, 5, 1.7, 0.3, 18);
    matte.pole(0xe3cf9a, -3, 0.02, 5, 1.5, 0.3, 18);
    for (const x of [-8, 8]) matte.box(0x8a5a34, x, 0.42, 6.6, 1.8, 0.07, 0.45).box(0x8a5a34, x, 0.6, 6.85, 1.8, 0.36, 0.05).box(0x33373b, x, 0, 6.6, 1.5, 0.42, 0.3);
    metal.pole(0x5b6167, 9.6, 0, -7, 0.08, 6, 8, 0.05);
    matte.box(0xfff6e2, 9.2, 5.9, -6.7, 0.8, 0.05, 0.3);
    shine(8, -6, { power: 0.8, h: 6 });
  },

  court(t) {
    const { matte, metal } = t.b;
    matte.add(new THREE.PlaneGeometry(30, 18).rotateX(-Math.PI / 2), 0x3a6f5a, 0, 0.03, 0);
    matte.add(new THREE.PlaneGeometry(26, 14).rotateX(-Math.PI / 2), 0xa8503c, 0, 0.045, 0);
    const line = (x, z, w, d) => matte.box(0xf2f2ec, x, 0.045, z, w, 0.012, d);
    for (const s of [-1, 1]) {
      line(s * 13, 0, 0.1, 14);
      line(0, s * 7, 26, 0.1);
      line(s * 7.6, 0, 0.1, 4.8);
      for (const k of [-2.4, 2.4]) line(s * 10.3, k, 5.4, 0.1);
      metal.pole(0x3a4046, s * 13.6, 0, 0, 0.09, 3.3, 8);
      metal.bar(0x3a4046, [s * 13.6, 3.2, 0], [s * 12.1, 3.3, 0], 0.05);
      matte.box(0xf2f2ec, s * 12.05, 2.85, 0, 0.05, 1.05, 1.8);
      metal.add(new THREE.TorusGeometry(0.23, 0.02, 6, 18).rotateX(Math.PI / 2), 0xd8622a, s * 11.75, 3.05, 0);
      for (let x = -15; x <= 15; x += 3) metal.pole(0x3f6b4c, x, 0, s * 9, 0.04, 3, 6);
      for (const y of [0.15, 1.05, 2, 2.95]) metal.bar(0x3f6b4c, [-15, y, s * 9], [15, y, s * 9], 0.022, 4);
    }
    line(0, 0, 0.1, 14);
    matte.add(new THREE.RingGeometry(1.75, 1.85, 32).rotateX(-Math.PI / 2), 0xf2f2ec, 0, 0.058, 0);
    shine(0, 0, { power: 0.9, h: 7 });
  },

  /** The gate of the car market. */
  arch(t) {
    const { matte, metal } = t.b;
    for (const s of [-1, 1]) {
      matte.box(0xe9ecee, s * 10.6, 0, 0, 1.6, 7.4, 1.6);
      matte.box(0x1b57b5, s * 10.6, 0, 0, 1.72, 1.2, 1.72);
    }
    matte.box(0x1b57b5, 0, 6.2, 0, 23.4, 2.6, 1.2);
    matte.box(0xf1c531, 0, 6.05, 0, 23.5, 0.16, 1.3);
    for (const s of [-1, 1]) t.boards.add('market', 0, 6.4, s * 0.64, 9, 2.25, s > 0 ? 0 : Math.PI);
    for (let i = 0; i < 9; i++) metal.pole(0xc9ced2, -10 + i * 2.5, 8.8, 0, 0.04, 2.6, 6);
    for (let i = 0; i < 9; i++) matte.box([0xc3202a, 0xf1c531, 0x2f7d4a][i % 3], -9.5 + i * 2.5, 10.5, 0, 0.95, 0.75, 0.03);
    for (const x of [-7, 0, 7]) shine(x, 2, { power: 0.8, h: 6, color: [1, 0.95, 0.85] });
  },

  kiosk(t) {
    walls(t, 5.4, 3.4, 0, 3, 1.8, (face, c) => (face === 'front' ? [FRONT[c === 2 ? 3 : c], 0xffffff] : [PLASTER, 0xe2dccb]));
    t.b.matte.box(0xc2571b, 0, 3, 0.3, 5.8, 0.5, 4.2).box(0x5b6166, 0, 3.5, 0.3, 5.6, 0.05, 4);
    shine(0, 2.6, { power: 0.5, h: 3, color: [1, 0.92, 0.8] });
  },

  /** The old tower of the airfield. */
  control(t) {
    const { matte, metal } = t.b;
    walls(t, 11, 9, 0, 3.4, 2.8, (face, c) => (face === 'front' && c === 1 ? [FRONT[3], 0xffffff] : [c % 2 ? GLASS[c % 4] : PLASTER, 0xe6e2d8]));
    walls(t, 11, 9, 3.4, 3.4, 2.8, (face, c) => [c % 2 ? GLASS[(c + 1) % 4] : PLASTER, 0xe6e2d8]);
    walls(t, 5.6, 5.6, 6.8, 6, 5.6, () => [PLASTER, 0xd9d4c8]);
    matte.box(0x5b6166, 0, 6.8, 0, 11.4, 0.3, 9.4).box(0xc3402f, 0, 12.8, 0, 8.4, 0.35, 8.4);
    walls(t, 7.4, 7.4, 13.1, 2.7, 2.5, (f, c) => [GLASS[c % 4], 0xcfe2ea]);
    matte.box(0xe9ecee, 0, 15.8, 0, 8.6, 0.4, 8.6);
    metal.pole(0xc3202a, 1.5, 16.2, 1.5, 0.06, 6, 6);
    metal.pole(0x9aa0a6, -1.6, 16.2, 0, 0.1, 2, 8);
    t.beacons.push([1.5, 22.4, 1.5]);
    shine(0, 7, { power: 0.9, h: 6 });
  },

  tyres(t) {
    for (const s of [-0.6, 0.6]) for (let k = 0; k < 4; k++) t.b.matte.add(new THREE.TorusGeometry(0.25, 0.115, 8, 16).rotateX(Math.PI / 2), k === 3 ? 0xd9d9d4 : 0x1b1c1e, s * 1.95 * 0.5, 0.115 + k * 0.22, 0);
  },

  plane(t) { // an old aeroplane by the hangars
    const { matte, metal } = t.b;
    metal.add(lathe([[0, 0], [0.5, 0.4], [1.05, 1.6], [1.2, 3], [1.2, 9], [0.8, 12.4], [0.3, 14.6], [0, 14.8]], 24).rotateX(Math.PI / 2), 0xcfd4d8, 0, 2.1, -7);
    matte.box(0xe3e6e8, 0, 2.6, -1.6, 19, 0.24, 2.4).box(0xe3e6e8, 0, 2.4, 6.4, 6.4, 0.16, 1.5).box(0xc3402f, 0, 2.6, 6.6, 0.16, 2.6, 1.7);
    for (const s of [-1, 1]) metal.pole(0x33373b, s * 1.4, 0.3, -2, 0.08, 1.6, 6);
  },

  /** An airliner that will not fly again; nose to +z. */
  liner(t) {
    const { matte, metal } = t.b;
    const y = 3.5;
    metal.add(lathe([[0, 0], [0.7, 0.5], [1.35, 1.8], [1.75, 4], [1.8, 6], [1.8, 24], [1.4, 29], [0.7, 33], [0.2, 35]], 28).rotateX(-Math.PI / 2), 0xe9ecee, 0, y, 17.5);
    const wing = (span, root, tip, back, thick) => {
      const s = new THREE.Shape([[0, root / 2], [span, tip / 2 - back], [span, -tip / 2 - back], [0, -root / 2]].map((p) => new THREE.Vector2(...p)));
      return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2);
    };
    for (const s of [-1, 1]) {
      const flip = (g) => (s > 0 ? g : g.rotateZ(Math.PI));
      metal.add(flip(wing(15.5, 5.4, 1.7, 5, 0.34)), 0xd3d8dc, s * 1.2, y - 0.7 + (s > 0 ? 0.17 : -0.17), 1);
      metal.add(flip(wing(6, 2.8, 1.2, 2, 0.2)), 0xd3d8dc, s * 0.4, y + 0.9 + (s > 0 ? 0.1 : -0.1), -14.5);
      metal.add(lathe([[0.55, 0], [0.78, 0.3], [0.8, 2.4], [0.45, 3.8], [0, 3.9]], 18).rotateX(-Math.PI / 2), 0x2a5f94, s * 5.6, y - 1.75, 3.6);
      metal.pole(0x5b6167, s * 2.6, 0.5, -0.6, 0.12, 2.6, 8);
      for (const k of [-0.5, 0.5]) matte.add(new THREE.CylinderGeometry(0.55, 0.55, 0.3, 18).rotateZ(Math.PI / 2), 0x1b1c1e, s * 2.6 + 0.25 * s, 0.55, -0.6 + k * 1.2);
      for (let i = 0; i < 17; i++) matte.box(0x1d2830, s * 1.75, y + 0.35, 9.5 - i * 1.25, 0.1, 0.42, 0.3);
      matte.box(0x2a5f94, s * 1.79, y - 0.15, -0.5, 0.05, 0.28, 23);
      matte.box(0x1d2830, s * 0.75, y + 0.72, 15.1, 0.9, 0.42, 0.7);
    }
    const fin = new THREE.Shape([[0, 0], [4.4, 0], [6.4, 5.6], [4.2, 5.6]].map((p) => new THREE.Vector2(...p)));
    metal.add(new THREE.ExtrudeGeometry(fin, { depth: 0.24, bevelEnabled: false }).rotateY(Math.PI / 2), 0x2a5f94, -0.12, y + 1.2, -10.6);
    metal.pole(0x5b6167, 0, 0.45, 12.4, 0.1, 2.2, 8);
    for (const k of [-0.2, 0.2]) matte.add(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 16).rotateZ(Math.PI / 2), 0x1b1c1e, k, 0.42, 12.4);
  },

  /** A bag that shows the wind. */
  windsock(t) {
    const { matte, metal } = t.b;
    metal.pole(0xe9ecee, 0, 0, 0, 0.09, 7, 8, 0.05);
    for (let i = 0; i < 5; i++) matte.add(new THREE.CylinderGeometry(0.5 - i * 0.06, 0.44 - i * 0.06, 0.7, 14, 1, true).rotateX(-Math.PI / 2 + 0.18), i % 2 ? 0xf2f2ec : 0xd8622a, 0, 6.8 - i * 0.12, 0.5 + i * 0.69);
  },

  /** Kerbs of the track on the airfield, round its middle. */
  course(t) {
    const { matte } = t.b;
    const n = Math.round(COURSE.length / 2);
    for (let i = 0; i < n; i++) for (const k of [-1, 1]) {
      const p = COURSE.at((i + 0.5) * (COURSE.length / n), k * COURSE.half);
      matte.add(new THREE.PlaneGeometry(0.75, COURSE.length / n).rotateX(-Math.PI / 2).rotateY(p.yaw), i % 2 ? 0xf2f2ec : 0xc3202a, p.x - COURSE.middle.x, 0.03, p.z - COURSE.middle.z);
    }
    for (let k = 0; k < 10; k++) for (let j = 0; j < 2; j++) {
      const p = COURSE.at(40 + j * 0.9, -COURSE.half + 0.85 + k * 0.92);
      matte.add(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2).rotateY(p.yaw), (k + j) % 2 ? 0xf2f2ec : 0x17181a, p.x - COURSE.middle.x, 0.03, p.z - COURSE.middle.z);
    }
  },

  gazebo(t) {
    const { matte } = t.b;
    matte.pole(0xcfc8b8, 0, 0, 0, 3.6, 0.22, 8);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      matte.pole(0xf2f0ea, Math.sin(a) * 3.1, 0.2, Math.cos(a) * 3.1, 0.1, 2.7, 10);
      if (i === 7 || i === 3) continue;
      const b = a + Math.PI / 8;
      matte.box(0xf2f0ea, Math.sin(b) * 2.87, 0.95, Math.cos(b) * 2.87, 2.3, 0.08, 0.08, b);
      for (let j = -3; j <= 3; j++) matte.box(0xf2f0ea, Math.sin(b) * 2.87 + Math.cos(b) * j * 0.3, 0.22, Math.cos(b) * 2.87 - Math.sin(b) * j * 0.3, 0.05, 0.75, 0.05, b);
    }
    matte.pole(0xe6e2d8, 0, 2.86, 0, 3.45, 0.16, 8);
    matte.add(new THREE.ConeGeometry(3.9, 1.7, 8), 0x3f7a4c, 0, 3.85, 0);
    matte.add(new THREE.SphereGeometry(0.17, 12, 8), 0xd9b13a, 0, 4.78, 0);
    shine(0, 0, { power: 0.7, h: 3, color: [1, 0.9, 0.72] });
  },

  /** Round bales on a field. */
  hay(t) {
    const { matte } = t.b;
    matte.add(new THREE.CylinderGeometry(0.75, 0.75, 1.25, 22).rotateZ(Math.PI / 2), 0xb89447, 0, 0.72, 0);
    for (const s of [-1, 1]) for (const r of [0.55, 0.3]) matte.add(new THREE.TorusGeometry(r, 0.03, 5, 18).rotateY(Math.PI / 2), 0x8f7132, s * 0.63, 0.72, 0);
  },

  tractor(t) {
    const { matte, metal } = t.b;
    matte.box(0xb3322a, 0, 0.95, 1, 0.85, 0.8, 1.9).box(0x2b2f33, 0, 1, 1.97, 0.7, 0.62, 0.06).box(0x33383c, 0, 0.7, -0.4, 0.7, 0.5, 2.2);
    matte.box(0xb3322a, 0, 2.55, -0.55, 1.6, 0.1, 1.7).box(0x1d2830, 0, 1.45, -0.55, 1.35, 1.08, 1.4).box(0xb3322a, 0, 1.1, -0.55, 1.4, 0.4, 1.45);
    metal.pole(0x3a3f43, 0.3, 1.7, 1.3, 0.05, 0.9, 8);
    for (const s of [-1, 1]) {
      for (const [z, r, w] of [[-0.75, 0.82, 0.46], [1.5, 0.5, 0.3]]) {
        matte.add(new THREE.CylinderGeometry(r, r, w, 24).rotateZ(Math.PI / 2), 0x1b1c1e, s * 0.88, r, z);
        matte.add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.03, 16).rotateZ(Math.PI / 2), 0xd9b13a, s * 0.88, r, z);
      }
      matte.box(0xb3322a, s * 0.88, 1.68, -0.75, 0.52, 0.08, 1.3).box(0xf6f2df, s * 0.28, 1.45, 1.99, 0.2, 0.16, 0.05);
    }
  },

  /** Two arches of steel that carry a bridge; the road runs along z, its deck at the origin. */
  archBridge(t) {
    const { metal } = t.b;
    const [half, tall, side] = [50, 17, 18.1];
    const N = 24;
    const at = (i, s) => {
      const u = (i / N) * 2 - 1;
      return [s * (side - (1 - u * u) * 2.2), -1 + tall * (1 - u * u), u * half];
    };
    for (const s of [-1, 1]) {
      for (let i = 0; i < N; i++) metal.bar(0xe8ebec, at(i, s), at(i + 1, s), 0.5, 10);
      for (let i = 2; i < N - 1; i += 2) {
        const p = at(i, s);
        metal.bar(0xaab2b8, p, [s * side, -0.6, p[2]], 0.07, 6);
      }
      metal.box(0xc9ced2, s * side, -1.1, 0, 0.7, 0.7, 2 * half);
    }
    for (const s of [-1, 1]) for (const z of [-half, half]) t.b.matte.box(0xb9b5ab, s * side, -5.4, z, 1.9, 5.3, 3.4).box(0xcfcabd, s * side, -0.3, z, 2.2, 0.35, 3.8);
    for (const i of [8, 10, 12, 14, 16]) metal.bar(0xe8ebec, at(i, -1), at(i, 1), 0.28, 8);
    for (const z of [-30, -10, 10, 30]) for (const s of [-1, 1]) shine(s * 15, z, { power: 0.5, h: 9, color: [0.8, 0.88, 1] });
  },

  /** Containers on a yard, some on top of each other. */
  stackA: (t) => stack(t, [[0, 0, 0, 0], [0, 1, 0, 1], [2.7, 0, 0, 2], [5.4, 0, 0.6, 3], [2.7, 1, 0, 4]]),
  stackB: (t) => stack(t, [[0, 0, 0, 3], [2.7, 0, -0.4, 1], [5.4, 0, 0, 0], [5.4, 1, 0, 2]]),

  /** A trailer without its lorry. */
  trailer(t) {
    const { matte, metal } = t.b;
    matte.box(0xe9ecee, 0, 1.25, 0, 2.5, 2.7, 13.2).box(0x1f6fb0, 0, 2, 0, 2.53, 0.5, 13.22);
    metal.box(0x33383c, 0, 1.02, 0, 1.1, 0.24, 13);
    for (const z of [-5.2, -3.9, -2.6]) for (const s of [-1, 1]) matte.add(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 18).rotateZ(Math.PI / 2), 0x1a1b1d, s * 1.05, 0.5, z);
    for (const s of [-0.8, 0.8]) metal.box(0x4a5056, s, 0, 4.2, 0.12, 1.05, 0.12);
    metal.box(0x4a5056, 0, 0.45, -6.5, 2.4, 0.14, 0.12);
    for (const s of [-1, 1]) matte.box(0xb3202a, s * 0.95, 0.85, -6.62, 0.4, 0.14, 0.04);
  },

  /** Rows of vegetables behind a house. */
  beds(t) {
    const { matte } = t.b;
    for (let i = 0; i < 4; i++) {
      matte.box(0x4a3422, -3.3 + i * 2.2, 0, 0, 1.4, 0.14, 8);
      for (let k = 0; k < 9; k++) matte.add(new THREE.IcosahedronGeometry(0.3, 0), [0x4c7a2f, 0x3e6a30, 0x6a8f3a, 0x55803a][i], -3.3 + i * 2.2 + (k % 2 ? 0.22 : -0.22), 0.26, -3.6 + k * 0.9);
    }
  },

  /** Mast of a wind turbine; the blades turn, see bladesOf. */
  windmill(t) {
    const { matte } = t.b;
    matte.pole(0xeef0f1, 0, -0.5, 0, 2.1, 72, 20, 1.15);
    matte.box(0xe6e9ea, 0, 71, -0.6, 2.8, 2.9, 8.4);
    matte.box(0xb9b5ab, 0, -0.2, 0, 7, 0.5, 7);
    t.beacons.push([0, 74.4, -2]);
  },

  /** A mast of the power line; the wires run along z. */
  pylon(t) {
    const { metal } = t.b;
    const G = 0x8b9399;
    const leg = (y) => 3.2 - (y / 26) * 2.6;
    const ys = [0, 6, 11, 15.5, 19.5, 23, 26];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) metal.bar(G, [sx * leg(0), 0, sz * leg(0)], [sx * leg(26), 26, sz * leg(26)], 0.1, 5);
    for (let i = 1; i < ys.length; i++) {
      const [a, b, la, lb] = [ys[i - 1], ys[i], leg(ys[i - 1]), leg(ys[i])];
      for (const s of [-1, 1]) {
        metal.bar(G, [-la, a, s * la], [lb, b, s * lb], 0.05, 4);
        metal.bar(G, [la, a, s * la], [-lb, b, s * lb], 0.05, 4);
        metal.bar(G, [s * la, a, -la], [s * lb, b, lb], 0.05, 4);
      }
    }
    metal.bar(G, [0, 26, 0], [0, 30, 0], 0.12, 5);
    for (const [y, w] of ARMS) for (const s of [-1, 1]) {
      metal.bar(G, [0, y, 0], [s * w, y, 0], 0.1, 5);
      metal.bar(G, [0, y + 1.8, 0], [s * w, y, 0], 0.07, 4);
      metal.bar(0x6a4a3a, [s * w, y, 0], [s * w, y - 1.5, 0], 0.1, 5);
    }
  },

  /** What stands in the middle of the roundabouts at the edge of the city. */
  stele(t) {
    const { matte, metal } = t.b;
    matte.add(lathe([[9, 0], [9, 0.45], [8.5, 0.45], [8.4, 0.2]], 56), STONE);
    matte.add(lathe([[4.4, 0], [4.4, 1], [0, 1]], 40), 0xcfc8b8);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      metal.bar(0xe6eaec, [x * 2.4, 1, z * 2.4], [x * 0.5, 17, z * 0.5], 0.34, 8);
      metal.bar(0xe6eaec, [x * 0.5, 17, z * 0.5], [x * 1.9, 21 + i * 1.4, z * 1.9], 0.22, 8);
    }
    for (const [y, r] of [[7, 2.7], [11.5, 2.2], [15.4, 1.7]]) metal.add(new THREE.TorusGeometry(r, 0.13, 8, 40).rotateX(Math.PI / 2 + 0.22), 0xc79a3c, 0, y, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      shine(Math.cos(a) * 6.5, Math.sin(a) * 6.5, { power: 0.9, h: 6, color: [1, 0.93, 0.8] });
    }
  },

  bench(t) {
    t.b.matte.box(0x8a5a34, 0, 0.42, 0, 1.8, 0.07, 0.45).box(0x8a5a34, 0, 0.58, -0.24, 1.8, 0.36, 0.05, 0, -0.15);
    t.b.metal.box(0x33373b, -0.7, 0, 0, 0.06, 0.42, 0.42).box(0x33373b, 0.7, 0, 0, 0.06, 0.42, 0.42);
  },
};

/** One lamp post at the origin; its arm (or both) along z. */
export const lampPost = (h, two) => (t) => {
  const { matte, metal } = t.b;
  matte.pole(0x9b978f, 0, -0.02, 0, 0.27, 0.42, 10, 0.23);
  metal.pole(0x5b6167, 0, 0.38, 0, 0.12, h - 0.4, 10, 0.06);
  for (const s of two ? [1, -1] : [1]) {
    metal.bar(0x5b6167, [0, h - 0.4, 0], [0, h, s * 0.6], 0.035);
    metal.bar(0x5b6167, [0, h, s * 0.58], [0, h + 0.12, s * 1.6], 0.035);
    metal.box(0x4b5056, 0, h + 0.09, s * 1.95, 0.32, 0.08, 0.95);
    matte.box(0xfff6e2, 0, h + 0.07, s * 2, 0.25, 0.022, 0.75);
  }
};

/** A white post beside a country road, its reflectors along z. */
export const roadPost = ({ b: { matte } }) => {
  matte.box(0xf2f2ec, 0, -0.1, 0, 0.12, 1.05, 0.1).box(0x1b1c1e, 0, 0.7, 0, 0.125, 0.18, 0.105);
  for (const s of [-1, 1]) matte.box(s > 0 ? 0xe8e8e0 : 0xd8321f, 0, 0.75, s * 0.055, 0.05, 0.1, 0.01);
};

/** Arms of a mast of the power line: height and reach. */
export const ARMS = [[18.5, 5.4], [22.5, 6.6], [26, 4.6]];

/** Containers: [x, layer, z, colour]. */
function stack({ b: { matte, metal } }, list) {
  for (const [x, layer, z, c] of list) {
    const tone = [0xa3402c, 0x2a5f94, 0x3f7a4c, 0xb9862c, 0x8a9197][c];
    const y = layer * 2.62;
    matte.box(tone, x - 2.7, y + 0.06, z, 2.44, 2.54, 12.1);
    const dark = new THREE.Color(tone).multiplyScalar(0.72).getHex();
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) matte.box(dark, x - 2.7 + s * 1.225, y + 0.2, z - 5.4 + i * 0.9, 0.03, 2.2, 0.34);
    for (const s of [-1, 1]) for (const k of [-0.75, -0.25, 0.25, 0.75]) metal.box(0xc4c8ca, x - 2.7 + k, y + 0.25, z + s * 6.07, 0.04, 2.1, 0.04);
  }
}

/** Three blades round the z axis. */
export function bladesOf(b) {
  b.add(new THREE.ConeGeometry(1.4, 2.6, 18).rotateX(Math.PI / 2), 0xe6e9ea, 0, 0, 1);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.CylinderGeometry(0.3, 1.5, 34, 8).scale(1, 1, 0.34).translate(0, 17.8, 0).rotateZ((i * Math.PI * 2) / 3);
    b.add(g, 0xf1f3f4, 0, 0, 0);
  }
}

/** An advertisement on two posts, seen from both sides. */
export const billboard = (i) => ({ b: { matte, metal }, boards }) => {
  for (const s of [-1.9, 1.9]) metal.pole(0x5b6167, s, -0.1, 0, 0.13, 6, 10, 0.13);
  matte.box(0x3a4046, 0, 2.95, 0, 7.5, 3, 0.3);
  boards.add(`bill${i}`, 0, 3.07, 0.17, 7.3, 2.76, 0);
  boards.add(`bill${(i + 1) % 4}`, 0, 3.07, -0.17, 7.3, 2.76, Math.PI);
  for (const s of [-1, 1]) shine(0, s * 1.6, { power: 0.5, h: 4 });
};

/** Four metres of steel rail beside a fast road, along z; its face to -x. */
export const guard = ({ b: { metal } }) => {
  metal.box(0x7d858b, 0.12, -0.1, 0, 0.1, 0.78, 0.14);
  for (const [y, w] of [[0.44, 0.05], [0.6, 0.05]]) metal.box(0xc3c9cd, -0.02, y, 0, w, 0.12, 4);
  metal.box(0x959da3, 0.02, 0.5, 0, 0.03, 0.16, 4);
};

/** A sign over the motorway for those who drive along +z; the foot at the origin, the lanes on its left. */
export const gantry = (name) => (t) => {
  const { matte, metal } = t.b;
  metal.pole(0x6d757c, 0, -0.06, 0, 0.2, 8.2, 12, 0.16);
  for (const y of [6, 7.8]) metal.bar(0x6d757c, [0, y, 0], [11.2, y, 0], 0.08, 8);
  for (let q = 0.4; q < 11; q += 1.8) metal.bar(0x6d757c, [q, 6, 0], [q + 1.8, 7.8, 0], 0.04, 5);
  matte.box(0x5a6066, 6.4, 5.35, -0.14, 8.4, 3.15, 0.06);
  t.boards.add(name, 6.4, 5.4, -0.19, 8.3, 3.05, Math.PI);
};

/** Three metres of fence along z, for a garden. */
export const fencePiece = (style) => (t) => {
  const { matte, metal } = t.b;
  if (style === 0) for (let i = 0; i < 10; i++) matte.box(0xb9a68a, 0, 0, -1.35 + i * 0.3, 0.03, 1.25 + (i % 2) * 0.06, 0.16);
  if (style === 1) {
    matte.box(0xb5705a, 0, 0, 0, 0.22, 0.5, 3);
    for (let i = 0; i < 12; i++) metal.box(0x2b3036, 0, 0.5, -1.4 + i * 0.255, 0.025, 1.05, 0.025);
    metal.box(0x2b3036, 0, 1.4, 0, 0.04, 0.04, 3);
  }
  if (style === 2) matte.box(0x4f6b4a, 0, 0.05, 0, 0.05, 1.6, 3);
  else for (const y of [0.35, 0.95]) matte.box(0x9a8669, 0.03, y, 0, 0.04, 0.09, 3);
  matte.box(style === 1 ? 0xa8634e : 0x6b5a44, 0, 0, -1.5, style === 1 ? 0.36 : 0.12, style === 1 ? 1.75 : 1.55, style === 1 ? 0.36 : 0.12);
};

/** What turns of the big wheel, round the z axis. */
export function wheelParts(b) {
  const R = 25;
  for (const s of [-1.5, 1.5]) for (const r of [R, R - 2.2]) b.add(new THREE.TorusGeometry(r, 0.14, 6, 72), 0xf1f3f4, 0, 0, s);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (const z of [-1.5, 1.5]) b.bar(0xe9ecee, [0, 0, z * 0.7], [c * R, s * R, z], 0.06, 5);
    b.bar(0xe9ecee, [c * R, s * R, -1.5], [c * R, s * R, 1.5], 0.08, 5);
  }
  return R;
}
