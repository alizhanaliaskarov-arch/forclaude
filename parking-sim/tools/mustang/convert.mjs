// Makes public/models/mustang.glb from "Ford Mustang Mach 1" by BaldGuyMartin (CC BY 4.0, see CREDITS.md).
// Run: node tools/mustang/convert.mjs FOLDER (with scene.gltf and scene.bin)
import * as THREE from 'three';
import { block, islands, outside, pick } from '../cars/lib.mjs';
import { Builder, join, lighter, load } from '../cars/build.mjs';

const LENGTH = 4.76;
const { parts } = await load(process.argv[2], LENGTH, 2);
for (const p of parts) p.g.translate(-0.277, 0, 0); // the original stands there with one door open
const car = new Builder({
  id: 'mustang', rim: 'magnum', length: LENGTH, dense: true,
  error: { chrome: 0.0004, m_satin: 0.0005, m_metal: 0.001, taillight: 0.0008, brake_light: 0.0008, m_walnut: 0.0008, m_saddle: 0.0009, seat: 0.0007 },
  credit: '"Ford Mustang Mach 1" by BaldGuyMartin, https://sketchfab.com/3d-models/ford-mustang-mach-1-fd8d342bb5ad45a999c5908fa0311b58, CC BY 4.0, changed',
});

/** The same on the other side of the car. */
const mirrored = (g) => {
  const out = g.clone();
  const { position: p, normal: n } = out.attributes;
  for (let i = 0; i < p.count; i++) (p.setX(i, -p.getX(i)), n.setX(i, -n.getX(i)));
  return turned(out);
};
const turned = (out) => {
  for (let k = 0; k < out.index.count; k += 3) {
    const a = out.index.getX(k);
    out.index.setX(k, out.index.getX(k + 1));
    out.index.setX(k + 1, a);
  }
  return out;
};
/** One sheet of a window that looks out; some of the original look in. */
const window = (g) => {
  const out = outside(g);
  if (out.index.count) return out;
  const n = g.attributes.normal;
  for (let i = 0; i < n.count * 3; i++) n.array[i] *= -1;
  return turned(g);
};
const middle = (b) => b.getCenter(new THREE.Vector3());
const wheel = [];
const rings = [];

/** The black paint on the bonnet and across the tail: the faces of the paint it lies on, with a picture of their own. */
const DARK = [[600, 0, 755, 365], [0, 1070, 240, 1190], [1222, 485, 1252, 770], [640, 1036, 706, 1070], [1038, 1334, 1068, 1400], [788, 0, 945, 24]].map((r) => r.map((v) => v / 1400));
const decal = (g, panel) => {
  const uv = g.attributes.uv;
  const faces = [];
  for (let f = 0; f < g.index.count / 3; f++) {
    const [u, v] = ['getX', 'getY'].map((c) => [0, 1, 2].map((k) => uv[c](g.index.getX(f * 3 + k))));
    if (DARK.some(([a, b, c, d]) => Math.max(...u) > a && Math.min(...u) < c && Math.max(...v) > b && Math.min(...v) < d)) faces.push(f);
  }
  if (!faces.length) return;
  const skin = lighter(pick(g, faces), 0.0002, true, 0.02, true);
  const { position: p, normal: n } = skin.attributes;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.0012, p.getY(i) + n.getY(i) * 0.0012, p.getZ(i) + n.getZ(i) * 0.0012);
  car.put('m_decal', skin, panel);
};

const surface = (n, mat, b, i, c) => {
  const [w, h] = [b.max.x - b.min.x, b.max.y - b.min.y];
  switch (mat) {
    case 'Chrome_Material': return 'chrome';
    case 'Metal_Finish_Mat': return 'paint';
    case 'Glass_Font': return h > 0.12 ? (b.max.z > 2.166 ? 'lamp_glass' : 'headlight') : h > 0.05 ? 'lens' : 'm_clear';
    case 'Reflective_orange': return 'm_orange';
    case 'Glass': return w > 1 ? 'glass' : c.z < 1 ? 'm_gloss' : 'headlight';
    case 'Glass_Side': case 'Dark_glass': return 'glass';
    case 'Red_Plastic_transparent': return Math.abs(c.x) < 0.56 ? 'brake_light' : 'taillight';
    case 'White_Plastic': return 'reverse_light';
    case 'Floor_Mat': return 'carpet';
    case 'Red_Shiny': return 'm_red';
    case 'Bottom': return 'underbody';
    case 'Tires_Wood_Mat': return 'm_walnut';
    case 'Leather': return w > 1.2 && b.min.y > 1.1 ? 'headliner' : (w > 0.5 && w < 0.6) || w > 1 ? 'seat' : 'm_saddle';
    case 'Black_Shiny': return 'm_dark';
    case 'Matte_Metal': return n === 36 || (Math.abs(c.x) > 0.82 && b.min.y > 0.4) ? 'chrome' : Math.abs(c.x) > 0.82 ? 'm_satin' : 'm_metal';
    case 'Black_Matte_Plastic':
      if (b.min.y > 1 && b.max.z < -0.7) return 'm_louvre';
      if (c.z > -1.2 && c.z < 0.78 && b.min.y > 0.33 && b.max.y < 1.22 && Math.abs(c.x) < 0.82) return b.max.z - b.min.z > 0.15 && w > 0.2 ? 'interior' : 'm_black';
      return 'trim';
    default: throw new Error('mesh ' + n + ' ' + mat);
  }
};

parts.forEach((part, n) => {
  if (n >= 17 && n <= 28) return; // the wheels
  const list = islands(part.g);
  const at = list.map((o) => middle(o.box));
  list.forEach((o, i) => {
    const b = o.box;
    const c = at[i];
    const g = pick(part.g, o.faces);
    if (n === 32 || n === 33) {
      const s = n === 32 ? 'interior' : 'm_walnut';
      if (n === 33) rings.push(g);
      return wheel.push([s, g]);
    }
    if (n >= 29) {
      if (n === 34 && b.min.y < 0.7) return car.add('carpet', g); // the tub hangs on the lid in the original
      const panel = n < 32 ? 5 : 6;
      const s = n === 35 ? 'm_wing' : surface(n, part.mat, b, i, c);
      if (s === 'paint') decal(g, panel);
      return car.add(s, g, panel);
    }
    // whatever has no twin beside a door belongs to a door: the right one is open in the original
    const near = b.min.z > -0.7 && b.max.z < 0.8;
    const twin = near && at.some((d, k) => Math.abs(d.x + c.x) < 0.012 && Math.abs(d.y - c.y) < 0.01 && Math.abs(d.z - c.z) < 0.012 && Math.abs(list[k].faces.length - o.faces.length) <= Math.max(4, o.faces.length * 0.1));
    if (near && !twin && b.max.x < -0.6 && n !== 2 && n !== 6) return;
    if (near && !twin && b.max.x < -0.6 && !(b.min.z > 0.7)) return;
    let s = surface(n, part.mat, b, i, c);
    const door = near && !twin && b.min.x > 0.6 && b.min.z < 0.7;
    if (n === 0 && door && c.y > 0.9) s = 'mirror_l';
    if (s === 'paint' && !door) decal(g, 0);
    const one = s === 'glass' ? window(g) : g;
    if (s === 'taillight' && Math.abs(c.x) > 0.68) car.add('amber', g);
    if (s === 'lens' && c.z > 1.5) car.put('amber', block(b.min.x + 0.01, b.max.x - 0.01, b.min.y + 0.008, b.max.y - 0.008, b.max.z + 0.012, b.max.z + 0.02, 0.003)); // the small lamps in the grille
    if (!door) return car.add(s, one);
    if (n === 9) s = 'm_saddle';
    car.add(s, one, 1);
    car.add(s === 'mirror_l' ? 'mirror_r' : s, mirrored(one), 2);
  });
});
car.thin();
car.pane('mirror_c', 0, 1.166, 0.255, 0.135, 0.04, 0.02);
car.pane('gauges', 0.405, 0.845, 0.418, 0.3, 0.112, 0.06);
car.put('m_gloss', block(-0.105, 0.105, 0.625, 0.745, 0.405, 0.425, 0.006));
car.pane('screen', 0, 0.685, 0.403, 0.19, 0.1, 0);
car.arches([[1.42, 0.37], [-1.315, 0.37]], 0.5, 0.86, [0.2, 0.6, -1.85, 1.85]);
car.engine({ z0: 0.82, z1: 1.95, half: 0.56, floor: 0.34, top: 0.8, v: 4 });
car.plate(1, 0.42, 2.35, 0);
car.plate(-1, 0.4, -2.3, 0);
car.wipers([[0.5, -0.02], [-0.06, -0.52]]);
car.wheel(wheel, join(rings));

const corner = (z) => {
  const [rim, hub, tyre] = [20, 21, 22].map((n) => parts[n].g.clone());
  const pads = islands(hub).map((o) => [o.box.max.y - o.box.min.y, o.box.max.z - o.box.min.z, o.faces]);
  const some = (want) => pick(hub, pads.filter(([h, w]) => want === (h > 0.15 ? (w < 0.1 ? 'caliper' : 'disc') : h > 0.1 ? 'nave' : 'disc')).flatMap(([, , f]) => f));
  const out = car.roadWheel(tyre, { rim: [['chrome', rim], ['rim_dark', some('nave')]], tyre: [['brake_disc', some('disc')]], caliper: [['caliper', some('caliper')]] });
  out.at.z = z;
  return out;
};
car.swings([[1, 0.7], [2, 0.7]], { pivot: [0.92, 0.8], angle: -48 }, { pivot: [1.03, -1.69], angle: 58 }, 0.86);
car.extras.decor = 'wood';
car.write({ ahead: corner(1.42), behind: corner(-1.315), eye: [0.39, 1.04, -0.27] });
