// The car you see: loads the Blender-built glTF, swaps in tuned materials, places four
// wheels and drives the moving parts (wheels, steering wheel, lamps). No physics here.
import * as THREE from 'three';
import { GaugeCluster, centreScreenTexture } from './Instruments.js';
import { Mirrors } from './Mirrors.js';

const PLATE_TEXT = 'P 707 RK';
const NO_SHADOW = new Set(['glass', 'interior', 'seat', 'gauges', 'screen', 'mirror']);

function plateTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f0';
  g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#111';
  g.lineWidth = 6;
  g.strokeRect(5, 5, 502, 102);
  g.fillStyle = '#1d4fb0';
  g.fillRect(8, 8, 46, 96);
  g.fillStyle = '#111';
  g.font = 'bold 76px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(PLATE_TEXT, 282, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function honeycombTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#060607';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#2b2d31';
  g.lineWidth = 5;
  const r = 16;
  const h = Math.sqrt(3) * r;
  for (let row = -1; row < 6; row++) {
    for (let col = -1; col < 6; col++) {
      const cx = col * r * 1.5;
      const cy = row * h + (col % 2 ? h / 2 : 0);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
      }
      g.closePath();
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** uv from a planar projection, so flat decals work on meshes exported without uvs */
function projectUV(geo, fn) {
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [u, v] = fn(p.getX(i), p.getY(i), p.getZ(i));
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function makeMaterials(paintColor, gauges) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  return {
    paint: phys({ color: paintColor, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.035 }),
    glass: phys({ color: 0x0b1117, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.86, envMapIntensity: 1.6 }),
    trim: std({ color: 0x0b0c0e, roughness: 0.38, metalness: 0.15 }),
    chrome: std({ color: 0xe2e5e9, roughness: 0.08, metalness: 1 }),
    underbody: std({ color: 0x0d0d0e, roughness: 0.95 }),
    wheelwell: std({ color: 0x070707, roughness: 1 }),
    grille: std({ color: 0xffffff, roughness: 0.45, metalness: 0.3, map: honeycombTexture() }),
    plate: std({ color: 0xffffff, roughness: 0.45, map: plateTexture() }),
    headlight: phys({ color: 0xa9b2bb, metalness: 0.85, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02 }),
    drl: std({ color: 0xffffff, emissive: 0xeaf3ff, emissiveIntensity: 1.6, roughness: 0.3 }),
    taillight: phys({ color: 0x4a0306, roughness: 0.12, clearcoat: 1, emissive: 0xff1414, emissiveIntensity: 0.35 }),
    reverse_light: phys({ color: 0xbfc4c8, roughness: 0.1, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0 }),
    interior: std({ color: 0x303338, roughness: 0.82 }),
    seat: std({ color: 0x1f1d1c, roughness: 0.9 }),
    gauges: std({ color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveMap: gauges, emissiveIntensity: 1.25 }),
    screen: std({ color: 0x000000, roughness: 0.25, emissive: 0xffffff, emissiveMap: centreScreenTexture(), emissiveIntensity: 1.1 }),
    mirror: std({ color: 0xc4cbd2, roughness: 0.03, metalness: 1 }),
    tire: std({ color: 0x161616, roughness: 0.92 }),
    rim: std({ color: 0xc9cdd2, roughness: 0.22, metalness: 1 }),
    rim_dark: std({ color: 0x2c2e31, roughness: 0.45, metalness: 0.8 }),
    brake_disc: std({ color: 0x77797c, roughness: 0.45, metalness: 1 }),
    caliper: std({ color: 0xb3241b, roughness: 0.4, metalness: 0.2 }),
  };
}

export class CarModel {
  static async load(loader, url, { paint = 0xb01822, mirrorEvery = 1 } = {}) {
    const gltf = await loader.loadAsync(url);
    return new CarModel(gltf.scene, paint, mirrorEvery);
  }

  constructor(scene, paint, mirrorEvery) {
    this.root = new THREE.Group();
    this.root.name = 'car';
    this.gauges = new GaugeCluster();
    this.materials = makeMaterials(paint, this.gauges.texture);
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
        const mat = M[name];
        if (mat) m.material = mat;
        m.castShadow = !NO_SHADOW.has(name);
        m.receiveShadow = true;
        if (name === 'plate') {
          projectUV(m.geometry, (x, y, z) =>
            z > 0 ? [(x + 0.26) / 0.52, (y - 0.285) / 0.11] : [(0.26 - x) / 0.52, (y - 0.59) / 0.11],
          );
        } else if (name === 'grille') {
          projectUV(m.geometry, (x, y) => [x * 3.2, y * 3.2]);
        } else if (name === 'gauges' || name === 'screen') {
          const [x0, x1, y0, y1] = ud[name];
          projectUV(m.geometry, (x, y) => [(x1 - x) / (x1 - x0), (y - y0) / (y1 - y0)]);
        }
      });
    };
    swap(body);
    swap(wheelSrc);
    swap(caliperSrc);
    swap(steering);
    this.root.add(body, steering);
    this.mirrors = new Mirrors(mirrorFaces, mirrorEvery);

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
      const side = new THREE.Group(); // mirrors the right-hand wheels
      if (x < 0) side.scale.x = -1;
      const spin = wheelSrc.clone();
      spin.position.set(0, 0, 0);
      const cal = caliperSrc.clone();
      cal.position.set(0, 0, 0);
      side.add(spin, cal);
      pivot.add(side);
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, rest: new THREE.Vector3(x, wheelRadius, z) });
    });
    this._q = new THREE.Quaternion();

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

  setInteriorView(on) {
    this.interior = on;
    this.lining.forEach((m) => (m.visible = on));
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
    w.spin.rotation.x = spin;
  }

  /** angle in radians; positive turns the rim to the left (anticlockwise as the driver sees it) */
  setSteeringWheel(angle) {
    this._q.setFromAxisAngle(this.steeringAxis, angle);
    this.steering.quaternion.copy(this._q).multiply(this.steeringBase);
  }

  setLights({ brake = false, reverse = false } = {}) {
    this.materials.taillight.emissiveIntensity = brake ? 2.2 : 0.35;
    this.materials.reverse_light.emissiveIntensity = reverse ? 1.8 : 0;
  }

  setPaint(color) {
    this.materials.paint.color.set(color);
  }
}
