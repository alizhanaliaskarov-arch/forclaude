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

/**
 * Where the left lamp at one end of the car shines from: up to three spots on the amber glass itself, far from each
 * other. So the glow lies along a strip and never beside it. @returns [{ at, out }] out = where the glass looks
 */
function spotsOf(geometry, end, length) {
  const { position: p, normal: n } = geometry.attributes;
  const list = [];
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < 0.4 || p.getZ(i) * end < length / 2 - 0.62 || n.getZ(i) * end < 0.05) continue;
    list.push({ at: new THREE.Vector3().fromBufferAttribute(p, i), out: new THREE.Vector3().fromBufferAttribute(n, i) });
  }
  if (!list.length) return [];
  const middle = list.reduce((a, o) => a.add(o.at), new THREE.Vector3()).divideScalar(list.length);
  const far = (o, from) => Math.min(...from.map((f) => f.distanceTo(o.at)));
  const picked = [list.reduce((a, o) => (o.at.distanceTo(middle) < a.at.distanceTo(middle) ? o : a))];
  const reach = 0.65 * Math.max(...list.map((o) => o.at.distanceTo(middle)));
  const inner = [picked[0], ...list.filter((o) => o.at.distanceTo(middle) < reach)]; // its very tips would light the body
  while (picked.length < 3) {
    const next = inner.reduce((a, o) => (far(o, picked.map((q) => q.at)) > far(a, picked.map((q) => q.at)) ? o : a));
    if (far(next, picked.map((q) => q.at)) < 0.09) break;
    picked.push(next);
  }
  return picked;
}

export class TurnLamps {
  /** @param material of the amber glass, already coated @param geometry of the amber glass */
  constructor(root, material, geometry, length) {
    this.lit = { value: new THREE.Vector2() }; // left, right
    material.emissive.setRGB(2.1, 0.34, 0.0);
    Object.assign(material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (sh, renderer) => {
      before.call(material, sh, renderer);
      sh.uniforms.uTurn = this.lit;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uTurn;')
        // the lit glass covers the white strip or the red glass under it; dark, it is not there at all
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat turnLit = vBody.x > 0.0 ? uTurn.x : uTurn.y;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor = vec4(totalEmissiveRadiance * turnLit, turnLit);');
    };
    material.customProgramCacheKey = () => `${key}-turn`;

    this.glow = new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color().setRGB(1.1, 0.24, 0.0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.sides = [1, -1].map((side) => {
      const planes = [];
      for (const end of [1, -1]) {
        for (const { at, out } of spotsOf(geometry, end, length)) {
          // it looks where the glass looks, but never straight up or sideways
          const yaw = (end > 0 ? 0 : Math.PI) + side * end * Math.min(0.9, Math.atan2(Math.abs(out.x), Math.abs(out.z)));
          planes.push(new THREE.PlaneGeometry(0.2, 0.2).rotateY(yaw).translate(side * (at.x + out.x * 0.03), at.y, at.z + end * 0.035));
        }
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
