// What every material of the car has to know besides its colour: which door, bonnet or lid a point
// belongs to and how far that is open, and how much dirt or foam lies on it. The body stays one mesh
// per material; the vertex attribute `aPanel` holds the number of the panel (0 = the body itself).
import * as THREE from 'three';

export const PANELS = 7;
// drawn from outside; the rest of the car never gets dirty
const OUTSIDE = new Set(['paint', 'glass', 'frit', 'trim', 'chrome', 'grille', 'plate', 'headlight', 'lens', 'lamp_glass', 'drl', 'amber', 'taillight', 'brake_light', 'tail_glass', 'reflector', 'reverse_light', 'mirror', 'm_carbon', 'm_badge', 'm_wing']);
const WHEELS = new Set(['tire', 'tread', 'rim_dark', 'wheel']);
const ALSO_IN_THE_CABIN = new Set(['trim', 'chrome', 'frit', 'mirror', 'rim_dark', 'm_carbon']);

const PARS = `attribute float aPanel;
uniform mat4 uPanels[${PANELS}];
varying vec3 vBody;`;
const NORMAL = 'objectNormal = mat3(uPanels[int(aPanel + 0.5)]) * objectNormal;';
const PLACE = 'transformed = (uPanels[int(aPanel + 0.5)] * vec4(transformed, 1.0)).xyz;';
/** For hand-written vertex shaders. */
export const PANEL_PARS = `attribute float aPanel;\nuniform mat4 uPanels[${PANELS}];`;
export const PANEL_PLACE = '(uPanels[int(aPanel + 0.5)] * vec4(position, 1.0))';

const SOIL_PARS = `varying vec3 vBody;
uniform vec4 uSoil; // in front of and behind the line at x: dirt y and z
uniform vec2 uFoam;
float sHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 23421.631); }
float sNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
const soil = (name) => `
  float sSoil = 0.0, sFoam = 0.0;
  {
    bool sAhead = vBody.z > uSoil.x;
    float sDirt = sAhead ? uSoil.y : uSoil.z, sLather = sAhead ? uFoam.x : uFoam.y;
    ${ALSO_IN_THE_CABIN.has(name) ? 'if (abs(vBody.x) < 0.79 && vBody.y > 0.5 && abs(vBody.z) < 1.7) sDirt = sLather = 0.0;' : ''}
    if (sDirt > 0.01 || sLather > 0.01) {
      vec2 sAt = vBody.zy + vec2(vBody.x, vBody.x * 0.4);
      float sFine = sNoise(sAt * 34.0);
      float sN = sNoise(sAt * vec2(5.0, 7.0)) * 0.6 + sFine * 0.4;
      float sLow = ${WHEELS.has(name) ? '0.75' : '1.0 - smoothstep(0.28, 1.0, vBody.y)'};
      sSoil = smoothstep(sN - 0.25, sN + 0.45, sDirt * (0.5 + 1.05 * sLow)) * min(1.0, sDirt * 1.6) * (0.5 + 0.42 * sLow);
      sFoam = smoothstep(0.62, 0.45, sNoise(sAt * 11.0) * 0.6 + sFine * 0.4) * sLather;
    }
    vec3 sEarth = mix(vec3(0.115, 0.088, 0.062), vec3(0.21, 0.175, 0.13), sNoise(sAt2()));
    diffuseColor.rgb = mix(diffuseColor.rgb, sEarth, sSoil);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.95), sFoam);
    diffuseColor.a = max(diffuseColor.a, max(sSoil * 0.9, sFoam));
  }`.replace('sAt2()', 'vBody.zy * 3.0');

export const panelUniforms = () => ({ uPanels: { value: Array.from({ length: PANELS }, () => new THREE.Matrix4()) } });
export const soilUniforms = () => ({ uSoil: { value: new THREE.Vector4(99, 0, 0, 0) }, uFoam: { value: new THREE.Vector2() } });

/** Adds to whatever the material compiles already. @param name of the surface, for the dirt */
export function coat(material, name, uniforms) {
  const dirty = OUTSIDE.has(name) || WHEELS.has(name);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    const after = (which, chunk, code) => (sh[which] = sh[which].replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`));
    after('vertexShader', 'common', PARS);
    after('vertexShader', 'beginnormal_vertex', NORMAL);
    after('vertexShader', 'begin_vertex', `vBody = position;\n${PLACE}`);
    if (!dirty) return;
    after('fragmentShader', 'common', SOIL_PARS);
    after('fragmentShader', 'color_fragment', soil(name));
    after('fragmentShader', 'roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, 0.93, max(sSoil, sFoam));');
    after('fragmentShader', 'metalnessmap_fragment', 'metalnessFactor *= 1.0 - max(sSoil, sFoam);');
    after('fragmentShader', 'emissivemap_fragment', 'totalEmissiveRadiance *= 1.0 - 0.55 * sSoil;');
    after('fragmentShader', 'lights_physical_fragment', '#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - max(sSoil, sFoam);\n#endif');
  };
  // the place in the cabin and the wheels change the code
  const kind = dirty ? (WHEELS.has(name) ? 'w' : 's') + (ALSO_IN_THE_CABIN.has(name) ? 'c' : '') : '';
  material.customProgramCacheKey = () => `${key}-coat${kind}`;
}

/** Grain that is as fine everywhere: the side from which it is laid on is chosen for each point and not for each corner. @param metres of one tile */
export function grain(material, metres) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainAt, vGrainN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrainAt = position; vGrainN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vGrainAt, vGrainN;
vec2 grainUv() {
  vec3 a = abs(vGrainN);
  return (a.x > a.y && a.x > a.z ? vGrainAt.zy : a.y > a.z ? vGrainAt.xz : vGrainAt.xy) / ${metres.toFixed(4)};
}`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('vNormalMapUv', 'grainUv()'))
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'grainUv()'));
  };
  material.customProgramCacheKey = () => `${key}-grain${metres}`;
}

/** For the shadow, so that an open door casts one of its own. */
export function shadowCoat(uniforms) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${PANEL_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${PLACE}`);
  };
  m.customProgramCacheKey = () => 'panel-shadow';
  return m;
}
