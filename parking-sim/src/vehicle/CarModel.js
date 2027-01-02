// The car you see: loads the Blender-built glTF, swaps in tuned materials, places four
// wheels and drives the moving parts (wheels, steering wheel, lamps). No physics here.
import * as THREE from 'three';
import { Instruments } from './Instruments.js';
import { RearCamera } from './RearCamera.js';
import { cabinOf } from './cabins.js';
import { Headlights } from './Headlights.js';
import { TurnLamps } from './TurnSignals.js';
import { Mirrors } from './Mirrors.js';
import { Wipers } from './Wipers.js';
import { Bodywork, wearable } from './bodywork.js';
import { CabinLight } from './cabinLight.js';
import { Panels } from './Panels.js';
import { PlateMount } from './PlateMount.js';
import { Dice } from './Dice.js';
import { spoilersFor } from './Spoilers.js';
import { Stickers } from './Stickers.js';
import { mirrorsSurroundings } from '../world/Surroundings.js';
import { coat, grain, shadowCoat, soilUniforms } from './coat.js';
import { carMaterials, contactShadowTexture, dress, projectUV, sidewallTextures } from './materials.js';
import { flexible, measure, rubberUniforms, sizeOf, tyreGeometry, within } from './TyreShape.js';

const MODEL_RADIUS = 0.335; // the wheels are modelled for this size
const RUBBER = new Set(['tire', 'tread']);
// models whose rubber hides in another surface: nothing of that is kept outside this radius
const HIDDEN = { hilux: { plain: 0.222 }, innova: { rim: 0.257 } };
const RIM_RADIUS = 0.242; // and the shared rims for a tyre with a hole of this size
const WHITE = new THREE.Color(1, 1, 1);
/** Never in the shade of the cabin: lamps, what shines by itself, the wheels. */
const OPEN_AIR = new Set(['glass', 'headlight', 'lens', 'lamp_glass', 'drl', 'amber', 'taillight', 'brake_light', 'tail_glass', 'reflector', 'reverse_light', 'gauges', 'screen', 'climate', 'shifter', 'ambient', 'mirror', 'plate', 'grille', 'tire', 'tread', 'rim', 'rim_dark', 'brake_disc', 'caliper', 'wheelwell', 'underbody', 'paint', 'm_wing']);
/** Surfaces with some light of their own that only stands for daylight thrown back and forth. */
const LIT = { headliner: 1, plain: 1 };
let wheels = null; // the same for all cars, loaded once

export class CarModel {
  /** @param look from lookOf() in specs.js */
  static async load(loader, url, look, detail = 'high') {
    wheels ??= loader.loadAsync(url.replace(/[^/]+$/, 'wheels.glb')).catch((err) => {
      wheels = null; // so that the next attempt asks again
      throw err;
    });
    const [gltf, set] = await Promise.all([loader.loadAsync(url), wheels]);
    return new CarModel(url.match(/([^/.]+)\.[^/]*$/)[1], gltf.scene, set.scene, look, detail);
  }

  constructor(id, scene, wheelSet, look, detail) {
    this.id = id;
    this.root = new THREE.Group();
    this.root.name = 'car';
    this.cabin = cabinOf(id);
    this.instruments = new Instruments(this.cabin);
    this.materials = carMaterials(look.paint, { detail, id, shows: this.instruments.textures });
    const M = this.materials;
    wearable(M);

    const body = scene.getObjectByName('body');
    // the car brings its own tyres, brakes and one set of rims; the other rims are shared
    const tyres = ['tyre_front', 'tyre'].map((n) => scene.getObjectByName(n));
    const calipers = ['caliper_front', 'caliper'].map((n) => scene.getObjectByName(n));
    this.wheelSet = wheelSet;
    this.ownRims = scene.children.filter((o) => o.name.startsWith('rim_'));
    this.rimFit = body.userData.rim_radius / RIM_RADIUS;
    // the rims have their own metal: its colour is the player's choice, the trim inside the car stays
    this.rimMaterials = { ...M, rim: M.rim.clone(), trim: M.trim };
    M.rim.roughness = 0.38; // brushed, or it would blind the driver
    const steering = scene.getObjectByName('steering_wheel');
    const ud = body.userData;
    this.panels = new Panels(JSON.parse(ud.panels));
    this.soil = soilUniforms();
    const coating = { ...this.panels.uniforms, ...this.soil };
    for (const [name, m] of Object.entries(M)) coat(m, name, coating);
    coat(this.rimMaterials.rim, 'wheel', coating);
    for (const name of ['paint', 'headlight', 'lens', 'taillight', 'brake_light', 'reflector', 'reverse_light']) mirrorsSurroundings(M[name], 'coat');
    if (M.m_wing?.userData.painted) mirrorsSurroundings(M.m_wing, 'coat');
    for (const name of ['glass', 'frit', 'chrome', 'lamp_glass', 'tail_glass', 'mirror']) mirrorsSurroundings(M[name], 'outside');
    mirrorsSurroundings(this.rimMaterials.rim, 'face');
    this.light = new CabinLight(ud.light, ud.screen ?? ud.gauges, this.cabin.ambient);
    this.ahead = ud.eye[2] + 0.62; // about where the instruments are
    for (const [name, m] of Object.entries(M)) if (!OPEN_AIR.has(name)) this.light.reach(m, LIT[name]);
    for (const name of ['interior', 'lower', 'carpet', 'seat', 'm_leather', 'm_saddle']) if (M[name]?.normalMap) grain(M[name], 0.055);
    this.shadowMaterial = shadowCoat(this.panels.uniforms);
    // the body is a shell without a floor: its back faces alone would throw a shadow full of holes
    for (const m of Object.values(this.materials)) m.shadowSide = THREE.DoubleSide;
    this.dims = {
      length: ud.length,
      wheelbase: ud.wheelbase,
      wheelRadius: ud.wheel_radius,
      trackHalf: ud.track_half,
      frontAxleZ: ud.length / 2 - ud.front_axle,
    };
    this.eye = new THREE.Vector3().fromArray(ud.eye);
    this.dims.rearAxleZ = this.dims.frontAxleZ - ud.wheelbase;

    const mirrorFaces = {};
    const swap = (o) => {
      o.traverse((m) => {
        if (!m.isMesh) return;
        const { _panel: panel, _finish: finish } = m.geometry.attributes;
        if (finish) {
          m.geometry.setAttribute('aFinish', finish);
          m.geometry.deleteAttribute('_finish');
        }
        if (panel) {
          m.geometry.setAttribute('aPanel', panel);
          m.geometry.deleteAttribute('_panel');
          m.customDepthMaterial = this.shadowMaterial;
        }
        let { name } = m.material;
        if (name.startsWith('mirror_')) {
          mirrorFaces[name.slice(7)] = m;
          name = 'mirror';
          m.geometry.computeBoundingBox();
          const { min, max } = m.geometry.boundingBox;
          projectUV(m.geometry, (x, y) => [(x - min.x) / (max.x - min.x), (y - min.y) / (max.y - min.y)]);
        }
        m.userData.surface = name;
        dress(m, name, M, { ...ud, decor: this.cabin.decor });
      });
    };
    swap(body);
    for (const o of [...tyres, ...calipers]) swap(o);
    this.fitTyres(tyres, id, ud, detail);
    swap(steering);
    this.root.add(body, steering);
    this.own = [body, steering, ...tyres, ...calipers, ...this.ownRims];
    const part = (name) => {
      let found = null;
      body.traverse((m) => m.isMesh && m.userData.surface === name && (found ??= m));
      return found;
    };
    this.spoilers = {};
    this.addSpoilers(body, id);
    this.ownWing = part('m_wing');
    this.wipers = new Wipers(part('trim'), part('glass'), M.trim, this.panels.uniforms, ud.wipers);
    M.glass.userData.uniforms = this.wipers.uniforms;
    this.plates = new PlateMount(part('plate'), M.plate, detail, ud, id);
    this.bodywork = new Bodywork(body);
    this.wipers.drops.geometry = part('glass').geometry; // that has just been cut finer
    this.headlights = new Headlights(this.root, part('headlight').geometry, part('taillight').geometry, part('paint').geometry, detail === 'high' ? 1024 : 0);
    this.turnLamps = new TurnLamps(this.root, M.amber, part('amber').geometry, this.dims.length);
    this.lit = false;
    this.mirrors = new Mirrors(mirrorFaces, ud, detail === 'low' ? 2 : 1);
    this.rearCamera = new RearCamera(part('screen'), ud, this.dims);
    this.mirrors.eachMaterial((m) => coat(m, 'live', coating));

    this.stickers = new Stickers(id, this.dims, M, detail);

    this.dice = new Dice(ud.mirror_c);
    this.root.add(this.dice.group);

    this.steering = steering;
    this.steeringBase = steering.quaternion.clone();
    this.steeringAxis = new THREE.Vector3().fromArray(steering.userData.axis || [0, 0, 1]).normalize();

    // wheel i: 0 front-left, 1 front-right, 2 rear-left, 3 rear-right (left = +x)
    this.wheels = [];
    const { trackHalf, frontAxleZ, rearAxleZ, wheelRadius } = this.dims;
    [
      [trackHalf, frontAxleZ],
      [-trackHalf, frontAxleZ],
      [trackHalf, rearAxleZ],
      [-trackHalf, rearAxleZ],
    ].forEach(([x, z], i) => {
      const pivot = new THREE.Group(); // steers
      pivot.position.set(x, wheelRadius, z);
      const right = x < 0;
      const hub = new THREE.Group();
      if (right) hub.rotation.y = Math.PI; // turned around, so the tyre lettering stays readable
      const k = wheelRadius / MODEL_RADIUS;
      const spin = new THREE.Group();
      hub.scale.set(ud.tyre_width ?? 1, k, k); // narrow tyres on small cars
      spin.add(tyres[i >> 1].clone());
      const rubber = rubberUniforms(this.bead);
      spin.traverse((m) => m.isMesh && RUBBER.has(m.userData.surface) && !m.userData.inner && (m.material = flexible(m.material, rubber, m.userData.surface === 'tread')));
      hub.add(spin);
      const cal = calipers[i >> 1].clone();
      cal.scale.set((right ? -1 : 1) * (ud.tyre_width ?? 1), k, k); // mirrored, so it stays behind the axle
      pivot.add(hub, cal);
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, turn: right ? -1 : 1, rubber, k });
    });
    this._q = new THREE.Quaternion();
    this.addContactShadow();
    this.setRims(look.rim, look.rimColor);
    this.setTint(look.tint);
    this.setStyle(look);

    // from the driver's seat you see the back of the body panels: a grey lining, shown on demand
    // (a little light of its own stands in for what bounces around the cabin)
    const lining = new THREE.MeshStandardMaterial({ color: this.cabin.roof, roughness: 1, emissive: new THREE.Color(this.cabin.roof).multiplyScalar(0.1), envMapIntensity: 0.8, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: M.paint.side === THREE.DoubleSide ? -1 : 1, polygonOffsetUnits: M.paint.side === THREE.DoubleSide ? -4 : 8 });
    coat(lining, 'lining', coating);
    this.light.reach(lining, 1);
    { // none of it in the housings of the door mirrors
      const before = lining.onBeforeCompile;
      const [x, y] = ud.mirror_side;
      lining.onBeforeCompile = (sh, renderer) => {
        before.call(lining, sh, renderer);
        sh.uniforms.uOuter = { value: new THREE.Vector2(x - 0.12, y - 0.16) };
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec2 uOuter;')
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (abs(vInCar.x) > uOuter.x && vInCar.y > uOuter.y) discard;');
      };
      const key = lining.customProgramCacheKey();
      lining.customProgramCacheKey = () => key + '-inner';
    }
    this.liningMaterial = lining;
    this.lining = [];
    const panels = [];
    // (sheet metal with an inner layer of its own needs none: it would shine through the thin outer one)
    if (id !== 'etron' && id !== 'mustang') body.traverse((m) => m.isMesh && (m.material === M.paint || m.material === M.trim) && panels.push(m));
    for (const m of panels) {
      const inside = new THREE.Mesh(m.geometry, lining);
      inside.visible = false;
      m.add(inside);
      this.lining.push(inside);
    }
  }

  /** All of them hang on the boot lid from the start, so that dents and dirt reach them; one is shown. */
  addSpoilers(body, id) {
    const lid = this.panels.get('boot').id;
    for (const [name, set] of Object.entries(spoilersFor(id, lid))) {
      this.spoilers[name] = Object.entries(set).map(([surface, geometry]) => {
        const m = new THREE.Mesh(geometry, this.materials[surface]);
        m.userData.surface = surface;
        m.customDepthMaterial = this.shadowMaterial;
        m.castShadow = m.receiveShadow = true;
        m.visible = false;
        body.add(m);
        return m;
      });
    }
  }

  /** Spoiler, stickers and words on the glass. */
  setStyle(look) {
    for (const [name, meshes] of Object.entries(this.spoilers)) for (const m of meshes) m.visible = name === look.spoiler;
    if (this.ownWing) this.ownWing.visible = look.spoiler === 'none'; // the factory's own gives way
    this.stickers.set(look);
  }

  /** Soft dark patch on the ground under the car; it lies on the plane through the four tyres. */
  addContactShadow() {
    const g = new THREE.PlaneGeometry(2.55, this.dims.length + 0.7);
    g.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.8, color: 0x000000 });
    this.shadow = new THREE.Mesh(g, material);
    this.shadow.renderOrder = 1; // after the paint on the asphalt
    this.shadow.rotation.order = 'ZXY';
    this.root.add(this.shadow);
  }

  layContactShadow() {
    const { trackHalf, wheelbase, wheelRadius } = this.dims;
    const [fl, fr, rl, rr] = this.wheels.map((w) => w.pivot.position.y - wheelRadius);
    this.shadow.position.y = (fl + fr + rl + rr) / 4 + 0.02;
    this.shadow.rotation.x = Math.atan((rl + rr - fl - fr) / 2 / wheelbase);
    this.shadow.rotation.z = Math.atan((fl + rl - fr - rr) / 2 / (2 * trackHalf));
  }

  /** Shiny parts mirror the given surroundings instead of the bare sky. */
  setReflections({ map, intensity }) {
    const M = { ...this.materials, wheel: this.rimMaterials.rim };
    for (const name of ['wheel', 'paint', 'glass', 'frit', 'trim', 'chrome', 'headlight', 'lens', 'lamp_glass', 'tail_glass', 'rim', 'rim_dark', 'mirror', 'brake_disc']) {
      M[name].envMap = map;
      M[name].userData.shine ??= M[name].envMapIntensity;
      M[name].envMapIntensity = M[name].userData.shine * intensity;
    }
  }

  setInteriorView(on) {
    this.interior = on;
    this.showLining();
    this.shadow.visible = !on;
    this.own[0].traverse((m) => m.isMesh && m.userData.surface === 'glass' && (m.castShadow = !on)); // the sun shines into the cabin
    this.mirrors.setActive(on);
  }

  /** The back of the body panels can be seen from the seat, and through an open door. */
  showLining() {
    const on = !!this.interior || this.panels.ajar;
    this.lining.forEach((m) => (m.visible = on));
    // upholstery for who sits inside, bare dark metal under an open bonnet
    this.liningMaterial.color.set(this.interior ? this.cabin.roof : 0x1d1e20);
    this.liningMaterial.emissive.copy(this.liningMaterial.color).multiplyScalar(0.1);
  }

  /** Every frame: doors on the move. */
  update(dt) {
    this.panels.update(dt);
    this.root.updateMatrixWorld();
    this.light.follow(this.root, this.ahead);
    this.showLining();
  }

  /**
   * The panel under a ray from the camera, open or shut: its name, '' for the rest of the car, or null.
   * @param raycaster aimed in world space
   */
  panelAt(raycaster) {
    const { ray } = raycaster;
    const keep = ray.clone();
    const back = new THREE.Matrix4();
    let best = null;
    const look = (matrix, ok) => {
      ray.copy(keep);
      if (matrix) {
        // the ray goes where the panel was before it was moved
        back.copy(this.root.matrixWorld).multiply(matrix).multiply(this.root.matrixWorld.clone().invert()).invert();
        ray.applyMatrix4(back);
      }
      for (const hit of raycaster.intersectObject(this.own[0], true)) {
        const panel = hit.object.geometry.attributes.aPanel?.getX(hit.face.a) || 0;
        if (!hit.object.visible || hit.object.material.side === THREE.BackSide || !ok(panel)) continue;
        if (!best || hit.distance < best.distance) best = { distance: hit.distance, panel };
        break;
      }
    };
    this.root.updateMatrixWorld();
    const open = this.panels.items.filter((p) => p.at > 0);
    look(null, (id) => !open.some((p) => p.id === id));
    for (const p of open) look(this.panels.uniforms.uPanels.value[p.id], (id) => id === p.id);
    ray.copy(keep);
    return best && (this.panels.items.find((p) => p.id === best.panel)?.name ?? '');
  }

  /** @param dirt 0..1 all over, or {line, ahead, behind} while the car is being washed @param foam {ahead, behind} */
  setDirt(dirt, foam = null) {
    const d = typeof dirt === 'number' ? { line: 99, ahead: dirt, behind: dirt } : dirt;
    this.soil.uSoil.value.set(d.line, d.ahead, d.behind, 0);
    this.soil.uFoam.value.set(foam?.ahead || 0, foam?.behind || 0);
  }

  /** What the cabin shows; only redrawn while somebody can see it. @param now {kmh, rpm, gear, fuel, reverse, steer} */
  setGauges(now) {
    if (!this.interior) return;
    this.instruments.update({ ...now, lit: this.lit });
    if (this.rearCamera.set(now.reverse)) this.mirrors.next = this.rearCamera.item;
    this.mirrors.extra = now.reverse ? this.rearCamera.item : null;
    if (now.reverse) this.rearCamera.guide(now.steer);
  }

  /**
   * Takes the cornered rubber of the model off and puts a round tyre of the same size on.
   * @param tyres groups of the front and the rear wheel
   */
  fitTyres(tyres, id, ud, detail) {
    for (const [name, radius] of Object.entries(HIDDEN[id] || {})) {
      for (const group of [...tyres, ...this.ownRims]) {
        group.traverse((m) => m.isMesh && (m.userData.surface ?? m.material.name) === name && (m.geometry = within(m.geometry, radius) ?? m.geometry));
      }
    }
    const done = new Map();
    for (const group of tyres) {
      const old = [];
      group.traverse((m) => m.isMesh && RUBBER.has(m.userData.surface) && old.push(m));
      const parent = old[0].parent;
      const key = old[0].geometry;
      if (!done.has(key)) {
        const fit = measure(id, old);
        const { sides, tread } = tyreGeometry(fit, detail === 'high' ? 112 : 72);
        const rest = old.map((m) => within(m.geometry, 0.19)).filter(Boolean);
        done.set(key, { fit, sides, tread, rest });
        old.forEach((m) => m.geometry.dispose());
      }
      const { fit, sides, tread, rest } = done.get(key);
      for (const m of old) m.removeFromParent();
      const add = (geometry, surface, inner = false) => {
        const m = new THREE.Mesh(geometry, this.materials[surface]);
        Object.assign(m.userData, { surface, inner });
        m.castShadow = surface === 'tire';
        m.receiveShadow = true;
        parent.add(m);
      };
      for (const g of sides) add(g, 'tire');
      add(tread, 'tread');
      for (const g of rest) add(g, 'rim_dark', true); // hubs that came in the colour of the rubber
      this.bead = fit.bead;
      if (group === tyres[0]) {
        const { map, normal } = sidewallTextures(detail === 'high' ? 4096 : 2048, sizeOf(fit, ud.wheel_radius / MODEL_RADIUS, ud.tyre_width ?? 1));
        Object.assign(this.materials.tire, { map, normalMap: normal });
        this.sidewall = [map, normal];
      }
    }
  }

  /** Wheel i: steer angle (rad, + = left), height of its centre, spin angle (rad, + = rolling forward). */
  setWheelPose(i, steer, centreY, spin) {
    const w = this.wheels[i];
    w.rubber.uRubber.value.z = Math.cos(spin * w.turn);
    w.rubber.uRubber.value.w = Math.sin(spin * w.turn);
    w.pivot.position.y = centreY;
    w.pivot.rotation.y = steer;
    w.spin.rotation.x = spin * w.turn;
  }

  /** What the road does to the rubber of wheel i. @param deep metres it is pressed in @param aside metres it is pulled to the left @param air 0..1 @param worn 0..1 */
  setRubber(i, deep, aside, air, worn) {
    const { rubber, turn, k } = this.wheels[i];
    rubber.uRubber.value.x = deep / k;
    rubber.uRubber.value.y = aside * turn;
    rubber.uCarcass.value.y = 0.55 + 0.35 * (1 - air);
    rubber.uWorn.value = worn;
  }

  /**
   * The body leans on its springs, the wheels much less: they stay close to upright on the road.
   * @param rigid a beam axle at the back keeps its wheels exactly square to the road
   */
  leanWheels(rigid) {
    for (const a of [0, 2]) {
      const [l, r] = [this.wheels[a].pivot, this.wheels[a + 1].pivot];
      const slope = Math.atan((l.position.y - r.position.y) / (2 * this.dims.trackHalf));
      l.rotation.z = r.rotation.z = slope * (a && rigid ? 1 : 0.65);
    }
  }

  /** angle in radians; positive turns the rim to the left (anticlockwise as the driver sees it) */
  setSteeringWheel(angle) {
    this._q.setFromAxisAngle(this.steeringAxis, angle);
    this.steering.quaternion.copy(this._q).multiply(this.steeringBase);
  }

  setLights({ brake = false, reverse = false, left = false, right = false } = {}) {
    this.turnLamps.set(left, right);
    this.materials.taillight.emissiveIntensity = brake ? 1.9 : this.lit ? 1.05 : 0.55;
    this.materials.brake_light.emissiveIntensity = brake ? 3 : 0;
    this.materials.reverse_light.emissiveIntensity = reverse ? 1.8 : 0;
    if (this.lit) this.headlights.brake(brake);
  }

  /**
   * @param on the driver has switched the headlights on
   * @param a from atmosphere(): how dark it is, and how much of the glare can be seen
   */
  setHeadlights(on, a) {
    this.lit = on;
    this.instruments.setAir(a);
    this.wipers.dropColor.value.setScalar(a.time === 'night' ? 0.1 : a.time === 'sunset' ? 0.4 : 0.85);
    const murk = a.time === 'day' ? 0.35 : a.time === 'sunset' ? 0.6 : 1;
    this.headlights.set(a.dark, on, a.dark ? murk : 0.15);
    this.plates.light(on, a.dark);
    this.materials.headlight.emissiveIntensity = on ? 2.2 : 0.12;
    this.materials.lens.emissiveIntensity = on ? 2.2 : 0;
    this.materials.drl.emissiveIntensity = on ? 2.6 : 1.8;
    // the stand-ins for light that bounces around the cabin go down with the daylight
    const inside = a.time === 'night' ? 0.1 : a.time === 'sunset' ? 0.5 : a.weather === 'clear' ? 1 : 0.75;
    this.materials.headliner.emissiveIntensity = this.liningMaterial.emissiveIntensity = inside;
    this.materials.plain.emissiveIntensity = 0.7 * inside;
    this.materials.gauges.emissiveIntensity = a.time === 'night' ? 0.8 : 1.25;
    this.materials.screen.emissiveIntensity = a.time === 'night' ? 0.6 : 1.1;
    this.materials.climate.emissiveIntensity = this.materials.shifter.emissiveIntensity = a.time === 'night' ? 0.5 : 0.9;
    // strips of light along the band and the doors, and a little of it on what is around them
    this.materials.ambient.emissiveIntensity = a.time === 'night' ? 0.85 : a.time === 'sunset' ? 0.6 : 0.3;
    const spill = this.cabin.dials === 'digital' && a.time === 'night' ? 0.0035 : 0;
    for (const name of ['interior', 'lower', 'decor', 'seat']) this.materials[name].emissive.set(this.cabin.ambient).lerp(WHITE, 0.4).multiplyScalar(spill);
  }

  /** @param hit the dent that is new or has grown; without it the whole car is gone over */
  showDamage(damage, hit = null) {
    if (damage.hits.length) this.bodywork.shape(damage, hit);
    else this.bodywork.restore();
  }

  setTint({ color, opacity, metalness }) {
    const { glass } = this.materials;
    glass.color.set(color);
    glass.opacity = opacity;
    glass.metalness = metalness;
  }

  setPaint(color) {
    const { paint, m_wing: wing } = this.materials;
    paint.color.set(color);
    if (wing?.userData.painted) wing.color.set(color);
  }

  setRims(name, color) {
    const own = this.ownRims.find((o) => o.name === 'rim_' + name);
    const src = (own ?? this.wheelSet.getObjectByName('rim_' + name)).clone();
    if (!own) {
      src.scale.set(1.12, this.rimFit, this.rimFit);
      src.add(this.barrel());
    }
    src.traverse((m) => m.isMesh && dress(m, m.userData.surface ??= m.material.name, this.rimMaterials));
    for (const { spin } of this.wheels) {
      if (spin.rim) spin.remove(spin.rim);
      spin.rim = src.clone();
      spin.add(spin.rim);
    }
    const { rim } = this.rimMaterials;
    rim.color.set(color);
    // dark finishes are paint, the bright one is polished metal
    const { l } = rim.color.getHSL({ h: 0, s: 0, l: 0 });
    rim.metalness = l > 0.45 ? 1 : 0.7;
    rim.roughness = l > 0.45 ? 0.2 : 0.32;
  }

  /** The inside of the wheel behind a shared rim; a car's own rim has one. */
  barrel() {
    if (!this.well) {
      const g = new THREE.LatheGeometry([[0.237, 0.09], [0.224, 0.075], [0.219, -0.085], [0.236, -0.1]].map(([r, x]) => new THREE.Vector2(r, x)), 48);
      g.rotateZ(-Math.PI / 2);
      this.well = new THREE.Mesh(g, this.rimMaterials.rim_dark);
      this.well.userData.surface = 'rim_dark';
      this.well.material.side = THREE.DoubleSide;
    }
    return this.well.clone();
  }

  /** Frees what belongs to this car only; wheels and painted textures are shared. */
  dispose() {
    const own = new Set();
    for (const part of this.own) part.traverse((m) => m.isMesh && own.add(m.geometry));
    own.add(this.shadow.geometry);
    if (this.well) own.add(this.well.geometry);
    own.forEach((g) => g.dispose());
    for (const t of this.sidewall) t.dispose();
    for (const { spin } of this.wheels) spin.traverse((m) => m.isMesh && RUBBER.has(m.userData.surface) && m.material.dispose());
    for (const m of new Set([...Object.values(this.materials), ...Object.values(this.rimMaterials), this.shadow.material, this.liningMaterial, this.shadowMaterial])) m.dispose();
    this.light.dispose();
    this.plates.dispose();
    this.instruments.dispose();
    this.rearCamera.dispose();
    this.mirrors.dispose();
    this.wipers.dispose();
    this.dice.dispose();
    this.stickers.dispose();
    this.headlights.dispose();
    this.turnLamps.dispose();
  }
}
