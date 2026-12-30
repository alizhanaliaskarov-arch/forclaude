// Driving around the city: the traffic, the cars by the kerb, the trips from address to address and
// what counts as clean driving. The training ground borrows the traffic for one of its races.
import { Session } from '../game/Session.js';
import { nearestOf, within } from '../metro/site.js';
import { Traffic } from './Traffic.js';
import { TrafficBodies } from './TrafficBodies.js';
import { TrafficCars, trafficTypes } from './TrafficCars.js';
import { roomFor } from './places.js';
import { along } from './route.js';

const PAUSE = 3.5; // seconds between arriving and the next address

export class CityDrive {
  /** @param site MetroSite: where the trips lead */
  constructor(physics, gltf, shapes, quality, site) {
    this.site = site;
    this.quality = quality;
    this.types = trafficTypes(shapes);
    this.bodies = new TrafficBodies(physics);
    this.cars = new TrafficCars(gltf, quality.traffic, { detail: quality.name });
    this.everyone = new Map(); // site -> its traffic
    this.use(site);
    this.parked = site.cars(quality.name === 'high' ? 1 : 0.75);
    this.free = site.free(this.parked);
    this.on = false;
  }

  /** The traffic of the map the player is on from now on. */
  use(site) {
    this.traffic?.clear();
    if (!this.everyone.has(site)) this.everyone.set(site, new Traffic(this.types, { net: site.net, count: this.quality.traffic, seed: 1 + Math.floor(Math.random() * 1e6), bodies: this.bodies, near: [40, this.quality.name === 'high' ? 260 : 190] }));
    this.traffic = this.everyone.get(site);
  }

  start(spec, pose) {
    this.on = true;
    this.spec = spec;
    this.cars.group.visible = true;
    this.last = null;
    this.traffic.start(this.me(pose));
    this.goTo(this.site.pick(this.free, pose), pose);
  }

  /** Only the traffic, without a trip. */
  startTraffic(spec, pose) {
    this.spec = spec;
    this.cars.group.visible = true;
    this.traffic.start(this.me(pose));
  }

  stop() {
    this.traffic.clear();
    this.cars.group.visible = false;
    if (!this.on) return;
    this.on = false;
    this.session = this.route = null;
  }

  me(pose) {
    return { ...pose, length: this.spec.length, halfWidth: this.spec.outline.reduce((a, [, w]) => Math.max(a, w), 0) };
  }

  /** The player changed cars at the showroom. */
  setCar(spec) {
    this.spec = spec;
    this.session = new Session({ mode: 'any', par: Infinity }, roomFor(this.spot, spec.length), spec);
  }

  /** The next address. */
  goTo(spot, pose) {
    this.spot = spot;
    this.errand = null;
    this.place = this.site.describe(spot);
    this.session = new Session({ mode: 'any', par: Infinity }, roomFor(spot, this.spec.length), this.spec);
    this.faults = 0;
    this.wait = 0;
    this.plan(pose);
    this.metres = this.route.length; // what the trip is paid for
  }

  /** The car was carried to another place: that part of the way is not paid. */
  carried(pose) {
    if (!this.on) return;
    this.plan(pose);
    this.metres = Math.min(this.metres, this.route.length);
  }

  goAnywhere(pose) {
    this.goTo(this.site.pick(this.free.filter((s) => s !== this.spot), pose, Math.random() < 0.2), pose);
  }

  /** To some address in another part of the city. */
  goAcross(pose) {
    this.goTo(this.site.pick(this.free, pose, true), pose);
  }

  goNear(x, z, pose) {
    const { washes, salons, services, lots } = this.site;
    const kinds = [['wash', washes, 14], ['salon', salons, 14], ['salon', lots.salons, 24], ['service', services, 12]];
    for (const [kind, list, r] of kinds) if (list.some((p) => Math.hypot(x - p.x, z - p.z) < r)) return this.goErrand(kind, pose, { x, z });
    const best = nearestOf(this.free, { x, z });
    // in a car park with floors: on any of them
    const same = best.kind === 'deck' ? this.free.filter((s) => s.deck === best.deck) : [best];
    this.goTo(same[Math.floor(Math.random() * same.length)], pose);
  }

  /** An errand is a place the player drives to for its own sake; nobody pays for the way. @param kind 'service', 'wash', 'salon', 'fuel' or 'drift' */
  goErrand(kind, pose, near = pose) {
    const { washes, salons, services } = this.site;
    const list = { wash: washes, service: services, salon: salons, drift: this.free.filter((s) => s.name === 'Аэродром') }[kind] || this.free.filter((s) => s.kind === 'pump');
    this.goTo(nearestOf(list, near), pose);
    this.errand = kind;
  }

  /** The place out of a list the car stands at, or undefined. @param a metres to the side @param b along @param along how straight, 0..1 */
  at(list, pose, a, b, along = 0) {
    if (Math.abs(pose.speed) > 0.15 || Math.abs(pose.up || 0) > 1.5) return undefined;
    return list.find((s) => {
      if (Math.abs(s.x - pose.x) + Math.abs(s.z - pose.z) > 14) return false;
      const w = within(s, pose);
      return Math.abs(w.a) < a && Math.abs(w.b) < b && w.along >= along;
    });
  }

  atPump(pose) {
    return this.at(this.site.pumps, pose, 1.1, 2.2, 0.93) || null;
  }

  atWash(pose) {
    return !!this.at(this.site.washes, pose, 0.9, 1.3, 0.97);
  }

  /** Does the car stand at the door of the showroom? */
  atSalon(pose) {
    return this.at(this.site.salons, pose, 3.4, 6);
  }

  /** Does the car stand in front of the workshop? */
  atService(pose) {
    return !!this.at(this.site.services, pose, 1.6, 3);
  }

  plan(pose) {
    this.route = this.site.route(pose, this.spot);
    this.planned = 0.5;
  }

  /** What the arrow points to: along the streets first, straight to the place at the end. */
  guide(pose) {
    const direct = Math.hypot(this.spot.x - pose.x, this.spot.z - pose.z);
    // in a car park with floors: round the ramp, up or down
    const here = this.site.deckOf(pose.x, pose.z);
    const { deck } = this.spot;
    if (here || (deck && direct < 45)) {
      const next = (here || deck).way(pose, (here || deck) === deck ? this.spot : null);
      if (next) return { ...next, d: Math.max(direct, Math.hypot(next.x - pose.x, next.z - pose.z)) };
    }
    if (direct < 28 || !this.route) return { x: this.spot.x, z: this.spot.z, d: direct };
    return { ...along(this.route, 24), d: Math.max(direct, this.route.length) };
  }

  /** Before each physics step. @param hidden may a car appear at (x, z)? */
  before(dt, pose, hidden) {
    const me = this.me(pose);
    this.traffic.step(dt, me, hidden);
    this.bodies.watch(this.traffic, me);
  }

  /** After each physics step. @returns 'red', 'done', 'next' or null */
  after(dt, pose) {
    const old = this.last;
    this.last = { x: pose.x, z: pose.z };
    // more than a step's way: the car was put somewhere else
    const red = old && Math.hypot(pose.x - old.x, pose.z - old.z) < 3 && this.site.ranRed(pose, old, this.traffic.time);
    if (red) this.faults++;
    if (this.session.state === 'done') {
      // after an errand the next address waits until the car has left the place
      if (!this.errand || Math.hypot(pose.x - this.spot.x, pose.z - this.spot.z) > (this.errand === 'drift' ? 700 : 9)) this.wait += dt;
      if (this.wait < PAUSE) return red ? 'red' : null;
      this.goAnywhere(pose);
      return 'next';
    }
    if (this.session.update(dt, pose, null) === 'done') return 'done';
    this.planned -= dt;
    if (this.planned < 0) this.plan(pose);
    return red ? 'red' : null;
  }
}
