// The headlights of the player's car: one light source with the pattern of a dipped beam (wide, flat,
// dark above the cut-off), and the glare of all four lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from '../world/ambience.js';

function beamTexture() {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const [u, v] = [(x / (N - 1)) * 2 - 1, (y / (N - 1)) * 2 - 1]; // v grows upwards
      // two hot spots straight ahead, a wide carpet in front of them, little above the horizon
      const spot = (c) => Math.exp(-(((u - c) / 0.2) ** 2) - ((v + 0.05) / 0.1) ** 2);
      const carpet = Math.exp(-((u / 0.62) ** 2) - (Math.max(0, -v - 0.08) / 0.42) ** 2);
      const cut = 1 / (1 + Math.exp((v - 0.045 + 0.05 * Math.max(0, -u)) * 46));
      const edge = Math.max(0, 1 - Math.hypot(u, v) ** 3);
      const near = Math.max(0, 1 + Math.min(0, v)) ** 2; // the road right at the bumper is so close that little light is plenty
      const l = Math.min(1, ((spot(-0.13) + spot(0.13)) * 0.62 + carpet * 0.4) * cut + 0.035) * edge * near;
      const i = (y * N + x) * 4;
      data[i] = 255 * l;
      data[i + 1] = 253 * l;
      data[i + 2] = 246 * l;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The middle of the lamp on the left side of the car. */
function lampAt(geometry, end) {
  const p = geometry.attributes.position;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0.3) box.expandByPoint(v.fromBufferAttribute(p, i));
  const c = box.getCenter(new THREE.Vector3());
  c.z = end > 0 ? box.max.z : box.min.z;
  return c;
}

/** How far the nose reaches in the middle of the car: on some cars it is well ahead of the lamps. */
function noseOf(geometry) {
  const p = geometry.attributes.position;
  let z = -Infinity;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.45) z = Math.max(z, p.getZ(i));
  return z;
}

let beam = null;

export class Headlights {
  /** @param front, rear geometry of the lamps @param body the paint @param shadow size of the shadow map, 0 = none */
  constructor(root, front, rear, body, shadow) {
    const [f, r] = [lampAt(front, 1), lampAt(rear, -1)];
    const light = new THREE.SpotLight(0xffffff, 0, 85, 0.62, 0.3, 1.35);
    light.map = beam ??= beamTexture();
    const z = Math.max(f.z, noseOf(body)) + 0.06; // or the beam lights the car's own bonnet
    light.position.set(0, f.y + 0.06, z);
    light.target.position.set(0, f.y - 1.0, z + 19.94);
    light.visible = false;
    if (shadow) {
      light.castShadow = true;
      light.shadow.mapSize.set(shadow, shadow);
      light.shadow.camera.near = 0.4;
      light.shadow.bias = -0.002;
      light.shadow.normalBias = 0.02;
    }
    this.light = light;
    const plane = (at, turn, size) => {
      const pair = [1, -1].map((s) => {
        const g = new THREE.PlaneGeometry(size, size);
        g.rotateY(turn + s * (turn ? -0.25 : 0.25));
        return g.translate(s * at.x, at.y, at.z + (turn ? -0.09 : 0.09));
      });
      return mergeGeometries(pair);
    };
    const glow = (g, color) => {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      m.visible = false;
      m.renderOrder = 4;
      root.add(m);
      return m;
    };
    this.white = glow(plane(f, 0, 0.95), 0xdfeaff);
    this.red = glow(plane(r, Math.PI, 0.6), 0xff2414);
    root.add(light, light.target);
  }

  /** @param ready it is dark enough for the beam to be seen @param on @param strength of the glare, 0..1 */
  set(ready, on, strength) {
    this.light.visible = ready; // the number of lights is compiled into every material: change it rarely
    this.light.intensity = on ? 470 : 0;
    this.white.visible = this.red.visible = on && strength > 0;
    this.white.material.color.set(0xdfeaff).multiplyScalar(1.6 * strength);
    this.strength = strength;
  }

  brake(on) {
    this.red.material.color.set(0xff2414).multiplyScalar((on ? 1.7 : 0.6) * this.strength);
  }

  dispose() {
    this.light.shadow.map?.dispose();
    this.light.dispose();
    for (const m of [this.white, this.red]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
