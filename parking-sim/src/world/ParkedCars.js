// Cars standing in the car park. Three body types in three levels of detail; every type is drawn
// in one call, because all its surfaces are packed into a single geometry (colour, roughness and
// metalness travel in vertex attributes) and the paint colour and number plate belong to the instance.
import * as THREE from 'three';
import { share } from './ambience.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { contactShadowTexture } from '../vehicle/materials.js';
import { drawPlate, randomPlate } from '../vehicle/plates.js';
import { mirrorsSurroundings } from './Surroundings.js';
import { mulberry32 } from './random.js';

export const TYPES = ['bmw', 'landcruiser', 'mercedes']; // made by tools/traffic/make.mjs from the player's models

// colour, roughness, metalness, share of the paint colour
export const LOOK = {
  paint: [0xffffff, 0.3, 0.35, 1],
  glass: [0x0a0f14, 0.04, 0.35, 0],
  frit: [0x050506, 0.1, 0.1, 0],
  trim: [0x111214, 0.5, 0.1, 0],
  chrome: [0xd8dce0, 0.12, 1, 0],
  underbody: [0x141415, 0.92, 0, 0],
  wheelwell: [0x070707, 1, 0, 0],
  grille: [0x0d0e10, 0.42, 0.4, 0],
  plate: [0xffffff, 0.5, 0, 0],
  headlight: [0xc3cfd9, 0.06, 0.75, 0],
  drl: [0xdfe5ea, 0.25, 0.1, 0],
  taillight: [0x860b0e, 0.12, 0.1, 0],
  reverse_light: [0xb9bec3, 0.15, 0.1, 0],
  mirror: [0xc4cbd2, 0.04, 1, 0],
  amber: [0xc8661a, 0.2, 0.1, 0],
  tire: [0x171717, 0.93, 0, 0],
  rim: [0xaeb3b8, 0.3, 1, 0],
};
export const PAINTS = [
  0xe8e9ea, 0xdfe1e2, 0xa9adb1, 0x8d9297, 0x54585d, 0x2c2f33, 0x101113, 0x15171a,
  0x16365f, 0x2a5d93, 0x7a1218, 0x8f8167, 0x24402f, 0x6b3a1e, 0xc7cacc, 0x3d4247,
];

const GRID = 8; // number plates: an 8 x 32 atlas, the last cell is plain white
const ROWS = 32;
export const PLATES = GRID * ROWS - 1;
export const plateCell = (i) => [i % GRID, ROWS - 1 - Math.floor(i / GRID)];

export const COMPANY = GRID * 4; // the first ones belong to organisations

/** @param size of the picture in pixels */
export function plateAtlas(rnd, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const [w, h] = [size / GRID, size / ROWS];
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < PLATES; i++) {
    drawPlate(g, (i % GRID) * w, Math.floor(i / GRID) * h, w, h, randomPlate(rnd, { kind: i < COMPANY ? 'company' : 'private' }));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * One geometry out of the exported object: a mesh per material becomes vertex attributes.
 * `only` picks materials; `lamps` marks the rear lamps, so that they can light up.
 */
export function pack(object, extras, { only = () => true, lamps = false } = {}) {
  const parts = [];
  const color = new THREE.Color();
  object.updateWorldMatrix(true, true);
  object.traverse((m) => {
    if (!m.isMesh) return;
    let { name } = m.material;
    if (name.startsWith('mirror')) name = 'mirror';
    if (!only(name)) return;
    const [hex, rough, metal, share] = LOOK[name];
    const paint = lamps && name === 'taillight' ? -1 : lamps && (name === 'headlight' || name === 'drl') ? -2 : share;
    color.set(hex);
    const src = m.geometry;
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    g.setAttribute('position', src.attributes.position);
    g.setAttribute('normal', src.attributes.normal);
    const n = src.attributes.position.count;
    const col = new Float32Array(n * 3);
    const mat = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2).fill(-1); // -1: not a number plate
    for (let i = 0; i < n; i++) {
      color.toArray(col, i * 3);
      mat.set([rough, metal, paint], i * 3);
    }
    if (name === 'plate') {
      const p = src.attributes.position;
      for (let i = 0; i < n; i++) {
        const front = p.getZ(i) > 0;
        const [y0, y1] = front ? extras.plate_f : extras.plate_r;
        const u = (p.getX(i) + 0.26) / 0.52;
        uv[i * 2] = Math.min(0.999, Math.max(0.001, front ? u : 1 - u));
        uv[i * 2 + 1] = Math.min(0.999, Math.max(0.001, (p.getY(i) - y0) / (y1 - y0)));
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aLook', new THREE.BufferAttribute(mat, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    parts.push(g);
  });
  return mergeGeometries(parts);
}

/** Points of a coarse convex outline of the body: enough for a collision shape. */
function hullPoints(geometry, maxHalfWidth) {
  const p = geometry.attributes.position;
  const out = [];
  const seen = new Set();
  const dirs = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const y of [-1.2, -0.25, 0.25, 0.8, 2]) dirs.push([Math.sin(a), y, Math.cos(a)]);
  }
  for (const [dx, dy, dz] of dirs) {
    let best = -Infinity;
    let k = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i)) > maxHalfWidth) continue; // door mirrors fold away
      const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz;
      if (d > best) {
        best = d;
        k = i;
      }
    }
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p.getX(k), p.getY(k), p.getZ(k));
  }
  return new Float32Array(out);
}

/** One dent per instance: how deep, direction of the push, where the surface is, how far from the middle. */
const DENT = `
attribute vec4 aDent;
float dentAt(vec3 p) {
  vec2 n = vec2(sin(aDent.y), cos(aDent.y));
  float s = clamp((dot(p.xz, n) - aDent.z) / 0.95, 0.0, 1.0);
  float u = clamp(abs(p.x * n.y - p.z * n.x - aDent.w) / 0.95, 0.0, 1.0);
  float e = clamp(abs(p.y - 0.62) / 0.6, 0.0, 1.0);
  float w = (1.0 - s * s * (3.0 - 2.0 * s)) * (1.0 - u * u * (3.0 - 2.0 * u)) * (1.0 - e * e);
  return aDent.x * w * (1.0 + 0.16 * sin(p.x * 11.0) * sin(p.y * 13.0 + p.z * 4.0));
}
vec3 dented(vec3 p) { return p + vec3(sin(aDent.y), 0.0, cos(aDent.y)) * dentAt(p); }
`;

/** Standard three.js shading with roughness, metalness, paint and plate taken from attributes. */
/** 1 while the traffic drives with its lights on */
export const beams = { value: 0 };

export function makeMaterial(atlas, clearcoat, lamps = false) {
  const Material = clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new Material({ vertexColors: true, map: atlas, ...(clearcoat ? { clearcoat: 1, clearcoatRoughness: 0.04 } : {}) });
  mat.onBeforeCompile = (sh) => {
    share(sh);
    sh.uniforms.uBeams = beams;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aLook;\nattribute vec2 aCell;\n${DENT}\nvarying vec3 vLook;${lamps ? '\nattribute float aBrake;\nuniform float uBeams;\nvarying float vLit;' : ''}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv = uv.x < 0.0 ? vec2(1.0 - 0.5 / ${GRID}.0, 0.5 / ${ROWS}.0) : (uv + aCell) / vec2(${GRID}.0, ${ROWS}.0);
        vLook = vec3(aLook.xy, max(0.0, aLook.z));${lamps ? '\nvLit = aLook.z < -1.5 ? -uBeams : max(0.0, -aLook.z) * max(aBrake, 0.3 * uBeams);' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        if (aDent.x > 0.0) {
          vec3 dt = normalize(abs(normal.y) < 0.8 ? vec3(normal.z, 0.0, -normal.x) : vec3(0.0, -normal.z, normal.y));
          vec3 ds = cross(normal, dt);
          vec3 dp = dented(position);
          objectNormal = normalize(cross(dented(position + dt * 0.02) - dp, dented(position + ds * 0.02) - dp));
        }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aDent.x > 0.0) transformed = dented(position);')
      .replace('#include <color_vertex>', `vColor = mix(color, instanceColor, max(0.0, aLook.z));
        if (aDent.x > 0.0) vColor *= 1.0 - 0.45 * clamp(dentAt(position) * 7.0, 0.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLook;${lamps ? '\nvarying float vLit;' : ''}`)
      .replace('#include <emissivemap_fragment>', lamps ? 'totalEmissiveRadiance += vLit < 0.0 ? vec3(3.0, 3.2, 3.5) * -vLit : vec3(1.5, 0.02, 0.015) * vLit;' : '#include <emissivemap_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${clearcoat ? '\nmaterial.clearcoat = vLook.z;' : ''}`);
  };
  mat.customProgramCacheKey = () => `car-${clearcoat}-${lamps}`;
  mirrorsSurroundings(mat, clearcoat ? 'coat' : 'thin', 'vLook.z');
  return mat;
}

/** Collision outline and size of every type. Also used by the tests, which have no renderer. */
export function carShapes(gltf) {
  return TYPES.map((name) => {
    const extras = gltf.getObjectByName(name).userData;
    const points = hullPoints(pack(gltf.getObjectByName(name + '_far'), extras), extras.half_width + 0.02);
    return { points, length: extras.length, halfWidth: extras.half_width };
  });
}

export const carSolids = (cars, shapes) => cars.map((c) => ({ type: 'hull', points: shapes[c.type].points, x: c.x, y: c.y || 0, z: c.z, rot: c.yaw, kind: 'car' }));

export const WHOLE = [0, 0, 0, 0];

/** Dents a parked or driving car. @param at {x, z, dx, dz}: where, and the push on the player's car */
export function dent(car, at, depth) {
  if (depth < 0.01 || depth < (car.dent?.[0] || 0)) return;
  const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
  const [x, z] = [at.x - car.x, at.z - car.z];
  const local = [x * c - z * s, x * s + z * c];
  const n = [-(at.dx * c - at.dz * s), -(at.dx * s + at.dz * c)]; // the other way round for the other car
  car.dent = [depth, Math.atan2(n[0], n[1]), local[0] * n[0] + local[1] * n[1], local[0] * n[1] - local[1] * n[0]];
}

const SHADE = 100; // metres up to which a parked car throws a shadow

/** A mesh that is there for the shadow map only: in the picture itself it has no copies to draw. */
export function onlyShadow(mesh) {
  mesh.castShadow = true;
  mesh.throws = 0; // how many of its copies throw a shadow
  mesh.count = 0;
  mesh.onBeforeShadow = () => (mesh.count = mesh.throws);
  mesh.onAfterShadow = () => (mesh.count = 0);
  return mesh;
}
/** Only the copies that are drawn go to the graphics card. */
function send(mesh, count, ...lists) {
  mesh.count = count;
  mesh.visible = count > 0;
  if (count) for (const a of lists) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, count * a.itemSize);
    a.needsUpdate = true;
  }
}

export class ParkedCars {
  /** @param capacity the most cars setCars() will ever be given */
  constructor(gltf, capacity, { detail = 'high' } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'parked-cars';
    this.reach = detail === 'high' ? [20, 75] : [13, 40]; // metres up to which the fine and the middle model are used
    this.sight = detail === 'high' ? 380 : 270; // further away a car is a few pixels at best
    this.shapes = carShapes(gltf);
    const atlas = plateAtlas(mulberry32(404), detail === 'high' ? 2048 : 1024);
    const fine = makeMaterial(atlas, detail === 'high');
    const coarse = makeMaterial(atlas, false);
    this.materials = [fine, coarse];

    this.sets = TYPES.map((name) => {
      const near = gltf.getObjectByName(name);
      const mesh = (object, material) => {
        const m = new THREE.InstancedMesh(pack(object, near.userData), material, capacity);
        m.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
        m.geometry.setAttribute('aDent', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4));
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
        m.receiveShadow = true;
        m.frustumCulled = false; // the instances move between the meshes all the time
        this.group.add(m);
        return m;
      };
      const levels = [mesh(near, fine), mesh(gltf.getObjectByName(name + '_far'), coarse), mesh(gltf.getObjectByName(name + '_low'), coarse)];
      return { list: [], levels, caster: this.addCaster(levels[2].geometry, capacity) };
    });
    this.contact = this.makeContactShadows(capacity);
    this.timer = 0;
  }

  /** Replaces all cars. @param cars list of {type 0..2, x, z, y?, yaw, paint, plate} */
  setCars(cars) {
    for (const c of cars) c.dent = null;
    this.cars = cars;
    const flat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.sets.forEach((set, type) => {
      set.list = cars.filter((c) => c.type === type);
      set.list.forEach((c) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw);
        c.matrix = new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y || 0, c.z), q, new THREE.Vector3(1, 1, 1));
        c.color = new THREE.Color(c.paint);
        c.cell = plateCell(c.plate);
      });
    });
    cars.forEach((c) => {
      const { halfWidth, length } = this.shapes[c.type];
      flat.makeScale(halfWidth * 2 + 0.75, 1, length + 0.7).setPosition(0, 0.021, 0);
      c.shade = flat.clone().premultiply(c.matrix);
    });
    this.timer = 0;
    return carSolids(cars, this.shapes);
  }

  /** Throws the shadows of all cars of one type; itself invisible, and light on triangles. */
  addCaster(geometry, capacity) {
    const caster = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), capacity);
    caster.frustumCulled = false;
    this.group.add(caster);
    return onlyShadow(caster);
  }

  makeContactShadows(capacity) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.8, color: 0x000000 });
    const mesh = new THREE.InstancedMesh(g, mat, capacity);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  setReflections({ map, intensity }) {
    for (const m of this.materials) {
      m.envMap = map;
      m.envMapIntensity = intensity;
    }
  }

  /**
   * The closer a car is to the camera, the finer its model; what stands behind the camera is left out.
   * @param look unit vector the camera looks along, or null to keep all: for mirrors */
  sort(eye, look = null) {
    const flat = look ? Math.hypot(look.x, look.z) : 0;
    let shades = 0;
    for (const { list, levels, caster } of this.sets) {
      const n = [0, 0, 0];
      let throws = 0;
      for (const c of list) {
        const d = Math.hypot(c.x - eye.x, c.z - eye.z, eye.y - (c.y || 0));
        if (d > this.sight) continue;
        if (d < SHADE) {
          caster.setMatrixAt(throws++, c.matrix);
          this.contact.setMatrixAt(shades++, c.shade);
        }
        if (d > 16 && flat > 0.6 && (c.x - eye.x) * look.x + (c.z - eye.z) * look.z < 0.25 * d * flat) continue;
        const level = d < this.reach[0] ? 0 : d < this.reach[1] ? 1 : 2;
        const mesh = levels[level];
        const i = n[level]++;
        mesh.setMatrixAt(i, c.matrix);
        mesh.setColorAt(i, c.color);
        mesh.geometry.attributes.aCell.setXY(i, c.cell[0], c.cell[1]);
        mesh.geometry.attributes.aDent.setXYZW(i, ...(c.dent || WHOLE));
      }
      for (const [k, m] of levels.entries()) {
        const { aCell, aDent } = m.geometry.attributes;
        send(m, n[k], m.instanceMatrix, m.instanceColor, aCell, aDent);
      }
      send(caster, throws, caster.instanceMatrix);
      caster.throws = throws;
      caster.count = 0;
    }
    send(this.contact, shades, this.contact.instanceMatrix);
  }

  update(dt, eye, look) {
    this.timer -= dt;
    const turned = look && this.look && this.look.x * look.x + this.look.z * look.z < 0.985;
    if (this.timer > 0 && !turned && !look === !this.look) return;
    this.timer = 0.25;
    this.look = look && { x: look.x, z: look.z };
    this.sort(eye, look);
  }
}

/** Fills part of the stalls: the closer to the shop, the busier. The same seed gives the same car park. */
export function chooseParked(stalls, count, seed = 77) {
  const rnd = mulberry32(seed);
  const free = stalls;
  const rows = Math.max(...stalls.map((s) => s.row)) + 1;
  const ranked = free
    .map((s) => ({ s, k: rnd() / (1.25 - (s.row / rows) * 0.85) }))
    .sort((a, b) => a.k - b.k)
    .slice(0, count);
  return ranked.map(({ s }) => {
    const type = [0, 0, 1, 1, 2, 2, 2][Math.floor(rnd() * 7)];
    const backedIn = rnd() < 0.22;
    const forward = s.angle === Math.PI ? -1 : 1; // towards the wheel stop
    return {
      type,
      x: s.x + (rnd() - 0.5) * 0.26,
      z: s.z - forward * rnd() * 0.3,
      yaw: s.angle + (backedIn ? Math.PI : 0) + (rnd() - 0.5) * 0.05,
      paint: PAINTS[Math.floor(rnd() * PAINTS.length)],
      plate: Math.floor(rnd() * (GRID * ROWS - 1)),
    };
  });
}
