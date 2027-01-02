// What sliding tyres leave behind: dark marks on the road and smoke in the air; on grass, torn earth
// and dust; on a wet road, a little spray. Shared by the player's car and its rivals.
import * as THREE from 'three';
import { LAMP_GLSL, shared } from '../world/ambience.js';

const LIFE = 75; // seconds until a mark is gone; it begins to fade at half of that
const STEP = 0.24; // metres of one piece of a mark
const BREAK = 2.5; // a longer jump is not driving: the car was put somewhere else
const WIDTH = 0.23; // of a tyre that slides forwards, and
const LONG = 0.17; // sideways: as long as it touches the road
const PICTURE = 2.4; // metres along the road
const RUBBER = [0.012, 0.012, 0.014];
const EARTH = [0.045, 0.03, 0.016];

/**
 * Rubber on the road, across u and along v (2.4 m): ribs of the tread, long streaks that come and go,
 * ragged edges. The two shoulders press hardest.
 */
function treadTexture() {
  const [W, H] = [64, 512];
  const c = document.createElement('canvas');
  [c.width, c.height] = [W, H];
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // soft noise that closes at the end of the picture
  const noise = (nx, ny) => {
    const grid = Array.from({ length: nx * ny }, rnd);
    const mix = (p, q, t) => p + (q - p) * t * t * (3 - 2 * t);
    return (x, y) => {
      const [u, v] = [(x / W) * nx, (y / H) * ny];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const at = (m, n) => grid[(n % ny) * nx + (m % nx)];
      return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
    };
  };
  const [streak, patch, fray, grit] = [noise(32, 9), noise(3, 7), noise(1, 64), noise(64, 300)];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = Math.abs((x + 0.5) / (W / 2) - 1);
      const end = 0.9 + 0.1 * fray(x > W / 2 ? 0 : 1, y);
      const edge = Math.min(1, Math.max(0, (end - u) * 9));
      const groove = [0.17, 0.52].some((at) => Math.abs(u - at) < 0.05) ? 0.5 : 1;
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = 255 * edge * groove * (0.66 + 0.34 * u * u) * (0.45 + 0.75 * streak(x, y)) * (0.7 + 0.4 * patch(x, y)) * (0.72 + 0.28 * grit(x, y));
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** One ragged ball of smoke: many soft spots, thinner at the rim. */
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const [a, d] = [rnd() * Math.PI * 2, Math.sqrt(rnd()) * 36];
    const r = 10 + rnd() * 16;
    const [x, y] = [64 + Math.cos(a) * d, 64 + Math.sin(a) * d];
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    const grey = 120 + Math.round(rnd() * 135);
    f.addColorStop(0, `rgba(${grey},${grey},${grey},.2)`);
    f.addColorStop(1, `rgba(${grey},${grey},${grey},0)`);
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

class Marks {
  constructor(count) {
    this.count = count;
    const geo = new THREE.BufferGeometry();
    const add = (name, size) => {
      const a = new THREE.BufferAttribute(new Float32Array(count * 4 * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    [this.position, this.uv, this.color, this.born] = [add('position', 3), add('uv', 2), add('color', 4), add('aBorn', 1)];
    const index = new Uint32Array(count * 6);
    for (let i = 0; i < count; i++) index.set([0, 2, 1, 1, 2, 3].map((k) => k + i * 4), i * 6);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.now = { value: 0 };
    const material = new THREE.MeshBasicMaterial({ map: treadTexture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uNow = this.now;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBorn; uniform float uNow; varying float vFade; varying vec2 vRoad;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFade = 1.0 - smoothstep(${(LIFE / 2).toFixed(1)}, ${LIFE.toFixed(1)}, uNow - aBorn);\nvRoad = position.xz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying float vFade; varying vec2 vRoad;
float mHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 23421.631); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // the stones of the asphalt stand out of the rubber; from afar they melt into one
            vec2 at = vRoad * 110.0;
            float near = 1.0 - smoothstep(0.25, 0.9, max(length(dFdx(at)), length(dFdy(at))));
            float stone = mHash(floor(at));
            diffuseColor.a *= vFade * mix(1.0, 0.55 + 0.75 * stone, near);
          }`);
    };
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.clear();
  }

  clear() {
    this.next = this.used = 0;
    this.last = 0; // when the newest mark was made
    this.mesh.geometry.setDrawRange(0, 0);
    this.mesh.visible = false;
  }

  /** A piece between two cross sections {l: [x, y, z], r, v (metres), a (darkness), earth}. */
  piece(p, q) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    this.used = Math.max(this.used, i + 1);
    [p.l, p.r, q.l, q.r].forEach((at, k) => {
      const e = k < 2 ? p : q;
      this.position.setXYZ(i * 4 + k, ...at);
      this.uv.setXY(i * 4 + k, k % 2, e.v / PICTURE);
      this.color.setXYZW(i * 4 + k, ...(e.earth ? EARTH : RUBBER), e.a);
      this.born.setX(i * 4 + k, this.now.value);
    });
    for (const a of [this.position, this.uv, this.color, this.born]) {
      a.addUpdateRange(i * 4 * a.itemSize, 4 * a.itemSize); // only what is new goes to the graphics card
      a.needsUpdate = true;
    }
    this.mesh.geometry.setDrawRange(0, this.used * 6);
    this.last = this.now.value;
    this.mesh.visible = true;
  }

  update(dt) {
    this.now.value += dt;
    if (this.mesh.visible && this.now.value - this.last > LIFE) this.clear();
  }
}

class Smoke {
  constructor(count) {
    this.count = count;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 2, 1, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); // x, y, z, size
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); // opacity, turn, dust
    for (const a of [this.place, this.look]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPlace', this.place);
    geo.setAttribute('aLook', this.look);
    geo.instanceCount = 0;
    this.uniforms = {
      map: { value: puffTexture() }, tone: { value: new THREE.Color(1, 1, 1) }, haze: { value: new THREE.Color() }, reach: { value: new THREE.Vector2(200, 2000) },
      inside: { value: 0 }, lampMap: shared.lampMap, uLamps: shared.uLamps, uTunnel: shared.uTunnel, uWorld: shared.uWorld,
    };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: `
        ${LAMP_GLSL}
        attribute vec4 aPlace; attribute vec3 aLook;
        uniform float inside;
        varying vec2 vUv; varying float vA, vHeight, vFar, vDust; varying vec3 vLamp;
        void main() {
          float c = cos(aLook.y), s = sin(aLook.y);
          vUv = position.xy * 0.5 + 0.5;
          vec4 p = viewMatrix * vec4(aPlace.xyz, 1.0);
          p.xy += mat2(c, s, -s, c) * position.xy * aPlace.w;
          vFar = -p.z;
          vHeight = (vec4(p.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).y;
          // nothing drifts through the cabin or right over the lens
          vA = aLook.x * smoothstep(mix(0.5, 2.2, inside), mix(2.5, 4.5, inside), vFar);
          vDust = aLook.z;
          vLamp = lampLight(aPlace.xyz);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 tone, haze; uniform vec2 reach;
        varying vec2 vUv; varying float vA, vHeight, vFar, vDust; varying vec3 vLamp;
        void main() {
          vec4 t = texture2D(map, vUv);
          float a = t.a * vA * smoothstep(0.0, 0.3, vHeight);
          if (a < 0.006) discard;
          vec3 c = (tone + vLamp * 0.55) * (0.45 + 0.7 * t.r) * mix(vec3(1.0), vec3(0.62, 0.5, 0.34), vDust);
          gl_FragColor = vec4(mix(c, haze, smoothstep(reach.x, reach.y, vFar)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.puffs = Array.from({ length: count }, () => ({ age: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, twist: 0, a: 0, grow: 1, dust: 0 }));
    this.next = 0;
    this.limit = count;
    this.clear();
  }

  clear() {
    for (const p of this.puffs) p.age = p.life;
    this.mesh.visible = false;
  }

  /** @param at {x, y, z} @param rub 0..1 @param push [x, z] metres per second @param kind 'smoke', 'dust' or 'spray' */
  puff(at, rub, push, kind) {
    const p = this.puffs[this.next];
    this.next = (this.next + 1) % this.limit;
    const rnd = () => Math.random() - 0.5;
    const spray = kind === 'spray';
    p.age = 0;
    p.life = (spray ? 0.55 : 1.5 + rub * 1.1) * (0.8 + Math.random() * 0.4);
    [p.x, p.y, p.z] = [at.x + rnd() * 0.25, at.y + 0.14, at.z + rnd() * 0.25];
    [p.vx, p.vy, p.vz] = [push[0] + rnd() * 0.9, (spray ? 1.1 : 0.45) + Math.random() * 0.45, push[1] + rnd() * 0.9];
    p.turn = Math.random() * 6.3;
    p.twist = rnd() * 1.2;
    p.a = { smoke: 0.44, dust: 0.36, spray: 0.24 }[kind] * (0.3 + 0.7 * rub);
    p.grow = spray ? 0.8 : 1.1 + 1.1 * rub;
    p.dust = +(kind === 'dust');
    this.mesh.visible = true;
  }

  update(dt) {
    if (!this.mesh.visible || !dt) return;
    let n = 0;
    for (const p of this.puffs) {
      if ((p.age += dt) >= p.life) continue;
      const t = p.age / p.life;
      const slow = Math.exp(-1.5 * dt);
      p.vx = p.vx * slow + 0.35 * (1 - slow); // the wind takes it along
      p.vz *= slow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.turn += p.twist * dt;
      this.place.setXYZW(n, p.x, p.y, p.z, 0.24 + p.grow * Math.sqrt(t));
      this.look.setXYZ(n, p.a * Math.min(1, t * 9) * (1 - t) ** 1.4, p.turn, p.dust);
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.place.needsUpdate = this.look.needsUpdate = true;
    this.mesh.visible = n > 0;
  }
}

export class TyreTrails {
  /** @param size {marks, puffs, rate}: how many pieces and puffs, and puffs per second and wheel @param soft (x, z) => is there grass? */
  constructor({ marks, puffs, rate }, soft) {
    this.marks = new Marks(marks);
    this.smoke = new Smoke(puffs);
    this.rate = rate;
    this.soft = soft;
    this.wet = 0;
    this.trail = new Map(); // of each car: the last cross section and the time to the next puff, for four wheels
    this.group = new THREE.Group();
    this.group.name = 'tyre trails';
    this.group.add(this.marks.mesh, this.smoke.mesh);
  }

  clear() {
    this.trail.clear();
    this.marks.clear();
    this.smoke.clear();
  }

  /** Fewer puffs, for a device that cannot keep up. @returns whether there was anything to save */
  lighten() {
    if (this.smoke.limit <= 30) return false;
    this.smoke.limit = 30;
    this.smoke.next = 0;
    this.rate = 7;
    return true;
  }

  /** @param a the air, from atmosphere() */
  setAir(a) {
    this.wet = a.rain ? 1 : 0;
    const { tone, haze, reach } = this.smoke.uniforms;
    const light = 0.09 * a.sun + 0.42 * a.env * (a.time === 'day' ? 1 : a.time === 'sunset' ? 0.45 : 0.17) * (a.weather === 'clear' ? 1 : 0.8);
    tone.value.setRGB(...a.color).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(light);
    haze.value.set(a.haze);
    reach.value.set(a.near, a.far);
  }

  /** After each physics step. @param sims VehiclePhysics of every car that can slide */
  step(dt, sims) {
    for (const sim of sims) {
      const { rub, at, over } = sim.tyres;
      let own = this.trail.get(sim);
      if (!own) {
        if (!sim.tyres.most) continue;
        this.trail.set(sim, (own = [0, 1, 2, 3].map(() => ({ from: null, wait: 0, v: 0 }))));
      }
      const v = sim.body.linvel();
      const yaw = sim.pose().yaw;
      for (let i = 0; i < 4; i++) {
        const o = own[i];
        const p = at[i];
        if (!p || rub[i] < 0.05) {
          o.from = null;
          continue;
        }
        const earth = this.soft(p.x, p.z);
        this.draw(o, p, rub[i], v, yaw, earth);
        o.wait -= dt;
        if (rub[i] > 0.32 && o.wait <= 0) {
          o.wait = (0.7 + Math.random() * 0.6) / (this.rate * (0.35 + 0.65 * rub[i]));
          const back = over[i] * -0.16; // a spinning wheel throws it backwards
          this.smoke.puff(p, rub[i], [v.x * 0.22 + Math.sin(yaw) * back, v.z * 0.22 + Math.cos(yaw) * back], this.wet ? 'spray' : earth ? 'dust' : 'smoke');
        }
      }
    }
    for (const sim of this.trail.keys()) if (!sims.includes(sim)) this.trail.delete(sim);
  }

  draw(o, p, rub, v, yaw, earth) {
    const a = Math.min(1, 0.12 + rub * 0.95) * (earth ? 0.7 : this.wet ? 0.3 : 0.86);
    const [dx, dz] = o.from ? [p.x - o.from.x, p.z - o.from.z] : [v.x, v.z];
    const d = Math.hypot(dx, dz);
    if (o.from && d < STEP && o.from.earth === earth) return;
    // the first piece begins thin; across is square to the way of the wheel
    const [ux, uz] = d > 0.05 ? [dx / d, dz / d] : [Math.sin(yaw), Math.cos(yaw)];
    const y = p.y + 0.012;
    const along = Math.abs(ux * Math.sin(yaw) + uz * Math.cos(yaw));
    const half = (WIDTH * along + LONG * (1 - along)) / 2;
    const to = { x: p.x, z: p.z, l: [p.x + uz * half, y, p.z - ux * half], r: [p.x - uz * half, y, p.z + ux * half], v: 0, a, earth };
    if (o.from && d < BREAK && o.from.earth === earth) {
      to.v = o.from.v + d;
      this.marks.piece(o.from, to);
    } else to.a = 0;
    o.from = to;
  }

  /** Once per frame. */
  update(dt, inside) {
    this.smoke.uniforms.inside.value = inside ? 1 : 0;
    this.marks.update(dt);
    this.smoke.update(dt);
  }
}
