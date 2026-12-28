// Driving around the city: the traffic, the cars by the kerb, the trips from address to address and
// what counts as clean driving.
import { Session } from '../game/Session.js';
import { SALON, SALON_SPOT, SERVICES, WASH_SPOTS, nearestOf, townOf } from './plan.js';
import { deckOf } from './decks.js';
import { Traffic } from './Traffic.js';
import { TrafficBodies } from './TrafficBodies.js';
import { TrafficCars, trafficTypes } from './TrafficCars.js';
import { RedLights, elsewhere, roomFor, describe, freeSpots, nearestSpot, pickSpot, townCars } from './places.js';
import { along, findRoute } from './route.js';

export const CITY_START = { x: -2.5, z: 118, yaw: 0 }; // on the way out of the supermarket's car park
export const SEASIDE_START = { x: 1679, z: -72, yaw: 0 }; // between the rows of the hotel's car park
const PAUSE = 3.5; // seconds between arriving and the next address

export class CityDrive {
  constructor(physics, gltf, shapes, quality) {
    this.bodies = new TrafficBodies(physics);
    this.traffic = new Traffic(trafficTypes(shapes), { count: quality.traffic, seed: 1 + Math.floor(Math.random() * 1e6), bodies: this.bodies, near: [40, quality.name === 'high' ? 260 : 190] });
    this.cars = new TrafficCars(gltf, quality.traffic, { detail: quality.name });
    this.parked = townCars(quality.townCars);
    this.free = freeSpots(this.parked);
    this.lights = new RedLights();
    this.on = false;
  }

  start(spec, pose) {
    this.on = true;
    this.spec = spec;
    this.cars.group.visible = true;
    this.lights.last = null;
    this.traffic.start(this.me(pose));
    this.goTo(pickSpot(this.free, pose), pose);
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
    this.place = describe(spot, pose);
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
    this.goTo(pickSpot(this.free.filter((s) => s !== this.spot), pose), pose);
  }

  /** To some address in the other city. */
  goAcross(pose) {
    this.goTo(pickSpot(this.free, pose, Math.random, elsewhere(pose)), pose);
  }

  goNear(x, z, pose) {
    for (const [kind, p, r] of [...WASH_SPOTS.map((s) => ['wash', s, 11]), ['salon', SALON_SPOT, 10], ['salon', SALON, 24], ...SERVICES.map((s) => ['service', s, 9])]) if (Math.hypot(x - p.x, z - p.z) < r) return this.goErrand(kind, pose, { x, z });
    this.goTo(nearestSpot(this.free, x, z), pose);
  }

  /** An errand is a place the player drives to for the car's sake; nobody pays for the way. @param kind 'service', 'wash', 'salon' or 'fuel' */
  goErrand(kind, pose, near = pose) {
    const list = { wash: WASH_SPOTS, service: SERVICES, salon: [SALON_SPOT] }[kind] || this.free.filter((s) => s.kind === 'pump');
    this.goTo(nearestOf(list, near), pose);
    this.errand = kind;
  }

  /** The pump the car stands at, or null. */
  atPump(pose) {
    if (Math.abs(pose.speed) > 0.15) return null;
    return this.free.find((s) => s.kind === 'pump' && Math.abs(s.x - pose.x) < 1.1 && Math.abs(s.z - pose.z) < 2.2 && Math.abs(Math.cos(pose.yaw)) > 0.93) || null;
  }

  atWash(pose) {
    return Math.abs(pose.speed) < 0.15 && WASH_SPOTS.some((s) => Math.abs(pose.x - s.x) < 1.3 && Math.abs(pose.z - s.z) < 0.9) && Math.abs(Math.sin(pose.yaw)) > 0.97;
  }

  /** Does the car stand at the door of the showroom? */
  atSalon(pose) {
    return Math.abs(pose.speed) < 0.15 && Math.abs(pose.x - SALON_SPOT.x) < 3.4 && Math.abs(pose.z - SALON_SPOT.z) < 6;
  }

  /** Does the car stand in front of the workshop? */
  atService(pose) {
    return Math.abs(pose.speed) < 0.15 && SERVICES.some((s) => Math.abs(pose.x - s.x) < 3 && Math.abs(pose.z - s.z) < 1.6);
  }

  plan(pose) {
    this.route = findRoute(pose, this.spot);
    this.planned = 0.5;
  }

  /** What the arrow points to: along the streets first, straight to the place at the end. */
  guide(pose) {
    const direct = Math.hypot(this.spot.x - pose.x, this.spot.z - pose.z);
    // in a car park with floors: round the ramp, up or down
    const here = deckOf(pose.x, pose.z);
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
    const red = this.lights.update(pose, this.traffic.time);
    if (red) this.faults++;
    if (this.session.state === 'done') {
      // after an errand the next address waits until the car has left the place
      if (!this.errand || Math.hypot(pose.x - this.spot.x, pose.z - this.spot.z) > 9) this.wait += dt;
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
