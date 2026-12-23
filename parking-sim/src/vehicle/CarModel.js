// The car you see: loads the Blender-built glTF, swaps in tuned materials, places four
// wheels and drives the moving parts (wheels, steering wheel, lamps). No physics here.
import * as THREE from 'three';
import { GaugeCluster, centreScreenTexture } from './Instruments.js';
import { Headlights } from './Headlights.js';
import { Mirrors } from './Mirrors.js';
import { Wipers } from './Wipers.js';
import { Bodywork, wearable } from './bodywork.js';
import { carMaterials, contactShadowTexture, dress, projectUV } from './materials.js';

const PLATE_TEXT = 'P 707 RK';
const MODEL_RADIUS = 0.335; // the wheels are modelled for this size
let wheels = null; // the same for all cars, loaded once
let screen = null; // picture on the centre screen, too

export class CarModel {
  /** @param look from lookOf() in specs.js */
  static async load(loader, url, look, detail = 'high') {
    wheels ??= loader.loadAsync(url.replace(/[^/]+$/, 'wheels.glb')).catch((err) => {
      wheels = null; // so that the next attempt asks again
      throw err;
    });
    const [gltf, set] = await Promise.all([loader.loadAsync(url), wheels]);
    return new CarModel(gltf.scene, set.scene, look, detail);
  }

  constructor(scene, wheelSet, look, detail) {
    this.root = new THREE.Group();
    this.root.name = 'car';
    this.gauges = new GaugeCluster();
    screen ??= centreScreenTexture();
    this.materials = carMaterials(look.paint, { plate: PLATE_TEXT, detail, gauges: this.gauges.texture, screen });
    const M = this.materials;
    wearable(M);

    const body = scene.getObjectByName('body');
    const tyreSrc = wheelSet.getObjectByName('tyre').clone();
    const caliperSrc = wheelSet.getObjectByName('caliper').clone();
    this.wheelSet = wheelSet;
    // the rims have their own metal: its colour is the player's choice, the trim inside the car stays
    this.rimMaterials = { ...M, rim: M.rim.clone(), trim: M.trim };
    const steering = scene.getObjectByName('steering_wheel');
    const ud = body.userData;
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
        let { name } = m.material;
        if (name.startsWith('mirror_')) {
          mirrorFaces[name.slice(7)] = m;
          name = 'mirror';
          m.geometry.computeBoundingBox();
          const { min, max } = m.geometry.boundingBox;
          projectUV(m.geometry, (x, y) => [(x - min.x) / (max.x - min.x), (y - min.y) / (max.y - min.y)]);
        }
        m.userData.surface = name;
        dress(m, name, M, ud);
      });
    };
    swap(body);
    swap(tyreSrc);
    swap(caliperSrc);
    swap(steering);
    this.root.add(body, steering);
    this.own = [body, steering];
    const part = (name) => {
      let found = null;
      body.traverse((m) => m.isMesh && m.userData.surface === name && (found ??= m));
      return found;
    };
    this.wipers = new Wipers(part('trim'), part('glass'), M.trim);
    M.glass.userData.uniforms = this.wipers.uniforms;
    this.bodywork = new Bodywork(body);
    this.wipers.drops.geometry = part('glass').geometry; // that has just been cut finer
    this.headlights = new Headlights(this.root, part('headlight').geometry, part('taillight').geometry, detail === 'high' ? 1024 : 0);
    this.lit = false;
    this.mirrors = new Mirrors(mirrorFaces, ud, detail === 'low' ? 2 : 1);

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
      hub.scale.set(1, k, k);
      spin.add(tyreSrc.clone());
      hub.add(spin);
      const cal = caliperSrc.clone();
      cal.scale.set(right ? -1 : 1, k, k); // mirrored, so it stays behind the axle
      pivot.add(hub, cal);
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, turn: right ? -1 : 1 });
    });
    this._q = new THREE.Quaternion();
    this.addContactShadow();
    this.setRims(look.rim, look.rimColor);
    this.setTint(look.tint);

    // from the driver's seat you see the back of the body panels: a grey lining, shown on demand
    // (a little light of its own stands in for what bounces around the cabin)
    const lining = new THREE.MeshStandardMaterial({ color: 0x83878d, roughness: 1, emissive: 0x24272b, side: THREE.BackSide });
    this.liningMaterial = lining;
    this.lining = [];
    const panels = [];
    body.traverse((m) => m.isMesh && (m.material === M.paint || m.material === M.trim) && panels.push(m));
    for (const m of panels) {
      const inside = new THREE.Mesh(m.geometry, lining);
      inside.visible = false;
      m.add(inside);
      this.lining.push(inside);
    }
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
    for (const name of ['wheel', 'paint', 'glass', 'frit', 'trim', 'chrome', 'headlight', 'lamp_glass', 'tail_glass', 'rim', 'rim_dark', 'mirror', 'brake_disc']) {
      M[name].envMap = map;
      M[name].userData.shine ??= M[name].envMapIntensity;
      M[name].envMapIntensity = M[name].userData.shine * intensity;
    }
  }

  setInteriorView(on) {
    this.interior = on;
    this.lining.forEach((m) => (m.visible = on));
    this.shadow.visible = !on;
    this.mirrors.setActive(on);
  }

  /** The dials are only redrawn while somebody can see them. */
  setGauges(kmh, rpm, gear) {
    if (this.interior) this.gauges.update(kmh, rpm, gear);
  }

  /** Wheel i: steer angle (rad, + = left), height of its centre, spin angle (rad, + = rolling forward). */
  setWheelPose(i, steer, centreY, spin) {
    const w = this.wheels[i];
    w.pivot.position.y = centreY;
    w.pivot.rotation.y = steer;
    w.spin.rotation.x = spin * w.turn;
  }

  /** angle in radians; positive turns the rim to the left (anticlockwise as the driver sees it) */
  setSteeringWheel(angle) {
    this._q.setFromAxisAngle(this.steeringAxis, angle);
    this.steering.quaternion.copy(this._q).multiply(this.steeringBase);
  }

  setLights({ brake = false, reverse = false } = {}) {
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
    this.wipers.dropColor.value.setScalar(a.time === 'night' ? 0.1 : a.time === 'sunset' ? 0.4 : 0.85);
    const murk = a.time === 'day' ? 0.35 : a.time === 'sunset' ? 0.6 : 1;
    this.headlights.set(a.dark, on, a.dark ? murk : 0.15);
    this.materials.headlight.emissiveIntensity = on ? 3.2 : 0.12;
    this.materials.drl.emissiveIntensity = on ? 2.6 : 1.8;
    // the stand-ins for light that bounces around the cabin go down with the daylight
    const inside = a.time === 'night' ? 0.1 : a.time === 'sunset' ? 0.5 : a.weather === 'clear' ? 1 : 0.75;
    this.materials.headliner.emissiveIntensity = this.liningMaterial.emissiveIntensity = inside;
    this.materials.gauges.emissiveIntensity = a.time === 'night' ? 0.8 : 1.25;
    this.materials.screen.emissiveIntensity = a.time === 'night' ? 0.6 : 1.1;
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
    this.materials.paint.color.set(color);
  }

  setRims(name, color) {
    const src = this.wheelSet.getObjectByName('rim_' + name).clone();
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

  /** Frees what belongs to this car only; wheels and painted textures are shared. */
  dispose() {
    const own = new Set();
    for (const part of this.own) part.traverse((m) => m.isMesh && own.add(m.geometry));
    own.add(this.shadow.geometry);
    own.forEach((g) => g.dispose());
    for (const m of new Set([...Object.values(this.materials), ...Object.values(this.rimMaterials), this.shadow.material, this.liningMaterial])) m.dispose();
    this.gauges.texture.dispose();
    this.mirrors.dispose();
    this.wipers.dispose();
    this.headlights.dispose();
  }
}
