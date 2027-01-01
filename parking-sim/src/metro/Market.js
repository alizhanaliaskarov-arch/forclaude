// The supermarket «Караван» with its car park, where most of the parking tasks are set. It is drawn around
// its own origin (see layout.js) and then stands at PLACE in the city.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch } from '../world/geometry.js';
import { lightsOf } from '../world/ambience.js';
import { LOT, PLACE } from '../world/layout.js';
import { ParkingLot } from '../world/ParkingLot.js';
import { Props } from '../world/Props.js';
import { buildRoads } from '../world/Roads.js';
import { Shop, claddingTexture } from '../world/Shop.js';

const { x: X, z: Z } = PLACE;
const moved = (s) => (s.pts ? { ...s, pts: s.pts.map(([x, z]) => [x + X, z + Z]) } : { ...s, x: s.x + X, z: s.z + Z });

export class Market {
  constructor(paving, quality, anisotropy, { matte, metal }) {
    this.group = new THREE.Group();
    this.group.name = 'market';
    this.group.position.set(X, 0, Z);
    const clad = new THREE.MeshStandardMaterial({ vertexColors: true, map: claddingTexture(quality.textureSize / 2, anisotropy), roughness: 0.5, metalness: 0.08 });
    const b = { matte: new Batch(), metal: new Batch(), clad: new Batch() };
    const before = paving.solids.length;
    paving.zone = 'market';
    this.lights = lightsOf(() => {
      this.lot = new ParkingLot(paving, { matte });
      paving.age([-LOT.width / 2, -LOT.depth / 2, LOT.width / 2, LOT.depth / 2], 170);
      buildRoads(paving);
      this.props = new Props(b, anisotropy);
      this.shop = new Shop(paving, b, this.props, anisotropy);
    }).map(moved);
    for (const list of Object.values(paving.lists.market)) for (const g of list) g.translate(X, 0, Z);
    this.soil = mergeGeometries(this.lot.soil.map((g) => (g.index ? g.toNonIndexed() : g))).translate(X, 0, Z);
    this.solids = [...paving.solids.splice(before), ...this.lot.solids, ...this.props.solids, ...this.shop.solids].map(moved);
    this.glows = this.props.glows.map(([x, y, z]) => [x + X, y, z + Z]);
    for (const part of [this.props, this.shop]) part.build(this.group);
    this.group.add(this.lot.group, b.matte.mesh(matte, 'market-props'), b.metal.mesh(metal, 'market-metal'), b.clad.mesh(clad, 'cladding', { uvSize: 2.4 }));
  }

  update(eye) {
    this.group.visible = Math.hypot(eye.x - X, eye.z - Z) < 900;
  }
}
