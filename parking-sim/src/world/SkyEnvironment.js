// Physical sky, sun direction, image-based lighting and distance fog.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

// The physical sky model is very bright; this gain gives a deep blue sky at the scene's exposure.
const SKY_GAIN = 0.36;

function makeSky() {
  const sky = new Sky();
  sky.scale.setScalar(9000);
  sky.material.fragmentShader = sky.material.fragmentShader.replace(
    'gl_FragColor = vec4( retColor, 1.0 );',
    `gl_FragColor = vec4( retColor * ${SKY_GAIN.toFixed(3)}, 1.0 );`,
  );
  return sky;
}

export class SkyEnvironment {
  constructor(renderer, scene, { elevation = 32, azimuth = 135 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.sunDirection = new THREE.Vector3();

    this.sky = makeSky();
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
    const skyCopy = makeSky();
    for (const k of Object.keys(this.sky.material.uniforms)) {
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
    this.scene.environmentIntensity = 1.6;
    skyCopy.material.dispose();
    skyCopy.geometry.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
  }
}
