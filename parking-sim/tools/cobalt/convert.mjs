// Makes public/models/cobalt.glb from "Chevrolet Cobalt LTZ 2014" by Q.SARDOR, with the cabin and the badge
// of "2021 Chevrolet Malibu 2LZ Premier" by twr422 (both CC BY 4.0, see CREDITS.md).
// Run: node tools/cobalt/convert.mjs COBALT MALIBU (folders made by tools/cars/plain.mjs)
import * as THREE from 'three';
import { block, islands, outside, pick, pipe } from '../cars/lib.mjs';
import { Builder, boxOf, byFace, hangs, join, load, single, smooth, towards } from '../cars/build.mjs';
import { lendCabin } from '../malibu/sort.mjs';

const LENGTH = 4.479;
const { parts } = await load(process.argv[2], LENGTH);
const other = (await load(process.argv[3], 4.935)).parts;
const car = new Builder({ id: 'cobalt', rim: 'twelve', length: LENGTH, dense: true, plain: { m_gold: [0xc59a2e, 0.3, 0.85] }, error: { paint: 0.0005, interior: 0.0004, seat: 0.0004, lower: 0.0004, trim: 0.0015, chrome: 0.0002, m_gloss: 0.001, tail_glass: 0.0002, taillight: 0.0002, brake_light: 0.0002, glass: 0.0008 }, credit: '"Chevrolet Cobalt LTZ 2014" by Q.SARDOR, https://sketchfab.com/3d-models/chevrolet-cobalt-ltz-2014-f91cbef731444f939e263041400216ca, cabin and badge of "2021 Chevrolet Malibu 2LZ Premier" by twr422, https://sketchfab.com/3d-models/2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424, both CC BY 4.0, changed' });
const swings = hangs({ front: [-0.24, 0.98], rear: [-1.36, -0.12], side: 0.55, low: 0.22, hood: [1.24, 2.16, 0.78, 0.72], boot: [-2.22, -1.64, 0.68, 0.6] });

const behind = (v) => new THREE.Vector3(Math.sign(v.x) * 2.2, 0.9, -5);

car.sort(parts, (part, n) => {
  if (n < 16) return null; // wheels
  return (b, i, g) => {
    const c = b.getCenter(new THREE.Vector3());
    const [x, y, z] = [Math.abs(c.x), c.y, c.z];
    const far = Math.max(Math.abs(b.min.x), Math.abs(b.max.x));
    const count = g.index.count / 3;
    const size = b.getSize(new THREE.Vector3());
    const side = c.x > 0 ? 1 : 2;
    const panel = swings(b);
    const mirror = far > 0.77 && b.min.y > 0.9 && z > 0.55 && z < 0.85;
    switch (n) {
      case 21:
        if (mirror) return ['paint', side];
        return ['paint', size.z > 2 ? 0 : panel];
      case 16:
        if (z < -2 && x < 0.2 && y > 0.83) return null; // the black badge on the boot
        if (y > 1.05) return ['m_black', 0];
        if (z < -1.5 && count > 600 && count < 800 && size.y < 0.1) car.add(y > 0.85 ? 'amber' : 'reverse_light', g);
        if (z < -1.5 && x > 0.45 && y > 0.6) return car.add('chrome', towards(g, behind).translate(-Math.sign(c.x) * 0.004, 0, 0.007), 0), null;
        return ['chrome', 0];
      case 17:
        if (b.max.y > 1.42) return ['trim', 0];
        if (b.min.y < 1 && b.min.y > 0.9 && b.max.y < 1.36 && size.x > 1.2 && size.z > 0.6) { // the black rim of the windscreen, without the wedge behind the mirror
          const q = g.attributes.position;
          const mid = (f, get) => (get(g.index.getX(f * 3)) + get(g.index.getX(f * 3 + 1)) + get(g.index.getX(f * 3 + 2))) / 3;
          return car.add('trim', pick(g, [...Array(count).keys()].filter((f) => Math.abs(mid(f, (v) => q.getX(v))) > 0.3 || mid(f, (v) => q.getY(v)) < 1.1)), 0), null;
        }
        if (z > 1.1 && b.min.y > 0.9 && size.z < 0.25) return ['trim', 0]; // at the foot of the windscreen
        if (mirror) return car.add('trim', towards(smooth(single(g), 50), new THREE.Vector3(c.x * 0.6, 1.05, -0.6)), side), null; // the glass of it is new, see below
        if (Math.abs(z) > 2.1 && x < 0.1 && far < 0.12 && y > 0.6) return null; // badges
        if (i === 42) return byFace(g, (q) => (q.y > 0.95 ? 'headliner' : 'carpet')).forEach(([k, h]) => car.add(k, h, 0));
        if (i === 31 || i === 64) return ['headliner', 0];
        if (b.min.y > 1.1 && z < 0.7 && z > -0.9 && far < 0.62) return size.x < 0.25 ? null : ['headliner', 0];
        if (far < 0.7 && b.min.z > -1.4 && b.max.z < 1.38 && b.max.y < 1.2 && b.min.y > 0.22) return null; // the cabin comes from the Malibu
        if (z > 1.9 && y > 0.3 && !panel && x < 0.45) return ['grille', 0];
        return ['trim', panel];
      case 18: case 19: case 20: return null;
      case 22: return i < 3 && i > 0 || i === 4 || i > 16 ? null : (car.add('glass', outside(g), size.x > 1 ? 0 : panel), null);
      case 23: case 24:
        if (y > 0.5 && i === 0) car.add('amber', pick(g, [...Array(g.index.count / 3).keys()].filter((f) => {
          const k = g.index.getX(f * 3);
          return Math.abs(g.attributes.position.getX(k)) > 0.7 || g.attributes.position.getY(k) > 0.72;
        })));
        return [y < 0.5 ? 'lens' : 'headlight', 0];
      case 25: return x > 0.78 ? ['amber', 0] : ['lamp_glass', 0];
      case 26: return byFace(g, (q) => (q.y > 0.912 ? 'taillight' : q.y < 0.782 ? 'brake_light' : 'tail_glass')).forEach(([k, h]) => car.add(k, h, 0));
      case 27: return y > 1.2 ? null : ['brake_light', 0];
      case 28: case 29: return y > 1.05 && y < 1.2 ? ['brake_light', 0] : null; // the same red glass once more
      default: return null;
    }
  };
});
for (const [k, list] of car.found) if (k.startsWith('paint')) car.found.set(k, [smooth(join(list), 30)]);
for (const k of ['taillight|0', 'brake_light|0', 'tail_glass|0']) car.found.set(k, [towards(single(join(car.found.get(k))), behind)]);
const lent = lendCabin(car, other, new THREE.Matrix4().makeTranslation(0, -0.01, 0.03).multiply(new THREE.Matrix4().makeScale(0.87, 0.965, 0.96)), Builder);
for (const k of ['headliner|0']) car.found.set(k, [towards(join(car.found.get(k)), new THREE.Vector3(0, 0.85, 0.15))]);
{ // the black rim of the windscreen shows through the lining otherwise
  const { position: p, normal: n } = car.found.get('headliner|0')[0].attributes;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.012, p.getY(i) + n.getY(i) * 0.012, p.getZ(i) + n.getZ(i) * 0.012);
}
car.thin();

for (const s of [1, -1]) car.put(s > 0 ? 'mirror_l' : 'mirror_r', new THREE.PlaneGeometry(0.146, 0.096).rotateY(Math.PI).translate(s * 0.858, 1.008, 0.604), s > 0 ? 1 : 2);
// the golden cross
{
  const found = islands(other[0].g).filter(({ box: b }) => b.max.z - b.min.z < 0.03 && b.min.z > 2.42 && b.min.y > 0.59 && b.max.y < 0.67 && b.max.x < 0.1 && b.min.x > -0.1 && b.max.x - b.min.x > 0.1);
  const rim = islands(other[1].g).filter(({ box: b }) => b.max.z - b.min.z < 0.03 && b.min.z > 2.42 && b.min.y > 0.59 && b.max.y < 0.67 && b.max.x < 0.1 && b.min.x > -0.1 && b.max.x - b.min.x > 0.1);
  for (const [surface, p, list] of [['m_gold', other[0].g, found], ['chrome', other[1].g, rim]]) {
    const one = join(list.map((o) => pick(p, o.faces)));
    one.translate(0, -0.63, -2.44);
    car.put(surface, one.clone().scale(1.2, 1.2, 1).rotateX(-0.12).translate(0, 0.675, 2.2));
    car.put(surface, one.clone().scale(1.15, 1.15, 1).rotateX(-0.1).rotateY(Math.PI).translate(0, 0.895, -2.19), 6);
  }
}
car.put('m_black', block(-0.108, 0.108, 1.158, 1.222, 0.503, 0.53, 0.012));
car.put('m_black', block(-0.012, 0.012, 1.2, 1.31, 0.515, 0.535, 0.004));
car.put('headliner', pipe([[-0.58, 1.235, 0.36], [-0.4, 1.262, 0.4], [0, 1.274, 0.415], [0.4, 1.262, 0.4], [0.58, 1.235, 0.36]], 0.021)); // an even front edge of the roof lining
car.pane('mirror_c', 0, 1.19, 0.5, 0.2, 0.052, 0);
car.pane('gauges', 0.34, 0.931, 0.741, 0.252, 0.097, 0.6);
car.pane('screen', 0, 0.895, 0.728, 0.165, 0.111, 0.6);
car.arches([[1.34, 0.35], [-1.28, 0.35]], 0.52, 0.8, [0.2, 0.6, -1.75, 1.85]);
car.engine({ z0: 1.25, z1: 1.98, half: 0.46, floor: 0.4, top: 0.74 });
car.wipers([[0.5, -0.06], [-0.02, -0.5]]);
car.plate(1, 0.43, 2.245, -0.02);
car.plate(-1, 0.52, -2.235, 0.0);
car.wheel(lent.wheel, lent.ring);
const corner = (front) => {
  const mine = parts.slice(0, 16).filter((p) => { const b = boxOf(p.g); return b.min.x > 0 && (b.min.z > 0) === front; });
  const get = (word) => mine.find((p) => p.mat.startsWith(word))?.g;
  return car.roadWheel(get('bump_front'), { rim: [['rim', get('roda.026')], ['m_satin', get('escape')]], tyre: [['brake_disc', get('roda.043')]], caliper: [['caliper', caliper(boxOf(get('roda.043')))]] });
};
function caliper(b) {
  const c = b.getCenter(new THREE.Vector3());
  const g = block(c.x - 0.045, c.x + 0.035, c.y - 0.06, c.y + 0.06, c.z - 0.15, c.z - 0.085, 0.015);
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  return g;
}
car.swings([[1, 0.95], [2, 0.95], [3, -0.14], [4, -0.14]], { pivot: [0.96, 1.25], angle: -48 }, { pivot: [1.07, -1.68], angle: 62 }, 0.8);
car.extras.decor = 'metal';
car.write({ ahead: corner(true), behind: corner(false), eye: [0.34, 1.12, 0.0] });
