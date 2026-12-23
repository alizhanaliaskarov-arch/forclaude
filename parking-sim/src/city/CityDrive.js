// Driving around the city: the traffic, the cars by the kerb, the trips from address to address and
// what counts as clean driving.
import { Session } from '../game/Session.js';
import { SERVICE } from './plan.js';
import { Traffic } from './Traffic.js';
import { TrafficBodies } from './TrafficBodies.js';
import { TrafficCars, trafficTypes } from './TrafficCars.js';
import { RedLights, describe, freeSpots, nearestSpot, pickSpot, townCars } from './places.js';
import { along, findRoute } from './route.js';

export const CITY_START = { x: -2.5, z: 118, yaw: 0 }; // on the way out of the supermarket's car park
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

  /** The next address. */
  goTo(spot, pose) {
    this.spot = spot;
    this.place = describe(spot);
    this.session = new Session({ mode: 'any', par: Infinity }, spot, this.spec);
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

  goNear(x, z, pose) {
    this.goTo(nearestSpot(this.free, x, z), pose);
  }

  goService(pose) {
    this.goTo(SERVICE, pose);
  }

  get toService() {
    return this.spot === SERVICE;
  }

  /** Does the car stand in front of the workshop? */
  atService(pose) {
    return Math.abs(pose.speed) < 0.15 && Math.abs(pose.x - SERVICE.x) < 3 && Math.abs(pose.z - SERVICE.z) < 1.6;
  }

  plan(pose) {
    this.route = findRoute(pose, this.spot);
    this.planned = 0.5;
  }

  /** What the arrow points to: along the streets first, straight to the place at the end. */
  guide(pose) {
    const direct = Math.hypot(this.spot.x - pose.x, this.spot.z - pose.z);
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
      this.wait += dt;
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
