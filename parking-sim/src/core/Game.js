// Owns the renderer, scene, camera and the main loop. Later stages (car, physics, levels) plug in here.
import * as THREE from 'three';
import { pickQuality, AdaptiveResolution } from './Quality.js';
import { SkyEnvironment } from '../world/SkyEnvironment.js';
import { Lighting } from '../world/Lighting.js';
import { ParkingLot } from '../world/ParkingLot.js';
import { Surroundings } from '../world/Surroundings.js';
import { CameraController } from '../controls/CameraController.js';
import { Hud } from '../ui/Hud.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = pickQuality();
    this.hud = new Hud({ onReset: () => this.cameraController.reset() });

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality.antialias,
      powerPreference: 'high-performance',
    });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.62;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    // near 0.2 m / far 6 km keeps enough depth precision for paint just above the asphalt
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 6000);

    const anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    this.sky = new SkyEnvironment(r, this.scene, { elevation: 34, azimuth: 140 });
    this.lighting = new Lighting(this.scene, this.sky.sunDirection, this.quality);
    this.lot = new ParkingLot(this.scene, this.quality, anisotropy);
    this.surroundings = new Surroundings(this.scene, this.lot, this.quality, anisotropy);
    this.cameraController = new CameraController(this.camera, canvas);

    this.adaptive = new AdaptiveResolution(r, this.quality.maxPixelRatio);
    this.clock = new THREE.Clock();
    this.running = false;

    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', this.onResize);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // right button pans
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.running = false;
      this.hud.fatal('Устройству не хватило памяти для 3D-графики. Перезагрузите страницу (можно добавить ?q=low к адресу).');
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.clock.getDelta(); // no big time jump after the tab returns
    });
    this.onResize();
  }

  onResize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // a portrait phone needs a wider vertical view to show the lot
    this.camera.fov = w / h < 0.8 ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }

  start() {
    this.running = true;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  frame() {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.cameraController.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.hud.update(dt);
    this.adaptive.update(dt);
    if (!this.firstFrame) {
      this.firstFrame = true;
      this.hud.ready();
    }
  }

  /** Small snapshot for automated checks and debugging in the console. */
  stats() {
    const i = this.renderer.info;
    return {
      quality: this.quality.name,
      pixelRatio: this.renderer.getPixelRatio(),
      drawCalls: i.render.calls,
      triangles: i.render.triangles,
      geometries: i.memory.geometries,
      textures: i.memory.textures,
      stalls: this.lot.stalls.length,
    };
  }
}
