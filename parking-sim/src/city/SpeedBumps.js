// Speed bumps made of rubber blocks, black and yellow in turn, with a sign for either direction.
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { HUMP, HUMPS } from './ground.js';
import { HALF } from './plan.js';

const BLOCK = 0.5;

/** One block, running across the street (x) with its arch along z. */
function block(width) {
  const s = new THREE.Shape();
  const n = 10;
  s.moveTo(-HUMP.length / 2, 0);
  for (let i = 1; i <= n; i++) {
    const t = i / n - 0.5;
    s.lineTo(t * HUMP.length, HUMP.height * Math.cos(Math.PI * t) ** 1.3);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-width / 2, 0, 0);
  return g;
}

export function buildSpeedBumps(material) {
  const batch = new Batch();
  for (const h of HUMPS) {
    const n = Math.round((2 * HUMP.half) / BLOCK);
    for (let i = 0; i < n; i++) {
      const q = (i - (n - 1) / 2) * BLOCK;
      batch.add(block(BLOCK - 0.012), i % 2 ? 0xe2a413 : 0x1c1d1f, h.x + (h.alongX ? 0 : q), 0.004, h.z + (h.alongX ? q : 0), h.alongX ? Math.PI / 2 : 0);
    }
  }
  return batch.mesh(material, 'speed-bumps');
}

/** @param props Props; the driver sees the sign at the right-hand kerb */
export function signSpeedBumps(props) {
  const q = HALF + 0.75;
  for (const h of HUMPS) {
    for (const s of [1, -1]) {
      // s = 1: driving south or east; the sign looks back at the driver
      const [x, z, face] = h.alongX ? [h.x - s * 0.9, h.z + s * q, (-s * Math.PI) / 2] : [h.x - s * q, h.z - s * 0.9, s > 0 ? Math.PI : 0];
      props.sign(['hump', 'speed20'], x, z, face);
    }
  }
}
