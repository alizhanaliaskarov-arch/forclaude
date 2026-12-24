// Palm trees of the city by the sea.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas, mulberry32 } from '../world/textures.js';
import { LAWN_Y, PALMS } from './plan.js';

const FRONDS = 13;

/** One frond: the rib along u, leaflets to both sides. */
function frondTexture() {
  const [w, h] = [256, 64];
  const c = makeCanvas(w);
  c.height = h;
  const g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  const rnd = mulberry32(61);
  for (let x = 6; x < w - 4; x += 3.6) {
    const t = x / w;
    const reach = (h / 2 - 2) * Math.min(1, 0.35 + t * 3.2) * Math.sqrt(1 - t * 0.92);
    for (const s of [-1, 1]) {
      const v = 92 + rnd() * 60;
      g.strokeStyle = `rgb(${v * 0.72},${v},${v * 0.4})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x, h / 2);
      g.quadraticCurveTo(x + 6, h / 2 + s * reach * 0.6, x + 15, h / 2 + s * reach);
      g.stroke();
    }
  }
  g.fillStyle = '#a3a35e';
  g.fillRect(0, h / 2 - 1.6, w - 8, 3.2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function crown() {
  const rnd = mulberry32(17);
  const [pos, uv, nor] = [[], [], []];
  const N = 5;
  for (let f = 0; f < FRONDS; f++) {
    const a = (f / FRONDS) * Math.PI * 2 * 1.618 * 3;
    const rise = 0.75 - (f / FRONDS) * 1.15 + rnd() * 0.15; // the young ones stand up
    const long = 2.5 + rnd() * 0.6;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const rows = Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N;
      const r = long * (t - 0.12 * t * t);
      const y = long * (rise * t - (0.5 + rise * 0.55) * t * t);
      const half = 0.46;
      return [-1, 0, 1].map((s) => [ca * r - sa * s * half, y - Math.abs(s) * 0.17, sa * r + ca * s * half, t, 0.5 + s * 0.5]);
    });
    for (let i = 0; i < N; i++) for (const k of [0, 1]) {
      const [p, q, r, s] = [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]];
      for (const v of [p, q, r, p, r, s]) {
        pos.push(v[0], v[1], v[2]);
        uv.push(v[3], v[4]);
        const l = Math.hypot(v[0] * 0.25, 1, v[2] * 0.25);
        nor.push((v[0] * 0.25) / l, 1 / l, (v[2] * 0.25) / l);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A trunk of height 1 with rings, a little bent; the top is at (0.06, 1, 0). */
function trunk() {
  const parts = [];
  const n = 7;
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const g = new THREE.CylinderGeometry(0.105 + 0.02, 0.125 + (i ? 0 : 0.06), 1 / n, 8, 1, true).translate(0, (i + 0.5) / n, 0);
    const p = g.attributes.position;
    const col = [];
    for (let k = 0; k < p.count; k++) {
      p.setX(k, p.getX(k) + 0.6 * p.getY(k) ** 2);
      c.set(p.getY(k) > (i + 0.5) / n ? 0x8d7a5e : 0x6b5a44).toArray(col, k * 3);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

/** @param leaves makes a material lit from both sides */
export function buildPalms(leaves) {
  const group = new THREE.Group();
  group.name = 'palms';
  const solids = [];
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const green = leaves(new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.4, roughness: 1 }));
  const both = green.onBeforeCompile;
  green.onBeforeCompile = (sh) => {
    both(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.42; // in the shade of the crown');
  };
  const [gTrunk, gCrown] = [trunk(), crown()];
  const parts = [];
  // four strips, so that those behind the camera cost nothing
  for (const [a, b] of [[0, 1540], [1540, 1700], [1700, 1792], [1792, 9999]]) {
    const list = PALMS.filter((p) => p.x >= a && p.x < b);
    if (!list.length) continue;
    const t = new THREE.InstancedMesh(gTrunk, wood, list.length);
    const c = new THREE.InstancedMesh(gCrown, green, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const tint = new THREE.Color();
    list.forEach((p, i) => {
      const y = p.x > 1795 ? 0.12 : LAWN_Y;
      q.setFromEuler(new THREE.Euler(0, p.turn, p.lean, 'YXZ'));
      m.compose(new THREE.Vector3(p.x, y - 0.03, p.z), q, new THREE.Vector3(1.15, p.h, 1.15));
      t.setMatrixAt(i, m);
      const top = new THREE.Vector3(0.6 * 1.15, p.h * 0.995, 0).applyQuaternion(q);
      const s = 0.95 + (p.h - 5) * 0.05;
      m.compose(new THREE.Vector3(p.x + top.x, y + top.y, p.z + top.z), q, new THREE.Vector3(s, s, s));
      c.setMatrixAt(i, m);
      c.setColorAt(i, tint.setHSL(0.24 + (i % 5) * 0.012, 0.16, 0.72 + (i % 3) * 0.06));
      solids.push({ type: 'pole', x: p.x, z: p.z, r: 0.17, h: p.h * 0.8 });
    });
    t.castShadow = c.castShadow = t.receiveShadow = c.receiveShadow = true;
    t.name = 'palm-trunks';
    c.name = 'palm-crowns';
    parts.push(t, c);
    group.add(t, c);
  }
  return { group, solids };
}
