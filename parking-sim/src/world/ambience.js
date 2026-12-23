// What all materials have to know about the hour and the weather. Hundreds of street lamps are far too
// many for real light sources, so their light is painted once onto a map of the town (seen from above),
// and every standard material reads it at its own place in the world: the road, the houses, and the
// cars that drive from one pool of light into the next.
import * as THREE from 'three';

const AREA = { x0: -330, z0: -210, w: 660, d: 670 }; // the town, in metres
const SIZE = 1024;
const REACH = 21;

const sources = [];

/** Something that lights up the ground below at night. @param power 1 = a street lamp @param h height above the ground */
export function shine(x, z, { power = 1, h = 8, color = [1, 0.76, 0.47] } = {}) {
  sources.push({ x, z, power, h, color });
}

/** The light on the ground, stored as its square root: fine steps in the dark. */
function paintLampMap() {
  const light = new Float32Array(SIZE * SIZE * 3);
  const [mx, mz] = [AREA.w / SIZE, AREA.d / SIZE];
  for (const s of sources) {
    const [cx, cz] = [(s.x - AREA.x0) / mx, (s.z - AREA.z0) / mz];
    const [rx, rz] = [Math.ceil(REACH / mx), Math.ceil(REACH / mz)];
    for (let j = Math.max(0, Math.floor(cz) - rz); j <= Math.min(SIZE - 1, cz + rz); j++) {
      for (let i = Math.max(0, Math.floor(cx) - rx); i <= Math.min(SIZE - 1, cx + rx); i++) {
        const d2 = ((i + 0.5 - cx) * mx) ** 2 + ((j + 0.5 - cz) * mz) ** 2;
        const edge = 1 - Math.min(1, d2 / REACH ** 2);
        const v = (s.power * edge * edge) / (1 + d2 / (s.h * s.h * 0.75)) ** 1.6;
        const k = (j * SIZE + i) * 3;
        for (let c = 0; c < 3; c++) light[k + c] += v * s.color[c];
      }
    }
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = 255 * Math.min(1, Math.sqrt(light[i * 3 + c] / 2.5));
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const dark = new THREE.DataTexture(new Uint8Array(4), 1, 1);
dark.needsUpdate = true;

/** Shared by reference: a change here reaches every material. */
export const shared = {
  lampMap: { value: dark },
  lampArea: { value: new THREE.Vector4(AREA.x0, AREA.z0, 1 / AREA.w, 1 / AREA.d) },
  uLamps: { value: 0 }, // how bright the street lamps are
  uWindows: { value: 0 }, // share of the windows with a light behind them
  uNight: { value: 0 }, // 1 = signs and shop windows are what lights the street
  uWet: { value: 0 },
  uRain: { value: 0 },
  uTime: { value: 0 },
};

/** Call this once the town stands. */
export function lightTheLamps() {
  shared.lampMap.value = paintLampMap();
}

/** Gives a compiled material the shared numbers. Own `onBeforeCompile` functions have to call it, too. */
export function share(sh) {
  Object.assign(sh.uniforms, shared);
}
THREE.MeshStandardMaterial.prototype.onBeforeCompile = share;

export const LAMP_GLSL = `
uniform sampler2D lampMap;
uniform vec4 lampArea;
uniform float uLamps;
vec3 lampLight(vec3 p) {
  vec2 at = (p.xz - lampArea.xy) * lampArea.zw;
  if (uLamps <= 0.0 || at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return vec3(0.0);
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
