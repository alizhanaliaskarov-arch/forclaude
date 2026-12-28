// Collects everything that lies on the ground (asphalt, slabs, kerbs, paint) and draws each
// material in one call. The car park and the roads both build with it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { asphaltTextures, kerbTexture, mulberry32, slabTexture } from './textures.js';
import { decayAtlas, symbolAtlas, symbolQuad, useWearMap, wearMap, wornPaintTexture } from './groundMaps.js';
import { flatShape, sweep, worldUV } from './geometry.js';
import { KERB, WALK } from './layout.js';
import { wettable } from './WetGround.js';

export const PAINT_Y = 0.012;
export const SLAB_Y = KERB.height - 0.02;
const KERB_PROFILE = [[0, 0], [0.012, 0.115], [0.045, 0.15], [KERB.width, 0.15], [KERB.width, SLAB_Y - 0.03]];

export class Paving {
  constructor(quality, anisotropy) {
    const size = quality.textureSize;
    const asphalt = asphaltTextures(size, anisotropy);
    const paint = wornPaintTexture(size / 2, anisotropy);
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const onGround = (o) => std({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o });
    this.materials = {
      asphalt: std({ map: asphalt.map, normalMap: asphalt.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: asphalt.roughnessMap, roughness: 1 }),
      slabs: std({ map: slabTexture(size / 2, anisotropy), roughness: 0.92 }),
      kerbs: std({ map: kerbTexture(size / 4, anisotropy), roughness: 0.88 }),
      decay: onGround({ map: decayAtlas(size, anisotropy), roughness: 0.55, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      white: onGround({ map: paint, roughness: 0.62, color: 0xf2f0e8 }),
      yellow: onGround({ map: paint, roughness: 0.62, color: 0xe3ac22 }),
      blue: onGround({ map: paint, roughness: 0.7, color: 0x2a5fae }),
      symbols: onGround({ map: symbolAtlas(anisotropy), roughness: 0.6, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    };
    useWearMap(this.materials.asphalt, wearMap(size * 2, anisotropy));
    for (const [kind, m] of Object.entries(this.materials)) wettable(m, { asphalt: { puddles: 1, darker: 0.6 }, slabs: { puddles: 0.45, darker: 0.6 }, kerbs: { darker: 0.62 } }[kind] || { puddles: 0.6, darker: 0.8 });
    this.meshes = [];
    this.lists = {};
    this.zones = [];
    this.zone = 'first'; // what follows belongs to this part of the world: drawn on its own
    this.solids = [];
  }

  add(kind, geo) {
    ((this.lists[this.zone] ||= {})[kind] ||= []).push(geo.index ? geo.toNonIndexed() : geo);
  }

  /** Asphalt rectangle; `wear` maps (x, z) to the wear map. */
  asphalt([x0, z0, x1, z1], wear, step = 12, y = 0) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) / step), Math.ceil((z1 - z0) / step));
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.attributes.position;
    const w = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
      w.set(wear(p.getX(i), p.getZ(i)), i * 2);
    }
    g.setAttribute('aWear', new THREE.BufferAttribute(w, 2));
    this.add('asphalt', g);
    if (!y) this.solids.push({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 + 0.6, d: z1 - z0 + 0.6, h: 1, y: -1 });
  }

  /** Cracks, tar and patches here and there on a piece of asphalt. @param every one per so many square metres */
  age([x0, z0, x1, z1], every = 110) {
    const rnd = (this.chance ||= mulberry32(5150));
    const [w, d] = [x1 - x0, z1 - z0];
    for (let n = Math.floor((w * d) / every + rnd()); n > 0; n--) {
      const kind = Math.floor(rnd() * 4);
      const size = Math.min([5, 4, 3.4, 2.6][kind] * (0.8 + rnd() * 0.5), Math.min(w, d) * 0.7);
      const m = size * 0.72;
      if (w < 2 * m || d < 2 * m) continue;
      const g = new THREE.PlaneGeometry(size, size);
      const uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setXY(i, ((kind % 2) + uv.getX(i)) / 2, 1 - ((kind >> 1) + 1 - uv.getY(i)) / 2);
      g.rotateX(-Math.PI / 2);
      g.rotateY(kind === 2 ? (rnd() < 0.5 ? 0 : Math.PI / 2) : rnd() * 6.28);
      g.translate(x0 + m + rnd() * (w - 2 * m), 0.007, z0 + m + rnd() * (d - 2 * m));
      this.add('decay', g);
    }
  }

  /** Painted bar centred at (x, z). */
  bar(kind, x, z, w, d, rot = 0) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    if (rot) g.rotateY(rot);
    g.translate(x, PAINT_Y, z);
    this.add(kind, worldUV(g, 2.3));
  }

  /** Painted outline shape, given in metres around (x, z); heading 0 points its +y north. */
  shape(kind, pts, x, z, heading = 0) {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))));
    g.rotateX(-Math.PI / 2);
    g.rotateY(heading);
    g.translate(x, PAINT_Y, z);
    this.add(kind, worldUV(g, 2.3));
  }

  symbol(cell, x, z, w, d, heading = 0) {
    this.add('symbols', symbolQuad(cell, x, z, w, d, heading, PAINT_Y + 0.002));
  }

  kerb(pts, closed = false) {
    const g = sweep(pts, KERB_PROFILE, closed);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2);
    this.add('kerbs', g);
  }

  /** Sidewalk behind a kerb line, with an edge down to the grass. */
  walk(pts, width = WALK) {
    const w = KERB.width;
    this.add('slabs', worldUV(sweep(pts, [[w, SLAB_Y], [w + width, SLAB_Y], [w + width, -0.08]]), 2.4));
  }

  /** Paved area with any outline, with an edge down into the ground. */
  slab(pts, y = SLAB_Y) {
    this.add('slabs', worldUV(flatShape(pts, y), 2.4));
    const area = pts.reduce((sum, [x, z], i) => {
      const [nx, nz] = pts[(i + 1) % pts.length];
      return sum + x * nz - nx * z;
    }, 0);
    const outline = area > 0 ? [...pts].reverse() : pts;
    this.add('slabs', worldUV(sweep(outline, [[0, y], [0, -0.08]], true), 2.4));
  }

  /** Paved area with a finished shape. */
  slabGeometry(g) {
    this.add('slabs', worldUV(g, 2.4));
  }

  /** Low solid the wheels can climb. */
  step(x0, z0, x1, z1, h = KERB.height, slope = 0.12) {
    this.solids.push({ type: 'bump', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, slope });
  }

  build(group) {
    for (const [zone, lists] of Object.entries(this.lists)) {
      for (const [kind, list] of Object.entries(lists)) {
        const mesh = new THREE.Mesh(mergeGeometries(list), this.materials[kind]);
        mesh.name = kind;
        mesh.receiveShadow = true;
        mesh.castShadow = kind === 'kerbs';
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        this.meshes.push(mesh);
        this.zones.push({ zone, kind, mesh });
        list.forEach((g) => g.dispose());
      }
    }
    this.lists = {};
  }
}
