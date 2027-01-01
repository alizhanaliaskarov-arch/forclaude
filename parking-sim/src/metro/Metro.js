// The new city put together: the ground, the river, the streets. Later stages add houses and what stands by the road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRASS_Y } from '../physics/PhysicsWorld.js';
import { Paving } from '../world/Paving.js';
import { share, shared } from '../world/ambience.js';
import { finish, fractalNoise, grassTextures, makeCanvas, noiseTexture } from '../world/textures.js';
import { layOut } from './layout.js';
import { EDGE, buildFields, buildHills } from './countryside.js';
import { HILL_GROUND, hillSoil, hillSolids } from './hill.js';
import { RIVER } from './map.js';
import { Streets, ribbon } from './Streets.js';
import { Town } from './Town.js';
import { lotSolids } from './lots.js';
import { buildLanes } from './network.js';
import { bumpsMesh } from '../city/SpeedBumps.js';

const END = 2400; // from the middle to the edge of the world
const WATER = -1.7;
const QUAY = [[0, WATER - 0.6], [0.25, 0.55], [0.75, 0.55], [0.75, -0.1]]; // from the water to the land

/** The banks of the river at a height z: [left, right]. It runs from north to south. */
function banksAt(z) {
  const p = RIVER.path.near(700, z);
  let [a, b] = [Math.max(0, p.s - 400), Math.min(RIVER.path.length, p.s + 400)];
  for (let i = 0; i < 30; i++) {
    const m = (a + b) / 2;
    if (RIVER.path.at(m).z < z) a = m;
    else b = m;
  }
  const at = RIVER.path.at(a);
  const wide = RIVER.half / Math.max(0.5, Math.cos(at.yaw));
  return [at.x - wide, at.x + wide];
}

/** Walls along the water, so that nobody drives in; not where a bridge comes down to it. */
export function quaySolids() {
  const out = [];
  for (let z = -2050; z < 2050; z += 10) {
    const [a, b] = [banksAt(z), banksAt(z + 10)];
    for (const k of [0, 1]) {
      const side = k ? 1 : -1;
      const points = [[a[k], z], [b[k], z + 10]].flatMap(([x, at]) => [x, -1, at, x + side * 0.75, -1, at, x, 0.55, at, x + side * 0.75, 0.55, at]);
      out.push({ type: 'hull', points: new Float32Array(points), x: 0, z: 0, kind: 'rail' });
    }
  }
  return out;
}

const concreteTexture = (size, anisotropy) => {
  const n = fractalNoise(size, 5, 401);
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    const v = 150 + n[i] * 62 - (i % size < 2 ? 30 : 0);
    img.data.set([v, v * 0.985, v * 0.95, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  return finish(c, anisotropy);
};

export class Metro {
  constructor(scene, quality, anisotropy) {
    this.group = new THREE.Group();
    this.group.name = 'metro';
    scene.add(this.group);
    Object.assign(this, layOut());
    const paving = (this.paving = new Paving(quality, anisotropy));
    const streets = (this.streets = new Streets(this.graph, this.where, paving));
    streets.arrows(buildLanes(this.graph).lanes);
    this.town = new Town(this.lots, quality, anisotropy, paving);
    this.group.add(this.town.group);
    paving.build(this.group);
    this.distant = [];
    for (const { kind, mesh } of paving.zones) this.fade(mesh, { asphalt: 2600, slabs: 1100, kerbs: 420 }[kind] * (quality.name === 'high' ? 1 : 0.6) || 420);
    if (quality.name !== 'high') for (const { kind, mesh } of paving.zones) if (kind === 'kerbs') mesh.castShadow = false;

    const grass = grassTextures(quality.textureSize, anisotropy);
    for (const t of [grass.map, grass.normalMap]) t.repeat.setScalar(2.5);
    // everything that lies on it wins, however far away: the lawn is pushed back a little in the depth buffer
    const lawn = new THREE.MeshStandardMaterial({ ...grass, roughness: 1, color: 0xf2e8d2, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 24 });
    const patches = noiseTexture(128, 91);
    lawn.onBeforeCompile = (sh) => {
      share(sh);
      sh.uniforms.patches = { value: patches };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D patches;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float dry = texture2D(patches, vMapUv * 0.013).r + 0.5 * texture2D(patches, vMapUv * 0.0021 + 0.3).r;
          diffuseColor.rgb *= mix(vec3(0.82, 0.92, 0.78), vec3(1.16, 1.08, 0.92), smoothstep(0.45, 1.0, dry));`);
    };
    this.ground = [];
    const lay = (geometry, name) => {
      const mesh = new THREE.Mesh(geometry, lawn);
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.ground.push(mesh);
    };
    this.lawns().forEach((g, i) => lay(g, `lawn-${i}`));
    lay(mergeGeometries(streets.banks), 'banks');
    lay(hillSoil(), 'hill');
    lay(this.town.market.soil, 'market-soil');

    this.group.add(buildHills(), buildFields(this.lots.fields));

    const rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    rubber.onBeforeCompile = share;
    const bumps = (this.humps = bumpsMesh(this.lots.humps, rubber));
    bumps.castShadow = false;
    bumps.receiveShadow = true;
    this.group.add(bumps);

    const concrete = new THREE.MeshStandardMaterial({ map: concreteTexture(quality.textureSize / 2, anisotropy), roughness: 0.92, side: THREE.DoubleSide });
    concrete.onBeforeCompile = share;
    const squares = new Map(); // so that only what is near is drawn
    for (const g of [...streets.concrete, ...this.quays()]) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      const key = `${Math.floor((min.x + max.x) / 1200)},${Math.floor((min.z + max.z) / 1200)}`;
      (squares.get(key) || squares.set(key, []).get(key)).push(g);
    }
    for (const list of squares.values()) {
      const wall = new THREE.Mesh(mergeGeometries(list), concrete);
      wall.name = 'concrete';
      wall.castShadow = wall.receiveShadow = true;
      this.group.add(wall);
    }
    this.group.add(this.water());
    this.solids = [...streets.solids, ...quaySolids(), ...lotSolids(this.lots), ...hillSolids(), ...this.town.solids];
    for (const [x, z, w, d] of [[-EDGE.x, 0, 2, 2 * END], [EDGE.x, 0, 2, 2 * END], [0, -EDGE.z, 2 * END, 2], [0, EDGE.z, 2 * END, 2]]) this.solids.push({ type: 'box', x, z, w, d, h: 30 });
  }

  /** Grass on both sides of the river, in broad strips. */
  lawns() {
    const out = [];
    const S = 40;
    for (let z0 = -END; z0 < END; z0 += 480) {
      const zs = Array.from({ length: 480 / S + 1 }, (_, i) => z0 + 480 - i * S);
      const row = (z, from, to) => Array.from({ length: 33 }, (_, i) => [from + ((to - from) * i) / 32, GRASS_Y, z]);
      const uv = (x, y, z) => [x / 10, z / 10];
      out.push(ribbon(zs.map((z) => row(z, -END, banksAt(z)[0] - 0.5)), uv), ribbon(zs.map((z) => row(z, banksAt(z)[1] + 0.5, END)), uv));
    }
    return out;
  }

  quays() {
    return [0, 1].flatMap((k) => Array.from({ length: 12 }, (_, part) => {
      const zs = Array.from({ length: 41 }, (_, i) => -END + part * 400 + i * 10);
      return ribbon(zs.map((z) => QUAY.map(([q, y]) => [banksAt(z)[k] + (k ? q : -q), y, z])));
    }));
  }

  water() {
    const rows = Array.from({ length: 121 }, (_, i) => {
      const z = END - i * 40;
      const [a, b] = banksAt(z);
      return [[a - 0.2, WATER, z], [(a + b) / 2, WATER, z], [b + 0.2, WATER, z]];
    });
    const grain = noiseTexture(128, 733);
    const m = new THREE.MeshStandardMaterial({ color: 0x173f45, roughness: 0.08, envMapIntensity: 1.2 });
    m.onBeforeCompile = (sh) => {
      share(sh);
      sh.uniforms.grain = { value: grain };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRiver;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiver = position.xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vRiver; uniform sampler2D grain; uniform float uTime;
          float swell(vec2 p) { return texture2D(grain, p * 0.05 + vec2(uTime * 0.004, -uTime * 0.02)).r + 0.4 * texture2D(grain, p * 0.19 + vec2(-uTime * 0.01, -uTime * 0.03)).r; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float h0 = swell(vRiver);
          vec2 slope = vec2(swell(vRiver + vec2(0.35, 0.0)) - h0, swell(vRiver + vec2(0.0, 0.35)) - h0);
          normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz * 0.5);`);
    };
    const mesh = new THREE.Mesh(ribbon(rows), m);
    mesh.name = 'river';
    return mesh;
  }

  /** Lights that dazzle the camera. */
  get glare() {
    return this.town.glare;
  }

  get beacons() {
    return this.town.red;
  }

  get washes() {
    return this.town.washes;
  }

  setNight(k, dark) {
    for (const w of this.washes) w.setNight(k);
    this.town.market.shop.setNight(k);
    this.town.halos.visible = dark;
  }

  get light() {
    return this.town.lampLight();
  }

  fade(object, reach) {
    object.geometry.computeBoundingBox();
    this.distant.push({ object, box: object.geometry.boundingBox, reach });
  }

  update(eye, look, time) {
    this.town.update(eye, look, time);
    for (const { object, box, reach } of this.distant) object.visible = box.distanceToPoint(eye) < reach;
    const near = Math.hypot(eye.x - HILL_GROUND.x, eye.z - HILL_GROUND.z) < 600;
    shared.uTunnel.value = near ? 1.25 : 0;
    this.town.tunnel.visible = near;
    // the ceilings of the nearest car park keep the daylight out
    const gap = ({ x, z }) => Math.hypot(eye.x - x, eye.z - z);
    const deck = this.lots.decks.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    shared.uDeckTop.value = gap(deck) < 300 ? deck.top : 0;
    if (shared.uDeckTop.value) shared.uDeck.value.set(...deck.rect);
  }
}
