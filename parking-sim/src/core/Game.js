// Owns the renderer, scene, physics, car, camera and the main loop.
import * as THREE from 'three';
import { pickQuality, AdaptiveResolution, isMobile } from './Quality.js';
import { SkyEnvironment } from '../world/SkyEnvironment.js';
import { Lighting } from '../world/Lighting.js';
import { World } from '../world/World.js';
import { ParkedCars } from '../world/ParkedCars.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PhysicsWorld, STEP } from '../physics/PhysicsWorld.js';
import { Vehicle } from '../vehicle/Vehicle.js';
import { CarModel } from '../vehicle/CarModel.js';
import { carById, lookOf, modelOf } from '../vehicle/specs.js';
import { DriveInput } from '../controls/DriveInput.js';
import { CameraController, VIEWS } from '../controls/CameraController.js';
import { Sensors, RANGE } from '../vehicle/Sensors.js';
import { LEVELS, START, randomLevel, sceneryOf, targetOf } from '../game/levels.js';
import { Session } from '../game/Session.js';
import { Progress } from '../game/Progress.js';
import { Marker } from '../game/Marker.js';
import { Obstacles } from '../game/Obstacles.js';
import { Sound } from '../audio/Sound.js';
import { Hud } from '../ui/Hud.js';
import { Menu } from '../ui/Menu.js';

const FREE = { number: 0, start: START, cars: [], clear: [] }; // the site without a task
const PARKED_CARS = 'models/parked.glb';
const REFLECTION_POINT = { x: 0, y: 1.1, z: 8.5 }; // in the middle aisle
const LOBBY = { x: 6, z: 29.5, yaw: 2.3 }; // where the car stands while the start screen is open
const GARAGE = { ...LOBBY, yaw: 2.9, distance: 6.4, pitch: 0.2, around: true };
const WRECKED = { throttle: 0, brake: 0.7, steer: 0, handbrake: true, autoReverse: false };
const PARKED = { throttle: 0, brake: 0, steer: 0, handbrake: true, autoReverse: false };
const CRASH_PAUSE = 0.9; // seconds between the bang and the message

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = pickQuality();
    this.progress = new Progress(LEVELS.length);
    this.sound = new Sound(this.progress.settings.sound);
    this.mode = 'menu'; // 'menu', 'task' or 'free'
    this.paused = true;
    const driving = (fn) => () => !this.paused && fn();
    const actions = {
      camera: driving(() => this.nextCamera()),
      reset: driving(() => (this.mode === 'task' ? this.restart() : this.resetCar(true))),
      respawn: driving(() => this.mode === 'free' && this.resetCar(false)),
      restart: driving(() => this.restart()),
      pause: () => this.togglePause(),
      lever: driving(() => {
        this.input.touch = true;
        this.input.lever = !this.input.lever;
      }),
    };
    this.hud = new Hud(actions);
    this.input = new DriveInput(actions, isMobile);
    this.menu = new Menu(this.progress, {
      any: () => this.sound.unlock(),
      home: () => this.goHome(),
      levels: () => this.goLevels(),
      level: (n) => this.withCar(() => this.startLevel(LEVELS[n - 1])),
      random: () => this.withCar(() => this.startLevel(randomLevel(1 + Math.floor(Math.random() * 1e6)))),
      free: () => this.withCar(() => this.startFree()),
      garage: () => this.goGarage(),
      car: (id) => this.viewCar(id),
      paint: (v) => this.dress('paint', v),
      rim: (v) => this.dress('rim', v),
      rimColor: (v) => this.dress('rimColor', v),
      spin: (dx, dy) => this.cameraController.spin(dx, dy),
      go: () => this.go(),
      restart: () => this.restart(),
      resume: () => this.togglePause(),
      toggle: (key) => this.toggle(key),
    });
    window.addEventListener('keydown', (e) => this.menuKey(e));
    document.body.classList.toggle('show-fps', this.progress.settings.fps);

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
    this._focus = new THREE.Vector3();
    this._look = new THREE.Vector3();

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
      else if (this.mode !== 'menu' && !this.menu.open) this.togglePause();
      this.sound.setHidden(document.hidden);
    });
    this.onResize();
  }

  /** Loads what comes over the network: the physics engine and the cars. */
  async load() {
    const loader = (this.loader = new GLTFLoader());
    const spec = carById(this.progress.car);
    const [rapier, model, others] = await Promise.all([
      import('@dimforge/rapier3d-compat').then(async (m) => {
        await m.default.init();
        return m.default;
      }),
      CarModel.load(loader, modelOf(spec), lookOf(this.progress.looks[spec.id]), this.quality.name),
      loader.loadAsync(PARKED_CARS),
    ]);
    this.physics = new PhysicsWorld(rapier, this.world.solids);
    this.parked = new ParkedCars(others.scene, this.quality.parkedCars, { detail: this.quality.name });
    this.obstacles = new Obstacles(this.physics);
    this.marker = new Marker();
    this.scene.add(this.parked.group, this.obstacles.group);
    this.setScenery(FREE);
    this.parked.sort(new THREE.Vector3(REFLECTION_POINT.x, REFLECTION_POINT.y, REFLECTION_POINT.z));
    // paint, glass and chrome mirror the real car park, not just the sky
    const reflections = (this.reflections = this.sky.captureSurroundings(REFLECTION_POINT));
    this.parked.setReflections(reflections);
    model.setReflections(reflections);
    this.car = new Vehicle(this.physics, model, spec, START);
    this.marker.setCar(spec);
    this.scene.add(model.root, this.marker.group);
    this.sensors = new Sensors(this.car);
    this.cameraController = new CameraController(this.camera, this.canvas, this.car, isMobile ? 'high' : 'chase');
    this.goHome();
  }

  // ---------------------------------------------------------------- what is going on

  /** Puts the cars, cones and barriers of a task on the site and takes away the previous ones. */
  setScenery(level) {
    const scene = sceneryOf(level, this.quality.parkedCars);
    this.physics.remove(this.placed || []);
    this.placed = [...this.parked.setCars(scene.cars), ...scene.solids].map((s) => this.physics.add(s));
    this.obstacles.set(scene.cones, scene.barriers);
  }

  place(start) {
    this.car.sim.spawn = start;
    this.input.releaseAll();
    this.input.throttle = this.input.brake = 0;
    this.resetCar(false);
    this.settle();
    this.cameraController.snap();
  }

  settle() {
    // let the springs take the weight before anybody looks
    for (let i = 0; i < 90; i++) this.physics.advance(STEP, (h) => this.car.sim.step(h, PARKED), () => this.car.sim.afterStep());
    this.car.sync(1);
  }

  goHome() {
    this.leave();
    this.setScenery(FREE);
    this.place(LOBBY);
    this.menu.home();
    this.showLobby();
    this.showCar(this.progress.car); // after a look at a closed one
  }

  // ---------------------------------------------------------------- the garage

  goGarage() {
    if (this.mode !== 'menu') this.goHome();
    this.menu.garage(this.progress.car);
    this.cameraController.showcase(GARAGE);
  }

  /** Puts a car on show; an open one is also the car to drive from now on. */
  viewCar(id) {
    if (this.progress.has(carById(id))) this.progress.choose(id);
    this.menu.garage(id);
    return this.showCar(id);
  }

  dress(key, value) {
    const { car, looks } = this.progress;
    this.progress.dress(car, key, value);
    if (this.car.spec.id === car) this.applyLook(this.car.model, looks[car]);
    this.menu.garage(car);
  }

  applyLook(model, names) {
    const look = lookOf(names);
    model.setPaint(look.paint);
    model.setRims(look.rim, look.rimColor);
  }

  /** Swaps the car on the site for another one. Resolves to false when it could not be loaded. */
  showCar(id) {
    this.wanted = id;
    this.swapping ??= this.swap().finally(() => (this.swapping = null));
    return this.swapping;
  }

  async swap() {
    while (this.wanted !== this.car.spec.id) {
      const spec = carById(this.wanted);
      const slow = setTimeout(() => this.menu.notice('Загружаем машину…'), 250);
      let model;
      try {
        model = await CarModel.load(this.loader, modelOf(spec), lookOf(this.progress.looks[spec.id]), this.quality.name);
      } catch (err) {
        console.warn(err);
        this.wanted = this.car.spec.id;
        if (this.progress.has(this.car.spec)) this.progress.choose(this.car.spec.id);
        if (this.menu.open === 'garage') this.menu.garage(this.car.spec.id);
        clearTimeout(slow);
        this.menu.notice('Машина не загрузилась. Проверьте интернет и попробуйте ещё раз.');
        return false;
      }
      clearTimeout(slow);
      this.menu.notice('');
      if (this.wanted === spec.id) this.install(spec, model);
      else model.dispose(); // somebody has already picked another one
    }
    return true;
  }

  install(spec, model) {
    const old = this.car;
    model.setReflections(this.reflections);
    this.applyLook(model, this.progress.looks[spec.id]); // it may have changed while loading
    old.dispose();
    this.car = new Vehicle(this.physics, model, spec, old.sim.spawn);
    this.scene.add(model.root);
    this.sensors = new Sensors(this.car);
    this.marker.setCar(spec);
    this.cameraController.setCar(this.car);
    this.settle();
    this.cameraController.snap();
  }

  /** Starts something that is driven with the chosen car, once it stands there. */
  async withCar(start) {
    const { car } = this.progress;
    if (this.car.spec.id !== car || this.swapping) {
      if (this.starting) return;
      this.starting = true;
      const ok = await this.showCar(car);
      this.starting = false;
      if (!ok) return;
    }
    start();
  }

  // ---------------------------------------------------------------- driving

  goLevels() {
    if (this.mode !== 'menu') this.goHome();
    this.menu.levels();
  }

  showLobby() {
    this.cameraController.showcase({ ...LOBBY, yaw: 1.55, distance: 8.6, pitch: 0.17 });
  }

  leave() {
    this.unlockView();
    this.mode = 'menu';
    this.paused = true;
    this.session = this.level = null;
    this.marker.hide();
    this.hud.setMode(null);
    document.body.classList.remove('driving');
  }

  startFree() {
    this.leave();
    this.mode = 'free';
    this.setScenery(FREE);
    this.place(START);
    this.hud.setMode(null);
    this.go();
  }

  startLevel(level) {
    this.leave();
    this.mode = 'task';
    this.level = level;
    this.prepare();
    const t = this.session.next;
    this.cameraController.showcase({ x: t.x, z: t.z, yaw: this.session.target.yaw + Math.PI + 0.5, distance: 12, pitch: 0.62 });
    this.menu.intro(level);
  }

  /** The task from its beginning: everything back in place, the clock at zero. */
  prepare() {
    const { level } = this;
    this.setScenery(level);
    this.place(level.start);
    const target = targetOf(level);
    this.session = new Session(level, target, this.car.spec);
    this.marker.setPlace(target, level.mode === 'tail');
    this.hud.setMode(level);
    this.crashTimer = 0;
  }

  /** From a menu into the driver's seat. */
  go() {
    this.menu.hide();
    if (this.level?.view && this.cameraController.view.id !== this.level.view) {
      this.ownView = this.cameraController.view.id;
      this.cameraController.view = VIEWS.find((v) => v.id === this.level.view);
    }
    this.cameraController.showcase(null);
    this.paused = false;
    document.body.classList.add('driving');
    if (this.mode === 'free' || !this.taught) this.hud.controlsHint(this.level);
    this.taught = true;
  }

  /** After a task that is driven from the cabin only, the player's own camera comes back. */
  unlockView() {
    if (this.ownView) this.cameraController.view = VIEWS.find((v) => v.id === this.ownView);
    this.ownView = null;
  }

  restart() {
    if (this.mode !== 'task') return;
    this.prepare();
    this.go();
  }

  togglePause() {
    if (this.mode === 'menu' || this.menu.open === 'intro' || this.menu.open === 'result' || this.menu.open === 'crash') return;
    if (this.menu.open) {
      this.menu.hide();
      this.paused = false;
    } else if (this.session?.state !== 'crash') {
      this.paused = true;
      this.input.releaseAll();
      this.menu.pause(this.level);
    }
  }

  menuKey(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      if (this.menu.open === 'plan') this.menu.home();
      else if (this.menu.open === 'garage') this.goHome();
      else if (['intro', 'result', 'crash'].includes(this.menu.open)) this.level.number ? this.goLevels() : this.goHome();
      else this.togglePause();
    } else if (e.code === 'KeyR' && ['crash', 'result', 'pause'].includes(this.menu.open)) {
      this.sound.unlock();
      this.restart();
    }
  }

  toggle(key) {
    const on = !this.progress.settings[key];
    this.progress.set(key, on);
    if (key === 'sound') this.sound.setOn(on);
    if (key === 'fps') document.body.classList.toggle('show-fps', on);
    this.menu.refreshSwitch(key);
  }

  nextCamera() {
    if (this.level?.view) this.hud.toast('В этом задании работает только вид из салона');
    else this.hud.toast('Камера: ' + this.cameraController.next().label);
  }

  /** The rules, once per physics step. */
  judge(h) {
    const { sim } = this.car;
    const hit = sim.touching();
    if (this.mode === 'free') {
      if (hit && !this.wasHit && this.speedBefore > 0.6) this.bang(this.speedBefore);
      this.wasHit = !!hit;
    } else {
      const event = this.session.update(h, sim.pose(), hit);
      if (event === 'gate') this.sound.gate();
      if (event === 'crash') this.bang(this.speedBefore);
      if (event === 'done') {
        const { result } = this.session;
        const opened = this.level.number ? this.progress.record(this.level.number, result) : [];
        this.sound.success(result.stars);
        this.finish(() => this.menu.result(this.level, result, opened));
      }
    }
    this.speedBefore = Math.hypot(sim.body.linvel().x, sim.body.linvel().z);
  }

  bang(speed) {
    const force = Math.min(1, 0.15 + speed / 9);
    this.sound.crash(force);
    this.cameraController.shake = 0.05 + 0.3 * force;
  }

  finish(show) {
    this.paused = true;
    this.input.releaseAll();
    document.body.classList.remove('driving');
    show();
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
    const { session } = this;
    if (!this.paused) {
      const alpha = this.physics.advance(
        dt,
        (h) => sim.step(h, session?.state === 'crash' ? WRECKED : this.input.read(h, sim.reverse)),
        (h) => {
          sim.afterStep();
          if (!this.paused) this.judge(h);
        },
      );
      this.car.sync(alpha);
      this.obstacles.update();
      this.sensors.update(dt);
      if (session?.state === 'crash' && (this.crashTimer += dt) > CRASH_PAUSE) this.finish(() => this.menu.crash(this.level, session.hit));
      else if (this.progress.settings.sensors && Math.abs(sim.speed) < 4 && session?.state !== 'crash') this.sound.sensor(this.sensors.nearest, RANGE);
    }
    this.sound.update(this.paused ? null : this.car, this.cameraController.view.id === 'cockpit');
    if (session) this.marker.update(dt, session);
    this.cameraController.update(dt);
    const { show } = this.cameraController;
    this.lighting.followShadow(show ? this._focus.set(show.x, 0, show.z) : this.car.position);
    this.parked.update(dt, this.camera.position);
    this.car.model.mirrors.update(this.renderer, this.scene, this.car);
    this.renderer.render(this.scene, this.camera);
    this.hud.update(dt, this.car, this.input.lever, this.sensors, session);
    if (session && !this.paused) {
      this.camera.getWorldDirection(this._look);
      const top = this.cameraController.view.id === 'top';
      this.hud.updateTask(session, { yaw: top ? this.cameraController.heading + this.cameraController.yaw : Math.atan2(this._look.x, this._look.z) }, this.car.position);
    }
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
      car: this.car.spec.id,
      mode: this.mode,
      task: this.session && { number: this.level.number, state: this.session.state, gate: this.session.gate, time: this.session.time },
    };
  }
}
