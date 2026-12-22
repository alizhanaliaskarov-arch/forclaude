// Puts the whole site together: car park, roads, shop, street furniture, greenery and city.
// Collects the collision shapes of all builders in `solids` (see PhysicsWorld).
import * as THREE from 'three';
import { Batch } from './geometry.js';
import { City } from './City.js';
import { Greenery } from './Greenery.js';
import { ParkingLot } from './ParkingLot.js';
import { Paving } from './Paving.js';
import { Props, propMaterials } from './Props.js';
import { Shop, claddingTexture } from './Shop.js';
import { buildRoads } from './Roads.js';

export class World {
  constructor(scene, quality, anisotropy) {
    this.group = new THREE.Group();
    this.group.name = 'world';
    scene.add(this.group);

    const { matte, metal } = propMaterials();
    const clad = new THREE.MeshStandardMaterial({ vertexColors: true, map: claddingTexture(quality.textureSize / 2, anisotropy), roughness: 0.5, metalness: 0.08 });
    const near = { matte: new Batch(), metal: new Batch(), clad: new Batch() };
    const far = { matte: new Batch(), metal: new Batch() };

    const paving = new Paving(quality, anisotropy);
    this.lot = new ParkingLot(paving, { matte });
    buildRoads(paving);
    const props = new Props(near, anisotropy);
    const shop = new Shop(paving, near, props, anisotropy);
    const city = new City(quality, anisotropy, far);
    const greenery = new Greenery(quality, anisotropy, {
      soil: this.lot.soil,
      bushes: [...this.lot.bushes, ...shop.bushes],
      trees: this.lot.trees,
    });

    for (const part of [paving, props, shop]) part.build(this.group);
    this.group.add(
      this.lot.group,
      near.matte.mesh(matte, 'props'),
      near.metal.mesh(metal, 'props-metal'),
      near.clad.mesh(clad, 'cladding', { uvSize: 2.4 }),
      far.matte.mesh(matte, 'city-details', { cast: false }),
      far.metal.mesh(metal, 'city-metal', { cast: false }),
      city.group,
      greenery.group,
    );

    this.solids = [paving, this.lot, props, shop, city, greenery].flatMap((p) => p.solids);
    // invisible fence before the hills
    const E = 1200;
    for (const [x, z, w, d] of [[E, 0, 2, 2 * E], [-E, 0, 2, 2 * E], [0, E, 2 * E, 2], [0, -E, 2 * E, 2]]) {
      this.solids.push({ type: 'box', x, z, w, d, h: 30 });
    }
  }
}
