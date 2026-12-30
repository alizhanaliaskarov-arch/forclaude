// Puts the whole site together: car park, roads, shop, street furniture, greenery and city.
// Collects the collision shapes of all builders in `solids` (see PhysicsWorld).
import * as THREE from 'three';
import { Batch } from './geometry.js';
import { City } from './City.js';
import { Greenery } from './Greenery.js';
import { ParkingLot } from './ParkingLot.js';
import { LOT } from './layout.js';
import { Paving } from './Paving.js';
import { Props, propMaterials } from './Props.js';
import { Shop, claddingTexture } from './Shop.js';
import { buildRoads } from './Roads.js';
import { TownBuildings, newBatches } from '../city/Buildings.js';
import { buildTownGround } from '../city/TownGround.js';
import { Signals, furnish, water } from '../city/TownProps.js';
import { BLOCK, COAST, LAMPS, SALON, WASHES } from '../city/plan.js';
import { Panels, buildHighwayGround, furnishHighway } from '../city/HighwayScene.js';
import { buildSea, furnishCoast } from '../city/Coast.js';
import { buildSpeedBumps, signSpeedBumps } from '../city/SpeedBumps.js';
import { CarWash } from '../city/CarWash.js';
import { Boards } from '../city/Boards.js';
import { CarParks } from '../city/CarParks.js';
import { Showroom } from '../city/Showroom.js';
import { DECKS } from '../city/decks.js';
import { buildInterchangeGround, furnishInterchange } from '../city/Interchange.js';
import { buildCrops, buildSails, buildSoil, buildTracks, furnishCountry, furnishPond, pondWater } from '../city/Country.js';
import { MILL } from '../city/country.js';
import { Yards, buildSteam } from '../city/Industry.js';
import { ROADS, HILL_ROAD, LAKE_ROAD } from '../city/highway.js';
import { buildLake, furnishHill, furnishLake, hillSoil, lakeBanks } from '../city/LakeAndHill.js';
import { lightTheLamps, shared } from './ambience.js';
import { Glare } from './Glare.js';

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
    paving.age([-LOT.width / 2, -LOT.depth / 2, LOT.width / 2, LOT.depth / 2], 170);
    buildRoads(paving);
    const props = new Props(near, anisotropy);
    const shop = (this.shop = new Shop(paving, near, props, anisotropy));
    const city = new City(quality, anisotropy, far);
    const lawns = buildTownGround(paving);
    paving.zone = 'second';
    lawns.push(...buildTownGround(paving, 1));
    paving.zone = 'third';
    lawns.push(...buildTownGround(paving, 2));
    paving.zone = 'works';
    lawns.push(...buildTownGround(paving, 3));
    paving.zone = 'village';
    lawns.push(...buildTownGround(paving, 4));
    paving.zone = 'country';
    buildTracks(paving);
    paving.zone = 'interchange';
    lawns.push(...buildInterchangeGround(paving));
    ROADS.forEach((road, i) => {
      paving.zone = `highway${i}`;
      lawns.push(...buildHighwayGround(paving, road));
    });
    lawns.push(lakeBanks(), hillSoil());
    this.distant = []; // {box, reach, object}: not drawn from further away than `reach`
    const town = new TownBuildings(quality, anisotropy, city.facade, (walls, house, colour, batches) => city.blockInto(batches, walls, house, colour), matte);
    this.town = town;
    const yards = new Yards();
    for (const [id, block] of Object.entries(BLOCK)) {
      const batches = newBatches();
      town.block(id, batches);
      props.into(batches, () => {
        furnish(id, props);
        if (block.works) yards.furnish(id, props);
      });
      const [coloured, bright] = [batches.matte.mesh(matte, `props-${id}`), batches.metal.mesh(metal, `metal-${id}`)];
      this.group.add(coloured, bright);
      this.fade(coloured, block.works ? 1500 : 800); // cooling towers and chimneys are seen from afar
      this.fade(bright, 350);
    }
    for (const { mesh } of town.meshes) this.fade(mesh, mesh.name.startsWith('glass') ? 2600 : 1500);
    const panels = new Panels(anisotropy);
    for (const [name, fill] of [
      ['highway', () => furnishHighway(props, panels, ROADS[0])],
      ['lake', () => {
        furnishHighway(props, panels, LAKE_ROAD);
        furnishLake(props);
      }],
      ['hill', () => {
        furnishHighway(props, panels, HILL_ROAD);
        this.tunnelLamps = furnishHill(props, panels);
      }],
      ['interchange', () => furnishInterchange(props, panels)],
      ['country', () => furnishCountry(props, panels)],
      ['pond', () => furnishPond(props)],
      ['coast', () => {
        for (const l of LAMPS) if (l.shore) props.lamp(l.x, l.z, 0.13, [l.dir]);
        furnishCoast(props, panels);
      }],
    ]) {
      const batches = newBatches();
      props.into(batches, fill);
      const parts = [batches.matte.mesh(matte, `props-${name}`), batches.metal.mesh(metal, `metal-${name}`)];
      this.group.add(...parts);
      if (name === 'coast') parts.forEach((m, i) => this.fade(m, i ? 450 : 1300));
      else parts.forEach((m) => this.fade(m, 700));
    }
    const boards = panels.mesh();
    const sea = buildSea();
    this.group.add(boards, sea, buildLake(), this.tunnelLamps);
    this.fade(this.tunnelLamps, 500);
    const crossings = newBatches();
    props.into(crossings, () => {
      this.signals = new Signals(props, crossings);
      signSpeedBumps(props);
    });
    const soil = buildSoil(quality, anisotropy);
    this.sails = buildSails(matte);
    const crops = buildCrops(quality, anisotropy);
    this.group.add(soil, this.sails, pondWater(), ...crops);
    for (const m of crops) this.fade(m, quality.name === 'high' ? 420 : 260);
    this.fade(soil, 1400);
    this.humps = buildSpeedBumps(matte);
    this.group.add(this.humps);
    this.group.add(crossings.matte.mesh(matte, 'crossings'), crossings.metal.mesh(metal, 'crossings-metal'), this.signals.mesh, this.signals.halos, town.group, water());
    const greenery = (this.greenery = new Greenery(quality, anisotropy, {
      soil: [...this.lot.soil, ...lawns],
      bushes: [...this.lot.bushes, ...shop.bushes],
      trees: this.lot.trees,
    }));

    for (const part of [paving, props, shop]) part.build(this.group);
    for (const { zone, kind, mesh } of paving.zones) if (zone !== 'first' || kind !== 'asphalt') this.fade(mesh, kind === 'asphalt' || kind === 'slabs' ? 1000 : 330);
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

    this.washes = WASHES.map((w) => new CarWash(w, matte, metal));
    this.group.add(...this.washes.map((w) => w.group));
    const signs = new Boards(anisotropy);
    const decks = new CarParks(matte, metal, anisotropy, signs);
    const salon = new Showroom(matte, metal, signs);
    for (const [mesh, reach] of decks.meshes) this.fade(mesh, reach);
    for (const h of town.named) signs.add('mall', ...h);
    this.salon = salon;
    this.group.add(decks.group, salon.group, signs.mesh());

    this.paving = paving;
    this.glare = new Glare(props.glows);
    this.beacons = new Glare(town.beacons, [1, 0.1, 0.06]);
    this.steam = buildSteam(town.steam);
    this.group.add(this.steam, this.glare.points, this.beacons.points);
    lightTheLamps();

    this.solids = [paving, this.lot, props, shop, city, town, greenery, ...this.washes, decks, salon].flatMap((p) => p.solids);
    greenery.sow(quality, [...paving.meshes, soil], this.solids);
    // invisible fence before the hills; in the east is the sea
    const E = 1200;
    const [mid, long] = [(COAST.end - E) / 2, COAST.end + E + 2];
    for (const [x, z, w, d] of [[-E, 0, 2, 2 * E], [mid, E, long, 2], [mid, -E, long, 2]]) {
      this.solids.push({ type: 'box', x, z, w, d, h: 30 });
    }
  }
  /** @param k 0..1: how bright the signs and the washes are lit @param dark do the traffic lights glare? */
  setNight(k, dark) {
    for (const w of this.washes) w.setNight(k);
    this.shop.setNight(k);
    this.signals.halos.visible = dark;
  }

  /** @param reach metres from which on nobody misses the thing */
  fade(object, reach) {
    object.geometry.computeBoundingBox();
    this.distant.push({ object, box: object.geometry.boundingBox, reach });
  }

  /** What is far from the camera is left out, or drawn with less detail. */
  update(eye, look, time) {
    this.signals.update(time);
    for (const { object, box, reach } of this.distant) object.visible = box.distanceToPoint(eye) < reach;
    this.greenery.update(eye);
    this.sails.visible = Math.hypot(eye.x - MILL.x, eye.z - MILL.z) < 900;
    this.sails.rotation.z = -performance.now() / 2600;
    this.town.update(eye);
    const near = eye.x > HILL_ROAD.from[0] - 150 && eye.x < HILL_ROAD.to[0] + 150 && eye.z > 0 && eye.z < 560;
    shared.uTunnel.value = near ? 1.25 : 0;
    this.salon.group.visible = Math.hypot(eye.x - SALON.x, eye.z - SALON.z) < 700;
    // the ceilings of the nearest car park keep the daylight out
    const gap = ({ x, z }) => Math.hypot(eye.x - x, eye.z - z);
    const deck = DECKS.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    if (gap(deck) < 300) {
      shared.uDeck.value.set(...deck.rect);
      shared.uDeckTop.value = deck.top;
    } else shared.uDeckTop.value = 0;
  }
}
