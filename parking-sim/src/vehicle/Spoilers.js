// Spoilers for the domestic cars, lofted in code to the shape of each boot lid. They belong to the lid:
// they open with it, get dirty and bend like the rest of the bodywork.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FITTING } from './styling.js';

const AT = [0, 0.2, 0.4, 0.5, 0.6];
/** Height of the bodywork at the seat, any x. */
function seatHeight({ y }, x) {
  const a = Math.min(Math.abs(x), 0.6);
  let i = 0;
  while (i < AT.length - 2 && a > AT[i + 1]) i++;
  return y[i] + ((y[i + 1] - y[i]) * (a - AT[i])) / (AT[i + 1] - AT[i]);
}

/** A closed skin over rings of equal length, with flat ends. */
function loft(rings) {
  const n = rings[0].length;
  const out = [];
  const quad = (a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) quad(rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]);
  for (const [ring, turned] of [[rings[0], true], [rings[rings.length - 1], false]]) {
    const mid = [0, 1, 2].map((c) => ring.reduce((s, p) => s + p[c], 0) / n);
    for (let k = 0; k < n; k++) {
      const [a, b] = [ring[k], ring[(k + 1) % n]];
      out.push(...mid, ...(turned ? [...b, ...a] : [...a, ...b]));
    }
  }
  // outwards is where the volume comes out positive
  let volume = 0;
  for (let i = 0; i < out.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = out.slice(i, i + 9);
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  if (volume < 0) for (let i = 0; i < out.length; i += 9) for (let k = 0; k < 3; k++) [out[i + 3 + k], out[i + 6 + k]] = [out[i + 6 + k], out[i + 3 + k]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return toCreasedNormals(g, 0.7);
}

const stations = (half, n = 14) => Array.from({ length: n + 1 }, (_, i) => -half + (2 * half * i) / n);

/** Along the edge of the lid: a kick on a saloon, a visor on a hatchback. */
function lip(seat) {
  const { rise } = seat;
  const profile = rise
    ? [[0.05, rise], [-0.05, rise - 0.002], [-0.165, rise - 0.016], [-0.17, rise - 0.026], [-0.1, rise - 0.045], [-0.03, -0.045], [0.05, -0.02]]
    : [[0.12, -0.002], [0.06, 0.012], [0, 0.036], [-0.045, 0.064], [-0.054, 0.062], [-0.05, 0.03], [-0.045, -0.03], [0.1, -0.03]];
  const half = 0.585;
  return loft(
    stations(half, 22).map((x) => {
      const end = Math.max(0, (Math.abs(x) - half + 0.14) / 0.14); // runs out towards the sides
      const k = 1 - 0.75 * end * end;
      return profile.map(([z, y]) => [x, seatHeight(seat, x) + (y > 0 && !rise ? y * k : y), seat.z + (rise && z < 0 ? z * (1 - 0.35 * end * end) : z)]);
    }),
  );
}

const FOIL = [[0.1, 0], [0.075, 0.015], [0.01, 0.021], [-0.06, 0.024], [-0.1, 0.036], [-0.102, 0.029], [-0.05, 0.006], [0.03, -0.007], [0.085, -0.008]];
const blade = (half, y, z, k = 1) => loft(stations(half, 10).map((x) => FOIL.map(([a, b]) => [x, y + b * k - 0.05 * x * x, z + a * k])));
const plate = (x, y0, y1, z, long) => loft([x - 0.005, x + 0.005].map((px) => [[px, y0, z + long * 0.42], [px, y1, z + long * 0.3], [px, y1 + 0.01, z - long / 2], [px, y0 + 0.02, z - long / 2]]));
/** A leg from the bodywork up to the blade. */
const leg = (seat, x, y, z) => {
  const foot = seatHeight(seat, x) - 0.02;
  return loft([x - 0.011, x + 0.011].map((px) => [[px, foot, seat.z + 0.055], [px, y, z + 0.045], [px, y, z - 0.035], [px, foot, seat.z - 0.035]]));
};

function wing(seat) {
  const y = seat.y[0] + (seat.rise ? 0.13 : 0.17);
  const z = seat.z - (seat.rise ? 0.1 : 0.03);
  const half = 0.63;
  return { paint: [blade(half, y, z), ...[-half, half].map((x) => plate(x, y - 0.055, y + 0.035, z, 0.21))], trim: [-0.36, 0.36].map((x) => leg(seat, x, y, z)) };
}

function bigwing(seat) {
  const y = seat.y[0] + (seat.rise ? 0.15 : 0.22);
  const z = seat.z - (seat.rise ? 0.09 : 0.01);
  const half = 0.7;
  return {
    paint: [blade(half, y, z, 1.1), blade(half, y + 0.115, z - 0.04, 0.85), ...[-half, half].map((x) => plate(x, y - 0.07, y + 0.17, z - 0.01, 0.25))],
    trim: [-0.4, 0.4].map((x) => leg(seat, x, y, z)),
  };
}

/** All spoilers of one car: {lip: {paint: geometry}, wing: {paint, trim}, …}. @param panel number of the lid */
export function spoilersFor(id, panel) {
  const { seat } = FITTING[id];
  const sets = { lip: { paint: [lip(seat)] }, wing: wing(seat), bigwing: bigwing(seat) };
  const out = {};
  for (const [name, set] of Object.entries(sets)) {
    out[name] = {};
    for (const [surface, list] of Object.entries(set)) {
      const g = mergeGeometries(list);
      g.setAttribute('aPanel', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(panel), 1));
      out[name][surface] = g;
    }
  }
  return out;
}
