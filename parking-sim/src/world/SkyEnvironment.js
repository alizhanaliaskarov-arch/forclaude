// Physical sky, sun direction, image-based lighting and distance fog.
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
float cloudAt(vec2 p) {
  return texture2D(clouds, p).r * 0.76 + (texture2D(clouds, p * 2.7 + 0.37).g - 0.5) * 0.3 + (texture2D(clouds, p * 9.0).g - 0.5) * 0.07 + 0.12;
}
void main() {`;

const GRADE = `
  // the physical model comes out greyish after tone mapping: a little more blue, a brighter horizon
  float luma = dot(retColor, vec3(0.3, 0.59, 0.11));
  vec3 seen = max(vec3(0.0), mix(vec3(luma), retColor, 1.42)) * vec3(0.93, 1.0, 1.1) * ${SKY_GAIN.toFixed(3)};
  if (direction.y > 0.01) {
    // the clouds lie on a flat layer; the offset keeps them from shrinking to nothing at the horizon
    vec2 at = direction.xz / (direction.y + 0.12) * 0.17 + 0.13;
    float here = cloudAt(at);
    float cover = smoothstep(0.545, 0.69, here);
    if (cover > 0.0) {
      vec2 sunward = normalize(vSunDirection.xz) * 0.014;
      float relief = (here - cloudAt(at + sunward)) * 5.5; // sides that face the sun are brighter
      float thick = smoothstep(0.58, 0.8, here);
      float light = clamp(0.74 + relief - thick * 0.38, 0.0, 1.0);
      float glow = pow(max(0.0, dot(direction, vSunDirection)), 10.0);
      vec3 lit = mix(vec3(0.60, 0.67, 0.78), vec3(1.72, 1.70, 1.66) + glow * 0.9, light);
      float far = smoothstep(0.01, 0.2, direction.y);
      seen = mix(seen, mix(seen * 1.15, lit, 0.35 + 0.65 * far), cover * 0.95 * smoothstep(0.01, 0.09, direction.y));
    }
  }
  gl_FragColor = vec4( seen, 1.0 );`;

function makeSky(clouds) {
  const sky = new Sky();
  sky.scale.setScalar(9000);
  const m = sky.material;
  m.uniforms.clouds = { value: clouds };
  m.fragmentShader = m.fragmentShader.replace('void main() {', CLOUDS).replace('gl_FragColor = vec4( retColor, 1.0 );', GRADE);
  return sky;
}

export class SkyEnvironment {
  constructor(renderer, scene, { elevation = 32, azimuth = 135 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.sunDirection = new THREE.Vector3();

    this.clouds = cloudNoise(512);
    this.sky = makeSky(this.clouds);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 2.2;
    u.rayleigh.value = 2.4;
    u.mieCoefficient.value = 0.003;
    u.mieDirectionalG.value = 0.82;
    scene.add(this.sky);

    // horizon haze matches the lower sky so the ground fades into it
    scene.fog = new THREE.Fog(0x9fb6cc, 220, 2200);

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
    this.setSun(elevation, azimuth);
  }

  /** elevation and azimuth in degrees */
  setSun(elevation, azimuth) {
    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    this.sunDirection.setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDirection);
    this.updateEnvironment();
  }

  /** Bakes the sky into a prefiltered environment map, used for reflections and ambient light. */
  updateEnvironment() {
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
      new THREE.MeshBasicMaterial({ color: 0x4a4c4f }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -5;
    envScene.add(ground);

    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(envScene, 0.02, 1, 20000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 1;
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
    const map = this.pmrem.fromCubemap(target.texture).texture;
    target.dispose();
    return { map, intensity: 1.25 * this.scene.environmentIntensity };
  }
}
