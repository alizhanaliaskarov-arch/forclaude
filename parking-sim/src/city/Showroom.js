// The car showroom: a glass hall with cars on lit stands. The cars themselves are drawn by ParkedCars
// (see showCars in places.js).
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { share, shine } from '../world/ambience.js';
import { SALON, SHOW_STANDS } from './plan.js';

const FLOOR = 0.12;

export class Showroom {
  /** @param hall its place and size @param stands where the cars stand */
  constructor(matte, metal, boards, { hall = SALON, stands = SHOW_STANDS, along = 25.2 } = {}) {
    const { x, z, w, d, h } = hall; // w along z, the front looks east
    this.group = new THREE.Group();
    this.group.name = 'showroom';
    this.solids = [{ type: 'box', x, z, w: d, d: w, h: h + 0.8, wall: true }];
    const [m, s, inside, lamps] = [new Batch(), new Batch(), new Batch(), new Batch()];
    const [east, west, north, south] = [x + d / 2, x - d / 2, z - w / 2, z + w / 2];
    // what one sees through the glass
    inside.box(0xd9d7d0, x, 0, z, d - 0.4, FLOOR, w - 0.4);
    inside.box(0xeceae4, west + 0.5, 0, z, 0.3, h, w - 0.4);
    inside.box(0x2b3036, west + 0.68, 1.2, z, 0.08, 3.4, w - 8);
    inside.box(0xe4e2dc, x, h - 0.7, z, d - 0.5, 0.1, w - 0.5);
    for (const p of stands) {
      const g = new THREE.CylinderGeometry(3.15, 3.25, 0.16, 48).translate(0, 0.08, 0);
      inside.add(g, 0xf4f3ef, p.x, FLOOR, p.z);
      inside.add(new THREE.CylinderGeometry(3.26, 3.26, 0.05, 48), 0x1b57b5, p.x, FLOOR + 0.04, p.z);
      for (const k of [-1, 1]) lamps.box(0xffffff, p.x + k * 1.3, h - 0.74, p.z, 0.14, 0.04, 4.6);
      shine(p.x, p.z, { power: 1.2, h: 6, color: [1, 0.95, 0.86] });
    }
    // reception, sofas, a plant or two
    inside.box(0x2b3036, x - 13, FLOOR, z + 6, 1.1, 1.1, 6);
    inside.box(0xe9e2d2, x - 13, FLOOR + 1.1, z + 6, 1.3, 0.06, 6.2);
    for (const k of [0, 3.4]) {
      inside.box(0x7a2f27, x - 12.5, FLOOR, z - 9 + k, 1, 0.42, 2.6);
      inside.box(0x7a2f27, x - 13, FLOOR, z - 9 + k, 0.25, 0.85, 2.6);
    }
    for (const [px, pz] of [[east - 1.6, north + 1.8], [east - 1.6, south - 1.8], [x - 14, z - 14]]) {
      inside.pole(0xe8e6df, px, FLOOR, pz, 0.32, 0.6, 12, 0.4);
      for (let i = 0; i < 16; i++) { // long narrow leaves
        const turn = i * 2.4;
        const g = new THREE.ConeGeometry(0.07, 1.2 + (i % 4) * 0.22, 4).translate(0, 0.6, 0).rotateX(0.1 + (i % 5) * 0.14).rotateY(turn);
        inside.add(g, i % 3 ? 0x2c5230 : 0x47703c, px + Math.sin(turn) * 0.16, FLOOR + 0.55, pz + Math.cos(turn) * 0.16);
      }
    }
    // frame, roof, closed back wall
    for (let k = 0; k <= 10; k++) {
      const at = north + (k * w) / 10;
      s.box(0x2b3036, east, 0, at, 0.16, h, 0.12);
      if (k < 10 && k % 2 === 0) for (const side of [north, south]) s.box(0x2b3036, x - d / 2 + 1 + (k * d) / 10, 0, side, 0.12, h, 0.16);
    }
    for (const side of [north, south]) s.box(0x2b3036, east, 0, side, 0.3, h, 0.3);
    for (const y of [0.02, 3.4]) {
      s.box(0x2b3036, east, y, z, 0.12, 0.1, w);
      for (const side of [north, south]) s.box(0x2b3036, x, y, side, d, 0.1, 0.12);
    }
    m.box(0xc9ccce, west, 0, z, 0.4, h, w);
    m.box(0xf1f1ee, x + 1.2, h, z, d + 3.6, 0.85, w + 2.4); // a thin white roof that reaches out over the front
    m.box(0x3a3f45, x, h + 0.85, z, d - 1, 0.06, w - 2);
    m.box(0xc3202a, x + 1.2, h + 0.3, z, d + 3.64, 0.14, w + 2.44);
    s.box(0x9aa0a6, x - 8, h + 0.9, z - 8, 4, 1.5, 3);
    s.box(0x9aa0a6, x - 8, h + 0.9, z + 9, 3, 1.2, 2.4);
    for (const k of [-0.92, 0.92]) s.box(0xc9ced2, east + 0.1, 1.05, z + k * 0.2, 0.06, 0.8, 0.05); // door handles
    s.box(0x2b3036, east + 0.02, 0, z - 1.8, 0.2, 2.9, 0.14);
    s.box(0x2b3036, east + 0.02, 0, z + 1.8, 0.2, 2.9, 0.14);
    s.box(0x2b3036, east + 0.02, 2.9, z, 0.2, 0.14, 3.7);
    m.box(0x14181d, east + 0.75, 4.1, z, 0.3, 2.2, 13.4);
    boards.add('salon', east + 0.92, 4.2, z, 10, 2, Math.PI / 2);
    // a pylon by the street
    const [px, pz] = [x + 42.4, z + along];
    m.box(0x14181d, px, 0, pz, 0.5, 6.2, 2.4);
    boards.add('p', px + 0.27, 0.7, pz, 1.6, 1.6, Math.PI / 2);
    for (const k of [-1, 1]) boards.add('salon', px + k * 0.27, 5, pz, 2.3, 0.6, (k * Math.PI) / 2);
    this.solids.push({ type: 'box', x: px, z: pz, w: 0.5, d: 2.4, h: 6.2 });
    for (const k of [-12, 0, 12]) shine(east + 2.5, z + k, { power: 0.8, h: 4, color: [1, 0.94, 0.84] });

    const room = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0 });
    room.onBeforeCompile = (sh) => {
      share(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.94, 0.84) * 0.55 * uNight;');
    };
    const pane = new THREE.MeshStandardMaterial({ color: 0x9fc0d0, transparent: true, opacity: 0.2, roughness: 0.03, metalness: 0.4, envMapIntensity: 1.5, depthWrite: false });
    const glass = new THREE.Group();
    const sheet = (w2, px, pz, turn) => {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(w2, h), pane);
      g.position.set(px, h / 2, pz);
      g.rotation.y = turn;
      glass.add(g);
    };
    sheet(w, east, z, Math.PI / 2);
    sheet(d, x, north, Math.PI);
    sheet(d, x, south, 0);
    this.group.add(m.mesh(matte, 'salon'), s.mesh(metal, 'salon-metal'), inside.mesh(room, 'salon-inside', { cast: false }), lamps.mesh(new THREE.MeshBasicMaterial({ color: 0xfff4dc }), 'salon-lamps', { cast: false, receive: false }), glass);
  }
}
