// The sky for every hour and weather (sun, clouds, stars, moon), the light and the reflections that come
// from it, and the haze in the distance.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { fractalNoise } from './textures.js';

// The physical sky model is very bright; this gain gives a deep blue sky at the scene's exposure.
const SKY_GAIN = 0.36;

/** Two kinds of tileable noise: red has the big shapes of the clouds, green the ragged detail. */
function cloudNoise(size) {
  const shape = fractalNoise(size, 6, 205);
  const detail = fractalNoise(size, 6, 206);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < shape.length; i++) {
    data[i * 4] = 255 * shape[i];
    data[i * 4 + 1] = 255 * (1 - Math.abs(2 * detail[i] - 1)); // folded noise looks billowy
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const CLOUDS = `
uniform sampler2D clouds;
uniform float cover;
uniform float gloom;
uniform float night;
uniform float gain;
uniform float drift;
uniform vec3 dome;
uniform vec3 cloudLit;
uniform vec3 cloudShade;
uniform vec3 hazeLight;
uniform vec3 hazeSeen;
uniform float hazeTop;
uniform vec3 moonDir;
float starHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 nightSky(vec3 d) {
  vec3 c = mix(vec3(0.030, 0.040, 0.066), vec3(0.0075, 0.012, 0.028), smoothstep(0.0, 0.55, d.y));
  c += vec3(0.075, 0.045, 0.022) * exp(-max(d.y, 0.0) * 9.0); // the lights of the city against the haze
  vec3 q = d * 170.0, cell = floor(q);
  float h = starHash(cell);
  if (h > 0.9875) c += vec3(0.9, 0.95, 1.0) * smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * (0.12 + pow(fract(h * 977.0), 5.0) * 1.5) * smoothstep(0.03, 0.3, d.y);
  float m = dot(d, moonDir);
  vec3 side = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
  vec2 face = vec2(dot(d, side), dot(d, cross(side, moonDir))) / 0.0175;
  float seas = texture2D(clouds, face * 0.09 + 0.41).r;
  c += vec3(0.95, 0.96, 0.9) * (0.75 + 0.9 * (seas - 0.4)) * smoothstep(1.0, 0.92, length(face)) * step(0.0, m) * 1.5;
  return c + vec3(0.10, 0.12, 0.17) * (pow(max(m, 0.0), 900.0) * 0.8 + pow(max(m, 0.0), 40.0) * 0.16);
}
float cloudAt(vec2 p) {
  return texture2D(clouds, p).r * 0.76 + (texture2D(clouds, p * 2.7 + 0.37).g - 0.5) * 0.3 + (texture2D(clouds, p * 9.0).g - 0.5) * 0.07 + 0.12;
}
void main() {`;

const GRADE = `
  // the physical model comes out greyish after tone mapping: a little more blue, a brighter horizon
  float luma = dot(retColor, vec3(0.3, 0.59, 0.11));
  vec3 seen = max(vec3(0.0), mix(vec3(luma), retColor, 1.42)) * vec3(0.93, 1.0, 1.1) * gain;
  if (night > 0.0) seen = mix(seen, nightSky(direction), night);
  if (direction.y > 0.01) {
    // the clouds lie on a flat layer; the offset keeps them from shrinking to nothing at the horizon
    vec2 at = direction.xz / (direction.y + 0.12) * 0.17 + 0.13 + drift;
    float here = cloudAt(at);
    float cover = smoothstep(cover, cover + 0.145, here);
    if (cover > 0.0) {
      vec2 sunward = normalize(vSunDirection.xz) * 0.014;
      float relief = (here - cloudAt(at + sunward)) * 5.5; // sides that face the sun are brighter
      float thick = smoothstep(0.58, 0.8, here);
      float light = clamp(0.74 + relief - thick * 0.38, 0.0, 1.0);
      float glow = pow(max(0.0, dot(direction, vSunDirection)), 10.0);
      vec3 lit = mix(cloudShade, cloudLit * (1.0 + glow * 0.55), light);
      float far = smoothstep(0.01, 0.2, direction.y);
      seen = mix(seen, mix(seen * 1.15, lit, 0.35 + 0.65 * far), cover * 0.95 * smoothstep(0.01, 0.09, direction.y));
    }
  }
  if (gloom > 0.0) {
    // one sheet of cloud, a little lighter overhead, with soft lumps in it
    vec2 at = direction.xz / (max(direction.y, 0.0) + 0.3) * 0.11 + drift * 0.5;
    float lumps = cloudAt(at);
    seen = mix(seen, dome * (0.62 + 0.3 * smoothstep(0.0, 0.6, direction.y) + 0.55 * (lumps - 0.45)), gloom);
  }
  float haze = 1.0 - smoothstep(0.0, hazeTop, direction.y);
  #ifndef TONE_MAPPING
    seen = mix(seen, hazeLight, haze); // into a texture: plain light
  #endif
  gl_FragColor = vec4( seen, 1.0 );`;
const HAZE = `#include <colorspace_fragment>
  #ifdef TONE_MAPPING
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeSeen, haze); // on the screen: the very colour of the fog
  #endif`;

function makeSky(clouds) {
  const sky = new Sky();
  sky.scale.setScalar(9000);
  const m = sky.material;
  Object.assign(m.uniforms, {
    clouds: { value: clouds }, cover: { value: 0.545 }, gloom: { value: 0 }, night: { value: 0 }, gain: { value: SKY_GAIN }, drift: { value: 0 },
    dome: { value: new THREE.Vector3(1, 1, 1) }, cloudLit: { value: new THREE.Vector3(1.72, 1.7, 1.66) }, cloudShade: { value: new THREE.Vector3(0.6, 0.67, 0.78) },
    hazeLight: { value: new THREE.Vector3() }, hazeSeen: { value: new THREE.Vector3() }, hazeTop: { value: 0.001 }, moonDir: { value: new THREE.Vector3(0, 1, 0) },
  });
  m.fragmentShader = m.fragmentShader.replace('void main() {', CLOUDS).replace('gl_FragColor = vec4( retColor, 1.0 );', GRADE).replace('#include <colorspace_fragment>', HAZE);
  return sky;
}

const CLOUD_LIGHT = {
  day: [[1.72, 1.7, 1.66], [0.6, 0.67, 0.78]],
  sunset: [[1.5, 0.78, 0.46], [0.3, 0.25, 0.34]],
  night: [[0.075, 0.08, 0.1], [0.022, 0.024, 0.034]],
};

export class SkyEnvironment {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.sunDirection = new THREE.Vector3();

    this.clouds = cloudNoise(512);
    this.sky = makeSky(this.clouds);
    const u = this.sky.material.uniforms;
    u.mieDirectionalG.value = 0.82;
    scene.add(this.sky);
    scene.fog = new THREE.Fog(0x9fb6cc, 220, 2200);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
  }

  /** @param a from atmosphere() */
  set(a) {
    const u = this.sky.material.uniforms;
    const night = a.time === 'night';
    const from = (elevation) => this.sunDirection.clone().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(a.azimuth));
    this.sunDirection.copy(from(a.elevation)); // where the light comes from: the sun, or the moon
    u.moonDir.value.copy(this.sunDirection);
    u.sunPosition.value.copy(night ? from(-12) : from(a.elevation * (a.time === 'sunset' ? 0.55 : 1))); // a little lower: more colour
    const evening = a.time === 'sunset';
    u.turbidity.value = evening ? 3.4 : 2.2;
    u.rayleigh.value = evening ? 2.7 : 2.4;
    u.mieCoefficient.value = evening ? 0.0045 : 0.003;
    u.gain.value = SKY_GAIN * (evening ? 1.25 : 1);
    u.night.value = night ? 1 : 0;
    u.cover.value = a.cover;
    u.gloom.value = a.gloom;
    u.dome.value.fromArray(a.dome);
    const [lit, shade] = CLOUD_LIGHT[a.time];
    u.cloudLit.value.fromArray(lit).multiplyScalar(1 - 0.35 * a.gloom);
    u.cloudShade.value.fromArray(shade).multiplyScalar(1 - 0.2 * a.gloom);

    const { fog } = this.scene;
    fog.color.set(a.haze);
    fog.near = a.near;
    fog.far = a.far;
    const c = fog.color;
    const seen = { r: 0, g: 0, b: 0 };
    c.getRGB(seen, THREE.SRGBColorSpace);
    u.hazeSeen.value.set(seen.r, seen.g, seen.b);
    // the light that looks like that after tone mapping, roughly
    u.hazeLight.value.set(c.r, c.g, c.b).multiplyScalar(1 / a.exposure);
    // on a clear day the haze is a thin line on the horizon, in fog it is all there is
    u.hazeTop.value = a.weather === 'fog' ? 0.9 : a.weather === 'rain' ? 0.22 : a.weather === 'cloudy' ? 0.1 : evening || night ? 0.05 : 0.02;
    this.updateEnvironment(a.env, night ? 0x0d0e11 : evening ? 0x2b2725 : 0x4a4c4f);
  }

  /** Bakes the sky into a prefiltered environment map, used for reflections and ambient light. */
  updateEnvironment(intensity, groundColor) {
    const envScene = new THREE.Scene();
    const skyCopy = makeSky(this.clouds);
    for (const k of Object.keys(this.sky.material.uniforms)) {
      if (k === 'clouds') continue;
      const v = this.sky.material.uniforms[k].value;
      skyCopy.material.uniforms[k].value = v && v.clone ? v.clone() : v;
    }
    envScene.add(skyCopy);
    // a darker ground hemisphere, so reflections below the horizon are not sky-blue
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(8000, 32),
      new THREE.MeshBasicMaterial({ color: groundColor }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -5;
    envScene.add(ground);

    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(envScene, 0.02, 1, 20000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = intensity;
    skyCopy.material.dispose();
    skyCopy.geometry.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
  }

  /** Environment map of the finished scene as seen from one point; used for reflections on cars. */
  captureSurroundings({ x, y, z }, size = 256) {
    const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    const camera = new THREE.CubeCamera(0.3, 9500, target);
    camera.position.set(x, y, z);
    this.scene.add(camera);
    camera.update(this.renderer, this.scene);
    this.scene.remove(camera);
    this.surroundings?.dispose();
    this.surroundings = this.pmrem.fromCubemap(target.texture);
    const map = this.surroundings.texture;
    target.dispose();
    return { map, intensity: 1.25 * this.scene.environmentIntensity };
  }
}
