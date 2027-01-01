// Tells the pieces of "2021 Chevrolet Malibu 2LZ Premier" by twr422 apart: for the Malibu itself and for cars that borrow its cabin.
import * as THREE from 'three';
import { outside, pick } from '../cars/lib.mjs';
import { byFace, hangs } from '../cars/build.mjs';

/** Without the inner layer of the windows: it is wound the other way round and would lie like fog in front of the driver. */
function outwards(g) {
  const { position: p } = g.attributes;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  return pick(g, [...Array(g.index.count / 3).keys()].filter((f) => {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, g.index.getX(f * 3 + k)));
    n.subVectors(b, a).cross(c.clone().sub(a));
    return n.x * a.x + n.y * (a.y - 0.6) + n.z * (a.z + 0.4) > 0;
  }));
}

/** Sorts the parts into `car`. @returns { road, wheel, ring } the brakes of the left wheels, the steering wheel and its rim */
export function sortMalibu(car, parts) {
  const swings = hangs({ front: [-0.32, 0.96], rear: [-1.33, -0.21], side: 0.6, low: 0.22, hood: [1.05, 2.25, 0.84, 0.8], boot: [-2.43, -1.88, 0.66, 0.6] });
  /** The colour of a piece, 0 dark to 15 bright: the original tells its materials apart by it. */
  const tone = (g) => Math.round(Math.sqrt(g.attributes.color.getX(g.index.getX(0))) * 15);
  const warm = (g) => g.attributes.color.getX(g.index.getX(0)) > g.attributes.color.getZ(g.index.getX(0)) * 3;
  const road = { a: [], b: [] }; // what is behind the spokes of the left wheels
  const wheel = [];
  let ring;

  car.sort(parts, (part, n) => {
    if (n > 9 && n < 18) return null;
    return (b, i, g) => {
      const c = b.getCenter(new THREE.Vector3());
      const [x, y, z] = [Math.abs(c.x), c.y, c.z];
      const far = Math.max(Math.abs(b.min.x), Math.abs(b.max.x));
      const panel = swings(b);
      const inside = far < 0.875 && b.min.y > 0.26 && b.max.z < 1.25 && b.min.z > -1.5;
      switch (n) {
        case 0: {
          const t = tone(g);
          if (b.min.x * b.max.x > 0 && far > 1 && b.max.z < 0.66 && b.min.z > 0.5 && b.max.y - b.min.y < 0.16 && i > 100) return [c.x > 0 ? 'mirror_l' : 'mirror_r', panel];
          if (t === 11 && b.max.z < -2.3) return ['chrome', c.z < -2.3 && y > 0.6 ? 6 : 0];
          if (!inside) return [panel === 5 ? 'm_black' : 'trim', panel];
          if (i === 0) return byFace(g, (q) => (q.y > 0.95 ? 'headliner' : q.y > 0.45 ? 'lower' : 'carpet')).forEach(([k, h]) => car.add(k, h, 0));
          if (t > 14) return ['m_walnut', panel];
          if (b.min.y > 1.2 && x < 0.66) return [t > 7 ? 'headliner' : 'm_black', 0];
          if (t > 11) {
            if (b.min.y > 0.94 && z > 0.5) return ['headliner', 0];
            if (panel) return ['lower', panel];
            if (b.max.y < 0.37) return ['carpet', 0];
            if (b.max.z < 0.4 && x < 0.64 && !(x < 0.13 && b.min.z > -0.35)) return ['seat', 0];
            return [b.min.y > 1.1 ? 'headliner' : 'lower', 0];
          }
          if (t === 8) return [b.max.y < 0.37 ? 'carpet' : y > 1.2 ? 'headliner' : 'm_grey', panel];
          if (panel) return [y > 1 ? 'trim' : 'interior', panel];
          return [g.index.count > 500 && z > 0.5 ? 'interior' : 'm_black', 0];
        }
        case 1: {
          if (warm(g) && z > 1.5) return ['amber', 0];
          if (warm(g) && y > 1.2) return ['brake_light', 0];
          if (b.min.x * b.max.x > 0 && far > 1 && b.max.z < 0.66 && b.min.z > 0.5 && b.min.y > 0.97 && b.max.y < 1.18) return null; // a second glass in front of the door mirrors
          const hub = tone(g) === 10 && b.max.y < 0.56 && x > 0.72;
          if (hub) {
            if (c.x > 0) road[z > 0 ? 'a' : 'b'].push([b.min.x > 0.785 && b.min.y < 0.24 || Math.abs(z - 1.445) < 0.03 || Math.abs(z + 1.42) < 0.03 ? 'brake_disc' : 'caliper', g]);
            return null;
          }
          return [inside && x < 0.79 ? 'm_satin' : 'chrome', panel];
        }
        case 2: return ['m_black', panel];
        case 3: return ['paint', panel];
        case 4:
          if (y < 0.5) return ['tail_glass', 0];
          if (b.max.y > 0.955 && x < 0.45) return ['chrome', 6];
          if (x > 0.62 && (i === 9 || i === 10 || i === 7 || i === 8)) car.add('amber', g);
          if (x > 0.4 && x < 0.5 && g.index.count / 3 > 41 && g.index.count / 3 < 46) return ['reverse_light', panel];
          return [x > 0.5 && g.index.count > 200 ? 'taillight' : 'brake_light', panel];
        case 5:
          if (x > 0.7) car.add('amber', g);
          return ['headlight', 0];
        case 6: return car.add(z > 0 ? 'lamp_glass' : 'tail_glass', outside(g), panel), null;
        case 7: return ['tail_glass', 0];
        case 9: {
          const out = outwards(outside(g));
          if (b.min.y > 1.4) return car.add('m_gloss', out, 0), null;
          return car.add(g.index.count < 60 ? 'brake_light' : 'glass', out, panel), null;
        }
        case 18:
          if (i === 0) ring = g;
          wheel.push([i === 0 ? 'm_rim' : tone(g) > 13 ? 'm_satin' : 'interior', g]);
          return null;
        default: return null; // plates
      }
    };
  });
  return { road, wheel, ring };
}

const SURFACES = /^(interior|lower|seat|stitch|m_walnut|m_black|m_grey|m_satin|carpet)\|/;

/** Lends the cabin of the Malibu to `car`: everything inside, moved by `matrix`. @param Lender the Builder @returns the pieces of the steering wheel and its rim */
export function lendCabin(car, parts, matrix, Lender) {
  const from = new Lender({ id: 'malibu', rim: 'facet', length: 4.935 });
  const { wheel, ring } = sortMalibu(from, parts);
  for (const [key, list] of from.found) {
    if (!SURFACES.test(key)) continue;
    const [surface, panel] = key.split('|');
    if (+panel > 4) continue;
    for (const g of list) {
      g.computeBoundingBox();
      const b = g.boundingBox;
      if (Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) > 0.9 || b.min.y < 0.2 || b.max.z > 1.3 || b.min.z < -1.55 || b.min.y > 1.15) continue;
      car.add(surface, g.clone().applyMatrix4(matrix), +panel);
    }
  }
  const moved = wheel.map(([surface, g]) => [surface, g.clone().applyMatrix4(matrix)]);
  return { wheel: moved, ring: moved[wheel.findIndex(([, g]) => g === ring)][1] };
}
