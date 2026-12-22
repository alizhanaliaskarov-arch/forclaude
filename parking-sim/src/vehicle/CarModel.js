// The car you see: loads the Blender-built glTF, swaps in tuned materials, places four
// wheels and drives the moving parts (wheels, steering wheel, lamps). No physics here.
import * as THREE from 'three';
import { GaugeCluster, centreScreenTexture } from './Instruments.js';
import { Mirrors } from './Mirrors.js';
import { carMaterials, contactShadowTexture, dress, projectUV } from './materials.js';

const PLATE_TEXT = 'P 707 RK';

export class CarModel {
  static async load(loader, url, { paint = 0xb01822, detail = 'high' } = {}) {
    const gltf = await loader.loadAsync(url);
    return new CarModel(gltf.scene, paint, detail);
  }

  constructor(scene, paint, detail) {
    this.root = new THREE.Group();
    this.root.name = 'car';
    this.gauges = new GaugeCluster();
    this.materials = carMaterials(paint, { plate: PLATE_TEXT, detail, gauges: this.gauges.texture, screen: centreScreenTexture() });
    const M = this.materials;

    const body = scene.getObjectByName('body');
    const wheelSrc = scene.getObjectByName('wheel');
    const caliperSrc = scene.getObjectByName('caliper');
    const steering = scene.getObjectByName('steering_wheel');
    const ud = body.userData;
    this.dims = {
      length: ud.length,
      wheelbase: ud.wheelbase,
      wheelRadius: ud.wheel_radius,
      trackHalf: ud.track_half,
      frontAxleZ: ud.length / 2 - ud.front_axle,
    };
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
        dress(m, name, M, ud);
      });
    };
    swap(body);
    swap(wheelSrc);
    swap(caliperSrc);
    swap(steering);
    this.root.add(body, steering);
    this.mirrors = new Mirrors(mirrorFaces, detail === 'low' ? 2 : 1);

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
      const spin = wheelSrc.clone();
      spin.position.set(0, 0, 0);
      hub.add(spin);
      const cal = caliperSrc.clone();
      cal.position.set(0, 0, 0);
      if (right) cal.scale.x = -1; // mirrored, so it stays behind the axle
      pivot.add(hub, cal);
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, turn: right ? -1 : 1 });
    });
    this._q = new THREE.Quaternion();
    this.addContactShadow();

    // from the driver's seat you see the back of the body panels: a grey lining, shown on demand
    // (a little light of its own stands in for what bounces around the cabin)
    const lining = new THREE.MeshStandardMaterial({ color: 0x83878d, roughness: 1, emissive: 0x24272b, side: THREE.BackSide });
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
    const M = this.materials;
    for (const name of ['paint', 'glass', 'frit', 'trim', 'chrome', 'headlight', 'lamp_glass', 'tail_glass', 'rim', 'rim_dark', 'mirror', 'brake_disc']) {
      M[name].envMap = map;
      M[name].envMapIntensity *= intensity;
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
    this.materials.taillight.emissiveIntensity = brake ? 1.5 : 0.55;
    this.materials.brake_light.emissiveIntensity = brake ? 3 : 0;
    this.materials.reverse_light.emissiveIntensity = reverse ? 1.8 : 0;
  }

  setPaint(color) {
    this.materials.paint.color.set(color);
  }
}
