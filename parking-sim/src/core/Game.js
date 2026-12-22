// Owns the renderer, scene, physics, car, camera and the main loop.
import * as THREE from 'three';
import { pickQuality, AdaptiveResolution, isMobile } from './Quality.js';
import { SkyEnvironment } from '../world/SkyEnvironment.js';
import { Lighting } from '../world/Lighting.js';
import { World } from '../world/World.js';
import { ParkedCars, chooseParked } from '../world/ParkedCars.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { Vehicle } from '../vehicle/Vehicle.js';
import { CarModel } from '../vehicle/CarModel.js';
import { SEDAN } from '../vehicle/specs.js';
import { DriveInput } from '../controls/DriveInput.js';
import { CameraController } from '../controls/CameraController.js';
import { Hud } from '../ui/Hud.js';

// on the access road, facing the car park
const SPAWN = { x: 2.4, z: 62, yaw: Math.PI };
const PARKED_CARS = 'models/parked.glb';
const REFLECTION_POINT = { x: 0, y: 1.1, z: 8.5 }; // in the middle aisle

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = pickQuality();
    const actions = {
      camera: () => this.cameraController && this.hud.toast('Камера: ' + this.cameraController.next().label),
      reset: () => this.resetCar(true),
      respawn: () => this.resetCar(false),
      lever: () => {
        this.input.touch = true;
        this.input.lever = !this.input.lever;
      },
    };
    this.hud = new Hud(actions);
    this.input = new DriveInput(actions, isMobile);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality.antialias,
      powerPreference: 'high-performance',
    });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.7;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    // near 0.2 m / far 6 km keeps enough depth precision for paint just above the asphalt
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 6000);

    const anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    this.sky = new SkyEnvironment(r, this.scene, { elevation: 36, azimuth: 38 });
    this.lighting = new Lighting(this.scene, this.sky.sunDirection, this.quality);
    this.world = new World(this.scene, this.quality, anisotropy);
    this.lot = this.world.lot;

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

  /** Loads what comes over the network: the physics engine and the cars. */
  async load() {
    const loader = new GLTFLoader();
    const [rapier, model, others] = await Promise.all([
      import('@dimforge/rapier3d-compat').then(async (m) => {
        await m.default.init();
        return m.default;
      }),
      CarModel.load(loader, SEDAN.model, { paint: SEDAN.paint, detail: this.quality.name }),
      loader.loadAsync(PARKED_CARS),
    ]);
    this.parked = new ParkedCars(others.scene, chooseParked(this.lot.stalls, this.quality.parkedCars), { detail: this.quality.name });
    this.scene.add(this.parked.group);
    this.physics = new PhysicsWorld(rapier, [...this.world.solids, ...this.parked.solids]);
    // paint, glass and chrome mirror the real car park, not just the sky
    const reflections = this.sky.captureSurroundings(REFLECTION_POINT);
    this.parked.setReflections(reflections);
    model.setReflections(reflections);
    this.car = new Vehicle(this.physics, model, SEDAN, SPAWN);
    this.scene.add(model.root);
    this.cameraController = new CameraController(this.camera, this.canvas, this.car, isMobile ? 'high' : 'chase');
  }

  resetCar(inPlace) {
    if (!this.car) return;
    this.car.reset(inPlace);
    this.input.lever = false;
    this.cameraController.snap();
  }

  onResize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cameraController?.fitFov();
  }

  start() {
    this.running = true;
    this.clock.getDelta(); // loading time is not driving time
    this.renderer.setAnimationLoop(() => this.frame());
  }

  frame() {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 0.1);
    const { sim } = this.car;
    const alpha = this.physics.advance(
      dt,
      (h) => sim.step(h, this.input.read(h, sim.reverse)),
      () => sim.afterStep(),
    );
    this.car.sync(alpha);
    this.lighting.followShadow(this.car.position);
    this.cameraController.update(dt);
    this.parked.update(dt, this.camera.position);
    this.car.model.mirrors.update(this.renderer, this.scene, this.car);
    this.renderer.render(this.scene, this.camera);
    this.hud.update(dt, this.car, this.input.lever);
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
      colliders: this.physics.world.colliders.len(),
      speed: this.car.sim.speed,
      position: this.car.position.toArray(),
      stalls: this.lot.stalls.length,
      parkedCars: this.parked.cars.length,
    };
  }
}
