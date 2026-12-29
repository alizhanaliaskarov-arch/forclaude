// Things that stand in the streets of the city: traffic lights, lamps, signs, benches, a playground,
// the pond.
import * as THREE from 'three';
import { BLOCK, BOX, DIR, HALF, ISLANDS, LAMPS, LAWN_Y, NODES, PLAY, PLAZA, POND, SPOTS, STOP_LINE, arrives, halfOf } from './plan.js';
import { lightAt } from './network.js';
import { glowTexture } from '../world/ambience.js';

const TOP = 0.13;
const right = ([x, z]) => [-z, x];
const inBlock = (b) => (o) => o.x > b.x0 && o.x < b.x1 && o.z > b.z0 && o.z < b.z1;

/** Lamps, signs and benches of one block. @param props Props, already writing into the block's batches */
export function furnish(id, props) {
  const b = BLOCK[id];
  for (const l of LAMPS.filter(inBlock(b))) props.lamp(l.x, l.z, TOP, [l.dir]);
  for (const s of SPOTS) {
    const first = s.side === 's' || s.side === 'w' ? s.of - 1 : 0; // the one that drivers reach first
    if (s.block !== id || s.kind !== 'bay' || s.index !== first) continue;
    const [fx, fz] = [Math.sin(s.yaw), Math.cos(s.yaw)];
    const [rx, rz] = right([fx, fz]);
    // at the near end of the pocket, looking at those who arrive
    props.sign('parking', s.x - fx * (s.l / 2 + 1.7) + rx * 0.2, s.z - fz * (s.l / 2 + 1.7) + rz * 0.2, Math.atan2(-fx, -fz));
  }
  for (const p of PLAY.filter(inBlock(b))) playground(props, p);
  if (id === 'S3') pond(props);
  if (id === 'C2') { // around the fountain
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * (Math.PI / 4);
      props.bench(PLAZA.x + Math.cos(a) * 8.6, PLAZA.z + Math.sin(a) * 8.6, Math.atan2(-Math.cos(a), -Math.sin(a)), LAWN_Y);
    }
    for (const [dx, dz] of [[26, 3.4], [-26, -3.4], [3.4, 32], [-3.4, -32]]) props.lamp(PLAZA.x + dx, PLAZA.z + dz, LAWN_Y, [[Math.abs(dx) > 5 ? 0 : -Math.sign(dx), Math.abs(dx) > 5 ? -Math.sign(dz) : 0]], 4.6);
  }
  for (const i of ISLANDS) {
    if (!inBlock(b)(i) || i.kind !== 'stalls') continue;
    const alongX = i.halfW > i.halfL;
    const long = Math.max(i.halfW, i.halfL) - 8;
    for (let k = -long; k <= long; k += 14) props.lamp(i.x + (alongX ? k : 0), i.z + (alongX ? 0 : k), LAWN_Y, alongX ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]], 7.5);
  }
}

function playground(props, { x, z }) {
  const { matte, metal } = props.b;
  matte.box(0xc9b58a, x, LAWN_Y, z, 17, 0.03, 12);
  // slide
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) metal.pole(0x2a6fb0, x - 4 + dx, LAWN_Y, z + dz, 0.06, 3.1, 8);
  matte.box(0xe0a52e, x - 4, 1.5, z, 1.6, 0.1, 1.6);
  matte.box(0xc3402f, x - 4, 3.05, z, 2, 0.12, 2);
  matte.box(0xc3402f, x - 1.6, 0.82, z, 3.5, 0.06, 0.7, 0, 0, -0.44);
  for (let i = 0; i < 5; i++) metal.box(0xb9bfc4, x - 5, 0.3 + i * 0.28, z, 0.05, 0.05, 1.1);
  // swing
  for (const s of [-1, 1]) for (const k of [-1, 1]) metal.bar(0xc3402f, [x + 4 + s * 1.7, LAWN_Y, z + k], [x + 4 + s * 1.7, 2.6, z], 0.05);
  metal.bar(0xc3402f, [x + 2.3, 2.6, z], [x + 5.7, 2.6, z], 0.05);
  for (const s of [-0.8, 0.8]) {
    for (const k of [-0.22, 0.22]) metal.bar(0x8f959b, [x + 4 + s + k, 2.6, z], [x + 4 + s + k, 0.6, z], 0.012, 4);
    matte.box(0x1f5f94, x + 4 + s, 0.55, z, 0.5, 0.05, 0.24);
  }
  // sandpit
  for (const s of [-1, 1]) {
    matte.box(0x8a5a34, x, LAWN_Y, z + 3.8 + s * 1.3, 2.7, 0.3, 0.12);
    matte.box(0x8a5a34, x + s * 1.3, LAWN_Y, z + 3.8, 0.12, 0.3, 2.7);
  }
  matte.box(0xe3cf9a, x, LAWN_Y, z + 3.8, 2.5, 0.14, 2.5);
  props.bench(x - 7.4, z + 5, Math.PI, LAWN_Y);
  props.bench(x + 7, z + 5, Math.PI, LAWN_Y);
  props.solids.push({ type: 'box', x: x - 3.4, z, w: 4.6, d: 1.8, h: 1.6 }, { type: 'box', x: x + 4, z, w: 3.6, d: 2, h: 2.6 });
}

function pond(props) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const [px, pz] = [POND.x + Math.cos(a) * (POND.a + 2.6), POND.z + Math.sin(a) * (POND.b + 2.6)];
    props.bench(px, pz, Math.atan2(POND.x - px, POND.z - pz), LAWN_Y);
  }
  const n = 14; // the water stops cars, too: a low invisible rim
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    props.solids.push({ type: 'pole', x: POND.x + Math.cos(a) * (POND.a - 1.6), z: POND.z + Math.sin(a) * (POND.b - 1.6), r: 2.2, h: 0.7 });
  }
}

export function water() {
  const g = new THREE.CircleGeometry(1, 48);
  g.rotateX(-Math.PI / 2);
  g.scale(POND.a + 0.1, 1, POND.b + 0.1);
  g.translate(POND.x, LAWN_Y + 0.012, POND.z);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1d3a3c, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.3 }));
  m.name = 'pond';
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  return m;
}

/** Traffic lights with working lamps, and the signs of the right of way. */
export class Signals {
  constructor(props, batches) {
    this.heads = []; // {node, leg}
    const spots = [];
    const { matte, metal } = batches;
    for (const n of NODES) {
      for (const leg of Object.keys(n.legs)) {
        if (!arrives(n, leg)) continue;
        const d = DIR[leg]; // from the junction to the arriving driver
        const r = [d[1], -d[0]]; // to the driver's right
        const at = (s, q) => [n.x + d[0] * s + r[0] * q, n.z + d[1] * s + r[1] * q];
        const face = Math.atan2(d[0], d[1]);
        const half = halfOf(n, leg);
        if (!n.lights) {
          if (n.count === 3) {
            const [x, z] = at(BOX + 1.2, half + 0.75);
            if (n.town === 4 && SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < 4)) continue; // no kerb to stand on there
            props.sign(n.minor === leg ? 'giveway' : 'mainroad', x, z, face);
          }
          continue;
        }
        const [px, pz] = at(BOX - 0.4, half + 0.8);
        metal.pole(0x4a5056, px, TOP, pz, 0.1, 5.7, 10, 0.075);
        matte.pole(0x33373b, px, TOP, pz, 0.17, 0.5, 10, 0.15);
        const [ax, az] = at(BOX - 0.4, half > HALF ? 3.4 : 2.1);
        metal.bar(0x4a5056, [px, 5.65, pz], [ax, 5.85, az], 0.055, 8);
        props.solids.push({ type: 'pole', x: px, z: pz, r: 0.13, h: 5.8 });
        for (const [x, y, z] of [[px, 2.75, pz], [ax, 5.05, az]]) {
          const cx = x + d[0] * 0.2;
          const cz = z + d[1] * 0.2;
          matte.box(0x1b1d1f, cx, y, cz, 0.36, 1.02, 0.22, face);
          matte.box(0x24272a, cx - d[0] * 0.08, y - 0.12, cz - d[1] * 0.08, 0.6, 1.26, 0.03, face); // backboard
          for (let i = 0; i < 3; i++) {
            const ly = y + 0.18 + i * 0.33;
            matte.box(0x101112, cx + d[0] * 0.19, ly + 0.13, cz + d[1] * 0.19, 0.3, 0.02, 0.2, face, 0.1);
            spots.push({ node: n, leg, lamp: i, x: cx + d[0] * 0.116, y: ly, z: cz + d[1] * 0.116, face });
          }
        }
        if (n.town >= 0) props.sign('crosswalk', ...at(STOP_LINE - 0.9, half + 0.75), face);
      }
    }
    const disc = new THREE.CircleGeometry(0.125, 16);
    this.mesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ toneMapped: false }), spots.length);
    this.mesh.name = 'signal-lamps';
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    spots.forEach((s, i) => this.mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.face), one)));
    // the same again, larger and soft: the glare at night
    const halo = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
    this.halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), halo, spots.length);
    this.halos.name = 'signal-glare';
    this.halos.visible = false;
    spots.forEach((s, i) => this.halos.setMatrixAt(i, m.compose(new THREE.Vector3(s.x + Math.sin(s.face) * 0.03, s.y, s.z + Math.cos(s.face) * 0.03), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.face), one)));
    this.spots = spots;
    this.shown = '';
    this.update(0);
  }

  /** @param time seconds of the city clock */
  update(time) {
    const states = this.spots.map((s, i) => (i % 3 ? '' : lightAt(s.node, s.leg, time)));
    const key = states.join();
    if (key === this.shown) return;
    this.shown = key;
    const c = new THREE.Color();
    this.spots.forEach((s, i) => {
      const state = states[i - (i % 3)];
      const on = [state === 'green', state === 'yellow' || state === 'ready', state === 'red' || state === 'ready'][s.lamp];
      this.mesh.setColorAt(i, c.set(on ? [0x2bff8a, 0xffc021, 0xff3322][s.lamp] : [0x0c2417, 0x2b2208, 0x2c0c0a][s.lamp]));
      this.halos.setColorAt(i, on ? c.multiplyScalar(0.6) : c.set(0));
    });
    this.mesh.instanceColor.needsUpdate = this.halos.instanceColor.needsUpdate = true;
  }
}
