// What a task puts on the site besides parked cars: cones that fall over, and plastic barriers.
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { CONE } from '../physics/PhysicsWorld.js';
import { BARRIER } from './levels.js';

const MAX = 200; // of each kind

function coneGeometry() {
  const b = new Batch();
  const { height: H, radius: R } = CONE;
  b.box(0x26282b, 0, 0, 0, 0.36, 0.035, 0.36);
  const at = (y) => R * 0.86 * (1 - y / H) + 0.018;
  // orange with two white bands
  for (const [y0, y1, color] of [[0.03, 0.26, 0xe8480c], [0.26, 0.38, 0xf3f1ea], [0.38, 0.48, 0xe8480c], [0.48, 0.57, 0xf3f1ea], [0.57, H, 0xe8480c]]) {
    b.pole(color, 0, y0, 0, at(y0), y1 - y0, 20, at(y1));
  }
  const g = b.geometry();
  g.translate(0, -H / 2, 0); // the body's origin is in the middle
  return g;
}

function barrierGeometry(color) {
  const { length: L, width: W, height: H } = BARRIER;
  const profile = [[-W / 2, 0], [-W / 2, 0.14], [-0.12, 0.34], [-0.075, H], [0.075, H], [0.12, 0.34], [W / 2, 0.14], [W / 2, 0]];
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: L - 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -(L - 0.05) / 2);
  g.rotateY(Math.PI / 2);
  const b = new Batch().add(g, color);
  for (const x of [-0.42, 0.42]) b.box(0x1b1d20, x, 0.05, 0, 0.2, 0.07, W + 0.05);
  b.box(0xf6f4ee, 0, 0.5, 0, 0.9, 0.09, 0.235);
  return b.geometry();
}

export class Obstacles {
  constructor(physics) {
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'obstacles';
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const make = (geo) => {
      const m = new THREE.InstancedMesh(geo, material, MAX);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.visible = false;
      this.group.add(m);
      return m;
    };
    this.cones = make(coneGeometry());
    this.barriers = [make(barrierGeometry(0xd6331f)), make(barrierGeometry(0xece9e1))];
    this.bodies = [];
    this._m = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._one = new THREE.Vector3(1, 1, 1);
  }

  /** @param cones [[x, z]] @param barriers [[x, z, rot]], red and white in turns */
  set(cones, barriers) {
    this.physics.removeBodies(this.bodies);
    this.bodies = cones.map(([x, z]) => this.physics.addCone(x, z));
    this.barriers.forEach((mesh, k) => {
      const list = barriers.filter((_, i) => i % 2 === k);
      list.forEach(([x, z, rot], i) => mesh.setMatrixAt(i, this._m.makeRotationY(rot).setPosition(x, 0, z)));
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    });
    this.cones.count = cones.length;
    this.cones.visible = cones.length > 0;
    this.update();
  }

  update() {
    if (!this.bodies.length) return;
    this.bodies.forEach((b, i) => {
      this._m.compose(this._p.copy(b.translation()), this._q.copy(b.rotation()), this._one);
      this.cones.setMatrixAt(i, this._m);
    });
    this.cones.instanceMatrix.needsUpdate = true;
  }
}
