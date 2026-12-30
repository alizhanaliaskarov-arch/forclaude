// Builds every kind of house once, standing at the origin with its front to the south (+z), out of the drawing
// methods of the first city. Small parts are told from big ones, so that a house far away is only its walls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TownBuildings } from '../city/Buildings.js';
import { drawWorks } from '../city/Industry.js';
import { Glass } from '../city/Skyscrapers.js';
import { drawVillage } from '../city/Village.js';
import { City, Quads, WALLS, facadeMaterial } from '../world/City.js';
import { lightsOf } from '../world/ambience.js';
import { Batch } from '../world/geometry.js';
import { propMaterials } from '../world/Props.js';
import { mulberry32 } from '../world/random.js';
import { STOCK } from './stock.js';

const SMALL = 3.2; // metres: parts below this are details
const DETAIL = 190; // seen from no further than this

/** Parts for Herd: the big ones and the small ones of a batch. */
export function split(batch, material, to, detail = DETAIL, small = SMALL) {
  const [big, tiny] = [[], []];
  const size = new THREE.Vector3();
  for (const g of batch.parts) {
    g.computeBoundingBox();
    g.boundingBox.getSize(size);
    (Math.max(size.x, size.y, size.z) > small ? big : tiny).push(g);
  }
  batch.parts = [];
  return [[big, to], [tiny, Math.min(to, detail)]].filter(([list]) => list.length).map(([list, end]) => {
    const names = new Set(Object.keys(list[0].attributes));
    for (const g of list) for (const n of Object.keys(g.attributes)) if (!names.has(n)) g.deleteAttribute(n);
    const geometry = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    return { geometry, material, to: end };
  });
}

/** Many weak lamps in a row become a few. */
function gather(lights) {
  const cells = new Map();
  for (const l of lights) {
    const key = `${Math.round(l.x / 7)},${Math.round(l.z / 7)}`;
    const c = cells.get(key);
    if (!c) cells.set(key, { ...l });
    else {
      const sum = c.power + l.power;
      c.x += ((l.x - c.x) * l.power) / sum;
      c.z += ((l.z - c.z) * l.power) / sum;
      c.power = sum;
    }
  }
  return [...cells.values()];
}

export class Prefabs {
  constructor(quality, anisotropy, herd) {
    this.herd = herd;
    this.materials = propMaterials();
    this.facade = facadeMaterial(quality.textureSize, anisotropy);
    this.flats = Object.assign(Object.create(City.prototype), { solids: [], rnd: mulberry32(555), b: null });
    this.town = new TownBuildings(quality, anisotropy, this.facade, (walls, house, colour, batches) => this.flats.blockInto(batches, walls, house, colour), this.materials.matte);
    this.extras = new Map(); // name -> {lights, beacons, solids}
  }

  /** Makes a kind of its own. @param draw gets the drawing table: {b, walls, fronts, glass, frame(), ...} */
  make(name, reach, draw, detail) {
    const { town: t } = this;
    t.b = { matte: new Batch(), metal: new Batch() };
    t.sea = false;
    t.floor = 0;
    t.walls = new Quads();
    t.fronts = new Quads();
    t.glass = new Glass();
    t.solids = [];
    t.beacons = [];
    t.named = [];
    t.boards = this.boards;
    const lights = gather(lightsOf(() => draw(t)));
    const parts = [...split(t.b.matte, this.materials.matte, reach, detail), ...split(t.b.metal, this.materials.metal, reach, detail)];
    for (const [quads, material] of [[t.walls, this.facade], [t.fronts, t.frontMaterial], [t.glass, t.glassMaterial]]) if ((quads.pos || quads.data.position).length) parts.push({ geometry: quads.geometry(), material, to: reach });
    if (this.boards?.parts.length) {
      parts.push({ geometry: this.boards.mesh().geometry, material: this.boards.material, to: reach, cast: false });
      this.boards.parts = [];
    }
    this.herd.define(name, parts);
    this.extras.set(name, { lights, beacons: t.beacons, solids: t.solids });
    return this.extras.get(name);
  }

  /** A thing whose drawing puts a roof of its own into `t.group`. */
  roofed(name, reach, draw) {
    const { town: t } = this;
    const before = t.group.children.length;
    const extra = this.make(name, reach, draw);
    const roofs = t.group.children.splice(before);
    const parts = roofs.flatMap((g) => g.children).map((m) => ({ geometry: m.geometry, material: m.material, to: reach, aside: 4.6 }));
    this.herd.kinds.get(name).parts.push(...parts);
    return extra;
  }

  /** The house called `name` in stock.js. */
  get(name) {
    if (this.extras.has(name)) return this.extras.get(name);
    const o = STOCK[name];
    const h = { ...o, x: 0, z: 0, side: 's', floors: o.floors || o.h / 3 };
    return this.make(name, o.reach, (t) => {
      if (o.kind === 'flats') t.flats(t.walls, h, WALLS[o.tone % WALLS.length], t.b);
      else if (o.kind === 'works') drawWorks(t, h);
      else if (['cottage', 'hut', 'store', 'club'].includes(o.kind)) drawVillage(t, h);
      else t[o.kind](h);
    });
  }
}
