// The tyre itself, turned on a lathe to fit the wheel of each car: the downloaded models come with rubber
// that has corners. It gives way where it stands on the road, bulges when air is missing and is pulled
// sideways in a bend: all of that is done by the graphics card, from four numbers per wheel.
import * as THREE from 'three';
import { smooth } from './Tyres.js';

const R = 0.335; // the wheels are modelled for this radius
const FLAT = 0.93; // how much of the width the tread takes
const TILE = 0.21; // metres of road under one picture of the tread
// where the measuring would go wrong: rubber that belongs to another surface, or none at all
const FIT = { hilux: { bead: 0.222, width: 0.113 }, innova: { bead: 0.25, width: 0.104 } };

/** What the wheel of a car needs: radius and half width where the rubber sits on the rim, and the widest place. */
export function measure(id, meshes) {
  let width = 0;
  const points = [];
  for (const { geometry } of meshes) {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getY(i), p.getZ(i));
      if (r < 0.19) continue;
      width = Math.max(width, p.getX(i));
      points.push([r, p.getX(i)]);
    }
  }
  const bead = Math.min(...points.filter(([, x]) => x > width * 0.5).map(([r]) => r));
  const at = Math.max(...points.filter(([r]) => r < bead + 0.012).map(([, x]) => x));
  const own = { bead, width, at: Math.min(at, width * 0.97), ...FIT[id] };
  if (FIT[id]) own.at = own.width * 0.92;
  return own;
}

/** One half of the cross section, from the rim to the middle of the tread: [x, r]. */
function section({ bead, width, at }) {
  const edge = R - 0.0145;
  const h = edge - bead;
  const side = [0, 0.06, 0.16, 0.3, 0.45, 0.6, 0.75, 0.88, 1].map((t) => {
    // round from the rim to the widest place, then slowly in towards the tread
    const x = t < 0.45 ? at + (width - at) * Math.sin((t / 0.45) * (Math.PI / 2)) : width * (1 - (1 - FLAT) * ((t - 0.45) / 0.55) ** 2);
    return [x, bead + h * t];
  });
  const tread = [1, 0.97, 0.93, 0.87, 0.8, 0.6, 0.3, 0].map((c) => [c * width * FLAT, R - 0.0025 * c * c - 0.012 * smooth(c, 0.78, 1.02) ** 1.4]);
  tread[0] = [...side.at(-1)];
  return { side, tread };
}

/** Turns rows of [x, r, nx, nr, v] around the axle. @param turns of the picture around the tyre @param way 1 or -1, so that letters read from outside */
function lathe(rows, segments, turns, way) {
  const [pos, nor, uv, index] = [[], [], [], []];
  for (let j = 0; j <= segments; j++) {
    const a = (j / segments) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (const [x, r, nx, nr, v] of rows) {
      pos.push(x, r * c, -r * s);
      nor.push(nx, nr * c, -nr * s);
      uv.push((j / segments) * turns * way, v);
    }
  }
  const n = rows.length;
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < n - 1; i++) {
      const [a, b, c, d] = [j * n + i, j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.userData.dressed = true;
  return g;
}

/** @returns {sides: [outer, inner], tread} geometries */
export function tyreGeometry(fit, segments) {
  const { side, tread } = section(fit);
  const half = [...side, ...tread.slice(1)];
  const all = [...half, ...half.slice(0, -1).reverse().map(([x, r]) => [-x, r])];
  const normals = all.map((_, i) => {
    const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
    const [dx, dr] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dr) || 1;
    return [dr / l, -dx / l];
  });
  const rows = all.map(([x, r], i) => [x, r, ...normals[i]]);
  const k = side.length;
  const up = ([x, r, nx, nr]) => [x, r, nx, nr, (r - fit.bead) / (side.at(-1)[1] - fit.bead)];
  const last = rows.length;
  const w = fit.width * FLAT;
  return {
    sides: [lathe(rows.slice(0, k).map(up), segments, 1, 1), lathe(rows.slice(last - k).map(up), segments, 1, -1)],
    tread: lathe(rows.slice(k - 1, last - k + 1).map((q) => [...q, 0.5 + q[0] / w / 2]), segments, Math.round((2 * Math.PI * R) / TILE), 1),
  };
}

/** Only the triangles of a mesh that lie closer to the axle. @returns null when nothing is left */
export function within(geometry, radius) {
  const p = geometry.attributes.position;
  const { array } = geometry.index;
  const near = (i) => Math.hypot(p.getY(i), p.getZ(i)) < radius;
  const keep = [];
  for (let i = 0; i < array.length; i += 3) if (near(array[i]) && near(array[i + 1]) && near(array[i + 2])) keep.push(array[i], array[i + 1], array[i + 2]);
  if (!keep.length) return null;
  const g = geometry.clone();
  g.setIndex(keep);
  return g;
}

/** As it is written on the side: width in millimetres, height in percent, rim in inches. @param k the wheel of this car against the model's @param across its width against the model's */
export function sizeOf(fit, k, across) {
  const wide = Math.round((fit.width * 2 * across * 1000 - 5) / 10) * 10 + 5;
  const rim = Math.round((fit.bead * 2 * k) / 0.0254);
  const high = Math.round((((R - fit.bead) * k * 1000) / wide) * 20) * 5;
  return `${wide}/${high} R${rim}`;
}

const PARS = `
uniform vec4 uRubber; // metres: how deep the road presses it in, how far it is pulled aside; cosine and sine of the wheel's turn
uniform vec2 uCarcass; // where it sits on the rim, how full of air it is
// Turns the point to where it is under the car, bends it there and turns it back.
void flex(inout vec3 p, inout vec3 n) {
  vec2 c = uRubber.zw;
  vec3 q = vec3(p.x, p.y * c.x - p.z * c.y, p.y * c.y + p.z * c.x);
  vec3 m = vec3(n.x, n.y * c.x - n.z * c.y, n.y * c.y + n.z * c.x);
  float r = length(q.yz);
  vec2 e = q.yz / r;
  float h = ${R} - uCarcass.x;
  float t = clamp((r - uCarcass.x) / h, 0.0, 1.0);
  float down = max(0.0, -e.x);
  float road = (${R} - uRubber.x) / max(0.05, down); // from the axle to the ground this way
  // the rubber next to the road is pushed up already
  float in_ = max(0.0, ${R} - road);
  float deep = down > 0.0 ? 0.5 * (in_ + sqrt(in_ * in_ + 1e-6)) : 0.0;
  deep = min(deep, h * 0.86);
  q.yz = e * (r - t * deep);
  float belly = deep * uCarcass.y;
  float s = sign(n.x) * smoothstep(0.02, 0.06, abs(p.x));
  q.x += s * belly * sin(3.1416 * min(1.0, t * 0.92));
  m.yz -= e * abs(m.x) * 3.1416 * cos(3.1416 * t) * belly / h;
  float held = t * down * down * down * down * down * down;
  q.x += uRubber.y * held;
  p = vec3(q.x, q.y * c.x + q.z * c.y, q.z * c.x - q.y * c.y);
  n = normalize(vec3(m.x, m.y * c.x + m.z * c.y, m.z * c.x - m.y * c.y));
}`;

/** The same material, with a bend of its own for one wheel. */
export function flexible(material, uniforms, tread) {
  const m = material.clone();
  const before = material.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}\nvec3 bentAt;`)
      .replace('#include <defaultnormal_vertex>', 'bentAt = position;\nflex(bentAt, objectNormal);\n#include <defaultnormal_vertex>')
      .replace('#include <project_vertex>', 'transformed = bentAt;\n#include <project_vertex>');
    if (!tread) return;
    // worn: the grooves get shallow and grey, rubbed smooth around the tyre
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWorn;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float line = fract(sin(floor(vMapUv.y * 90.0) * 12.99) * 43758.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * (0.78 + 0.34 * line), uWorn * 0.85);
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, uWorn * 0.85));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor -= 0.22 * uWorn;');
  };
  const key = material.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}-flex${tread ? 't' : ''}`;
  return m;
}

export const rubberUniforms = (bead) => ({ uRubber: { value: new THREE.Vector4(0, 0, 1, 0) }, uCarcass: { value: new THREE.Vector2(bead, 0.55) }, uWorn: { value: 0 } });
