// Draws the traffic: the models of the parked cars with turning wheels, brake lights and indicators,
// and a city bus. Every kind of car takes a handful of draw calls, however many there are.
import { here } from './here.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COMPANY, LOOK, PAINTS, PLATES, TYPES, WHOLE, beams, makeMaterial, onlyShadow, pack, plateAtlas, plateCell } from '../world/ParkedCars.js';
import { mulberry32 } from '../world/random.js';
import { glowTexture } from '../world/ambience.js';
import { contactShadowTexture } from '../vehicle/materials.js';

const WHEEL = new Set(['tire', 'rim']);
const BUS = { length: 11.6, halfWidth: 1.25, height: 3.05, radius: 0.47, axles: [3.15, -2.75], track: 1.08 };
const BUS_PAINTS = [0x1f6f8f, 0x2c7a4b, 0xc8452e];

/** Gives a plain geometry the attributes that the car material reads. */
function as(name, g) {
  const flat = g.index ? g.toNonIndexed() : g;
  const [hex, rough, metal, paint] = LOOK[name];
  const n = flat.attributes.position.count;
  const c = new THREE.Color(hex);
  const col = new Float32Array(n * 3);
  const look = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c.toArray(col, i * 3);
    look.set([rough, metal, name === 'taillight' ? -1 : name === 'headlight' || name === 'drl' ? -2 : paint], i * 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', flat.attributes.position);
  out.setAttribute('normal', flat.attributes.normal);
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aLook', new THREE.BufferAttribute(look, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(-1), 2));
  return out;
}

const boxAt = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function busBody() {
  const { length: L, halfWidth: W, height: H } = BUS;
  const r = 0.24;
  const s = new THREE.Shape();
  const [w, y0, y1] = [W - 0.06, 0.38, H];
  s.moveTo(-w, y0);
  s.lineTo(w, y0);
  s.lineTo(w, y1 - r);
  s.quadraticCurveTo(w, y1, w - r, y1);
  s.lineTo(-w + r, y1);
  s.quadraticCurveTo(-w, y1, -w, y1 - r);
  const shell = new THREE.ExtrudeGeometry(s, { depth: L - 0.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.15, bevelSegments: 3, curveSegments: 5 });
  shell.translate(0, 0, -(L - 0.3) / 2);
  const parts = [as('paint', shell)];
  const add = (name, ...b) => parts.push(as(name, boxAt(...b)));
  const e = L / 2;
  for (const k of [-1, 1]) {
    // a glass band with thin posts; two doors on the kerb side
    add('glass', k * (W - 0.005), 1.88, -0.1, 0.03, 1.06, L - 1);
    for (let z = -4.6; z < 5; z += 1.42) add('trim', k * (W + 0.005), 1.88, z, 0.03, 1.06, 0.07);
    add('trim', k * W, 0.44, 0, 0.03, 0.14, L - 0.5);
    for (const z of BUS.axles) {
      const arch = new THREE.CircleGeometry(0.6, 22, 0, Math.PI).rotateY((k * Math.PI) / 2).translate(k * (W + 0.006), 0.42, z);
      parts.push(as('wheelwell', arch));
    }
    add('mirror', k * (W + 0.16), 2.3, e - 0.12, 0.05, 0.42, 0.22);
    add('trim', k * (W + 0.1), 2.45, e - 0.2, 0.2, 0.05, 0.05);
  }
  for (const z of [4.55, 0.35]) {
    add('glass', -W - 0.012, 1.42, z, 0.03, 1.92, 1.16);
    add('trim', -W - 0.02, 1.42, z, 0.035, 1.92, 0.05);
    for (const s2 of [-1, 1]) add('trim', -W - 0.02, 1.42, z + s2 * 0.6, 0.035, 1.98, 0.05);
  }
  add('glass', 0, 1.82, e - 0.005, 2.16, 1.36, 0.04); // windscreen
  add('trim', 0, 2.72, e, 1.7, 0.3, 0.05);
  add('drl', 0, 2.72, e + 0.03, 0.5, 0.16, 0.01);
  add('glass', 0, 2.05, -e + 0.005, 1.9, 0.85, 0.04);
  add('grille', 0, 0.72, e, 1.1, 0.2, 0.05);
  add('trim', 0, 0.48, e, 2.3, 0.16, 0.08);
  add('trim', 0, 0.48, -e, 2.3, 0.16, 0.08);
  add('plate', 0, 0.62, e + 0.05, 0.52, 0.11, 0.01);
  for (const k of [-1, 1]) {
    add('headlight', k * 0.88, 0.76, e, 0.38, 0.22, 0.07);
    add('taillight', k * 1.02, 1.05, -e, 0.16, 0.55, 0.06);
  }
  add('trim', 0, H + 0.1, -2.6, 1.7, 0.24, 2.6); // air conditioning
  return mergeGeometries(parts);
}

function busWheel() {
  const R = BUS.radius;
  const tire = new THREE.CylinderGeometry(R, R, 0.3, 26).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.02, 20).rotateZ(Math.PI / 2).translate(0.15, 0, 0);
  const hub = new THREE.CylinderGeometry(R * 0.2, R * 0.26, 0.05, 10).rotateZ(-Math.PI / 2).translate(0.17, 0, 0);
  const parts = [as('tire', tire), as('rim', rim), as('trim', hub)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(as('wheelwell', boxAt(0.162, Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42, 0.004, 0.07, 0.07)));
  }
  return mergeGeometries(parts);
}

/** The front left wheel of a finished car, moved to the origin, and where the wheels sit. */
function wheelOf(object, extras) {
  const all = pack(object, extras, { only: (n) => WHEEL.has(n) }).toNonIndexed();
  const p = all.attributes.position;
  const keep = [];
  const box = new THREE.Box3();
  const rear = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    if (x < 0) continue;
    for (let k = 0; k < 3; k++) (z > 0 ? box : rear).expandByPoint(v.fromBufferAttribute(p, i + k));
    if (z > 0) keep.push(i, i + 1, i + 2);
  }
  const c = box.getCenter(new THREE.Vector3());
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(all.attributes)) {
    const arr = new Float32Array(keep.length * a.itemSize);
    keep.forEach((i, j) => arr.set(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize), j * a.itemSize));
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.translate(-c.x, -c.y, -c.z);
  return { geometry: out, radius: c.y, track: c.x, axles: [c.z, rear.getCenter(v).z] };
}

/** Kinds of cars for the simulation: the parked ones and the bus. */
export const trafficTypes = (shapes) => [
  ...shapes.map((s, i) => ({ length: s.length, halfWidth: s.halfWidth, points: s.points, weight: [4, 4, 5][i] })),
  { length: BUS.length, halfWidth: BUS.halfWidth, weight: 0.9, bus: true },
];

/** What a pair of headlights throws onto the road, seen from above; the car stands at the edge v = 1. */
function carpetTexture() {
  const [w, h] = [64, 128];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = [(x / (w - 1)) * 2 - 1, y / (h - 1)]; // v: 0 at the car, 1 far away
      const wide = 0.24 + 0.5 * v;
      const a = Math.exp(-((u / wide) ** 2) * 1.6) * Math.min(1, v * 7) * (1 - v) ** 1.2 * (1 - u ** 6);
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = 255 * Math.max(0, a);
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

export class TrafficCars {
  constructor(gltf, capacity, { detail = 'high' } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'traffic';
    this.group.visible = false;
    this.reach = detail === 'high' ? [22, 80] : [12, 42];
    const atlas = plateAtlas(mulberry32(505), detail === 'high' ? 2048 : 1024);
    const fine = makeMaterial(atlas, detail === 'high', true);
    const coarse = makeMaterial(atlas, false, true);
    this.materials = [fine, coarse];
    const instanced = (g, mat, n, extra = true) => {
      const m = new THREE.InstancedMesh(g, mat, n);
      m.frustumCulled = false;
      if (extra) {
        g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
        g.setAttribute('aDent', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
        g.setAttribute('aBrake', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.receiveShadow = true;
      }
      this.group.add(m);
      return m;
    };
    const body = { only: (n) => !WHEEL.has(n), lamps: true };
    this.sets = [...TYPES, 'bus'].map((name) => {
      if (name === 'bus') {
        const g = busBody();
        const n = Math.max(4, Math.ceil(capacity / 4));
        return {
          levels: [instanced(g, fine, n), instanced(g.clone(), coarse, n), instanced(g.clone(), coarse, n)],
          wheel: instanced(busWheel(), coarse, n * 4),
          caster: this.caster(g.clone(), n), capacity: n, ...BUS, always: true, lamp: [1.0, 0.98, 1.4, BUS.length / 2, -BUS.length / 2, 1.0],
        };
      }
      const near = gltf.getObjectByName(name);
      const w = wheelOf(near, near.userData);
      const low = pack(gltf.getObjectByName(name + '_low'), near.userData, { lamps: true });
      const e = near.userData;
      return {
        levels: [instanced(pack(near, e, body), fine, capacity), instanced(pack(gltf.getObjectByName(name + '_far'), e, body), coarse, capacity), instanced(low, coarse, capacity)],
        wheel: instanced(w.geometry, coarse, capacity * 4),
        caster: this.caster(low.clone(), capacity),
        capacity, length: e.length, halfWidth: e.half_width, radius: w.radius, track: w.track, axles: w.axles,
        lamp: e.lamp, // sideways, height in front and at the back, then how far ahead, behind and sideways at the back
      };
    });
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.contact = instanced(flat, new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.8, color: 0 }), capacity, false);
    this.contact.renderOrder = 1;
    this.blink = instanced(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff9a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }), capacity * 4, false);
    // at night: the glare of the lamps, and what the headlights throw onto the road
    const light = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o });
    this.white = instanced(new THREE.PlaneGeometry(1, 1), light({ map: glowTexture(), color: 0xe6eeff }), capacity * 2, false);
    this.red = instanced(new THREE.PlaneGeometry(1, 1), light({ map: glowTexture(), color: 0xff2414 }), capacity * 2, false);
    this.beams = instanced(flat.clone().translate(0, 0, 0.5), light({ map: carpetTexture(), color: 0xfff4dc, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), capacity, false);
    this.beams.renderOrder = 2;
    this.white.renderOrder = this.red.renderOrder = 4;
    this.glare = 0;
    this.rnd = mulberry32(31);
    this._m = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._r = new THREE.Quaternion();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this._one = new THREE.Vector3(1, 1, 1);
    this.clock = 0;
  }

  caster(geometry, n) {
    const m = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), n);
    m.frustumCulled = false;
    this.group.add(m);
    return onlyShadow(m);
  }

  setReflections({ map, intensity }) {
    for (const m of this.materials) {
      m.envMap = map;
      m.envMapIntensity = intensity;
    }
  }

  /**
   * @param on they drive with their lights on
   * @param dark 0..1, how much of the light can be seen
   * @param sight metres that one can see through the air */
  setLights(on, dark, sight = 260) {
    this.sight = Math.min(260, sight);
    beams.value = on ? 1 : 0;
    this.glare = on ? dark : 0;
    this.white.material.color.set(0xe6eeff).multiplyScalar(1.3 * dark);
    this.red.material.color.set(0xff2414).multiplyScalar(0.8 * dark);
    this.beams.material.color.set(0xfff4dc).multiplyScalar(0.2 * dark);
  }

  /** Paint and number plate for a car that has just been made. */
  dress(car) {
    const { rnd } = this;
    const list = car.bus ? BUS_PAINTS : PAINTS;
    car.color = new THREE.Color(car.paint ?? list[Math.floor(rnd() * list.length)]);
    car.cell = plateCell(Math.floor(rnd() * (car.bus ? COMPANY : PLATES)));
    car.steer = 0;
    car.nod = 0;
  }

  /** Every frame. @param alpha how far we are between the last two steps of the simulation */
  update(dt, cars, alpha, eye) {
    this.clock += dt;
    const { _m: m, _p: p, _q: q, _e: e, _one: one } = this;
    const on = this.clock % 0.72 < 0.4;
    const count = this.sets.map(() => ({ levels: [0, 0, 0], cars: 0, wheel: 0, caster: 0 }));
    let [shades, blinks, lamps, throws] = [0, 0, 0, 0];
    const wheel = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    for (const c of cars) {
      if (!c.color) this.dress(c);
      const set = this.sets[c.type];
      const n = count[c.type];
      if (n.cars >= set.capacity) continue;
      const mix = (a, b) => a + (b - a) * alpha;
      const x = mix(c.prev.x, c.x);
      const z = mix(c.prev.z, c.z);
      const yaw = c.prev.yaw + Math.atan2(Math.sin(c.yaw - c.prev.yaw), Math.cos(c.yaw - c.prev.yaw)) * alpha;
      const d = Math.hypot(x - eye.x, z - eye.z, eye.y);
      const soft = Math.min(1, dt * 5);
      const loose = c.state === 'hit';
      c.nod += ((loose ? 0 : c.a || 0) * -0.006 - c.nod) * soft; // it leans forward when it brakes
      c.steer += ((loose ? 0 : (c.turn ?? (c.path.curve || 0) * (set.axles[0] - set.axles[1]))) - c.steer) * soft;
      // a rival in a race has real springs: it is drawn just as its body stands
      if (c.q) q.copy(c.prev.q).slerp(this._r.copy(c.q), alpha);
      let lift = 0;
      if (!c.q) {
        // over a speed bump axle by axle
        const [front, rear] = set.axles.map((k) => {
          const [ax, az] = [x + Math.sin(yaw) * k, z + Math.cos(yaw) * k];
          return here.roadAt(ax, az, c.up);
        });
        lift = rear + ((front - rear) * -set.axles[1]) / (set.axles[0] - set.axles[1]);
        q.setFromEuler(e.set(c.nod + (rear - front) / (set.axles[0] - set.axles[1]), yaw, 0));
      }
      m.compose(p.set(x, c.q ? mix(c.prev.y, c.y) : lift, z), q, one);
      const level = d < this.reach[0] ? 0 : d < this.reach[1] ? 1 : 2;
      const mesh = set.levels[level];
      const i = n.levels[level]++;
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.color);
      mesh.geometry.attributes.aCell.setXY(i, ...c.cell);
      mesh.geometry.attributes.aDent.setXYZW(i, ...(c.dent || WHOLE));
      mesh.geometry.attributes.aBrake.setX(i, c.braking ? 1 : 0);
      n.cars++;
      if (d < 110) set.caster.setMatrixAt(n.caster++, m);
      if (level < 2 || set.always) {
        for (let k = 0; k < 4; k++) {
          const side = k % 2 ? -1 : 1;
          const front = k < 2;
          // the model is a left wheel; turned by half a turn it is a right one and rolls the other way
          e.set(0, (front ? c.steer : 0) + (side < 0 ? Math.PI : 0), 0);
          local.compose(p.set(side * set.track, set.radius, set.axles[front ? 0 : 1]), q.setFromEuler(e), one);
          wheel.makeRotationX((side * c.spin) / set.radius);
          local.multiply(wheel).premultiply(m);
          const j = n.wheel++;
          set.wheel.setMatrixAt(j, local);
          set.wheel.setColorAt(j, c.color);
          set.wheel.geometry.attributes.aCell.setXY(j, 0, 0);
        }
      }
      if (d < 120) {
        local.makeScale(set.halfWidth * 2 + 0.75, 1, set.length + 0.7).setPosition(0, 0.021, 0).premultiply(m);
        this.contact.setMatrixAt(shades++, local);
      }
      if (this.glare > 0 && d < this.sight) {
        const s = 0.8 + Math.min(1.2, d * 0.012);
        for (const side of [1, -1]) {
          for (const [mesh, end, size] of [[this.white, 1, s * 1.15], [this.red, -1, s * (c.braking ? 0.95 : 0.6)]]) {
            q.setFromEuler(e.set(0, (end > 0 ? 0 : Math.PI) + side * end * 0.25, 0));
            local.compose(p.set(side * set.lamp[end > 0 ? 0 : 5], set.lamp[end > 0 ? 1 : 2], set.lamp[end > 0 ? 3 : 4] + end * 0.12), q, new THREE.Vector3(size, size, size)).premultiply(m);
            mesh.setMatrixAt(lamps + (side > 0 ? 0 : 1), local);
          }
        }
        lamps += 2;
        if (d < 110) {
          local.makeScale(9, 1, 17).setPosition(0, 0.03, set.length / 2 + 0.3).premultiply(m);
          this.beams.setMatrixAt(throws++, local);
        }
      }
      if (on && d < 160 && (c.left || c.right)) {
        for (const side of [1, -1]) {
          if (!(side > 0 ? c.left : c.right)) continue;
          for (const end of [1, -1]) {
            const s = 0.34 + Math.min(0.5, d * 0.006);
            q.setFromEuler(e.set(0, (end > 0 ? 0 : Math.PI) + side * end * 0.5, 0));
            local.compose(p.set(side * (set.lamp[end > 0 ? 0 : 5] + 0.08), set.lamp[end > 0 ? 1 : 2], set.lamp[end > 0 ? 3 : 4] + end * 0.09), q, new THREE.Vector3(s, s, s)).premultiply(m);
            this.blink.setMatrixAt(blinks++, local);
          }
        }
      }
    }
    const show = (mesh, n) => {
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) return;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      for (const a of ['aCell', 'aBrake', 'aDent']) if (mesh.geometry.attributes[a]) mesh.geometry.attributes[a].needsUpdate = true;
    };
    this.sets.forEach((s, i) => {
      s.levels.forEach((l, k) => show(l, count[i].levels[k]));
      show(s.wheel, count[i].wheel);
      show(s.caster, count[i].caster);
      s.caster.throws = s.caster.count;
      s.caster.count = 0;
    });
    show(this.contact, shades);
    show(this.blink, blinks);
    show(this.white, lamps);
    show(this.red, lamps);
    show(this.beams, throws);
  }
}
