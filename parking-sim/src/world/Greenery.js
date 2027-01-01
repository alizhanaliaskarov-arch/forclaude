// What trees and bushes are made of.
import * as THREE from 'three';
import { share } from './ambience.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from './random.js';

/** Leaves are thin: their back is lit like the front. (three.js would flip the normal there.) */
export function litBothSides(material) {
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (sh) => {
    share(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // against the sun the leaves glow: light comes through them
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.0, 1.05, 0.45) * pow(max(0.0, dot(-geometryViewDir, directLight.direction)), 3.0) * 0.3;
        #endif`);
  };
  return material;
}

/** Tufts of leaves scattered over a ball; lit as one round shape, so the crown looks full. */
export function crownGeometry(tufts, seed, low = 1.75) {
  const rnd = mulberry32(seed);
  const parts = [];
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const v = new THREE.Vector3();
  for (let i = 0; i < tufts; i++) {
    // even spread (golden spiral), a little more leaves on top than underneath
    const y = 1 - ((i + 0.5) / tufts) * low;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    n.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const g = new THREE.PlaneGeometry(1.3, 1.3);
    // tilted at random, otherwise tufts at the outline would be seen edge-on
    const tilt = n.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2.2)).normalize();
    q.setFromUnitVectors(Z, tilt);
    g.rotateZ(rnd() * 6.28);
    g.applyQuaternion(q);
    g.translate(n.x * 0.62, n.y * 0.62, n.z * 0.62);
    const p = g.attributes.position;
    const nrm = g.attributes.normal;
    const shade = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      // less light gets inside the crown and under it
      const open = Math.min(1, 0.2 + 0.5 * v.length() + 0.24 * (v.y + 0.5));
      shade.fill(open, k * 3, k * 3 + 3);
      v.y += 0.25;
      v.normalize();
      nrm.setXYZ(k, v.x, v.y, v.z);
    }
    g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}
