// What a contest puts on the streets: the arch over the line, boards with arrows, lines on the asphalt.
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { BOARD, boardSolids, boardsOf } from './boards.js';

const BEAM = { y: 4.7, h: 1.05, d: 0.5 };
const FONT = '800 118px "Sofia Sans Condensed", "Arial Narrow", Arial, sans-serif';

const texture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  return [c, c.getContext('2d')];
};
const checks = (g, x, y, w, h, n) => {
  const s = h / n;
  for (let i = 0; i * s < w; i++) {
    for (let k = 0; k < n; k++) {
      g.fillStyle = (i + k) % 2 ? '#14161a' : '#f2f0e8';
      g.fillRect(x + i * s, y + k * s, Math.min(s, w - i * s) + 0.5, s + 0.5);
    }
  }
};

function bannerTexture(text) {
  const [c, g] = canvas(1536, 136);
  g.fillStyle = '#1b57b5';
  g.fillRect(0, 0, 1536, 136);
  checks(g, 0, 0, 272, 136, 4);
  checks(g, 1264, 0, 272, 136, 4);
  g.fillStyle = '#f2f0e8';
  g.font = FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 768, 74);
  return texture(c);
}

function boardTexture() {
  const [c, g] = canvas(256, 100);
  g.fillStyle = '#c3281c';
  g.fillRect(0, 0, 256, 100);
  g.strokeStyle = '#f2f0e8';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 94);
  g.lineWidth = 26;
  g.lineJoin = 'miter';
  for (const x of [62, 134, 206]) {
    g.beginPath();
    g.moveTo(x - 24, 14);
    g.lineTo(x + 14, 50);
    g.lineTo(x - 24, 86);
    g.stroke();
  }
  return texture(c);
}

function lineTexture() {
  const [c, g] = canvas(512, 64);
  checks(g, 0, 0, 512, 64, 3);
  return texture(c);
}

export class Course {
  constructor(physics) {
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'course';
    this.solids = [];
    this.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
  }

  clear() {
    this.physics.remove(this.solids);
    this.solids = [];
    for (const m of this.group.children) {
      m.geometry.dispose();
      if (m.material !== this.metal && m.material !== this.sign && m.material !== this.stripe) {
        m.material.map?.dispose();
        m.material.dispose();
      }
    }
    this.group.clear();
  }

  /** @param layout from layoutOf(event) @param back the car starts in reverse @param clear see boardsOf() */
  set(layout, back = false, clear) {
    this.clear();
    this.sign ??= new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.5 });
    this.stripe ??= new THREE.MeshStandardMaterial({ map: lineTexture(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const frame = new Batch();
    const { arch, goal, start } = layout;
    if (arch) this.arch(frame, arch, goal ? 'СТАРТ' : 'СТАРТ И ФИНИШ');
    if (goal) this.arch(frame, goal, 'ФИНИШ');
    if (!arch) this.line(start.x + Math.sin(start.yaw) * (back ? -3.2 : 3.2), start.z, start.yaw, 9.8);
    this.boards(frame, boardsOf(layout, clear));
    if (frame.parts.length) this.group.add(frame.mesh(this.metal, 'course-frame'));
  }

  line(x, z, yaw, width) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.2).rotateX(-Math.PI / 2), this.stripe);
    m.position.set(x, 0.022, z);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    this.group.add(m);
  }

  /** @param half from the middle of the street to the legs, on the pavement */
  arch(frame, { x, z, yaw, half }, text) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (side, along) => [x + c * side + s * along, z - s * side + c * along];
    this.line(x, z, yaw, half * 2 - 2.5);
    for (const k of [-1, 1]) {
      // a leg of four tubes with braces
      for (const a of [-0.2, 0.2]) {
        for (const b of [-0.2, 0.2]) {
          const [px, pz] = at(k * half + a, b);
          frame.pole(0xc9cdd1, px, 0, pz, 0.035, BEAM.y + BEAM.h, 6);
        }
      }
      for (let i = 0; i < 9; i++) {
        const [y0, y1] = [0.25 + i * 0.6, 0.85 + i * 0.6];
        const f = i % 2 ? 1 : -1;
        for (const b of [-0.2, 0.2]) {
          const [p, q] = [at(k * half - 0.2 * f, b), at(k * half + 0.2 * f, b)];
          frame.bar(0xc9cdd1, [p[0], y0, p[1]], [q[0], y1, q[1]], 0.02, 5);
        }
        const [p, q] = [at(k * half + 0.2, -0.2 * f), at(k * half + 0.2, 0.2 * f)];
        frame.bar(0xc9cdd1, [p[0], y0, p[1]], [q[0], y1, q[1]], 0.02, 5);
      }
      const [bx, bz] = at(k * half, 0);
      frame.box(0x33363a, bx, 0.1, bz, 0.9, 0.16, 0.9, yaw);
      this.solids.push(this.physics.add({ type: 'box', x: bx, z: bz, w: 0.55, d: 0.55, h: BEAM.y, rot: yaw, kind: 'pole' }));
    }
    const face = new THREE.MeshStandardMaterial({ map: bannerTexture(text), roughness: 0.65 });
    // two sheets, so that the words read from both directions, around a dark box
    frame.box(0x14407f, x, BEAM.y, z, half * 2 + 0.6, BEAM.h, BEAM.d, yaw);
    for (const f of [0, Math.PI]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 0.6, BEAM.h), face);
      m.position.set(x + Math.sin(yaw + f) * (BEAM.d / 2 + 0.01), BEAM.y + BEAM.h / 2, z + Math.cos(yaw + f) * (BEAM.d / 2 + 0.01));
      m.rotation.y = yaw + f;
      this.group.add(m);
    }
  }

  boards(frame, list) {
    if (!list.length) return;
    this.solids.push(...boardSolids(list).map((s) => this.physics.add(s)));
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(BOARD.width, BOARD.height), this.sign, list.length);
    const [m, q, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
    list.forEach(({ x, z, yaw, right }, i) => {
      const y = BOARD.up + BOARD.height / 2;
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      // the arrows point to the right of the picture; for a bend to the left the board hangs upside down
      q.setFromAxisAngle(up, yaw);
      if (!right) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI));
      m.compose(new THREE.Vector3(x + s * (BOARD.depth / 2 + 0.005), y, z + c * (BOARD.depth / 2 + 0.005)), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
      frame.box(0x8d9298, x, BOARD.up, z, BOARD.width, BOARD.height, BOARD.depth, yaw);
      for (const k of [-0.7, 0.7]) {
        const [px, pz] = [x + c * k, z - s * k];
        frame.pole(0x3a3d42, px, 0, pz, 0.03, BOARD.up, 6);
        frame.box(0x26282b, px, 0, pz, 0.12, 0.06, 0.7, yaw);
      }
    });
    mesh.castShadow = false;
    this.group.add(mesh);
  }
}
