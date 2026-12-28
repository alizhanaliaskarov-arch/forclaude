// Rain on the ground: the asphalt turns dark and glossy, puddles stand in its hollows, drops draw rings,
// and the street is mirrored in it. The mirror image is a second, smaller picture of the scene, seen
// by a camera below the ground.
import * as THREE from 'three';
import { share, shared } from './ambience.js';
import { noiseTexture } from './textures.js';

const mirror = {
  uMirror: { value: null },
  uMirrorAt: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
  wetNoise: { value: null },
};

const PARS = `#include <common>
uniform float uWet, uRain, uTime, uMirrorOn;
uniform sampler2D uMirror, wetNoise;
uniform mat4 uMirrorAt;
float wetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// slope of the rings that drops draw, two layers of them
vec2 rings(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 4.3 : 6.1) + float(k) * 13.7, cell = floor(q);
    float h = wetHash(cell), age = fract(uTime * (0.9 + h * 0.5) + h * 7.0);
    vec2 c = vec2(wetHash(cell + 3.1), wetHash(cell + 7.7)) * 0.5 + 0.25;
    vec2 d = fract(q) - c;
    float r = length(d), w = (r - age * 0.27) * 34.0;
    sum += d / max(r, 0.02) * sin(clamp(w, -3.14, 3.14)) * (1.0 - age) * (1.0 - age) * step(0.35, h);
  }
  return sum;
}`;

/** @param puddles 0..1 @param darker how much of its colour is left when soaked */
export function wettable(material, { puddles = 0, darker = 0.6 } = {}) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh) => {
    before(sh);
    share(sh);
    Object.assign(sh.uniforms, mirror);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', PARS)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 wetAt = vec3(0.0);
        float pool = 0.0, film = 0.0;
        vec3 upSeen = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        if (uWet > 0.0) {
          wetAt = placeInWorld(vViewPosition);
          float flatness = smoothstep(0.6, 0.95, dot(normal, upSeen));
          float hollow = texture2D(wetNoise, wetAt.xz * 0.021).r * 0.62 + texture2D(wetNoise, wetAt.xz * 0.093 + 0.4).r * 0.38;
          film = uWet * flatness * smoothstep(0.7, 0.2, wetAt.y); // the mirror knows only the level ground
          pool = ${puddles.toFixed(2)} * smoothstep(0.56, 0.63, hollow) * film * step(0.9, uWet);
          diffuseColor.rgb *= mix(1.0, ${darker.toFixed(2)}, film) * (1.0 - 0.35 * pool);
          roughnessFactor = mix(roughnessFactor, mix(0.34, 0.03, pool), film * 0.9);
          normal = normalize(mix(normal, upSeen, max(film * 0.55, pool)));
          float close = uRain * film * smoothstep(26.0, 8.0, length(vViewPosition));
          if (close > 0.0) {
            vec2 r = rings(wetAt.xz) * close * mix(0.05, 0.16, pool);
            normal = normalize(normal + (viewMatrix * vec4(r.x, 0.0, r.y, 0.0)).xyz);
          }
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= 1.0 - 0.92 * film; // there is no sharp sun in the rain
        if (uMirrorOn > 0.0 && film > 0.0) {
          vec4 at = uMirrorAt * vec4(wetAt.x, 0.0, wetAt.z, 1.0);
          if (at.w > 0.0) {
            vec2 uv = at.xy / at.w;
            vec3 slope = (vec4(normal, 0.0) * viewMatrix).xyz;
            uv += slope.xz * vec2(0.09, 0.16);
            // a film of water on rough asphalt draws the picture out downwards, a puddle keeps it sharp
            float smear = mix(0.075, 0.004, pool);
            float jitter = wetHash(gl_FragCoord.xy) - 0.5;
            vec3 seen = vec3(0.0);
            for (int i = 0; i < 6; i++) {
              float k = (float(i) + 0.5 + jitter) / 6.0 - 0.5;
              seen += min(texture2D(uMirror, uv + vec2(k * smear * 0.16, k * smear * 2.0)).rgb, vec3(6.0));
            }
            seen /= 6.0;
            float inside = smoothstep(0.0, 0.03, uv.x) * smoothstep(1.0, 0.97, uv.x) * smoothstep(1.0, 0.97, uv.y) * step(0.0, uv.y);
            float away = 1.0 - saturate(dot(normal, geometryViewDir));
            float shine = (0.03 + 0.97 * pow(away, 4.0)) * mix(0.62, 1.0, pool) * film;
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen * shine, uMirrorOn * inside);
          }
        }`);
  };
  material.customProgramCacheKey = () => `wet-${puddles}-${darker}-${before === share ? 0 : 1}`;
}

export class Mirror {
  /** @param hidden objects that lie on the ground or must not be mirrored */
  constructor(quality, hidden) {
    this.scale = quality.mirror.scale;
    this.every = quality.mirror.every;
    this.hidden = hidden;
    this.target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
    this.camera = new THREE.PerspectiveCamera();
    this.camera.matrixAutoUpdate = true;
    this.frame = 0;
    this.enabled = true; // off when the device cannot keep up
    mirror.uMirror.value = this.target.texture;
    mirror.wetNoise.value ??= noiseTexture(256, 417);
    this.size = new THREE.Vector2();
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.look = new THREE.Vector3();
  }

  update(renderer, scene, camera) {
    const on = this.enabled && shared.uWet.value > 0.9;
    mirror.uMirrorOn.value = on ? 1 : 0;
    if (!on || (this.drawn && this.frame++ % this.every)) return;
    this.drawn = true;
    renderer.getDrawingBufferSize(this.size).multiplyScalar(this.scale).floor();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);

    // the camera, mirrored at the ground
    const m = this.camera;
    camera.updateMatrixWorld();
    m.position.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.look);
    m.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    m.up.y *= -1;
    this.look.add(m.position);
    this.look.y *= -1;
    m.position.y *= -1;
    m.lookAt(this.look);
    m.far = camera.far;
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    mirror.uMirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);

    // everything below the ground is cut off by the near plane (Lengyel's oblique view frustum)
    this.plane.setComponents(0, 1, 0, 0.0).applyMatrix4(m.matrixWorldInverse);
    const { x, y, z } = this.plane.normal;
    this.clip.set(x, y, z, this.plane.constant);
    const p = m.projectionMatrix;
    const e = p.elements;
    this.q.set((Math.sign(this.clip.x) + e[8]) / e[0], (Math.sign(this.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    e[2] = this.clip.x;
    e[6] = this.clip.y;
    e[10] = this.clip.z + 1;
    e[14] = this.clip.w;
    m.projectionMatrixInverse.copy(p).invert();

    const seen = this.hidden.map((o) => o.visible);
    this.hidden.forEach((o) => (o.visible = false));
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, m);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    this.hidden.forEach((o, i) => (o.visible = seen[i]));
  }
}
