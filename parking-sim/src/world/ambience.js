// What all materials have to know about the hour and the weather. Hundreds of street lamps are far too
// many for real light sources, so their light is painted once onto a map of the town (seen from above),
// and every standard material reads it at its own place in the world: the road, the houses, and the
// cars that drive from one pool of light into the next.
import * as THREE from 'three';
import { REGIONS, REGION_GLSL, TALL } from './regions.js';

const SIZE = 1024;
const REACH = 21;

let sources = [];
const roofs = [];

/** There is a roof above this circle (the tunnel): the sky does not light it. */
export function roofOver(x, z, r) {
  roofs.push({ x, z, r });
}

/** Something that lights up the ground below at night. @param power 1 = a street lamp @param h height above the ground */
export function shine(x, z, { power = 1, h = 8, color = [1, 0.76, 0.47] } = {}) {
  sources.push({ x, z, power, h, color });
}

/** Collects the lights that `fn` puts up instead of adding them to the first city. */
export function lightsOf(fn) {
  const own = sources;
  const mine = (sources = []);
  fn();
  sources = own;
  return mine;
}

/** The light on the ground, stored as its square root: fine steps in the dark. */
function paintLampMap(sources, roofs, REGIONS, SIZE, rows) {
  const light = new Float32Array(SIZE * rows * 3);
  const open = new Uint8Array(SIZE * rows).fill(255);
  for (const { x0, z0, w, d, v0, v1 } of REGIONS) {
    const [top, low] = [Math.round(v0 * rows), Math.round(v1 * rows)];
    const [mx, mz] = [w / SIZE, d / (low - top)];
    const [rx, rz] = [Math.ceil(REACH / mx), Math.ceil(REACH / mz)];
    for (const s of roofs) {
      const [cx, cz] = [(s.x - x0) / mx, (s.z - z0) / mz + top];
      for (let j = Math.max(top, Math.floor(cz - s.r / mz)); j <= Math.min(low - 1, cz + s.r / mz); j++) {
        for (let i = Math.max(0, Math.floor(cx - s.r / mx)); i <= Math.min(SIZE - 1, cx + s.r / mx); i++) {
          const d = Math.hypot((i + 0.5 - cx) * mx, (j + 0.5 - cz) * mz);
          open[j * SIZE + i] = Math.min(open[j * SIZE + i], 255 * Math.min(1, Math.max(0, d - s.r + 1.2)));
        }
      }
    }
    for (const s of sources) {
      const [cx, cz] = [(s.x - x0) / mx, (s.z - z0) / mz + top];
      for (let j = Math.max(top, Math.floor(cz) - rz); j <= Math.min(low - 1, cz + rz); j++) {
        for (let i = Math.max(0, Math.floor(cx) - rx); i <= Math.min(SIZE - 1, cx + rx); i++) {
          const d2 = ((i + 0.5 - cx) * mx) ** 2 + ((j + 0.5 - cz) * mz) ** 2;
          const edge = 1 - Math.min(1, d2 / REACH ** 2);
          const v = (s.power * edge * edge) / (1 + d2 / (s.h * s.h * 0.75)) ** 1.6;
          const k = (j * SIZE + i) * 3;
          for (let c = 0; c < 3; c++) light[k + c] += v * s.color[c];
        }
      }
    }
  }
  const data = new Uint8Array(SIZE * rows * 4);
  for (let i = 0; i < SIZE * rows; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = 255 * Math.min(1, Math.sqrt(light[i * 3 + c] / 2.5));
    data[i * 4 + 3] = open[i];
  }
  const t = new THREE.DataTexture(data, SIZE, rows);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const dark = new THREE.DataTexture(new Uint8Array(4), 1, 1);
dark.needsUpdate = true;

/** Shared by reference: a change here reaches every material. */
export const shared = {
  lampMap: { value: dark },
  uWorld: { value: new THREE.Vector4() }, // x0, z0, 1/w, 1/d of a world with a picture of its own; z = 0: the first city
  uLamps: { value: 0 }, // how bright the street lamps are
  uWindows: { value: 0 }, // share of the windows with a light behind them
  uNight: { value: 0 }, // 1 = signs and shop windows are what lights the street
  uWet: { value: 0 },
  uRain: { value: 0 },
  uTime: { value: 0 },
  uDeck: { value: new THREE.Vector4() }, // the car park with floors nearby: x0, z0, x1, z1
  uDeckTop: { value: 0 }, // height of its open top floor; 0 = none is near
  uTunnel: { value: 0 }, // how bright the lamps of the tunnel are; 0 = it is far away
};

/** Call this once the town stands. */
export function lightTheLamps() {
  shared.lampMap.value = paintLampMap(sources, roofs, REGIONS, SIZE, SIZE * TALL);
}

/** The same for another world. @param area {x0, z0, w, d} @returns what useWorld() takes */
export function worldLight(lights, covered, { x0, z0, w, d }, size) {
  const rows = Math.round((size * d) / w);
  return { map: paintLampMap(lights, covered, [{ x0, z0, w, d, v0: 0, v1: 1 }], size, rows), area: new THREE.Vector4(x0, z0, 1 / w, 1 / d) };
}

let first = null;
/** Switches the light to another world, or with null back to the first city. */
export function useWorld(world) {
  first ||= { map: shared.lampMap.value, area: new THREE.Vector4() };
  const { map, area } = world || first;
  shared.lampMap.value = map;
  shared.uWorld.value.copy(area);
}

/** Gives a compiled material the shared numbers. Own `onBeforeCompile` functions have to call it, too. */
export function share(sh) {
  Object.assign(sh.uniforms, shared);
}
THREE.MeshStandardMaterial.prototype.onBeforeCompile = share;

export const LAMP_GLSL = `
uniform sampler2D lampMap;
uniform float uLamps;
uniform float uTunnel;
uniform vec4 uDeck;
uniform float uDeckTop;
${REGION_GLSL}vec3 lampLight(vec3 p) {
  if (uLamps <= 0.0) return vec3(0.0);
  vec2 at = regionAt(p.xz);
  if (at.x < 0.0) return vec3(0.0);
  vec3 c = texture2D(lampMap, at).rgb;
  return c * c * 2.5 * uLamps * smoothstep(11.0, 6.0, p.y);
}
`;

const { ShaderChunk } = THREE;
ShaderChunk.lights_pars_begin += `
#ifdef STANDARD
${LAMP_GLSL}
// where this pixel is in the world
vec3 placeInWorld(vec3 toEye) { return cameraPosition - (vec4(toEye, 0.0) * viewMatrix).xyz; }
#endif
`;
ShaderChunk.lights_fragment_maps += `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
  if (uTunnel > 0.0) {
    vec3 here = placeInWorld(vViewPosition);
    vec2 roofAt = regionAt(here.xz);
    float roof = here.y < 7.9 && roofAt.x >= 0.0 ? 1.0 - texture2D(lampMap, roofAt).a : 0.0;
    if (roof > 0.0) {
      float up = (vec4(geometryNormal, 0.0) * viewMatrix).y;
      iblIrradiance *= 1.0 - 0.9 * roof;
      irradiance += roof * uTunnel * vec3(1.0, 0.9, 0.72) * (0.8 + 0.35 * up);
      #ifdef RE_IndirectSpecular
      radiance = mix(radiance, vec3(0.3, 0.27, 0.22) * uTunnel, 0.85 * roof);
      #endif
    }
  }
  if (uDeckTop > 0.0) {
    vec3 here = placeInWorld(vViewPosition);
    vec2 rim = min(here.xz - uDeck.xy, uDeck.zw - here.xz);
    float deep = min(rim.x, rim.y); // metres from the open sides
    if (deep > -0.05 && here.y < uDeckTop + 6.0) {
      float up = (vec4(geometryNormal, 0.0) * viewMatrix).y;
      if (here.y < uDeckTop - 0.02) {
        float roof = smoothstep(-2.0, 8.0, deep);
        iblIrradiance *= 1.0 - 0.72 * roof;
        irradiance += roof * vec3(1.0, 0.94, 0.82) * (0.95 + 0.1 * up);
        #ifdef RE_IndirectSpecular
        radiance = mix(radiance, vec3(0.34, 0.32, 0.28), 0.6 * roof);
        #endif
      } else irradiance += uLamps * vec3(1.0, 0.8, 0.55) * (0.7 + 0.5 * up);
    }
  }
  if (uLamps > 0.0) {
    vec3 lampSide = (vec4(geometryNormal, 0.0) * viewMatrix).xyz;
    // a wall is lit by what stands in front of it, not by the lamp behind the house
    vec3 fromLamps = lampLight(placeInWorld(vViewPosition) + vec3(lampSide.x, 0.0, lampSide.z) * 2.2);
    irradiance += fromLamps * (0.45 + 0.55 * lampSide.y) * 5.2;
  }
#endif
`;

/** A soft round spot of light, for the glare around lamps. */
let spot = null;
export function glowTexture() {
  if (spot) return spot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const f = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  for (const [at, a] of [[0, 1], [0.12, 0.72], [0.3, 0.24], [0.6, 0.06], [1, 0]]) f.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  return (spot = new THREE.CanvasTexture(c));
}
