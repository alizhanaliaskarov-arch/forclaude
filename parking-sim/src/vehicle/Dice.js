// Two dice on strings under the inside mirror. They swing with the car: see Pendulum.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SIZE = 0.036;
const PIPS = [1, 6, 2, 5, 3, 4]; // faces of a box in three.js: opposite ones add up to seven
const SPOTS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
let picture = null;

/** Four by two cells: six faces, then plain colour for the string. */
function atlas() {
  if (picture) return picture;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b3161c';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#f5f1e6';
  PIPS.forEach((n, i) => {
    for (const [x, y] of SPOTS[n]) {
      g.beginPath();
      g.arc((i % 4) * 64 + 32 + x * 15, Math.floor(i / 4) * 64 + 32 + y * 15, 6.5, 0, 7);
      g.fill();
    }
  });
  g.fillStyle = '#d9d4c6';
  g.fillRect(192, 64, 64, 64);
  picture = new THREE.CanvasTexture(c);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  return picture;
}
const cell = (uv, i, col, row) => uv.setXY(i, (col + uv.getX(i)) / 4, 1 - (row + 1 - uv.getY(i)) / 2);

/** A die that hangs `length` below its origin. */
function dieGeometry(length, turn) {
  const die = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 2, SIZE * 0.16);
  const { uv } = die.attributes;
  const side = uv.count / 6;
  for (let i = 0; i < uv.count; i++) {
    const f = Math.floor(i / side);
    uv.setXY(i, Math.min(0.98, Math.max(0.02, uv.getX(i))), Math.min(0.98, Math.max(0.02, uv.getY(i))));
    cell(uv, i, f % 4, Math.floor(f / 4));
  }
  die.clearGroups();
  die.rotateY(turn);
  die.translate(0, -length - SIZE / 2, 0);
  const string = new THREE.CylinderGeometry(0.0008, 0.0008, length, 5).toNonIndexed();
  for (let i = 0; i < string.attributes.uv.count; i++) string.attributes.uv.setXY(i, 0.875, 0.25);
  string.translate(0, -length / 2, 0);
  return mergeGeometries([die.index ? die.toNonIndexed() : die, string]);
}

export class Dice {
  /** @param at [x, y, z] of the mirror's glass */
  constructor([x, y, z]) {
    this.group = new THREE.Group();
    this.group.name = 'dice';
    this.group.position.set(x, y - 0.03, z + 0.012);
    this.material = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.75 });
    this.dice = [[0.014, 0.05, 0.5], [-0.016, 0.078, -0.35]].map(([dx, length, turn]) => {
      const m = new THREE.Mesh(dieGeometry(length, turn), this.material);
      m.position.x = dx;
      m.raycast = () => {}; // a tap goes through to the car
      this.group.add(m);
      return m;
    });
  }

  /** @param swings [[left, forward], ...] angles */
  swing(swings) {
    this.dice.forEach((m, i) => m.rotation.set(-swings[i][1], 0, swings[i][0]));
  }

  dispose() {
    this.material.dispose();
    this.dice.forEach((m) => m.geometry.dispose());
  }
}
