// Daylight in the cabin. tools/cars/light.mjs has worked out how much of it comes through the windows to every place
// inside and from which side; here each point of the upholstery looks that up, so the footwell lies in the dark, the
// top of the dashboard is bright and a seat is lit from the side of the door. Outside that box nothing changes.
import * as THREE from 'three';

const NONE = new THREE.Data3DTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
NONE.needsUpdate = true;

export class CabinLight {
  /** @param data the text in the model, see tools/cars/light.mjs @param glow colour of the screens at night */
  constructor(data, screen, glow) {
    this.uniforms = {
      uCabin: { value: NONE },
      uCabinAt: { value: new THREE.Vector3(1e6, 1e6, 1e6) },
      uCabinBy: { value: new THREE.Vector3(1, 1, 1) },
      uToCar: { value: new THREE.Matrix4() },
      uScreenAt: { value: new THREE.Vector3((screen[0] + screen[1]) / 2, (screen[2] + screen[3]) / 2, 0) },
      uGlow: { value: new THREE.Color(glow).lerp(new THREE.Color(0xbfd8ff), 0.55) },
    };
    if (!data) return;
    const { min, max, size, data: cells } = JSON.parse(data);
    const map = new THREE.Data3DTexture(Uint8Array.from(atob(cells), (c) => c.charCodeAt(0)), ...size);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.unpackAlignment = 1;
    map.needsUpdate = true;
    this.uniforms.uCabin.value = map;
    this.uniforms.uCabinAt.value.fromArray(min);
    this.uniforms.uCabinBy.value.set(...max.map((v, i) => 1 / (v - min[i])));
  }

  /** Before a picture is drawn. @param ahead where the instruments are, metres in front of the middle of the car */
  follow(root, ahead) {
    this.uniforms.uToCar.value.copy(root.matrixWorld).invert();
    this.uniforms.uScreenAt.value.z = ahead;
  }

  dispose() {
    if (this.uniforms.uCabin.value !== NONE) this.uniforms.uCabin.value.dispose();
  }

  /** @param own share of the light that a surface gives off by itself and that is only bounced daylight */
  reach(material, own = 0) {
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (sh, renderer) => {
      before.call(material, sh, renderer);
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uToCar;\nvarying vec3 vInCar;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvInCar = (uToCar * (modelMatrix * vec4(transformed, 1.0))).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>${PARS}${/uniform float uNight/.test(sh.fragmentShader) ? '' : '\nuniform float uNight;'}`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${CODE(own)}`);
    };
    material.customProgramCacheKey = () => `${key}-cabin${own}`;
  }
}

const PARS = `
uniform mediump sampler3D uCabin;
uniform vec3 uCabinAt, uCabinBy, uScreenAt, uGlow;
uniform mat4 uToCar;
varying vec3 vInCar;
/** 1 = as much as under the open sky. */
float daylight(vec3 n) {
  vec3 q = (vInCar + n * 0.07 - uCabinAt) * uCabinBy;
  vec3 e = min(q, 1.0 - q) * vec3(9.0, 9.0, 9.0);
  float in1 = clamp(min(e.x, min(e.y, e.z)), 0.0, 1.0);
  if (in1 <= 0.0) return 1.0;
  vec4 c = texture(uCabin, q);
  float mean = c.a * c.a;
  float got = mean * (1.0 + 2.0 * dot((c.rgb - 0.50196) * 2.0, n));
  float open = 0.645 + 0.4 * n.y; // the same from a sky and a road without a car around
  return mix(1.0, clamp(got / open, 0.03, 1.1), in1);
}`;
const CODE = (own) => `{
  vec3 cabinN = normalize(mat3(uToCar) * (vec4(geometryNormal, 0.0) * viewMatrix).xyz);
  float day = daylight(cabinN);
  float shade = 1.0 - step(0.999, day);
  float seen = min(pow(day, 0.62) * mix(1.0, 2.1, shade), 1.5); // eyes get used to the shade
  day = min(day * mix(1.0, 1.7, shade), 1.2);
  iblIrradiance *= seen;
  irradiance *= mix(1.0, seen, 0.6);
  radiance *= day;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= day;
  #endif
  ${own ? `totalEmissiveRadiance *= mix(1.0, seen, ${own.toFixed(2)});` : ''}
  // the screens light the cabin at night
  vec3 cabinTo = uScreenAt - vInCar;
  float cabinD = dot(cabinTo, cabinTo);
  float facing = 0.35 + 0.65 * max(dot(cabinN, cabinTo) / sqrt(cabinD + 1e-4), 0.0);
  totalEmissiveRadiance += diffuseColor.rgb * uGlow * (uNight * shade * facing * 0.05 / (cabinD + 0.09));
}`;
