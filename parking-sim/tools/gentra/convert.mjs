// Makes public/models/gentra.glb from "Gentra" by uzb_rx7, the tyres of "Chevrolet Cobalt LTZ 2014" by Q.SARDOR and the
// badge of "2021 Chevrolet Malibu 2LZ Premier" by twr422 (all CC BY 4.0, see CREDITS.md).
// Run: node tools/gentra/convert.mjs GENTRA COBALT MALIBU (folders made by tools/cars/plain.mjs)
import * as THREE from 'three';
import { block, islands, move, outside, pick } from '../cars/lib.mjs';
import { Builder, boxOf, byFace, hangs, join, load, patch, smooth } from '../cars/build.mjs';

const LENGTH = 4.515;
const { parts } = await load(process.argv[2], LENGTH);
const [whole, closed] = patch(parts[10].g); // the original lost a few triangles
parts[10].g = whole;
console.log('holes closed', closed);
const tyres = (await load(process.argv[3], 4.479, 2)).parts.filter((p) => p.mat.startsWith('bump_front') && p.g.index.count < 6000);
const other = (await load(process.argv[4], 4.935)).parts;
const car = new Builder({ id: 'gentra', rim: 'fan', length: LENGTH, dense: true, plain: { m_gold: [0xc59a2e, 0.3, 0.85] }, error: { paint: 0.0001, interior: 0.0003, seat: 0.0004, lower: 0.0004, grille: 0.0006, trim: 0.0005, m_black: 0.0008, m_dark: 0.001, m_grey: 0.0008 }, credit: '"Gentra" by uzb_rx7, https://sketchfab.com/3d-models/gentra-99f158337e2741ac9af2848675f9128a, tyres of "Chevrolet Cobalt LTZ 2014" by Q.SARDOR, https://sketchfab.com/3d-models/chevrolet-cobalt-ltz-2014-f91cbef731444f939e263041400216ca, badge of "2021 Chevrolet Malibu 2LZ Premier" by twr422, https://sketchfab.com/3d-models/2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424, all CC BY 4.0, changed' });
const swings = hangs({ front: [-0.16, 0.9], rear: [-1.08, -0.11], side: 0.54, low: 0.22, hood: [1.03, 2.12, 0.7, 0.55], boot: [-2.15, -1.5, 0.7, 0.54] });
const wheel = [];
let ring;

car.sort(parts, (part, n) => {
  if (n < 8 || n === 13) return null; // wheels; aerials that stand on the boot lid
  return (b, i, g) => {
    const c = b.getCenter(new THREE.Vector3());
    const [x, y, z] = [Math.abs(c.x), c.y, c.z];
    const far = Math.max(Math.abs(b.min.x), Math.abs(b.max.x));
    const count = g.index.count / 3;
    const panel = swings(b);
    const inside = far < 0.75 && b.min.y > 0.27 && b.max.z < 1.11 && b.min.z > -1.3;
    if (y > 0.93 && b.min.y > 0.88 && z < -1.85 && x > 0.48 && n !== 10) return null; // feet of the aerials
    const held = b.min.x > 0.17 && b.max.x < 0.52 && b.min.y > 0.67 && b.max.y < 1 && b.min.z > 0.45 && b.max.z < 0.6;
    switch (n) {
      case 8: case 9:
        if (held && n === 8 && i === 0) ring = g;
        if (held) return wheel.push([n === 8 && i === 0 ? 'm_rim' : 'm_black', g]), null;
        if (x > 0.7 && y > 0.85 && z > 0.45) return ['trim', c.x > 0 ? 1 : 2];
        if (Math.abs(z + 2.25) < 0.02 && x < 0.1) return null;
        if (!inside) {
          if (z > 2 && x < 0.45) return ['grille', 0];
          if (z > 0.95 && y > 0.4 && far < 0.7 && !panel) return [count > 150 && count < 230 ? 'm_metal' : n === 8 ? 'm_black' : 'm_grey', 0];
          return [panel > 4 ? 'm_dark' : 'trim', panel];
        }
        if (b.min.y > 0.88 && b.max.y > 1.15 && far > 0.5) return ['trim', panel];
        if (n === 9) {
          if (b.min.y > 1.15) return ['headliner', 0];
          if (panel) return byFace(g, (q) => (q.y > 0.62 ? 'interior' : 'lower')).forEach(([k, h]) => car.add(k, h, panel));
          if (b.max.z < 0.32 && x > 0.14 && b.max.z - b.min.z > 0.15 || b.max.z < -0.4) return ['seat', 0];
          if (b.min.y < 0.34 && b.max.y < 0.5) return ['carpet', 0];
          return [count > 180 || y > 0.8 ? 'interior' : 'm_dark', 0];
        }
        return [b.min.y > 1.15 ? 'm_black' : 'm_gloss', panel];
      case 10:
        if (x > 0.7 && y > 0.88 && z > 0.45 && z < 0.75) return ['paint', c.x > 0 ? 1 : 2];
        return ['paint', panel];
      case 11:
        if (x > 0.7) return [b.min.y < 0.94 ? (c.x > 0 ? 'mirror_l' : 'mirror_r') : 'chrome', c.x > 0 ? 1 : 2];
        return ['chrome', 0];
      case 12: {
        if (z < 0) return ['taillight', 0];
        if (!held || b.max.x - b.min.x < 0.02 && count < 40) return null;
        return wheel.push([count > 1000 || b.max.x - b.min.x < 0.1 ? 'm_gloss' : 'm_satin', g]), null;
      }
      case 14: return null; // somebody's name on the dashboard
      case 15: return z > 1.5 ? (car.add('lamp_glass', outside(g)), null) : ['glass', panel];
      case 16: {
        if (y < 0.5) return ['lens', 0];
        if (x > 0.625) car.add('amber', g);
        return ['headlight', 0];
      }
      case 17: return b.max.z > -1.8 ? ['brake_light', 0] : null; // one red pane is enough
      case 18: return ['lamp_glass', 0];
      case 19: case 20: return x < 0.1 ? null : ['amber', x > 0.8 && z > 0.45 && z < 0.75 ? (c.x > 0 ? 1 : 2) : 0];
      default: return null;
    }
  };
});
for (const [k, list] of car.found) if (k.startsWith('paint')) car.found.set(k, [smooth(join(list), 30)]);
car.thin();

// the cross of the maker, which the original lacks
{
  for (const [surface, p] of [['m_gold', other[0].g], ['chrome', other[1].g]]) {
    const found = islands(p).filter(({ box: b }) => b.max.z - b.min.z < 0.03 && b.min.z > 2.42 && b.min.y > 0.59 && b.max.y < 0.67 && b.max.x < 0.1 && b.min.x > -0.1 && b.max.x - b.min.x > 0.1);
    if (found.length) {
      const one = join(found.map((o) => pick(p, o.faces)));
      one.translate(0, -0.63, -2.44);
      car.put(surface, one.clone().scale(1.15, 1.15, 1).rotateX(-0.28).translate(0, 0.64, 2.165));
      car.put(surface, one.clone().scale(1.1, 1.1, 1).rotateX(-0.12).rotateY(Math.PI).translate(0, 0.8, -2.15), 6);
    }
  }
}
car.pane('mirror_c', 0, 1.236, 0.322, 0.23, 0.062, 0.05);
car.pane('gauges', 0.35, 0.915, 0.735, 0.24, 0.09, 0.25);
car.pane('screen', 0, 0.69, 0.662, 0.2, 0.11, 0.1);
for (const s of [0.66, -0.74]) car.put('m_black', block(s, s + 0.08, 0.5, 0.88, 0.768, 0.79)); // the white bodywork showed between the dashboard and the door
car.facia({
  from: 0.35,
  strips: [[-0.64, -0.13, 0.797, 0.817, 'm_satin']],
  slots: [[0.051, 0.842, 0.094, 0.046], [-0.051, 0.842, 0.094, 0.046], [-0.59, 0.88, 0.085, 0.046], [0.6, 0.88, 0.07, 0.046]],
  keys: [[0, 0.79, 0.17, 6]],
  knobs: [[0.056, 0.612, 0.018], [0, 0.612, 0.018], [-0.056, 0.612, 0.018]],
});
car.arches([[1.4, 0.345], [-1.2, 0.345]], 0.5, 0.82, [0.17, 0.6, -1.8, 1.9]);
car.plate(1, 0.42, 2.25, -0.05);
car.plate(-1, 0.69, -2.15, 0.1, 6);
car.wipers([[0.5, -0.06], [-0.02, -0.48]]);
car.wheel(wheel, ring);
const corner = (front) => {
  const [t, r] = front ? [parts[0], parts[1]] : [parts[2], parts[3]];
  const all = [t, r, ...parts.slice(4, 8)];
  const left = (mat, z) => all.find((p) => p.mat === mat && boxOf(p.g).min.x > 0 && (boxOf(p.g).min.z > 0) === z);
  const own = boxOf(left('tire', front).g).getCenter(new THREE.Vector3());
  const tyre = tyres.map((p) => p.g).find((g) => boxOf(g).min.x > 0 && boxOf(g).min.z > 0).clone();
  const was = boxOf(tyre).getCenter(new THREE.Vector3());
  const r1 = (boxOf(tyre).max.y - boxOf(tyre).min.y) / 2;
  const R = 0.306;
  tyre.applyMatrix4(new THREE.Matrix4().makeTranslation(own.x - 0.005, R, own.z).multiply(new THREE.Matrix4().makeScale(0.92, R / r1, R / r1)).multiply(new THREE.Matrix4().makeTranslation(-was.x, -was.y, -was.z)));
  const rim = left('rim', front).g.clone();
  const q = boxOf(rim);
  const o = q.getCenter(new THREE.Vector3());
  const k = (0.262 * R) / 0.335 / ((q.max.y - q.min.y) / 2);
  rim.applyMatrix4(new THREE.Matrix4().makeTranslation(own.x, R, own.z).multiply(new THREE.Matrix4().makeScale(0.8, k, k)).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)));
  const disc = new THREE.CylinderGeometry(0.15, 0.15, 0.02, 48).rotateZ(Math.PI / 2).translate(own.x - 0.01, R, own.z);
  const caliper = block(own.x - 0.05, own.x + 0.025, R - 0.06, R + 0.06, own.z - 0.17, own.z - 0.1, 0.015);
  if (!caliper.index) caliper.setIndex([...Array(caliper.attributes.position.count).keys()]);
  return car.roadWheel(tyre, { rim: [['rim', rim]], tyre: [['brake_disc', disc]], caliper: [['caliper', caliper]] });
};
car.swings([[1, 0.88], [2, 0.88], [3, -0.13], [4, -0.13]], { pivot: [0.96, 1.05], angle: -48 }, { pivot: [1.0, -1.58], angle: 62 }, 0.79);
car.extras.decor = 'metal';
car.write({ ahead: corner(true), behind: corner(false), eye: [0.35, 1.1, 0.02] });
