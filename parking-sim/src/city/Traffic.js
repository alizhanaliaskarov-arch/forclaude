// Cars that drive around the city by themselves: they keep to their lane and their distance, obey
// the lights and the right of way, wait for the player, and stop when somebody runs into them.
// No rendering here; `bodies` connects them to the physics (and may be left out in tests).
import { road } from './ground.js';
import { mulberry32 } from '../world/random.js';

const ACCEL = 1.7;
const BRAKE = 2.6; // comfortable
const HARD = 7.5; // as hard as it gets
const GAP = 2.2; // bumper to bumper when standing
const HEADWAY = 1.25; // seconds
const OPEN_ROAD = 420; // out of town one sees further, so the cars come from further away
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const SLOWLY = 4.6; // m/s over a speed bump

/** Intelligent driver model: acceleration towards speed `want` behind something `gap` metres ahead. */
function follow(v, want, gap, ahead) {
  const free = 1 - (v / Math.max(0.5, want)) ** 4;
  const s = GAP + Math.max(0, v * HEADWAY + (v * (v - ahead)) / (2 * Math.sqrt(ACCEL * BRAKE)));
  return ACCEL * (free - (s / Math.max(0.15, gap)) ** 2);
}

export class Traffic {
  /** @param types [{length, halfWidth, weight, bus?}] @param bodies see TrafficBodies */
  constructor(types, { count = 36, seed = 1, bodies = null, near = [35, 250], net } = {}) {
    this.net = net;
    Object.assign(this, net.build());
    // where a car can be put: a place every 12 m or so
    this.places = this.lanes.flatMap((lane) => {
      if (lane.stop < 34) return [];
      const n = Math.max(1, Math.floor((lane.stop - 24) / 12));
      return Array.from({ length: n }, (_, i) => {
        const s = 8 + ((i + 0.5) * (lane.stop - 24)) / n;
        return { lane, s, slack: (lane.stop - 24) / n, ...lane.at(s) };
      });
    });
    this.types = types;
    this.rnd = mulberry32(seed);
    this.time = 0;
    this.count = count;
    this.bodies = bodies;
    this.near = near; // metres from the player between which new cars appear
    this.cars = [];
    this.events = []; // {type: 'honk' | 'pass', car}
  }

  // ---------------------------------------------------------------- who drives where
  /** Fills the streets around the player. */
  start(player) {
    this.clear();
    for (let i = 0; i < this.count; i++) {
      const car = this.create(i);
      if (this.enter(car, player, () => true)) this.cars.push(car);
    }
  }

  clear() {
    for (const c of this.cars) this.bodies?.remove(c);
    this.cars = [];
  }

  create(id) {
    const { rnd } = this;
    const total = this.types.reduce((a, t) => a + t.weight, 0);
    let k = rnd() * total;
    const type = this.types.findIndex((t) => (k -= t.weight) < 0);
    return { id, type, ...this.types[type], temper: 0.86 + rnd() * 0.26, spin: 0, left: 0, right: 0 };
  }

  /** Puts a car on a free stretch of road where `hidden(x, z)` allows it. */
  enter(car, player, hidden) {
    const { rnd } = this;
    const far = this.far(player);
    const list = this.places.filter((p) => {
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      return d >= this.near[0] && d <= far;
    });
    for (let i = 0; i < 40 && list.length; i++) {
      const place = list[Math.floor(rnd() * list.length)];
      const { lane } = place;
      const s = place.s + (rnd() - 0.5) * place.slack;
      const p = lane.at(s);
      if (!hidden(p.x, p.z)) continue;
      if (this.cars.some((o) => o !== car && o.path && Math.hypot(o.x - p.x, o.z - p.z) < 14 + car.length)) continue;
      Object.assign(car, { path: lane, s, v: lane.highway ? lane.speed * 0.9 : LIMIT_START(rnd), way: null, committed: false, waiting: 0, state: 'drive', eager: false, shift: null, slide: null, held: 0, ...p });
      car.way = this.choose(car, lane);
      car.up = p.y || 0;
      car.prev = { x: p.x, z: p.z, yaw: p.yaw, up: car.up };
      this.bodies?.place(car);
      return true;
    }
    return false;
  }

  /** Metres from the player within which the traffic lives. */
  far(player) {
    return this.net.open(player.x, player.z) ? Math.max(this.near[1], OPEN_ROAD) : this.near[1];
  }

  choose(car, lane) {
    const { rnd } = this;
    const ways = lane.next.length > 1 && car.bus ? lane.next.filter((w) => w.turn !== 'right') : lane.next;
    const weight = (w) => (w.from.slip && w.to.slip ? 0.1 : w.turn === 'straight' ? 2.2 : 1); // hardly anybody leaves the highway only to join it again
    let k = rnd() * ways.reduce((a, w) => a + weight(w), 0);
    return ways.find((w) => (k -= weight(w)) < 0) || ways[0];
  }

  // ---------------------------------------------------------------- one physics step
  /**
   * @param player {x, z, yaw, speed, length, halfWidth} or null
   * @param hidden tells whether a car may appear or vanish at (x, z) unnoticed
   */
  step(dt, player, hidden = () => true) {
    this.time += dt;
    this.player = player;
    this.tick = (this.tick || 0) + 1;
    this.sort();
    for (const car of this.cars) {
      car.prev = { x: car.x, z: car.z, yaw: car.yaw, up: car.up || 0 };
      if (car.state === 'hit') this.recover(car, dt);
      else this.drive(car, dt);
    }
    if (player && this.tick % 15 === 0) this.recycle(player, hidden);
  }

  /** Lists the cars on every path, the first one in front. */
  sort() {
    this.on = new Map();
    for (const c of this.cars) {
      if (!this.on.has(c.path)) this.on.set(c.path, []);
      this.on.get(c.path).push(c);
    }
    for (const list of this.on.values()) list.sort((a, b) => b.s - a.s);
  }

  /** Metres to the next car ahead on the way, and its speed. */
  leader(car) {
    let best = { gap: Infinity, v: 0 };
    const look = (path, offset, from) => {
      for (const o of this.on.get(path) || []) {
        if (o === car || o.s < from || (o.s === from && o.id > car.id)) continue;
        const gap = offset + o.s - (o.length + car.length) / 2;
        if (gap < best.gap) best = { gap, v: o.state === 'hit' ? 0 : o.v };
      }
    };
    // where two lanes become one, those on the other way count as if they were on this one
    const both = (way, offset, from) => {
      look(way, offset, from);
      for (const w of way.alongside || []) look(w, offset + way.length - w.length, from < 0 ? -1 : from - way.length + w.length);
    };
    both(car.path, -car.s, car.s);
    let offset = car.path.length - car.s;
    if (car.path.kind === 'lane') {
      both(car.way, offset, -1);
      // somebody who left the same lane for another way may still have the tail in ours
      for (const w of car.path.next) {
        if (w === car.way) continue;
        for (const o of this.on.get(w) || []) if (o.s - o.length / 2 < 5) best = nearer(best, { gap: offset + o.s - (o.length + car.length) / 2, v: o.v });
      }
      offset += car.way.length;
      look(car.way.to, offset, -1);
    } else look(car.path.to, offset, -1);
    return best;
  }

  /** The player (or a car that was pushed out of its lane) in the way: metres and speed along it. */
  obstacle(car) {
    let best = { gap: Infinity, v: 0 };
    const reach = 9 + car.v * 2.6;
    const things = [];
    const { player } = this;
    if (player) things.push(player);
    for (const o of this.cars) if (o !== car && (o.state === 'hit' || o.shift || o.slide)) things.push(o);
    for (const o of things) {
      if (Math.hypot(o.x - car.x, o.z - car.z) > reach + 12 || Math.abs((o.up || 0) - (car.up || 0)) > 3) continue; // one of them is on a bridge
      if (o.slide && o.path === car.path) continue; // the usual rule for the car in front sees to it
      const speed = o === player ? player.speed : o.slide ? o.v : 0;
      const [fx, fz] = [Math.sin(o.yaw), Math.cos(o.yaw)];
      // where it is, and where it will be shortly
      const times = Math.abs(speed) > 1 ? [0, 0.6, 1.2] : [0];
      for (let d = car.length / 2 - 0.4; d < reach + car.length / 2; d += 1.3) {
        const p = this.ahead(car, d);
        const near = times.some((t) => {
          const [dx, dz] = [p.x - o.x - fx * speed * t, p.z - o.z - fz * speed * t];
          const along = Math.max(0, Math.abs(dx * fx + dz * fz) - o.length / 2);
          const side = Math.max(0, Math.abs(dx * fz - dz * fx) - o.halfWidth);
          return Math.hypot(along, side) < car.halfWidth + 0.35;
        });
        if (!near) continue;
        best = nearer(best, { gap: Math.max(0.1, d - car.length / 2), v: Math.max(0, speed * Math.cos(wrap(o.yaw - p.yaw))) });
        break;
      }
    }
    return best;
  }

  /** Point of the route `d` metres in front of the middle of the car. */
  ahead(car, d) {
    let s = car.s + d;
    if (s <= car.path.length) return car.path.at(s);
    s -= car.path.length;
    if (car.path.kind === 'way') return car.path.to.at(Math.min(s, car.path.to.length));
    if (s <= car.way.length) return car.way.at(s);
    return car.way.to.at(Math.min(s - car.way.length, car.way.to.length));
  }

  /** May this car, first at the line, go into the junction now? */
  mayEnter(car, distance) {
    const { way } = car;
    if (way.free) return true;
    const node = this.nodes[way.node];
    if (node.lights) {
      const light = this.net.light(node, way.leg, this.time);
      if (light !== 'green' && !(light === 'yellow' && distance < tooLate(car))) return false;
    }
    // room behind the junction for everybody who is already on the way there
    const last = (this.on.get(way.to) || []).at(-1);
    let room = last ? last.s - last.length / 2 + (last.v > 4 ? 12 : 0) : Math.max(way.to.stop, car.length + GAP + 1); // a bus may stick out of a short piece between two junctions
    const inside = this.cars.filter((o) => o !== car && o.committed && o.way && o.way.node === way.node);
    for (const o of inside) if (o.way.to === way.to) room -= o.length + GAP;
    // a bus needs the lane beside it too
    if (inside.some((o) => (o.bus || car.bus) && o.path !== o.way.to && o.way !== way && o.way.to.road === way.to.road && o.way.to.back === way.to.back && o.way.to !== way.to)) return false;
    car.eager = false;
    if (room < car.length + GAP + 0.6) return false;
    car.eager = car.waiting > 22; // has waited long enough: the others let it in

    const { player } = this;
    if (player && this.playerInWay(car, node)) return false;
    const mine = distance + car.length;
    for (const c of way.conflicts) {
      for (const o of inside) {
        if (o.way !== c.way) continue;
        const past = o.path === o.way ? o.s - o.length / 2 > c.leave : o.path === o.way.to;
        if (!past) return false;
      }
      // those with the right of way who are about to arrive
      const theirs = c.way.from;
      if (node.lights && !['green', 'yellow'].includes(this.net.light(node, c.way.leg, this.time))) continue;
      for (const o of this.on.get(theirs) || []) {
        if (o.committed || o.way !== c.way || o.state === 'hit') continue;
        const [theirRank, myRank] = [rankOf(o), rankOf(car)];
        if (theirRank < myRank) continue;
        const far = theirs.stop - o.s - o.length / 2;
        if (theirRank === myRank && (far > mine || (far === mine && o.id > car.id))) continue;
        if (o.waiting > 1.5 && car.waiting > 6) continue; // it cannot go either: do not wait for each other for ever
        const arrives = far / Math.max(o.v, 4);
        const clears = (distance + c.enter + car.length + 6) / Math.max(4.2, car.v * 0.6 + 2.4);
        if (arrives < clears + 0.8) return false;
        break;
      }
    }
    return true;
  }

  /** False when the light changed while there is still room to stop. */
  lightHolds(car, lane) {
    const node = this.nodes[car.way.node];
    if (!node.lights) return true;
    const d = lane.stop - car.s - car.length / 2;
    return d < Math.max(0.3, tooLate(car)) || this.net.light(node, car.way.leg, this.time) === 'green';
  }

  /** The player is crossing the junction, or comes along with the right of way. */
  playerInWay(car, node) {
    const p = this.player;
    const [dx, dz] = [p.x - node.x, p.z - node.z];
    if (Math.max(Math.abs(dx), Math.abs(dz)) > (node.reach) + 1 + Math.abs(p.speed) * 1.6) return false;
    const { way } = car;
    const [fx, fz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
    for (let t = 0; t <= 2.4; t += 0.4) {
      const [x, z] = [p.x + fx * p.speed * t, p.z + fz * p.speed * t];
      if (Math.max(Math.abs(x - node.x), Math.abs(z - node.z)) > (node.reach)) continue;
      for (let s = 0; s <= way.length; s += 2) {
        const q = way.at(s);
        if (Math.hypot(q.x - x, q.z - z) < car.halfWidth + p.halfWidth + 1.4) return true;
      }
    }
    return false;
  }

  drive(car, dt) {
    const lane = car.path.kind === 'lane' ? car.path : null;
    const turn = lane ? car.way : car.path;
    let want = car.path.speed * car.temper;
    if (car.hurry > 0) {
      car.hurry -= dt;
      want *= 1.3;
    }
    if (lane) {
      // slow down in time for the turn
      const d = Math.max(0, lane.length - car.s - 1);
      want = Math.min(want, Math.sqrt((turn.speed * car.temper) ** 2 + 2 * (lane.highway ? 1.5 : 1.9) * d));
    } else if (car.path.turn !== 'straight') want = Math.min(want, car.path.speed * car.temper);

    if (lane && road.humps) {
      for (const at of (lane.humps ??= this.net.humps(lane))) {
        const d = at - car.s - car.length / 2;
        if (d > -car.length - 1) want = Math.min(want, Math.sqrt(SLOWLY ** 2 + 2 * 1.4 * Math.max(0, d - 1)));
      }
    }

    const block = nearer(this.leader(car), this.obstacle(car));
    let a = follow(car.v, want, block.gap, block.v);
    if (lane && !(car.committed && this.lightHolds(car, lane))) {
      car.committed = false;
      const d = lane.stop - car.s - car.length / 2;
      if (d < 8 + car.v * 2.6) {
        const first = !(this.on.get(lane) || []).some((o) => o !== car && o.s > car.s && !o.committed);
        if (first && this.mayEnter(car, Math.max(0, d))) car.committed = true;
        else a = Math.min(a, follow(car.v, want, d + GAP - 0.4, 0));
      }
    }
    if (!lane && car.path.to.leg) {
      // a red light soon after the turn: the piece of street in between can be very short
      const next = car.path.to;
      const node = this.nodes[next.node];
      const d = car.path.length - car.s + next.stop - car.length / 2;
      if (node.lights && this.net.light(node, next.leg, this.time) !== 'green' && d > 0) a = Math.min(a, follow(car.v, want, d + GAP - 0.4, 0));
    }
    // steady corrections instead of nervous ones
    car.a = Math.max(-HARD, Math.min(ACCEL, a));
    car.v = Math.max(0, car.v + car.a * dt);
    if (car.v < 0.05 && car.a <= 0.02) car.v = 0;
    car.braking = car.a < -0.35 || car.v < 0.1;
    car.waiting = car.v < 0.3 ? car.waiting + dt : 0;
    if (block.gap < 5 && car.v < 0.4 && this.player && this.byPlayer(car)) {
      car.angry = (car.angry || 0) + dt;
      if (car.angry > 5) {
        car.angry = -3 - this.rnd() * 4;
        this.events.push({ type: 'honk', car });
      }
    } else car.angry = Math.min(0, car.angry || 0);

    car.s += car.v * dt;
    if (car.s >= car.path.length) {
      const rest = car.s - car.path.length;
      if (lane) car.path = car.way;
      else {
        car.path = car.path.to;
        car.committed = false;
        car.way = this.choose(car, car.path);
      }
      car.s = rest;
    }
    if (lane?.beside && car.path === lane) this.overtake(car, lane, block, want, dt);
    const p = car.path.at(car.s);
    if (car.slide) {
      car.slide.t += dt * Math.min(1, car.v / 12) * 0.36;
      const { t, from } = car.slide;
      if (t >= 1) car.slide = null;
      else {
        const off = from * (1 - t * t * (3 - 2 * t));
        const lean = (-from * 6 * t * (1 - t) * 0.36) / Math.max(12, car.v);
        p.x += Math.cos(p.yaw) * off;
        p.z -= Math.sin(p.yaw) * off;
        p.yaw += lean;
      }
    }
    if (car.shift) {
      // back into the lane after an accident
      const k = Math.exp(-car.v * dt * 0.3);
      for (const key of ['x', 'z', 'yaw']) car.shift[key] *= k;
      if (Math.abs(car.shift.x) + Math.abs(car.shift.z) + Math.abs(car.shift.yaw) < 0.03) car.shift = null;
      else {
        p.x += car.shift.x;
        p.z += car.shift.z;
        p.yaw += car.shift.yaw;
      }
    }
    Object.assign(car, p);
    car.up = p.y || 0;
    car.spin += car.v * dt;
    const signal = car.slide ? (car.slide.from < 0 ? 'left' : 'right') : lane && lane.length - car.s < 45 ? car.way.turn : car.path.kind === 'way' ? car.path.turn : '';
    car.left = signal === 'left' || signal === 'merge' ? 1 : 0;
    car.right = signal === 'right' || signal === 'exit' ? 1 : 0;
    this.bodies?.drive(car, dt);
  }

  /** The player blows the horn: those close ahead hurry for a while, now and then somebody blows back. */
  heard() {
    const { player } = this;
    if (!player) return;
    const [fx, fz] = [Math.sin(player.yaw), Math.cos(player.yaw)];
    for (const car of this.cars) {
      const [dx, dz] = [car.x - player.x, car.z - player.z];
      const ahead = dx * fx + dz * fz;
      if (Math.hypot(dx, dz) > 28 || ahead < 0 || Math.abs(dx * fz - dz * fx) > 6) continue;
      const again = car.hurry > 0;
      car.hurry = 6;
      if (!again && Math.random() < 0.35) this.events.push({ type: 'honk', car });
    }
  }

  /** On the highway: past a slower one on the other lane, if there is room. */
  overtake(car, lane, block, want, dt) {
    // somebody wants to join from a slip road: those who can make room for him
    const left = lane.length - car.s;
    const kind = lane.lets && left > 70 && left < 230 && (this.on.get(lane.lets) || []).some((o) => o.path.length - o.s < 110);
    const slow = kind || (block.gap < 22 + car.v * 1.6 && block.v < want - 2.5);
    car.held = slow ? car.held + dt : 0;
    if (car.held < 0.8 || car.slide || car.shift || car.s < 20 || left < (this.nodes[lane.node].slip ? 70 : lane.highway ? 190 : 80)) return;
    const other = lane.beside;
    let s = (car.s / lane.length) * other.length;
    for (let i = 0; i < 2; i++) { // the place right beside the car: bends make the lanes unequal
      const [p, q] = [lane.at(car.s), other.at(s)];
      s += (p.x - q.x) * Math.sin(q.yaw) + (p.z - q.z) * Math.cos(q.yaw);
    }
    const near = (o, v) => {
      const d = o.s - s;
      const room = (o.length + car.length) / 2 + 6;
      return d >= 0 ? d < room + 8 + Math.max(0, car.v - v) * 4 : -d < room + 6 + Math.max(0, v - car.v) * 4;
    };
    if ((this.on.get(other) || []).some((o) => near(o, o.v))) return void (car.held = 0);
    const { player } = this;
    if (player && Math.hypot(player.x - car.x, player.z - car.z) < 140) {
      const p = other.at(s);
      const [fx, fz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const [dx, dz] = [player.x - p.x, player.z - p.z];
      if (Math.abs(dx * fz - dz * fx) < 2.4 && near({ s: s + dx * fx + dz * fz, length: player.length }, player.speed)) return;
    }
    const [from, to] = [lane.at(car.s), other.at(s)];
    car.path = other;
    car.s = s;
    car.way = this.choose(car, other);
    car.committed = false;
    car.held = 0;
    // to its new lane in about three seconds
    const across = (from.x - to.x) * Math.cos(to.yaw) - (from.z - to.z) * Math.sin(to.yaw);
    car.slide = { from: across, t: 0 };
    this.sort();
  }

  byPlayer(car) {
    return Math.hypot(this.player.x - car.x, this.player.z - car.z) < car.length / 2 + 9;
  }

  // ---------------------------------------------------------------- accidents
  /** Somebody ran into this car. */
  hit(car) {
    if (car.state === 'hit') {
      car.rest = 0;
      return;
    }
    car.state = 'hit';
    car.rest = 0;
    car.speedBefore ??= car.v;
    car.v = 0;
    car.shift = car.slide = null;
    this.bodies?.release(car);
    car.speedBefore = undefined;
    this.events.push({ type: 'honk', car });
  }

  /** Stands with the hazard lights on; drives on when the road is free again. */
  recover(car, dt) {
    this.bodies?.read(car);
    car.rest += dt;
    car.braking = true;
    car.left = car.right = 1;
    if (car.rest < 6) return;
    const p = this.player;
    if (p && Math.hypot(p.x - car.x, p.z - car.z) < car.length / 2 + p.length / 2 + 2.5) return;
    let best = Infinity;
    for (let s = Math.max(0, car.s - 12); s < Math.min(car.path.length, car.s + 12); s += 0.5) {
      const q = car.path.at(s);
      const d = Math.hypot(q.x - car.x, q.z - car.z);
      if (d < best) [best, car.s] = [d, s];
    }
    const q = car.path.at(car.s);
    car.shift = { x: car.x - q.x, z: car.z - q.z, yaw: wrap(car.yaw - q.yaw) };
    car.state = 'drive';
    this.bodies?.grab(car);
  }

  /** Cars that are far away come back into the player's neighbourhood. */
  recycle(player, hidden) {
    const far = this.far(player);
    for (const car of this.cars) {
      const d = Math.hypot(car.x - player.x, car.z - player.z);
      const lost = d > far + 60 || (d > 60 && (car.waiting > 75 || (car.state === 'hit' && car.rest > 25)));
      if (lost && hidden(car.x, car.z) && this.enter(car, player, hidden)) return; // one at a time is enough
    }
  }
}

/** Metres it takes to stop for a yellow light; coming off the highway one is ready to brake harder. */
const stopping = (car) => (car.v * car.v) / (2 * (car.way.from.highway ? 5 : 3.2));
/** So close to a light turning yellow that one drives on: what is further away would get there in the red. */
const tooLate = (car) => Math.min(stopping(car), car.v * 2.9);
const LIMIT_START = (rnd) => 6 + rnd() * 4;
const rankOf = (car) => car.way.rank + (car.eager ? 3 : 0);
const nearer = (a, b) => (b.gap < a.gap ? b : a);
