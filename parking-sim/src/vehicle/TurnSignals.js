// Turn signals and hazard lights of the player's car: the stalk behind the steering wheel, and the lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from '../world/ambience.js';

const PERIOD = 0.7; // seconds, 86 flashes a minute
const ON = 0.38;
const TURNED = 0.6; // radians: from here on it was a bend, and not only a change of lane

/** The stalk. It springs back by itself once the turn is driven and the wheel is straight again. */
export class TurnSignals {
  constructor() {
    this.off();
  }

  off() {
    this.side = 0; // 1 = left, -1 = right
    this.hazard = false;
    this.time = 0;
    this.turned = 0;
  }

  /** The same side a second time switches it off. */
  press(side) {
    this.side = this.side === side ? 0 : side;
    this.turned = 0;
    if (!this.hazard) this.time = 0;
  }

  toggleHazard() {
    this.hazard = !this.hazard;
    this.time = 0;
  }

  /** @param steer -1..1, + = left @param turn rad/s of the car, + = left */
  step(dt, steer, turn) {
    if (!this.side && !this.hazard) return;
    this.time = (this.time + dt) % PERIOD;
    if (!this.side) return;
    this.turned = Math.max(0, this.turned + turn * this.side * dt);
    if (this.turned > TURNED && steer * this.side < 0.06) {
      this.side = 0;
      this.turned = 0;
    }
  }

  /** Which lamps are lit this moment. */
  get left() {
    return (this.hazard || this.side > 0) && this.time < ON;
  }

  get right() {
    return (this.hazard || this.side < 0) && this.time < ON;
  }
}

/** The middle of the amber glass in the left corner of the car. */
function cornerAt(geometry, end, length) {
  const p = geometry.attributes.position;
  const sum = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < 0.4 || p.getZ(i) * end < length / 2 - 0.55) continue;
    sum.add(new THREE.Vector3().fromBufferAttribute(p, i));
    n++;
  }
  return n ? sum.divideScalar(n) : null;
}

export class TurnLamps {
  /** @param material of the amber glass, already coated @param geometry of the amber glass */
  constructor(root, material, geometry, length) {
    this.lit = { value: new THREE.Vector2() }; // left, right
    material.emissive.set(0xff7a00);
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (sh, renderer) => {
      before.call(material, sh, renderer);
      sh.uniforms.uTurn = this.lit;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uTurn;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 3.2 * (vBody.x > 0.0 ? uTurn.x : uTurn.y);');
    };
    material.customProgramCacheKey = () => `${key}-turn`;

    this.glow = new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0xff8a10).multiplyScalar(1.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.sides = [1, -1].map((side) => {
      const planes = [];
      for (const end of [1, -1]) {
        const at = cornerAt(geometry, end, length);
        if (!at) continue;
        // turned outwards, so that it is seen from the side, too
        planes.push(new THREE.PlaneGeometry(0.42, 0.42).rotateY((end > 0 ? 0 : Math.PI) + side * end * 0.5).translate(side * (at.x + 0.05), at.y, at.z + end * 0.1));
      }
      const m = new THREE.Mesh(mergeGeometries(planes), this.glow);
      m.visible = false;
      m.renderOrder = 4;
      root.add(m);
      return m;
    });
  }

  set(left, right) {
    this.lit.value.set(+left, +right);
    this.sides[0].visible = left;
    this.sides[1].visible = right;
  }

  dispose() {
    this.sides.forEach((m) => m.geometry.dispose());
    this.glow.dispose();
  }
}
