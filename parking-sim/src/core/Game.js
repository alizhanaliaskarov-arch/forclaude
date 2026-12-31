// Owns the renderer, scene, physics, car, camera and the main loop.
import * as THREE from 'three';
import { FrameClock } from './FrameClock.js';
import { pickQuality, AdaptiveResolution, isMobile } from './Quality.js';
import { Post } from './Post.js';
import { SkyEnvironment } from '../world/SkyEnvironment.js';
import { Lighting } from '../world/Lighting.js';
import { World } from '../world/World.js';
import { Metro } from '../metro/Metro.js';
import { MetroSite, nearestOf } from '../metro/site.js';
import { here, setHere } from '../city/here.js';
import { OLD } from '../city/oldSite.js';
import { ParkedCars, dent } from '../world/ParkedCars.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PhysicsWorld, STEP } from '../physics/PhysicsWorld.js';
import { Vehicle } from '../vehicle/Vehicle.js';
import { CarModel } from '../vehicle/CarModel.js';
import { carById, lookOf, modelOf } from '../vehicle/specs.js';
import { DriveInput } from '../controls/DriveInput.js';
import { CameraController, VIEWS } from '../controls/CameraController.js';
import { Debris } from '../vehicle/Debris.js';
import { TyreTrails } from '../vehicle/TyreTrails.js';
import { dentDepth } from '../vehicle/Damage.js';
import { Sensors, RANGE } from '../vehicle/Sensors.js';
import { LEVELS, START, randomLevel, forCar, sceneryOf, targetOf } from '../game/levels.js';
import { presetsOf } from '../vehicle/tuning.js';
import { BANNERS, SPOILERS, WRAPS } from '../vehicle/styling.js';
import { Session } from '../game/Session.js';
import { Progress } from '../game/Progress.js';
import { TOWING, repairCost, roubles } from '../game/money.js';
import { Marker } from '../game/Marker.js';
import { Obstacles } from '../game/Obstacles.js';
import { atmosphere, varySky } from '../world/atmosphere.js';
import { shared, useWorld } from '../world/ambience.js';
import { Mirror } from '../world/WetGround.js';
import { Surroundings } from '../world/Surroundings.js';
import { Rain } from '../world/Rain.js';
import { Sound } from '../audio/Sound.js';
import { CityDrive } from '../city/CityDrive.js';
import { road } from '../city/ground.js';
import { WHOLE_CITY } from '../ui/CityMap.js';
import { Contest } from '../race/Contest.js';
import { Course } from '../race/Course.js';
import { Rivals } from '../race/Rivals.js';
import { fallen } from '../race/cones.js';
import { MODES, modeOf } from '../vehicle/modes.js';
import { RIVAL_NAMES, eventById, inRain, layoutOf, medalOf, score, setup, stageOf } from '../race/events.js';
import { standingsOf } from '../ui/races.js';
import { Hud } from '../ui/Hud.js';
import { wordsOf } from '../game/upkeep.js';
import { Care } from './Care.js';
import { Menu } from '../ui/Menu.js';

const FREE = { number: 0, start: START, cars: [], clear: [] }; // the site without a task
const PARKED_CARS = 'models/parked.glb';
const WRECKED = { throttle: 0, brake: 0.7, steer: 0, handbrake: true, autoReverse: false };
const PARKED = { throttle: 0, brake: 0, steer: 0, handbrake: true, autoReverse: false };
const CRASH_PAUSE = 0.9; // seconds between the bang and the message

/** Frees the graphics memory of things that are not shown. three.js sends them there again on its own. */
function release(group) {
  group.traverse((o) => {
    if (!o.geometry) return;
    o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [o.material].flat()) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture) v.dispose();
  });
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = pickQuality();
    this.progress = new Progress(LEVELS.length);
    this.sound = new Sound(this.progress.settings.sound);
    this.mode = 'menu'; // 'menu', 'task', 'race' (any contest) or 'free' (around the city)
    this.paused = true;
    const driving = (fn) => (...a) => !this.paused && fn(...a);
    const actions = {
      camera: driving(() => this.nextCamera()),
      reset: driving(() => (this.mode === 'task' ? this.restart() : this.mode === 'race' ? this.rescue() : this.resetCar(true))),
      respawn: driving(() => {
        if (this.mode !== 'free') return;
        this.car.sim.spawn = nearestOf(this.site.starts, this.car.position);
        this.resetCar(false);
        this.city.carried(this.car.sim.pose());
      }),
      map: driving(() => this.openMap()),
      lights: driving(() => this.switchLights()),
      turn: driving((side) => this.car.signals.press(side)),
      hazard: driving(() => this.car.signals.toggleHazard()),
      mode: driving(() => this.nextMode()),
      doors: driving(() => this.care.toggleSheet()),
      main: driving(() => this.care.main()),
      restart: driving(() => this.restart()),
      pause: () => this.togglePause(),
      gear: driving((dir) => this.shift(dir)),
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
      level: (n) => this.onGround(() => this.startLevel(LEVELS[n - 1])),
      random: () => this.onGround(() => this.startLevel(randomLevel(1 + Math.floor(Math.random() * 1e6)))),
      events: () => this.goEvents(),
      event: (id) => this.onGround(() => this.startEvent(eventById(id))),
      stage: () => this.onGround(() => this.startEvent(stageOf(this.cup.event, this.cup.stage + 1), this.cup)),
      free: () => this.withCar(() => this.startFree()),
      map: () => this.openMap(),
      place: (x, y) => this.choosePlace(x, y),
      view: (n) => this.openMap(Number(n)),
      across: () => {
        this.city.goAcross(this.car.sim.pose());
        this.newTrip();
        this.openMap(WHOLE_CITY);
      },
      address: () => {
        this.city.goAnywhere(this.car.sim.pose());
        this.newTrip();
        this.openMap();
      },
      errand: (kind) => {
        this.city.goErrand(kind, this.car.sim.pose());
        this.newTrip();
        this.openMap();
      },
      tow: () => this.tow(),
      deliver: () => {
        this.togglePause();
        this.care.deliver();
      },
      tap: (x, y) => {
        this.care.tap(x, y);
        this.menu.setAjar(this.car.model.panels.anyOpen);
      },
      panels: () => {
        this.care.toggleAll();
        this.menu.setAjar(this.car.model.panels.anyOpen);
      },
      sky: () => this.goSky(),
      time: (v) => this.setSky({ time: v }),
      weather: (v) => this.setSky({ weather: v }),
      vary: () => this.setSky({ vary: !this.progress.sky.vary }),
      skydone: () => this.leaveSky(),
      garage: () => this.goGarage(),
      car: (id) => this.viewCar(id),
      paint: (v) => this.dress('paint', v),
      rim: (v) => this.dress('rim', v),
      tint: (v) => this.dress('tint', v),
      setup: (v) => {
        const [key, step] = v.split('.');
        this.adjust({ [key]: this.progress.setup[this.progress.car][key] + Number(step) });
      },
      preset: (v) => this.adjust(presetsOf(this.progress.car).find((x) => x.id === v).set),
      tyres: (v) => this.adjust({ tyres: v }),
      region: (id) => this.menu.plateRegion(id),
      code: (v) => this.menu.plateCode(v),
      slot: (v) => this.menu.redraft({ slot: Number(v) }),
      symbol: (v) => this.menu.symbol(v),
      platekind: (id) => this.menu.plateKind(id),
      platenew: () => this.menu.plateRandom(),
      plateside: () => this.showPlate(!this.menu.rear),
      plateset: () => this.fitPlate(),
      mode: (v) => this.chooseMode(v),
      tail: (v) => {
        this.progress.loosen(this.progress.car, Number(v));
        this.applyMode();
        this.menu.refreshModes();
      },
      drift: (v) => {
        const [key, step] = v.split('.');
        this.progress.drift(this.progress.car, key, Number(step));
        this.applyMode();
        this.menu.refreshModes();
      },
      drifts: (v) => {
        this.progress.driftLike(this.progress.car, v);
        this.applyMode();
        this.menu.refreshModes();
      },
      sway: () => this.sway(),
      spoiler: (v) => this.style('spoiler', SPOILERS, v),
      wrap: (v) => this.style('wrap', WRAPS, v),
      banner: (v) => this.style('banner', BANNERS, v),
      wrapColor: (v) => this.dress('wrapColor', v),
      buycar: (id) => this.buyCar(id),
      upgrade: (kind) => this.upgrade(kind),
      stock: (kind) => this.upgrade(kind, 0),
      tab: (name) => this.showTab(name),
      rev: () => this.sound.blip(),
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
      antialias: false, // edges are smoothed in Post, which draws the scene into its own picture
      powerPreference: 'high-performance',
    });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    // near 0.2 m / far 6 km keeps enough depth precision for paint just above the asphalt
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 6000);

    const anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    this.sky = new SkyEnvironment(r, this.scene);
    this.lighting = new Lighting(this.scene, this.quality);
    this.anisotropy = anisotropy;
    this.metro = this.world = new Metro(this.scene, this.quality, anisotropy);
    this.site = new MetroSite(this.metro);
    setHere(this.site);
    useWorld(this.metro.light);
    // where the car stands on the start screen and in the garage, and where one looks at it from
    const home = (this.home = this.site.home);
    this.garage = { ...home, yaw: home.yaw + 0.6, distance: 6.4, pitch: 0.2, around: true };
    this.rain = new Rain(this.quality);
    this.scene.add(this.rain.group);
    this.mirror = new Mirror(this.quality, []);
    this.surroundings = new Surroundings(this.quality);
    this.hideInPictures();
    this.post = new Post(this.quality);
    this.post.effects = this.progress.settings.effects;

    this.adaptive = new AdaptiveResolution(r, this.quality.maxPixelRatio);
    if (!this.quality.fixed) this.adaptive.onStruggle = () => this.surroundings.lighten() || this.post.lighten() || this.trails.lighten() || (this.mirror.enabled = false);
    this.clock = new FrameClock();
    this.running = false;
    this._focus = new THREE.Vector3();
    this._look = new THREE.Vector3();

    this.hiding = (x, z) => this.hidden(x, z);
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
      if (!document.hidden) this.clock.reset(); // no big time jump after the tab returns
      else if (this.mode !== 'menu' && !this.menu.open) this.togglePause();
      this.sound.setHidden(document.hidden);
    });
    this.onResize();
  }

  /** Loads what comes over the network: the physics engine and the cars. */
  async load() {
    const loader = (this.loader = new GLTFLoader());
    const spec = this.progress.specOf(this.progress.car);
    const [rapier, model, others] = await Promise.all([
      import('@dimforge/rapier3d-compat').then(async (m) => {
        await m.default.init();
        return m.default;
      }),
      CarModel.load(loader, modelOf(spec), lookOf(this.progress.looks[spec.id]), this.quality.name),
      loader.loadAsync(PARKED_CARS),
    ]);
    this.physics = new PhysicsWorld(rapier);
    this.world.colliders = this.world.solids.map((s) => this.physics.addNear(s));
    this.physics.ground = here.groundAt;
    this.parked = new ParkedCars(others.scene, 2400, { detail: this.quality.name });
    this.obstacles = new Obstacles(this.physics);
    this.marker = new Marker();
    this.debris = new Debris();
    this.atWork = 0; // seconds in front of a workshop
    this.trails = new TyreTrails(this.quality.trails, (x, z) => here.onGrass(x, z));
    OLD.parked = OLD.cars(this.quality.townCars);
    this.city = new CityDrive(this.physics, others.scene, this.parked.shapes, this.quality, this.site);
    this.course = new Course(this.physics);
    this.rivals = new Rivals(this.physics);
    this.scene.add(this.parked.group, this.obstacles.group, this.city.cars.group, this.course.group);
    this.setScenery();
    this.car = new Vehicle(this.physics, model, spec, this.home);
    this.applyGearbox();
    model.root.visible = false;
    this.applySky();
    model.root.visible = true;
    this.marker.setCar(spec);
    this.scene.add(model.root, this.marker.group, this.debris.group, this.trails.group);
    this.sensors = new Sensors(this.car);
    this.cameraController = new CameraController(this.camera, this.canvas, this.car, isMobile ? 'high' : 'chase');
    this.applyCabin();
    this.care = new Care(this);
    this.goHome();
  }

  // ---------------------------------------------------------------- what is going on

  /** Is the training ground still to be built? That takes a few seconds, the first time. */
  get needsGround() {
    return !this.ground;
  }

  /** To the city, or to the training ground with the tasks and the races. */
  enter(city) {
    const to = city ? this.metro : (this.ground ||= new World(this.scene, this.quality, this.anisotropy));
    const from = this.world;
    if (from === to) return;
    this.world = to;
    this.physics.remove(from.colliders);
    to.colliders = to.solids.map((s) => this.physics.addNear(s));
    from.group.visible = false;
    to.group.visible = true;
    release(from.group); // it comes back from the main memory when it is needed again
    if (!city) road.humps = to.humps.visible = false; // no speed bumps in tasks and races
    setHere(city ? this.site : OLD);
    this.physics.ground = here.groundAt;
    this.city.use(here);
    useWorld(city ? to.light : null);
    this.hideInPictures();
    this.shownSky = null; // light it anew
  }

  /** What lies on the ground is not mirrored in it, and thin things are not worth the time. */
  hideInPictures() {
    const { world } = this;
    this.mirror.hidden = [...world.paving.meshes, ...(world.greenery?.ground || world.ground), this.rain.group];
    this.surroundings.hidden = [this.rain.group, world.glare.points, ...(world.greenery ? [world.greenery.blades] : [])];
  }

  /** Puts the cars, cones and barriers of a task on the site and takes away the previous ones. @param level null: the city */
  setScenery(level = null, more = []) {
    if (!level && this.shownCars === this.city.parked) { // they still stand there
      for (const c of this.shownCars) c.dent = null;
      return;
    }
    const scene = level ? sceneryOf(level, this.quality.parkedCars, OLD.parked) : { cars: this.city.parked, solids: [], cones: this.site.cones, barriers: [] };
    this.physics.remove(this.placed || []);
    const cars = level ? [...scene.cars, ...more] : scene.cars;
    this.shownCars = cars;
    this.placed = [...this.parked.setCars(cars), ...scene.solids].map((s) => this.physics.addNear(s));
    this.standing = new Map(cars.map((c, i) => [this.placed[i], c])); // whose solid is it?
    this.obstacles.set(scene.cones, scene.barriers);
  }

  place(start) {
    this.car.sim.spawn = start;
    this.input.releaseAll();
    this.input.throttle = this.input.brake = 0;
    this.resetCar(false);
    this.car.repair();
    this.care.reset();
    this.debris.clear();
    this.settle();
    this.trails.clear();
    this.cameraController.snap();
  }

  settle() {
    // let the springs take the weight before anybody looks
    for (let i = 0; i < 90; i++) this.physics.advance(STEP, (h) => this.car.sim.step(h, PARKED), () => this.car.sim.afterStep());
    this.car.sync(1);
  }

  goHome() {
    const bill = this.mode === 'free' ? this.settleRepair() : null;
    this.leave();
    this.enter(true);
    this.setScenery();
    this.freshSky();
    this.place(this.home);
    this.menu.setAjar(false);
    this.menu.home();
    if (bill !== null) this.menu.notice(`Машину починили. Ремонт: ${roubles(bill)}`);
    this.applyLook(this.car.model, this.progress.looks[this.car.spec.id]);
    this.applyStance();
    this.showLobby();
    this.showCar(this.progress.car); // after a look at a closed one
  }

  // ---------------------------------------------------------------- the hour and the weather

  /** The player's choice, unless the task has its own hour and weather. */
  get skyNow() {
    return { ...this.progress.sky, ...this.level?.sky, ...this.event?.sky };
  }

  /** Changes the sky when it is not the one that belongs here: before and after such a task. */
  freshSky() {
    const { time, weather } = this.skyNow;
    if (time + weather !== this.shownSky) this.applySky();
  }

  /** Brings light, sky, road and cars into line with the chosen hour and weather. */
  applySky() {
    const sky = this.skyNow;
    this.shownSky = sky.time + sky.weather;
    const a = (this.air = atmosphere(sky));
    this.renderer.toneMappingExposure = a.exposure;
    this.sky.set(a);
    this.post.set(a);
    this.lighting.set(this.sky.sunDirection, a);
    const night = a.time === 'day' ? 0 : a.time === 'sunset' ? 0.55 : 1;
    shared.uLamps.value = a.lamps;
    shared.uWindows.value = a.windows;
    shared.uNight.value = night;
    shared.uWet.value = a.wet;
    shared.uRain.value = a.rain;
    const foggy = a.weather === 'fog';
    this.world.glare.set(a.lamps * (foggy ? 0.5 : 0.62), foggy ? 5.5 : a.rain ? 3.4 : 2.6, foggy ? 45 : a.rain ? 220 : 900);
    this.world.beacons.set(a.dark ? 1.4 : 0, foggy ? 9 : 5, foggy ? 60 : 1400);
    this.world.setNight(Math.max(night, a.dark ? 0.3 : 0), a.dark);
    this.rain.set(a);
    this.trails.setAir(a);
    const sight = a.weather === 'fog' ? 95 : 260;
    this.city.cars.setLights(a.dark, a.time === 'day' ? 0.3 : a.time === 'sunset' ? 0.6 : 1, sight);
    this.car.sim.grip = a.grip;
    this.beams = a.dark;
    this.showLights(this.car.model);
    // paint, glass and chrome mirror the place as it looks now, not just the sky
    const car = this.car.model.root;
    const { visible } = car;
    car.visible = false;
    const rain = this.rain.group.visible;
    this.rain.group.visible = false;
    const at = this.world === this.metro ? { x: this.home.x, y: 1.1, z: this.home.z } : { x: 0, y: 1.1, z: 8.5 }; // there in the middle aisle
    this._focus.set(at.x, at.y, at.z);
    this.parked.sort(this._focus);
    this.world.update(this._focus, this._look.set(0, -1, 0), this.city.traffic.time);
    this.parked.timer = 0;
    this.reflections = this.sky.captureSurroundings(at);
    car.visible = visible;
    this.rain.group.visible = rain;
    for (const x of [this.parked, this.city.cars, this.car.model]) x.setReflections(this.reflections);
    this.surroundings.setStrength(1);
  }

  showLights(model) {
    model.setHeadlights(this.beams, this.air);
    this.hud.setHeadlights(this.beams);
  }

  switchLights() {
    this.beams = !this.beams;
    this.showLights(this.car.model);
  }

  setSky(change) {
    this.progress.setSky(change);
    if (!('vary' in change)) this.applySky();
    this.menu.sky(this.mode);
  }

  /** The screen for the hour and the weather, from the start screen or from the pause. */
  goSky() {
    if (this.mode === 'menu') this.cameraController.showcase({ ...this.home, yaw: this.home.yaw - 1.05, distance: 9.4, pitch: 0.12 });
    this.menu.sky(this.mode);
  }

  leaveSky() {
    if (this.mode === 'menu') {
      this.menu.home();
      this.showLobby();
    } else this.menu.pause(this.level || this.event, this.mode === 'free', this.car.damage.health, this.careReport);
  }

  /** "Another one each time": called when something new begins, not when it is repeated. */
  varySky() {
    if (!this.progress.sky.vary) return;
    this.progress.setSky(varySky(this.progress.sky));
    this.applySky();
  }

  // ---------------------------------------------------------------- the garage

  goGarage() {
    if (this.mode !== 'menu') this.goHome();
    this.menu.garage(this.progress.car);
    this.cameraController.showcase(this.garage);
  }

  /** Puts a car on show; an open one is also the car to drive from now on. */
  viewCar(id) {
    if (this.mode !== 'menu') this.goGarage(); // straight from the result of a task
    if (this.progress.has(carById(id))) this.progress.choose(id);
    this.menu.garage(id);
    return this.showCar(id);
  }

  dress(key, value) {
    this.progress.dress(this.progress.car, key, value);
    this.refreshGarage();
  }

  refreshGarage() {
    const { car } = this.progress;
    if (this.car.spec.id === car) {
      this.applyLook(this.car.model, this.progress.looks[car]);
      this.applyStance();
    }
    this.menu.garage(car);
  }

  /** Something from the styling tab: turns the car to where it can be seen. */
  style(key, list, id) {
    const { yaw } = this.car.sim.pose();
    const side = { spoiler: [Math.PI - 0.6, 0.3], banner: [0.35, 0.22], wrap: [id === 'stripes' ? 0.5 : 1.15, id === 'stripes' ? 0.5 : 0.2] }[key];
    if (id !== list[0].id) this.cameraController.face(yaw + side[0], side[1]);
    this.dress(key, id);
  }

  /** Sets the car on the springs it wears now. */
  applyStance() {
    const { id, suspension } = this.car.spec;
    const spec = this.progress.specOf(id);
    if (spec.suspension.drop === suspension.drop) return;
    this.car.retune(spec);
    this.settle();
  }

  /** Other springs: in the garage one sees the car sink or rise onto them. */
  adjust(change) {
    const { car, setup } = this.progress;
    const before = setup[car].height;
    if (!this.progress.adjust(car, change)) return;
    if (this.car.spec.id === car) {
      const { x, y, z } = this.car.sim.body.translation();
      const { yaw } = this.car.sim.pose();
      this.car.retune(this.progress.specOf(car));
      this.car.sim.place(x, y, z, yaw);
      if (setup[car].height !== before) this.cameraController.face(yaw + 1.3, 0.1);
      this.swaying = 3;
    }
    this.menu.garage(car);
  }

  /** Somebody leans on the wing of the car in the garage and lets go. */
  sway() {
    const { sim, spec } = this.car;
    const { x, z, yaw } = sim.pose();
    this.cameraController.face(yaw + 1.0, 0.12);
    const [dx, dz] = [Math.sin(yaw) * 1.7 + Math.cos(yaw) * 0.7, Math.cos(yaw) * 1.7 - Math.sin(yaw) * 0.7];
    sim.body.applyImpulseAtPoint({ x: 0, y: -spec.mass * 0.3, z: 0 }, { x: x + dx, y: 0.6, z: z + dz }, true);
    this.swaying = 3.5;
  }

  buyCar(id) {
    if (!this.progress.buy(carById(id))) return;
    this.sound.success(3);
    this.viewCar(id);
    this.menu.notice('Машина ваша. На ней уже можно ехать.');
  }

  upgrade(kind, step) {
    const { car } = this.progress;
    if (!this.progress.upgrade(car, kind, step)) return;
    this.sound.repaired();
    // a car that is still loading gets its numbers when it is put on the site
    if (this.car.spec.id === car) {
      this.car.retune(this.progress.specOf(car));
      this.settle();
    }
    this.refreshGarage();
  }

  /** Turns the car in the garage to its number plate. */
  showPlate(rear) {
    this.menu.rear = rear;
    this.cameraController.face(this.car.sim.pose().yaw + (rear ? Math.PI + 0.28 : 0.28), 0.1, 90);
    this.menu.redraft({});
  }

  /** The plate from the editor goes onto the car. */
  fitPlate() {
    const { car } = this.progress;
    if (!this.progress.setPlate(car, this.menu.draft.number)) return;
    if (this.car.spec.id === car) this.car.model.plates.set(this.progress.plates[car]);
    this.sound.repaired();
    this.menu.redraft({});
  }

  showTab(name) {
    const came = name === 'plate' && this.menu.tab !== name;
    this.menu.tab = name;
    if (came) this.menu.draft = null; // what was typed and not fitted is forgotten
    this.refreshGarage();
    if (came) this.showPlate(false);
  }

  applyLook(model, names) {
    const look = lookOf(names);
    model.setPaint(look.paint);
    model.setRims(look.rim, look.rimColor);
    model.setTint(look.tint);
    model.setStyle(look);
    model.plates.set(this.progress.plates[model.id]);
  }

  /** Swaps the car on the site for another one. Resolves to false when it could not be loaded. */
  showCar(id) {
    this.wanted = id;
    this.swapping ??= this.swap().finally(() => {
      this.swapping = null;
      // picked just as the last one was put in place
      if (this.wanted !== this.car.spec.id) return this.showCar(this.wanted);
    });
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

  install({ id }, model) {
    const old = this.car;
    const spec = this.progress.specOf(id); // work may have been done on it while it was loading
    model.setReflections(this.reflections);
    this.showLights(model);
    this.applyLook(model, this.progress.looks[id]); // it may have changed while loading
    old.dispose();
    this.car = new Vehicle(this.physics, model, spec, old.sim.spawn);
    this.car.sim.grip = this.air.grip;
    this.applyGearbox();
    this.scene.add(model.root);
    this.sensors = new Sensors(this.car);
    this.marker.setCar(spec);
    this.cameraController.setCar(this.car);
    this.applyCabin();
    this.care.reset();
    this.menu.setAjar(false);
    this.settle();
    this.cameraController.snap();
  }

  /** At the showroom: into the next car of one's own, on the same spot. */
  async changeCar(step) {
    if (this.swapping || !this.city.atSalon(this.car.sim.pose())) return;
    if (this.car.damage.loss > 0) {
      this.hud.toast('Сначала почините машину в автосервисе', 2800);
      return;
    }
    const own = this.progress.mine;
    const before = this.progress.car;
    const id = own[(own.indexOf(before) + step + own.length) % own.length];
    this.input.releaseAll();
    this.hud.toast('Подгоняем машину…', 2000);
    this.progress.choose(id);
    if (!(await this.showCar(id))) {
      this.progress.choose(this.car.spec.id);
      this.hud.toast('Машина не загрузилась. Проверьте интернет', 2800);
      return;
    }
    if (this.mode !== 'free') return; // the player left meanwhile
    const { x, z, yaw } = nearestOf(this.site.salons, this.car.position);
    this.car.sim.place(x, 0.02, z, yaw);
    this.car.sync(1);
    this.city.setCar(this.car.spec);
    this.marker.setPlace(this.city.session.target, false);
    this.cameraController.snap();
    this.hud.toast(`Ваша машина: <b>${this.car.spec.name}</b>`, 2600);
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

  /** The same for a task or a race; these take place on the training ground. */
  async onGround(start) {
    if (this.needsGround) {
      if (this.starting) return;
      this.starting = true;
      this.menu.notice('Готовим площадку…');
      await new Promise((done) => setTimeout(done, 80)); // until the note is on the screen
      this.enter(false);
      this.starting = false;
      this.menu.notice('');
    }
    this.withCar(start);
  }

  // ---------------------------------------------------------------- driving

  goLevels() {
    if (this.mode !== 'menu') this.goHome();
    this.menu.levels();
  }

  showLobby() {
    this.cameraController.showcase({ ...this.home, yaw: this.home.yaw - 0.75, distance: 8.6, pitch: 0.17 });
  }

  leave() {
    this.engineOn = false;
    this.care.reset();
    this.progress.save();
    this.unlockView();
    this.mode = 'menu';
    this.paused = true;
    this.session = this.level = null;
    this.marker.hide();
    this.city.stop();
    this.course.clear();
    this.rivals.clear();
    this.event = this.cup = null;
    this.cameraController.behind = 0;
    if (this.usualView) this.cameraController.setView(this.usualView);
    this.usualView = null;
    if (this.changedSetup) this.car.retune(this.progress.specOf(this.car.spec.id));
    this.changedSetup = false;
    this.lighting.setShadowRadius(48);
    this.hud.setMode(null);
    document.body.classList.remove('driving');
  }

  goEvents() {
    if (this.mode !== 'menu') this.goHome();
    this.menu.events();
  }

  /** @param cup {event, stage, table}: how the cup stands, when this is not its first race */
  startEvent(event, cup = null) {
    if (event.kind === 'cup') {
      cup = { event, stage: 0, table: [] };
      event = stageOf(event, 0);
    }
    this.leave();
    this.enter(false);
    if (cup) this.cup = { ...cup, stage: event.stage };
    this.event = event;
    if (!event.sky) this.varySky();
    this.freshSky();
    // on a wet road everybody is slower
    if (this.air.rain) event = inRain(event);
    this.mode = 'race';
    this.event = event;
    this.layout = layoutOf(event);
    if (event.kind === 'drift') {
      this.car.retune(setup(this.car.spec, event));
      this.changedSetup = true;
    }
    this.course.set(this.layout, event.back);
    if (event.back) {
      // who drives backwards wants to see what is behind the car
      this.usualView = this.cameraController.view.id;
      this.cameraController.setView('top');
      this.cameraController.behind = 7;
    }
    this.lighting.setShadowRadius(this.quality.name === 'high' ? 70 : 52);
    this.prepareEvent();
    const { x, z, yaw } = this.layout.start;
    const { arch } = this.layout;
    this.cameraController.showcase(arch ? { x: (x + arch.x) / 2, z: (z + arch.z) / 2, yaw: yaw + Math.PI - 0.5, distance: 17, pitch: 0.27 } : { x, z, yaw: yaw + 2.5, distance: 13, pitch: 0.4 });
    this.menu.event(event, this.cup);
  }

  /** The contest from its beginning: everybody on the grid, cones upright, the clock at zero. */
  prepareEvent() {
    const { event, layout } = this;
    this.rivals.clear();
    this.setScenery({ ...FREE, cones: layout.cones, barriers: layout.barriers }, OLD.parked);
    this.cones = layout.cones.map(([x, z], i) => ({ x, z, body: this.obstacles.bodies[i] }));
    this.place(layout.start);
    this.rivals.start(event, layout, this.air.grip, this.car.spec);
    if (event.kind === 'rush') this.city.startTraffic(this.car.spec, this.car.sim.pose());
    else this.city.cars.group.visible = this.rivals.cars.length > 0;
    this.session = new Contest(event, layout, this.car.spec);
    this.marker.setCourse(this.session.target);
    this.hud.setContest(this.session);
    this.count = 4;
    this.input.lever = !!event.back;
    this.startInReverse(event.back);
    this.wasHit = false;
  }

  /** Back to the last gate, on its wheels. */
  rescue() {
    const contest = this.session;
    if (contest.state !== 'drive') return;
    const { x, z, yaw } = contest.rescue;
    // not on top of somebody else
    let back = 0;
    const free = () => [...this.rivals.cars, ...this.city.traffic.cars].every((c) => Math.hypot(c.x - x + Math.sin(yaw) * back, c.z - z + Math.cos(yaw) * back) > 5.5);
    while (!free() && back < 24) back += 3;
    this.car.sim.place(x - Math.sin(yaw) * back, 0.05, z - Math.cos(yaw) * back, yaw);
    contest.along = undefined;
    this.input.lever = !!this.event.back;
    this.startInReverse(this.event.back);
    this.car.sync(1);
    this.cameraController.snap();
  }

  /** The rules of a contest, once per physics step. */
  judgeEvent(h, hit) {
    const contest = this.session;
    const { sim } = this.car;
    if (contest.state === 'ready' && Math.ceil(contest.wait) < this.count) {
      this.count = Math.ceil(contest.wait);
      this.sound.signal(false);
    }
    this.rivals.after(contest.state === 'drive' ? contest.time : null);
    if (hit && !this.wasHit && this.speedBefore > 0.6) this.bang(hit === 'cone' ? 0.2 : this.speedBefore);
    this.wasHit = !!hit;
    const event = contest.update(h, sim.pose(), { slip: sim.slip, hit, cones: fallen(this.cones), rivals: this.rivals.cars });
    const say = {
      go: () => this.sound.signal(true),
      gate: () => {
        this.sound.gate();
        if (contest.last && this.event.kind === 'clock') this.hud.toast(`<b>+${contest.last.toFixed(1).replace('.', ',')} с</b>`, 900);
      },
      out: () => {
        this.rivals.retire(contest.gone, contest.round - 1);
        this.sound.signal(false);
        this.hud.toast(`<b>${RIVAL_NAMES[contest.gone]}</b> вне гонки. Осталось машин: ${contest.field}`, 2600);
      },
      lap: () => {
        this.sound.gate();
        if (this.event.kind === 'clock') return say.gate();
        if (contest.laps < 99) this.hud.toast(contest.lap === contest.laps ? '<b>Последний круг</b>' : `<b>Круг ${contest.lap}</b>`, 2200);
      },
      missed: () => {
        this.sound.fault();
        this.hud.toast('Вы проехали мимо ворот. Вернитесь, или нажмите <b>«На трассу»</b>', 3200);
      },
      cone: () => {
        this.sound.fault();
        this.hud.toast('Конус сбит: <b>+2 с</b>');
      },
      touch: () => {
        this.sound.fault();
        this.hud.toast('Задели машину: <b>+5 с</b>');
      },
      lost: () => this.hud.toast('Касание, занос не засчитан'),
      banked: () => {
        this.sound.gate();
        this.hud.toast(`Занос: <b>+${contest.last}</b>`);
      },
      done: () => {
        const { result } = contest;
        if (this.cup) return this.endStage(result);
        const pay = this.progress.compete(this.event, result);
        this.sound.success(result.medal);
        const standings = standingsOf(contest, this.rivals);
        this.finish(() => this.menu.eventResult(this.event, result, standings, pay));
      },
    };
    say[event]?.();
  }

  /** A race of a cup is over: points for everybody, and after the last one the medal. */
  endStage(result) {
    const { cup } = this;
    const standings = standingsOf(this.session, this.rivals);
    cup.table = score(cup.table, standings.map((s) => s.id));
    const place = 1 + cup.table.findIndex((r) => r.id === 'me');
    const last = cup.stage === cup.event.stages.length - 1;
    const total = { place, points: cup.table[place - 1].points, medal: medalOf({ kind: 'race' }, { place }) };
    const pay = last ? this.progress.compete(cup.event, total) : null;
    this.sound.success(last ? total.medal : Math.max(0, 4 - result.place));
    this.finish(() => this.menu.stageResult(cup, result, standings, total, pay));
  }

  startFree() {
    this.leave();
    this.enter(true);
    this.setScenery();
    this.varySky();
    this.freshSky();
    this.mode = 'free';
    this.place(this.site.start);
    this.hud.setMode(null);
    this.lighting.setShadowRadius(this.quality.name === 'high' ? 70 : 52);
    this.city.start(this.car.spec, this.car.sim.pose());
    this.newTrip();
    this.go();
  }

  /** Shows the address of the trip that has just been chosen. */
  newTrip() {
    this.marker.setPlace(this.city.session.target, false);
    this.hud.setTrip(this.city.place.title);
  }

  /** @param view what the big map shows, see VIEWS; by default the city around the car */
  openMap(view = null) {
    if (this.mode !== 'free') return;
    if (view === null) this.hud.map.center(this.car.position);
    else this.hud.map.shown = view;
    this.paused = true;
    this.input.releaseAll();
    this.city.plan(this.car.sim.pose());
    this.menu.map(this.city, () => this.drawMap(), this.car.damage.health, this.careReport, this.hud.map.shown);
  }

  /** Petrol and dirt, for the menus. */
  get careReport() {
    const { fuel, dirt } = this.progress.now;
    return { fuel, dirt, words: wordsOf(this.car.spec), tank: this.car.spec.tank, reach: this.care.reach, low: this.care.needsDelivery };
  }

  drawMap() {
    this.hud.map.drawBig(document.getElementById('bigmap'), this.car.sim.pose(), this.city.route, this.city.spot);
  }

  choosePlace(x, y) {
    const [gx, gz] = this.hud.map.ground(document.getElementById('bigmap'), x, y);
    this.city.goNear(gx, gz, this.car.sim.pose());
    this.newTrip();
    this.openMap(this.hud.map.shown);
  }

  /** May a car of the traffic appear or vanish there without anybody noticing? */
  hidden(x, z) {
    const c = this.camera.position;
    const [dx, dz] = [x - c.x, z - c.z];
    const d = Math.hypot(dx, dz);
    if (d > (here.open(c.x, c.z) ? 330 : 170)) return true;
    this.camera.getWorldDirection(this._look);
    const flat = Math.hypot(this._look.x, this._look.z);
    return d > 45 && flat > 0.4 && (dx * this._look.x + dz * this._look.z) / (d * flat) < 0.35;
  }

  startLevel(level) {
    this.leave();
    this.enter(false);
    this.level = level;
    if (!level.sky) this.varySky();
    this.freshSky();
    this.mode = 'task';
    this.prepare();
    const t = this.session.next;
    this.cameraController.showcase({ x: t.x, z: t.z, yaw: this.session.target.yaw + Math.PI + 0.5, distance: 12, pitch: 0.62 });
    this.menu.intro(forCar(level, this.car.spec.length));
  }

  /** The task from its beginning: everything back in place, the clock at zero. */
  prepare() {
    const level = forCar(this.level, this.car.spec.length);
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
    if (!this.engineOn) this.sound.ignite(this.car.spec.electric);
    this.engineOn = true;
    if (this.level?.view && this.cameraController.view.id !== this.level.view) {
      this.ownView = this.cameraController.view.id;
      this.cameraController.view = VIEWS.find((v) => v.id === this.level.view);
    }
    this.cameraController.showcase(null);
    this.paused = false;
    document.body.classList.add('driving');
    if (this.mode !== 'task' || !this.taught) this.hud.controlsHint(this.level || this.event, this.car.sim.manual);
    this.taught = true;
  }

  /** After a task that is driven from the cabin only, the player's own camera comes back. */
  unlockView() {
    if (this.ownView) this.cameraController.view = VIEWS.find((v) => v.id === this.ownView);
    this.ownView = null;
  }

  restart() {
    if (this.mode !== 'task' && this.mode !== 'race') return;
    if (this.mode === 'race') this.prepareEvent();
    else this.prepare();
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
      this.progress.save(); // petrol and dirt change all the time
      this.menu.pause(this.level || this.event, this.mode === 'free', this.car.damage.health, this.careReport);
    }
  }

  menuKey(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.menu.typed(e)) return e.preventDefault();
    if (e.code === 'Escape') {
      if (this.menu.open === 'sky') this.leaveSky();
      else if (this.menu.open === 'plan' || this.menu.open === 'events') this.menu.home();
      else if (this.menu.open === 'map') this.togglePause();
      else if (this.menu.open === 'garage') this.goHome();
      else if (['intro', 'result', 'crash'].includes(this.menu.open)) this.event ? this.goEvents() : this.level.number ? this.goLevels() : this.goHome();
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
    if (key === 'head' || key === 'dice') this.applyCabin();
    if (key === 'effects') this.post.effects = on;
    if (key === 'fps') document.body.classList.toggle('show-fps', on);
    if (key === 'manual') {
      this.applyGearbox();
      if (this.mode !== 'menu') this.hud.controlsHint(this.level || this.event, on);
    }
    this.menu.refreshSwitch(key);
  }

  /** As chosen in the settings: the gearbox (automatic, or gears by hand) and the mode of this car. */
  applyGearbox() {
    const { manual } = this.progress.settings;
    this.car.sim.manual = manual;
    this.applyMode();
    this.input.lever = this.car.sim.reverse; // the selector D / R shows what is in
    document.body.classList.toggle('manual', manual);
  }

  applyMode() {
    const { sim, spec } = this.car;
    const set = this.progress.setup[spec.id];
    sim.mode = modeOf(set);
    sim.tyres.tail(set.tail);
    this.input.setTravel(sim.mode.steer.turn);
    this.hud.showMode(sim.mode);
  }

  /** Another mode of driving: at once, also at full speed. It is kept for this car. */
  chooseMode(id) {
    const { car } = this.progress;
    this.progress.setMode(car, id);
    if (this.car.spec.id === car) this.applyMode();
    if (this.menu.open === 'garage') this.menu.garage(car);
    else this.menu.refreshModes();
  }

  /** The button under the speedometer and the key B. */
  nextMode() {
    const { mode } = this.progress.setup[this.car.spec.id];
    const next = MODES[(MODES.findIndex((m) => m.id === mode) + 1) % MODES.length];
    this.chooseMode(next.id);
    this.hud.toast(`<b>${next.name}</b> — ${next.about[0].toLowerCase()}${next.about.slice(1)}`, 2600);
  }

  /** What moves in the cabin, as chosen in the settings. */
  applyCabin() {
    const { head, dice } = this.progress.settings;
    this.cameraController.alive = head;
    this.cameraController.wide = 0;
    this.cameraController.fitFov();
    this.car.model.dice.group.visible = dice;
  }

  /** How bumpy the ground under the car is: 0 on asphalt, 1 on grass. */
  roughness() {
    const { x, z } = this.car.sim.body.translation();
    return here.onGrass(x, z) ? 1 : 0;
  }

  /** The knock of a wheel that runs over something. */
  hearRoad(h) {
    const { jolt } = this.car.sim;
    this.quietFor = (this.quietFor || 0) + h;
    if (jolt < 0.28 || this.quietFor < 0.12 || Math.abs(this.car.sim.speed) < 1) return;
    this.quietFor = 0;
    this.sound.thump(Math.min(1, 0.25 + jolt * 0.4), !!this.car.model.interior, this.car.spec.engine.shake > 1.5);
  }

  startInReverse(back) {
    if (back && this.car.sim.manual) this.car.sim.drivetrain.gear = -1;
  }

  shift(dir) {
    if (!this.car.sim.manual) return;
    const no = this.car.sim.shift(dir);
    if (!no) this.sound.gear();
    else if (no !== 'end') this.hud.toast(no === 'fast' ? 'Слишком быстро для этой передачи, сначала притормозите' : 'Сначала остановитесь');
  }

  /** The horn: whoever is just ahead gets a move on, and some answer. */
  blow(on) {
    if (on && !this.blowing) this.city.traffic.heard();
    this.blowing = on;
    this.sound.horn(on, this.car.spec.id, this.car.model.interior);
  }

  nextCamera() {
    if (this.level?.view) this.hud.toast('В этом задании работает только вид из салона');
    else this.hud.toast('Камера: ' + this.cameraController.next().label);
  }

  /** The rules, once per physics step. */
  judge(h) {
    const { sim } = this.car;
    const hit = sim.touching();
    const impact = this.car.suffer();
    if (impact) this.crumple(impact);
    if (this.mode === 'free') {
      const pose = sim.pose();
      this.care.step(h);
      if (hit && !this.wasHit && this.speedBefore > 0.6) {
        this.bang(this.speedBefore);
        this.city.faults++;
        if (hit === 'traffic' || hit === 'car') this.hud.toast('Вы задели машину. Эта поездка уже с нарушением', 2600);
        this.advise = 2.8;
      }
      this.wasHit = !!hit;
      const event = this.city.after(h, pose);
      if (this.advise > 0 && (this.advise -= h) <= 0) this.showCondition();
      this.atWork = this.city.atService(pose) && this.car.damage.loss > 0 ? this.atWork + h : 0;
      if (this.atWork > 1) this.repair();
      if (event === 'red') this.hud.toast('Вы проехали на красный. Эта поездка уже с нарушением', 2600);
      if (event === 'done') this.arrive();
      if (event === 'next') {
        this.newTrip();
        this.hud.toast(`Новый адрес: <b>${this.city.place.title}</b>`, 4000);
      }
    } else if (this.mode === 'race') this.judgeEvent(h, hit);
    else {
      const event = this.session.update(h, sim.pose(), hit);
      if (event === 'gate') this.sound.gate();
      if (event === 'crash') this.bang(this.speedBefore);
      if (event === 'done') {
        const { result } = this.session;
        const earned = this.level.number ? this.progress.record(this.level.number, result) : this.progress.practise(result);
        this.sound.success(result.stars);
        this.finish(() => this.menu.result(this.level, result, earned));
      }
    }
    this.speedBefore = Math.hypot(sim.body.linvel().x, sim.body.linvel().z);
  }

  /** Everything a hit does besides the car itself: the other car, bits on the road, the noise of glass. */
  crumple({ v, other, world }) {
    const parked = this.standing.get(this.physics.things.get(other));
    const has = (c) => c.body && Array.from({ length: c.body.numColliders() }, (_, i) => c.body.collider(i).handle).includes(other);
    const moving = [...this.rivals.cars, ...this.city.traffic.cars].find(has);
    const theirs = parked || (moving && !moving.bus ? moving : null);
    if (theirs) dent(theirs, world, dentDepth(v));
    if (parked) this.parked.timer = 0;
    if (v > 2) this.debris.burst(world, v, theirs || moving ? ['glass', 'red', 'dark'] : ['glass', 'dark'], this.car.sim.body.linvel(), this.physics.floorBelow(world));
    if (v > 4) this.sound.shatter();
  }

  /** Once in a while: how bad it is and what to do about it. */
  showCondition() {
    const { health, power, pull } = this.car.damage;
    const level = health > 80 ? 0 : health > 50 ? 1 : 2;
    if (level <= (this.advised || 0)) return;
    this.advised = level;
    const why = power < 0.8 ? 'Двигатель потерял мощность. ' : pull ? 'Машину тянет в сторону. ' : 'Машина повреждена. ';
    this.hud.toast(`${why}<b>Автосервис</b> есть на карте`, 4200);
  }

  /** Repairs the car and pays for it. @returns roubles, or null when there was nothing to repair */
  settleRepair(extra = 0) {
    const { damage } = this.car;
    if (!damage.loss) return null;
    const paid = this.progress.pay(repairCost(damage.health) + extra);
    this.car.repair();
    return paid;
  }

  /** @param extra roubles for the tow truck */
  repair(extra = 0) {
    const paid = this.settleRepair(extra);
    this.debris.clear();
    this.atWork = this.advised = 0;
    this.sound.repaired();
    this.hud.toast(`Машину починили: <b>−${roubles(paid)}</b>`, 2800);
  }

  /** The car is taken to the workshop and comes out as new. */
  tow() {
    if (this.mode !== 'free') return;
    this.input.releaseAll();
    this.input.lever = false;
    this.care.reset();
    const service = nearestOf(this.site.services, this.car.sim.pose());
    this.car.sim.place(service.x, 0.02, service.z, service.yaw + Math.PI); // nose towards the street
    this.debris.clear();
    this.car.sync(1);
    this.cameraController.snap();
    if (this.city.errand === 'service') this.city.goAnywhere(this.car.sim.pose());
    else this.city.carried(this.car.sim.pose());
    this.newTrip();
    this.menu.hide();
    this.paused = false;
    this.repair(TOWING);
  }

  arrive() {
    if (this.city.errand) {
      if (this.city.errand === 'service' && this.car.damage.loss > 0) this.repair();
      return; // petrol and the wash are offered by the sheet
    }
    const clean = !this.city.faults;
    const pay = roubles(this.progress.arrive(clean, this.city.metres));
    const t = this.progress.trips;
    this.sound.success(clean ? 3 : 1);
    this.hud.toast(clean ? `<b>+${pay}</b> Доехали без нарушений, подряд: ${t.clean}` : `<b>+${pay}</b> Доехали. Без нарушений платят вдвое больше`, 3600);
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
    this.care.endFilling();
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
    if (this.menu.open === 'map') this.drawMap();
  }

  start() {
    this.running = true;
    this.clock.reset(); // loading time is not driving time
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  /** @param now the browser's time of this picture in ms */
  frame(now = performance.now()) {
    if (!this.running) return;
    const dt = this.clock.tick(now);
    const { sim } = this.car;
    const session = this.city.session || this.session;
    const { city } = this;
    if (this.paused && this.swaying > 0) {
      this.swaying = this.mode === 'menu' ? this.swaying - dt : 0;
      this.car.sync(this.physics.advance(dt, (h) => sim.step(h, PARKED), () => sim.afterStep()));
    }
    if (!this.paused) {
      const alpha = this.physics.advance(
        dt,
        (h) => {
          if (city.on || city.traffic.cars.length) city.before(h, sim.pose(), this.hiding);
          if (this.event) this.rivals.before(h, sim.pose(), session.state === 'drive', session.s);
          const input = this.input.read(h, sim.reverse, sim.manual, sim.mode.quick);
          sim.step(h, this.care.washing ? PARKED : session?.state === 'crash' ? WRECKED : session?.state === 'ready' ? { ...PARKED, steer: input.steer } : input);
        },
        (h) => {
          sim.afterStep();
          this.car.feel(h, this.roughness());
          this.hearRoad(h);
          this.trails.step(h, [sim, ...this.rivals.cars.map((c) => c.sim)]);
          if (!this.paused) this.judge(h);
        },
      );
      this.car.sync(alpha);
      this.car.showDamage();
      this.alpha = alpha;
      for (const e of city.traffic.events.splice(0)) this.sound.honk(Math.hypot(e.car.x - this.car.position.x, e.car.z - this.car.position.z), e.car.bus);
      this.obstacles.update();
      this.sensors.update(dt);
      if (session?.state === 'crash' && (this.crashTimer += dt) > CRASH_PAUSE) this.finish(() => this.menu.crash(this.level, session.hit));
      else if (this.progress.settings.sensors && Math.abs(sim.speed) < 4 && session?.state !== 'crash') this.sound.sensor(this.sensors.nearest, RANGE);
    }
    this.debris.update(this.paused ? 0 : dt, this.car.bonnet(this._focus), this.mode === 'free' || this.mode === 'race' ? this.car.damage.smoke : 0, this.canvas.height);
    if (this.hud.setSignals(this.car.signals) && !this.paused) this.sound.relay(this.hud.blinking, this.car.model.interior);
    this.blow(!this.paused && this.mode !== 'menu' && this.input.horn);
    this.trails.update(this.paused ? 0 : dt, this.car.model.interior);
    const eye = this.camera.position;
    const covered = here.underDeck(eye.x, eye.z, eye.y) ? 1 : here.tunnel(eye.x, eye.z, eye.y); // no rain in there
    this.sound.update(dt, this.paused ? null : this.car, this.cameraController.view.id === 'cockpit', covered > 0.5 ? 0 : this.air.rain, this.menu.open === 'garage' ? this.car.spec : null);
    if (!this.paused) this.listen();
    if (session) this.marker.update(dt, session);
    this.cameraController.alpha = this.alpha ?? 1;
    this.cameraController.update(dt);
    const { show } = this.cameraController;
    this.hud.daze(this.cameraController.alive && this.cameraController.view.id === 'cockpit' && !show && this.mode !== 'menu' ? this.car.head.stun : 0);
    this.lighting.followShadow(show ? this._focus.set(show.x, 0, show.z) : this.car.position);
    const moving = this.rivals.cars.length ? this.rivals.cars : city.traffic.cars;
    if (moving.length) city.cars.update(this.paused ? 0 : dt, moving, this.alpha ?? 1, this.camera.position);
    if (!city.traffic.cars.length) city.traffic.time += dt; // the lights go on without traffic
    this.world.update(this.camera.position, this.camera.getWorldDirection(this._look), city.traffic.time);
    this.parked.update(dt, this.camera.position);
    shared.uTime.value = (shared.uTime.value + dt) % 3600;
    this.sky.sky.material.uniforms.drift.value += dt * 0.00018;
    this.rain.update(dt, this.camera, this.car);
    this.rain.group.visible = this.air.rain > 0 && covered < 0.3;
    this.care.frame(dt);
    this.car.model.update(dt);
    if (this.car.model.interior) this.car.model.instruments.centre.update(dt, city.on ? this.hud.map.small : null);
    this.car.model.wipers.update(dt, this.air.rain > 0 && covered < 0.5 && this.mode !== 'menu');
    this.car.model.wipers.drops.visible = this.air.rain > 0 && this.cameraController.view.id === 'cockpit';
    this.world.glare.material.uniforms.pixels.value = this.canvas.height / 2;
    this.mirror.update(this.renderer, this.scene, this.camera);
    this.surroundings.update(this.renderer, this.scene, this.car, !!this.car.model.interior);
    this.car.model.mirrors.update(this.renderer, this.scene, this.car);
    this.post.render(this.renderer, this.scene, this.camera);
    this.hud.update(dt, this.car, this.input.lever, this.sensors, session);
    this.hud.showCounter(sim, this.progress.settings.counter && !!session && !this.paused);
    if (session && !this.paused) {
      const cam = this.cameraController;
      this.camera.getWorldDirection(this._look);
      const view = { yaw: cam.view.id === 'top' ? cam.heading + cam.yaw : Math.atan2(this._look.x, this._look.z) };
      if (this.event) this.hud.updateContest(dt, session, view, sim.pose(), moving);
      else if (city.on) {
        const pose = sim.pose();
        this.hud.updateTrip(dt, session, view, pose, city.guide(pose), city);
      } else this.hud.updateTask(session, view, this.car.position);
    }
    this.adaptive.update(dt);
    if (!this.firstFrame) {
      this.firstFrame = true;
      this.hud.ready();
    }
  }

  /** The engines of the cars around, as they sound from where the camera is. */
  listen() {
    const e = this.camera.matrixWorld.elements;
    const { sim } = this.car;
    const { yaw } = sim.pose();
    const rivals = this.rivals.cars.length > 0;
    const cars = rivals ? this.rivals.cars : this.city.traffic.cars;
    for (const c of cars) {
      c.dir = [Math.sin(c.yaw), Math.cos(c.yaw)];
      if (rivals) [c.rpm, c.load] = [c.sim.drivetrain.rpm, c.sim.load || 0];
    }
    const l = Math.hypot(e[0], e[2]) || 1;
    this.sound.hear(cars, { x: e[12], z: e[14], right: [e[0] / l, e[2] / l], v: [Math.sin(yaw) * sim.speed, Math.cos(yaw) * sim.speed] }, this.cameraController.view.id === 'cockpit', this.quality.name === 'high' ? 4 : 3);
  }

  /** Small snapshot for automated checks and debugging in the console. */
  stats() {
    const i = this.renderer.info;
    return {
      quality: this.quality.name,
      pixelRatio: this.renderer.getPixelRatio(),
      drawCalls: this.post.drawn?.calls,
      triangles: this.post.drawn?.triangles,
      effects: [this.post.effects, this.post.shading, this.post.glowing],
      geometries: i.memory.geometries,
      textures: i.memory.textures,
      colliders: this.physics.world.colliders.len(),
      speed: this.car.sim.speed,
      position: this.car.position.toArray(),
      world: here.id,
      parkedCars: this.parked.cars.length,
      car: this.car.spec.id,
      sky: { ...this.skyNow, lights: this.beams, grip: this.car.sim.grip },
      money: this.progress.money,
      health: this.car.damage.health,
      care: { ...this.progress.now, open: this.car.model.panels.names.filter((n) => this.car.model.panels.isOpen(n)), sheet: this.care.sheet.kind, filling: !!this.care.filling, washing: !!this.care.washing },
      mode: this.mode,
      trip: this.city.on ? { to: this.city.place.title, left: this.city.guide(this.car.sim.pose()).d, faults: this.city.faults, cars: this.city.traffic.cars.length } : null,
      contest: this.event && { id: this.event.id, state: this.session.state, wait: this.session.wait, gate: this.session.gate, lap: this.session.lap, time: this.session.total, place: this.session.place, points: this.session.points, rivals: this.rivals.cars.map((c) => [c.x, c.z, c.v]) },
      task: this.level && this.session && { number: this.level.number, state: this.session.state, gate: this.session.gate, time: this.session.time },
    };
  }
}
