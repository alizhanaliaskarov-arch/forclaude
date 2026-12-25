// Windscreen wipers. The model has them lying at rest as part of its trim; here they are cut out, so
// that each can turn around the foot of its arm. The glass learns from `uniforms` what they have wiped.
import * as THREE from 'three';
import { shared } from '../world/ambience.js';
import { PANEL_PARS, PANEL_PLACE } from './coat.js';

const SWEEP = 1.36; // radians
const PERIOD = 1.45; // seconds there and back

export class Wipers {
  /** @param places from and to of each blade and arm, across the car @param trim mesh with the wipers in it @param glass mesh of all windows @param material for the blades */
  constructor(trim, glass, material, panels, places) {
    this.places = places;
    this.panels = panels; // uniforms: how far the doors are open
    this.phase = 0;
    this.blades = [];
    this.uniforms = {
      uWipePhase: { value: -1 }, // -1: switched off
      uWipeFoot: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // foot of each arm, reach
      uWipeRest: { value: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0)] }, // direction at rest
      uScreen: { value: new THREE.Vector3(0, 0.7, 0.7) }, // the way the windscreen looks
    };
    this.own = [];
    const screen = this.lookOfScreen(glass.geometry);
    this.uniforms.uScreen.value.copy(screen);
    const found = this.cutOut(trim.geometry);
    found.forEach(({ geometry, foot, tip }, i) => {
      const rest = tip.clone().sub(foot);
      rest.addScaledVector(screen, -rest.dot(screen));
      this.uniforms.uWipeFoot.value[i].set(foot.x, foot.y, foot.z, rest.length() + 0.03);
      this.uniforms.uWipeRest.value[i].copy(rest.normalize());
      geometry.translate(-foot.x, -foot.y, -foot.z);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(foot);
      trim.parent.add(mesh);
      this.own.push(geometry);
      // up the glass, whichever way that turns
      const up = new THREE.Vector3().crossVectors(screen, rest).y > 0 ? 1 : -1;
      this.blades.push({ mesh, up });
    });
    this.axis = screen;
    this.fromInside(glass);
  }

  /** The windows are drawn from outside only; the driver sees the drops on them, and nothing else of the glass. */
  fromInside(glass) {
    this.dropColor = { value: new THREE.Vector3(1, 1, 1) };
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: { ...this.uniforms, uRain: shared.uRain, uTime: shared.uTime, tone: this.dropColor, ...this.panels },
      vertexShader: `${PANEL_PARS}\nvarying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * ${PANEL_PLACE}; }`,
      fragmentShader: `
        varying vec3 vAt;
        uniform vec3 tone;
        float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        ${DROPS_PARS}
        void main() {
          vec3 face = normalize(cross(dFdx(vAt), dFdy(vAt)));
          bool front = abs(dot(face, uScreen)) > 0.8 && vAt.z > uWipeFoot[0].z - 1.1;
          vec2 on = front ? vec2(vAt.x, vAt.z * 1.25) : abs(face.x) > 0.5 ? vAt.zy : vAt.xy;
          float dense = 0.75 * smoothstep(0.0, 0.7, front ? wUnwiped(vAt) : 1.0);
          float drop = wDrops(on * 1.7, dense);
          // a drop turns the world upside down: light below, dark on top
          float low = wDrops(on * 1.7 + vec2(0.0, 0.12), dense);
          if (drop < 0.02) discard;
          gl_FragColor = vec4(tone * mix(0.45, 1.25, clamp(low - drop + 0.5, 0.0, 1.0)), drop * 0.5);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.drops = new THREE.Mesh(glass.geometry, material);
    this.drops.visible = false;
    this.drops.renderOrder = 6;
    glass.add(this.drops);
  }

  lookOfScreen({ attributes: { position: p, normal: n } }) {
    const sum = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) if (n.getZ(i) > 0.35 && n.getY(i) > 0.2 && Math.abs(p.getX(i)) < 0.45) sum.add(new THREE.Vector3(0, n.getY(i), n.getZ(i)));
    return sum.lengthSq() ? sum.normalize() : new THREE.Vector3(0, 0.8, 0.6);
  }

  /** Separate pieces of the trim that lie where the wipers are: a blade and an arm on each side. */
  cutOut(geometry) {
    const p = geometry.attributes.position;
    const index = geometry.index.array;
    const parent = [];
    const names = new Map();
    const id = Array.from({ length: p.count }, (_, i) => {
      const key = `${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`;
      if (!names.has(key)) {
        names.set(key, parent.length);
        parent.push(parent.length);
      }
      return names.get(key);
    });
    const root = (a) => {
      while (parent[a] !== a) a = parent[a] = parent[parent[a]];
      return a;
    };
    for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) parent[root(id[index[i + k]])] = root(id[index[i]]);
    const boxes = new Map();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const r = root(id[i]);
      if (!boxes.has(r)) boxes.set(r, { box: new THREE.Box3(), r });
      boxes.get(r).box.expandByPoint(v.fromBufferAttribute(p, i));
    }
    const near = (a, b, d = 0.006) => Math.abs(a - b) < d;
    const pick = (x0, x1) => [...boxes.values()].find(({ box: b }) => b.min.y > 0.7 && b.max.y - b.min.y < 0.2 && near(b.min.x, x0) && near(b.max.x, x1));
    const sides = [0, 4].map((k) => [pick(...this.places.slice(k, k + 2)), pick(...this.places.slice(k + 2, k + 4))]);
    const out = [];
    const taken = new Set();
    for (const [blade, arm] of sides) {
      if (!blade || !arm) continue;
      const mine = [];
      for (let i = 0; i < index.length; i += 3) {
        const r = root(id[index[i]]);
        if (r === blade.r || r === arm.r) mine.push(index[i], index[i + 1], index[i + 2]);
      }
      taken.add(blade.r).add(arm.r);
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        const a = geometry.attributes[name];
        if (!a) continue;
        const arr = new Float32Array(mine.length * a.itemSize);
        mine.forEach((k, j) => {
          for (let c = 0; c < a.itemSize; c++) arr[j * a.itemSize + c] = a.getComponent(k, c);
        });
        g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
      }
      // the foot is the end of the arm on the bonnet side; the far end of the blade is the tip
      out.push({
        geometry: g,
        foot: new THREE.Vector3(arm.box.max.x, arm.box.min.y + 0.01, arm.box.max.z),
        tip: new THREE.Vector3(blade.box.min.x, blade.box.max.y, blade.box.min.z),
      });
    }
    if (taken.size) geometry.setIndex(Array.from(index).filter((_, i, all) => !taken.has(root(id[all[i - (i % 3)]]))));
    return out;
  }

  /** @param on while it rains; they finish their stroke before they stop */
  update(dt, on) {
    if (!on && this.phase === 0) return;
    this.phase += dt / PERIOD;
    if (this.phase >= 1) this.phase = on ? this.phase % 1 : 0;
    this.uniforms.uWipePhase.value = on ? this.phase : -1;
    const a = SWEEP * (0.5 - 0.5 * Math.cos(this.phase * 2 * Math.PI));
    for (const { mesh, up } of this.blades) mesh.quaternion.setFromAxisAngle(this.axis, up * a);
  }

  dispose() {
    this.drops.material.dispose();
    this.own.forEach((g) => g.dispose());
  }
}

/** Drops on the windows, and the clear fans that the blades leave behind. For the glass of the car. */
export const DROPS_PARS = `
uniform float uRain, uTime, uWipePhase;
uniform vec4 uWipeFoot[2];
uniform vec3 uWipeRest[2];
uniform vec3 uScreen;
// share of a stroke since a blade was here; 1 where none ever comes
float wUnwiped(vec3 p) {
  float t = 1.0;
  if (uWipePhase < 0.0) return t;
  for (int i = 0; i < 2; i++) {
    vec3 d = p - uWipeFoot[i].xyz;
    vec3 up = cross(uScreen, uWipeRest[i]);
    if (up.y < 0.0) up = -up;
    vec2 q = vec2(dot(d, uWipeRest[i]), dot(d, up));
    float r = length(q), a = atan(q.y, q.x) / ${SWEEP.toFixed(2)};
    if (r > uWipeFoot[i].w || r < 0.12 || a < 0.0 || a > 1.0) continue;
    float passed = acos(1.0 - 2.0 * a) / 6.28318;
    t = min(t, min(fract(uWipePhase - passed), fract(uWipePhase + passed)));
  }
  return t;
}
float wDrops(vec2 p, float dense) {
  float sum = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 34.0 : 61.0) + float(k) * 7.3, i = floor(q);
    float h = wHash(i), born = fract(uTime * 0.13 + h * 5.0);
    vec2 c = vec2(wHash(i + 5.2), wHash(i + 9.4)) * 0.44 + 0.28;
    float r = 0.12 + 0.2 * wHash(i + 2.6);
    if (h < dense) sum = max(sum, smoothstep(r, r * 0.55, length(fract(q) - c)) * smoothstep(0.0, 0.05, born));
  }
  return sum;
}`;
export const DROPS = `
      if (uRain > 0.0) {
        vec3 wFace = normalize(cross(dFdx(vWear.xyz), dFdy(vWear.xyz)));
        bool wFront = abs(dot(wFace, uScreen)) > 0.8 && vWear.z > uWipeFoot[0].z - 1.1;
        vec2 wOn = wFront ? vec2(vWear.x, vWear.z * 1.25) : abs(wFace.x) > 0.5 ? vWear.zy : vWear.xy;
        float wAge = wFront ? wUnwiped(vWear.xyz) : 1.0;
        float wDrop = wDrops(wOn, 0.75 * smoothstep(0.0, 0.7, wAge)) * smoothstep(15.0, 4.0, length(vViewPosition)); // from afar it would only flicker
        diffuseColor = mix(diffuseColor, vec4(0.32, 0.35, 0.39, 0.5), wDrop * 0.42);
      }`;
