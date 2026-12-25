// Shows the damage on the car's model: moves the vertices of the bodywork, and teaches the materials
// to look scuffed, broken or cracked where the vertex attribute `aDamage` says so.
import * as THREE from 'three';
import { DROPS, DROPS_PARS } from './Wipers.js';
import { share } from '../world/ambience.js';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';

const INSIDE = new Set(['gauges', 'screen', 'climate', 'shifter', 'headliner', 'caliper', 'carpet', 'm_buttons', 'm_suede', 'm_perforated', 'm_hide', 'm_wood', 'm_walnut', 'mirror_c']); // stays as it is
const COARSE = new Set(['paint', 'trim', 'm_carbon', 'm_leather', 'm_saddle', 'plate']);
const EPS = 0.015;

const NOISE = `
varying vec4 vWear;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
// distance to the nearest border between shards, in cells
const SHARDS = `
float wCracks(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(wHash(i + g), wHash(i + g + 17.0));
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}`;

const LOOKS = {
  // long scratches down to the primer, and bare spots where the dent is deep
  paint: {
    color: `diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.3)); // deep lacquer: colours stay colours under a bright sky
      float wAlong = vWear.x * 2.0 + vWear.z * 2.0;
      float wLines = wNoise(vec2(wAlong * 1.5, vWear.y * 90.0 + wAlong * 2.0));
      float wSpots = wNoise(vec2(wAlong * 9.0, vWear.y * 22.0)) * 0.65 + wNoise(vec2(wAlong * 31.0, vWear.y * 60.0)) * 0.35;
      float wChip = smoothstep(1.0, 1.1, max(wLines, wSpots * 1.08) + vWear.w * 0.36) * step(0.02, vWear.w);
      vec3 wUnder = mix(diffuseColor.rgb * 0.25 + 0.1, vec3(0.05, 0.047, 0.045), smoothstep(0.6, 0.66, wSpots));
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.25 * vWear.w), wUnder, wChip * 0.9);`,
    rough: 'roughnessFactor = mix(roughnessFactor + 0.12 * vWear.w, 0.75, wChip);',
    // metal flakes under the lacquer: every little cell leans its own way; gone before they get finer than a pixel
    bump: `{
      vec3 fP = vWear.xyz * 900.0;
      float fSee = 1.0 - smoothstep(0.35, 0.9, length(fwidth(fP)));
      if (fSee > 0.0) {
        vec3 fC = floor(fP);
        vec3 fR = vec3(wHash(fC.xy + fC.z * 7.0), wHash(fC.yz + fC.x * 5.0 + 3.0), wHash(fC.zx + fC.y * 3.0 + 9.0)) - 0.5;
        normal = normalize(normal + fR * 0.22 * fSee);
      }
    }`,
    // and paint darkens where it turns away from you: that is what gives the body its volume
    coat: `material.clearcoat *= (1.0 - wChip) * (1.0 - 0.35 * vWear.w);
      float wTurn = 1.0 - pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 1.5) * 0.5 * (1.0 - wChip);
      material.diffuseColor *= wTurn;
      material.specularColor *= wTurn;`,
  },
  // the ball of a projector lamp: glass, dark where you look straight in, a bright ring at the edge
  lens: {
    color: `float wOut = step(0.42, vWear.w);
      float wRim = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
      diffuseColor.rgb = mix(vec3(0.02, 0.026, 0.036), diffuseColor.rgb, smoothstep(0.35, 0.8, wRim)) * (1.0 - wOut * 0.8);`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.8, wOut);',
    glow: 'totalEmissiveRadiance *= 1.0 - wOut;',
  },
  lamp: {
    color: 'float wOut = step(0.42, vWear.w);\ndiffuseColor.rgb *= 1.0 - wOut * (0.75 + 0.2 * wNoise(vWear.xy * 60.0 + vWear.z * 40.0));',
    rough: 'roughnessFactor = mix(roughnessFactor, 0.8, wOut);',
    glow: 'totalEmissiveRadiance *= 1.0 - wOut;',
  },
  cover: { color: 'if (vWear.w > 0.42 && wNoise(vWear.xy * 16.0 + vWear.z * 11.0) > 0.2) discard;' },
  glass: {
    color: `if (vWear.w > 0.05) {
        vec2 wAt = vec2(vWear.x + vWear.z * 0.8, vWear.y * 1.3 + vWear.z * 0.45);
        float wLine = min(wCracks(wAt * 7.0), wCracks(wAt * 19.0 + 3.0) + 0.05);
        float wCrack = (1.0 - smoothstep(0.02, 0.055, wLine)) * smoothstep(0.05, 0.3, vWear.w);
        diffuseColor = mix(diffuseColor, vec4(0.75, 0.8, 0.82, 0.95), wCrack * 0.85);
      }${DROPS}`,
    rough: '',
  },
};
const KIND = {
  paint: 'paint', lens: 'lens', glass: 'glass', lamp_glass: 'cover', tail_glass: 'cover',
  ...Object.fromEntries(['headlight', 'drl', 'amber', 'taillight', 'brake_light', 'reverse_light', 'reflector', 'chrome'].map((n) => [n, 'lamp'])),
};

export function wearable(materials) {
  for (const [name, kind] of Object.entries(KIND)) {
    const look = LOOKS[kind];
    const m = materials[name];
    m.onBeforeCompile = (sh) => {
      share(sh);
      Object.assign(sh.uniforms, m.userData.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDamage;\nvarying vec4 vWear;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = vec4(position, aDamage);');
      const after = (chunk, code) => {
        if (code) sh.fragmentShader = sh.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
      };
      after('common', NOISE + (kind === 'glass' ? SHARDS + DROPS_PARS : ''));
      after('color_fragment', look.color);
      after('roughnessmap_fragment', look.rough);
      after('emissivemap_fragment', look.glow);
      after('normal_fragment_maps', look.bump);
      after('lights_physical_fragment', look.coat);
    };
    m.customProgramCacheKey = () => 'wear-' + kind;
  }
}

/** The same shape in smaller faces. The modifier drops attributes it does not know, so the panels travel as a colour. */
function finer(geometry) {
  const panel = geometry.attributes.aPanel;
  if (panel) geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: panel.count * 3 }, (_, i) => (i % 3 ? 0 : panel.getX(i / 3))), 3));
  const g = new TessellateModifier(0.14, 6).modify(geometry);
  if (panel) {
    const { color } = g.attributes;
    g.setAttribute('aPanel', new THREE.BufferAttribute(Float32Array.from({ length: color.count }, (_, i) => Math.round(color.getX(i))), 1));
    g.deleteAttribute('color');
  }
  return g;
}

/** The bodywork of one car, as it was made and as it is now. */
export class Bodywork {
  constructor(body) {
    this.parts = [];
    body.traverse((m) => {
      if (!m.isMesh || INSIDE.has(m.userData.surface)) return;
      this.parts.push({ mesh: m, geometry: m.geometry });
    });
  }

  /** Copies of the untouched shape; made at the first crash, because most drives do without. */
  prepare() {
    for (const p of this.parts) {
      // door cards, armrests and number plates are a few big faces: they need points that can follow the dent
      if (COARSE.has(p.mesh.userData.surface)) p.geometry = p.mesh.geometry = finer(p.mesh.geometry);
      const g = p.geometry;
      const n = g.attributes.position.count;
      const plain = (name) => {
        const src = g.attributes[name];
        const out = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) out.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3);
        return out;
      };
      p.position = plain('position');
      p.normal = plain('normal');
      const attribute = (array, size) => new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', attribute(p.position.slice(), 3));
      g.setAttribute('normal', attribute(p.normal.slice(), 3));
      g.setAttribute('aDamage', attribute(new Float32Array(n), 1));
    }
    this.ready = true;
  }

  /** @param hit the dent that has changed, or null to go over the whole car */
  shape(damage, hit) {
    if (!this.ready) this.prepare();
    const [o, a, b] = [{}, {}, {}];
    const { weight } = damage.constructor;
    for (const { mesh, geometry, position: P, normal: N } of this.parts) {
      const lift = mesh.userData.surface === 'plate' ? 0.02 : 0; // or the bumper's bulges would come through
      const { position, normal, aDamage } = geometry.attributes;
      let touched = false;
      for (let i = 0; i < aDamage.count; i++) {
        const k = i * 3;
        const [x, y, z] = [P[k], P[k + 1], P[k + 2]];
        if (hit ? weight(hit, x, y, z) <= 0 : aDamage.array[i] === 0 && !damage.hits.some((h) => weight(h, x, y, z) > 0)) continue;
        touched = true;
        damage.at(x, y, z, o);
        position.array[k] = x + o.dx + N[k] * lift * o.mark;
        position.array[k + 1] = y + o.dy + N[k + 1] * lift * o.mark;
        position.array[k + 2] = z + o.dz + N[k + 2] * lift * o.mark;
        aDamage.array[i] = o.mark;
        // the normal follows two short steps along the surface
        const [nx, ny, nz] = [N[k], N[k + 1], N[k + 2]];
        const [tx, ty, tz] = Math.abs(ny) < 0.8 ? norm(nz, 0, -nx) : norm(0, -nz, ny);
        const [sx, sy, sz] = [ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx];
        damage.at(x + tx * EPS, y + ty * EPS, z + tz * EPS, a);
        damage.at(x + sx * EPS, y + sy * EPS, z + sz * EPS, b);
        const [ax, ay, az] = [tx + (a.dx - o.dx) / EPS, ty + (a.dy - o.dy) / EPS, tz + (a.dz - o.dz) / EPS];
        const [bx, by, bz] = [sx + (b.dx - o.dx) / EPS, sy + (b.dy - o.dy) / EPS, sz + (b.dz - o.dz) / EPS];
        const m = norm(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
        normal.array.set(m, k);
      }
      if (touched) position.needsUpdate = normal.needsUpdate = aDamage.needsUpdate = true;
    }
  }

  restore() {
    if (!this.ready) return;
    for (const { geometry, position, normal } of this.parts) {
      geometry.attributes.position.array.set(position);
      geometry.attributes.normal.array.set(normal);
      geometry.attributes.aDamage.array.fill(0);
      for (const name of ['position', 'normal', 'aDamage']) geometry.attributes[name].needsUpdate = true;
    }
  }
}

function norm(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
