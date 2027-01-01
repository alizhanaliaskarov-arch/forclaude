// Flat strips along a road, for the tunnel.
import * as THREE from 'three';

/** Rows of points `q` metres beside the middle line. */
export const beside = (road, q, s0, s1, step = 4) => {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = road.at(s0 + ((s1 - s0) * i) / n, q);
    return [p.x, p.z];
  });
};

/** A level strip from q0 to q1. */
export function strip(road, q0, q1, s0, s1, y, step = 8) {
  const [a, b] = [beside(road, q0, s0, s1, step), beside(road, q1, s0, s1, step)];
  const pos = [];
  for (let i = 1; i < a.length; i++) {
    const quad = [a[i - 1], b[i - 1], b[i], a[i - 1], b[i], a[i]];
    for (const [x, z] of quad) pos.push(x, y, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
