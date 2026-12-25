// What the cars mirror: a small cube of pictures taken around the player's car while it drives, one side
// at a time. Houses, trees, the road and other cars slide over the paint as they do on a real one.
// The sky's prefiltered map (setReflections) still gives the soft light and all rough reflections.
import * as THREE from 'three';

const blank = new THREE.CubeTexture(Array.from({ length: 6 }, () => new THREE.DataTexture(new Uint8Array(4), 1, 1)));
blank.needsUpdate = true;

const uniforms = {
  uAround: { value: blank },
  uAroundAt: { value: new THREE.Vector3() }, // where the pictures were taken
  uAroundOn: { value: 0 }, // brightness, 0 = nothing to see yet
  uAroundLods: { value: 7 },
  uAroundInside: { value: 0 }, // the camera is in the cabin
  uFoot: { value: new THREE.Vector4() }, // the car's place: x, z, sine and cosine of its heading
  uFootSize: { value: new THREE.Vector2(0.9, 2.3) },
};

const PARS = `
uniform samplerCube uAround;
uniform vec3 uAroundAt;
uniform float uAroundOn, uAroundLods, uAroundInside;
uniform vec4 uFoot;
uniform vec2 uFootSize;
// What a shiny point sees in the direction of its reflection. The ground is where it is, everything else some way off.
vec3 seenAround(vec3 view, vec3 n, float rough) {
  vec3 r = normalize((vec4(reflect(-view, n), 0.0) * viewMatrix).xyz);
  vec3 p = placeInWorld(vViewPosition);
  vec3 to = p - uAroundAt + r * 14.0;
  float shade = 1.0;
  if (r.y < -0.02) {
    float t = min(max(p.y, 0.02) / -r.y, 40.0);
    vec3 hit = p + r * t;
    to = mix(hit - uAroundAt, to, smoothstep(9.0, 14.0, t));
    // no daylight under the car itself
    vec2 d = hit.xz - uFoot.xy;
    vec2 q = abs(vec2(d.x * uFoot.w - d.y * uFoot.z, d.x * uFoot.z + d.y * uFoot.w)) - uFootSize;
    shade = mix(0.12, 1.0, smoothstep(-0.25, 0.55, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)));
  }
  return min(textureLod(uAround, to, uAroundLods * sqrt(rough)).rgb, vec3(9.0)) * shade;
}`;

// (Lacquer mirrors 4 % head-on. A screen shows less contrast than a street, so it gets more here.)

/**
 * Teaches a material to mirror the pictures.
 * @param how 'coat': the lacquer mirrors; 'face': the surface itself; 'outside': the same, but not seen from
 * the seat; 'thin': a cheap lacquer for materials without one, as strong as the GLSL expression `share` says
 */
export function mirrorsSurroundings(material, how, share = '1.0') {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const on = how === 'outside' ? 'uAroundOn * (1.0 - uAroundInside)' : 'uAroundOn';
  const code = {
    coat: `#ifdef USE_CLEARCOAT
      if (uAroundOn > 0.0) clearcoatRadiance = seenAround(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * uAroundOn * (1.0 + 1.7 * saturate(dot(geometryClearcoatNormal, geometryViewDir)));
    #endif`,
    thin: `if (uAroundOn > 0.0 && ${share} > 0.0) {
      float thinF = 0.09 + 0.91 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0);
      radiance *= 1.0 - 0.7 * ${share};
      totalEmissiveRadiance += seenAround(geometryViewDir, geometryNormal, 0.03) * uAroundOn * thinF * ${share};
    }`,
  }[how] ?? `if (${on} > 0.0) radiance = mix(seenAround(geometryViewDir, geometryNormal, material.roughness) * uAroundOn, radiance, smoothstep(0.25, 0.5, material.roughness));`;
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${PARS}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${code}`);
  };
  material.customProgramCacheKey = () => `${key}-around-${how}`;
}

const HEIGHT = 0.95;
const FORWARD = new THREE.Vector3(0, 0, 1);

export class Surroundings {
  /** @param quality.around {size, every}: pixels along a side; a new side every so many frames */
  constructor(quality, hidden = []) {
    const { size, every } = quality.around;
    this.every = every;
    this.hidden = hidden;
    this.target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    uniforms.uAroundLods.value = Math.log2(size) - 1;
    this.cube = new THREE.CubeCamera(0.3, 6000, this.target);
    this.frame = 0;
    this.side = 0;
    this.fresh = 6; // sides that have to be taken at once
    this.level = 0; // of saving, see lighten()
  }

  /** The car stands somewhere else, or the sky has changed: all six sides are taken again. */
  renew() {
    this.fresh = 6;
  }

  /** @param strength how bright the mirror image is */
  setStrength(strength) {
    this.strength = strength;
    this.renew();
  }

  /** For slow devices: first fewer pictures, then only one set each time the car is put somewhere. */
  lighten() {
    if (this.level >= 2) return false;
    this.level++;
    return true;
  }

  update(renderer, scene, car, inside) {
    const { position, quaternion } = car;
    uniforms.uAroundInside.value = inside ? 1 : 0;
    const ahead = FORWARD.set(0, 0, 1).applyQuaternion(quaternion);
    const l = Math.hypot(ahead.x, ahead.z) || 1;
    uniforms.uFoot.value.set(position.x, position.z, ahead.x / l, ahead.z / l);
    if (this.spec !== car.spec) {
      this.spec = car.spec;
      const { outline } = car.spec;
      uniforms.uFootSize.value.set(Math.max(...outline.map((p) => p[1])) - 0.12, Math.max(...outline.map((p) => Math.abs(p[0]))) - 0.2);
    }
    this.frame++;
    if (this.last?.distanceToSquared(position) > 60) this.fresh = 6; // it has been put somewhere else
    (this.last ??= new THREE.Vector3()).copy(position);
    let sides = 0;
    if (this.fresh) sides = this.fresh;
    else if (this.level < 2 && this.frame % (this.every * (this.level || inside ? 4 : 1)) === 0) sides = 1;
    if (!sides) return;
    this.fresh = 0;
    this.draw(renderer, scene, car, sides);
  }

  draw(renderer, scene, car, sides) {
    const { cube, target } = this;
    if (cube.coordinateSystem !== renderer.coordinateSystem) {
      cube.coordinateSystem = renderer.coordinateSystem;
      cube.updateCoordinateSystem();
    }
    cube.position.set(car.position.x, car.position.y + HEIGHT, car.position.z);
    cube.updateMatrixWorld();
    uniforms.uAroundAt.value.copy(cube.position);
    // what is being painted cannot be looked at
    uniforms.uAround.value = blank;
    uniforms.uAroundOn.value = 0;
    const away = [car.model.root, ...this.hidden];
    const seen = away.map((o) => o.visible);
    away.forEach((o) => (o.visible = false));
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    for (let i = 0; i < sides; i++) {
      const face = this.side;
      this.side = (face + 1) % 6;
      target.texture.generateMipmaps = i === sides - 1; // once is enough
      renderer.setRenderTarget(target, face);
      renderer.clear();
      renderer.render(scene, cube.children[face]);
    }
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    away.forEach((o, i) => (o.visible = seen[i]));
    uniforms.uAround.value = target.texture;
    uniforms.uAroundOn.value = this.strength;
  }
}
