// What the game asks the new city: what lies under a point, where one can drive to, how it is called, how to get there.
import { mulberry32 } from '../world/random.js';
import { PAINTS } from '../world/ParkedCars.js';
import { LIFT } from '../city/Workshop.js';
import { HUMP, road as paved, waves } from '../city/ground.js';
import { inTunnel, lowRoof } from './hill.js';
import { AIRFIELD, DISTRICTS, HUB, ROADS } from './map.js';
import { Taken, from, zoneAt } from './lots.js';
import { buildLanes, metroLight } from './network.js';
import { Routes } from './routes.js';
import { legPoint } from './shape.js';
import { showStands } from './stands.js';

const IN = { core: 'в центре', centre: 'в центре', salons: 'в районе автосалонов', gardens: 'в частном секторе', flats: 'в Новостройках', park: 'у парка и стадиона', shops: 'в Торговом районе', market: 'у авторынка', works: 'в промзоне', village: 'в посёлке', open: 'на окраине' };
/** Parts of the city for "to another district". */
const PART = { core: 0, centre: 0, salons: 0, gardens: 1, flats: 2, park: 3, shops: 4, market: 4, works: 5, village: 6, open: 7 };
const SHARE = { bay: 0.5, stall: 0.55, deck: 0.45 }; // of the places that are taken
const FULL = { village: 0.25, works: 0.35, open: 0.2 };
const hypot = Math.hypot;
export const nearestOf = (list, { x, z }) => list.reduce((a, b) => (hypot(b.x - x, b.z - z) < hypot(a.x - x, a.z - z) ? b : a));
/** A car in the frame of a place: `a` to the left, `b` ahead, turn 0..π. */
export const within = (spot, p) => {
  const [dx, dz] = [p.x - spot.x, p.z - spot.z];
  return { a: Math.cos(spot.yaw) * dx - Math.sin(spot.yaw) * dz, b: Math.sin(spot.yaw) * dx + Math.cos(spot.yaw) * dz, along: Math.abs(Math.cos(p.yaw - spot.yaw)) };
};

const FIELD_GATE = { road: ROADS.find((r) => r.id === 'gate-s'), x: -40, z: 1480, inside: [-40, 1614] };
const onField = ({ x, z }) => z > 1484 && z < AIRFIELD.z1 && ((x > AIRFIELD.x0 && x < AIRFIELD.x1 && z > AIRFIELD.z0) || Math.abs(x + 40) < 8);

export class MetroSite {
  /** @param layout see layOut() in layout.js */
  constructor({ graph, where, lots, solids = [] }) {
    Object.assign(this, { id: 'metro', graph, where, lots });
    const net = buildLanes(graph);
    this.routes = new Routes(net.lanes);
    this.net = { build: () => net, light: metroLight, humps: (lane) => this.humpsOn(lane), open: (x, z) => this.open(x, z) };
    this.poles = solids.filter((s) => s.type === 'pole');
    this.hard = new Taken(); // paved ground
    for (const p of [...lots.pads, ...lots.aprons]) this.hard.add(p);
    this.spots = lots.spots;
    this.spots.forEach((s, i) => (s.id = i));
    this.humps = new Map();
    for (const h of lots.humps) this.humps.set(`${Math.floor(h.x / 20)},${Math.floor(h.z / 20)}`, h);
    const kind = (k) => this.spots.filter((s) => s.kind === k);
    this.services = kind('service');
    this.washes = kind('wash');
    this.salons = kind('salon');
    this.pumps = kind('pump');
    this.lamps = graph.nodes.filter((n) => n.lights);
    // in front of the showroom next to the centre
    const s = this.salons[1];
    this.home = { ...from(lots.salons[1], -4, 27), yaw: lots.salons[1].yaw + 0.45 };
    this.start = { ...this.home, yaw: this.home.yaw + 1.5 }; // the nose towards the street
    this.cones = lots.slalom.map((c) => [c.x, c.z]);
    this.starts = [this.start, ...this.salons.map(({ x, z, yaw }) => ({ x, z, yaw }))];
  }

  // ---------------------------------------------------------------- the ground
  onGrass(x, z) {
    if (x > AIRFIELD.x0 && x < AIRFIELD.x1 && z > AIRFIELD.z0 && z < AIRFIELD.z1) return false;
    if (inTunnel(x, z)) return false;
    if (this.lots.room.at(x, z) < 0.3) return hypot(x - HUB.x, z - HUB.z) < HUB.r - 5;
    return !this.hard.hits({ x, z, yaw: 0, w: 0.02, d: 0.02 });
  }

  humpAt(x, z) {
    if (!paved.humps) return 0;
    const [u, v] = [Math.floor(x / 20), Math.floor(z / 20)];
    for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) {
      const h = this.humps.get(`${i},${j}`);
      if (!h) continue;
      const { a, b } = within(h, { x, z, yaw: 0 });
      if (Math.abs(a) < h.half && Math.abs(b) < HUMP.length / 2 + 0.12) return HUMP.height * Math.cos((Math.PI * b) / (HUMP.length + 0.24)) ** 2;
    }
    return 0;
  }

  groundAt = (x, z) => {
    const soft = this.onGrass(x, z);
    return { lift: this.humpAt(x, z), wave: waves(x, z, soft), soft };
  };

  humpsOn(lane) {
    const { edge: e, back } = lane;
    if (!e || lane.highway) return [];
    return this.lots.humps.filter((h) => h.edge === e).map((h) => (back ? e.to - h.s : h.s - e.from));
  }

  /** No lamp, tree or sign within `m` metres? */
  clear(x, z, m = 1.3) {
    return !this.poles.some((p) => hypot(p.x - x, p.z - z) < m + p.r);
  }

  /** Height of the road for a car of the traffic. @param up how high it is about */
  roadAt(x, z, up) {
    let best = null;
    if (up > 0.02) for (const { road, s } of this.where.at(x, z, 0.5)) {
      const y = road.path.y(s);
      if (best === null || Math.abs(y - up) < Math.abs(best - up)) best = y;
    }
    return (best ?? 0) + this.humpAt(x, z);
  }

  streetAt(x, z, up = 0) {
    let best = null;
    for (const o of this.where.at(x, z, 4)) if (Math.abs(o.road.path.y(o.s) - up) < 2.5 && (!best || o.d - o.road.edge < best.d - best.road.edge)) best = o;
    return best ? best.road.name : x > AIRFIELD.x0 && x < AIRFIELD.x1 && z > AIRFIELD.z0 && z < AIRFIELD.z1 ? 'Аэродром' : '';
  }

  /** Where one sees far: outside the houses. */
  open(x, z) {
    return zoneAt(x, z) === 'open';
  }

  deckOf(x, z, m = 0) {
    return this.lots.decks.find((k) => k.covers(x, z, m)) || null;
  }

  underDeck(x, z, y) {
    return this.lots.decks.some((k) => k.roofed(x, z, y));
  }

  tunnel(x, z, y) {
    return inTunnel(x, z, y);
  }

  lowRoof(x, z) {
    return lowRoof(x, z);
  }

  // ---------------------------------------------------------------- places
  /** Cars at the kerb, in the yards, for sale. @param share 0..1 of the usual number */
  cars(share) {
    const rnd = mulberry32(31);
    const out = [];
    const car = (p, more) => out.push({ type: Math.floor(rnd() * 3), x: p.x, z: p.z, y: p.y || 0, yaw: p.yaw, paint: PAINTS[Math.floor(rnd() * PAINTS.length)], plate: Math.floor(rnd() * 255), ...more });
    this.spots.forEach((s, i) => {
      const zone = zoneAt(s.x, s.z);
      if (!SHARE[s.kind] || rnd() > SHARE[s.kind] * (FULL[zone] ?? 1) * share) return;
      const bay = s.kind === 'bay';
      const slip = (rnd() - 0.5) * (bay ? 0.7 : 0.3);
      car({ ...from(s, 0, slip), y: s.y, yaw: s.yaw + (rnd() - 0.5) * 0.04 + (!bay && rnd() < 0.3 ? Math.PI : 0) }, { spot: i, market: s.market });
    });
    for (const p of this.lots.sale) if (rnd() < 0.86 * Math.max(share, 0.7)) car({ ...p, yaw: p.yaw + (rnd() - 0.5) * 0.03 });
    for (const s of this.lots.stations) car({ ...from(s, -23 + LIFT.b, 28.5 - LIFT.a), y: LIFT.y, yaw: s.yaw - Math.PI / 2 }); // up on the lift
    this.lots.salons.forEach((salon) => showStands(salon).forEach((p) => car(p, { plate: 254 })));
    return out;
  }

  free(cars) {
    const taken = new Set(cars.map((c) => c.spot));
    return this.spots.filter((s, i) => !taken.has(i) && !['service', 'wash', 'salon'].includes(s.kind));
  }

  describe(s) {
    const zone = zoneAt(s.x, s.z);
    const area = `Это ${IN[zone]}.`;
    const road = s.yard?.road || Routes.nearest(s.x, s.z, 0).road;
    const street = road.name;
    const titles = {
      service: ['Автосервис', 'Остановитесь у ворот, машину починят.'],
      wash: ['Автомойка', 'Заезжайте под крышу и остановитесь посередине. Выезд сзади.'],
      salon: ['Автосалон', 'Остановитесь у входа, здесь можно пересесть на другую машину.'],
      pump: ['Заправка', 'Остановитесь у колонки, лучше лючком к ней: он справа сзади.'],
      stall: [s.name, 'Встаньте на место, можно любой стороной.'],
    }[s.kind];
    if (titles) return { title: s.name === 'Аэродром' ? s.name : `${titles[0]}, ${street}`, about: `${area} ${titles[1]}` };
    if (s.kind === 'deck') {
      const { deck, level } = s;
      return { title: `${level === deck.levels ? 'Крыша' : `${level + 1} этаж`}, паркинг «${deck.name}»`, about: `${area} ${level ? 'Заезжайте по рампе посередине, держитесь правой стороны.' : 'Место на первом этаже, у самого въезда.'}` };
    }
    const n = road.path.near(s.x, s.z); // odd numbers on one side of the street, even ones on the other
    return { title: `${street}, ${Math.floor(n.s / 24) * 2 + (n.q > 0 ? 2 : 1)}`, about: `${area} Встаньте вдоль бордюра.` };
  }

  /** A place that is neither around the corner nor the one we have just been to. @param across: in another part of the city */
  pick(free, at, across = false, rnd = Math.random) {
    const here = PART[zoneAt(at.x, at.z)];
    const far = free.filter((s) => {
      const d = hypot(s.x - at.x, s.z - at.z);
      return across ? PART[zoneAt(s.x, s.z)] !== here && d > 500 : d > 220 && d < 1500;
    });
    const all = far.length ? far : free;
    const kinds = ['bay', 'bay', 'bay', 'stall', 'stall', 'deck', 'deck', 'pump'];
    const kind = kinds[Math.floor(rnd() * kinds.length)];
    const some = all.filter((s) => s.kind === kind);
    const list = some.length ? some : all;
    return list[Math.floor(rnd() * list.length)];
  }

  // ---------------------------------------------------------------- the way there
  gateOf(yard, x, z) {
    const { road, k } = yard;
    const { s } = road.path.near(x, z);
    const g = yard.gates.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a));
    const [p, q] = [road.path.at(g, k * road.lanes.at(-1)), road.path.at(g, k * (road.edge + road.walk + 4))];
    return { road, x: p.x, z: p.z, inside: [q.x, q.z] };
  }

  route(pose, spot) {
    // out of the yard the car stands in, first
    const yard = this.lots.yards.find((l) => {
      const { a, b } = within(l, { ...pose });
      return Math.abs(a) < l.w / 2 && Math.abs(b) < l.d / 2;
    });
    const [out, field] = [onField(pose), onField(spot)]; // the airfield has one road, from the roundabout
    if ((yard && yard === spot.yard) || (out && field)) return { points: [[pose.x, pose.z], [spot.x, spot.z]], length: hypot(pose.x - spot.x, pose.z - spot.z) };
    let lead = null;
    if (yard || out) {
      const g = out ? FIELD_GATE : this.gateOf(yard, pose.x, pose.z);
      lead = Object.assign([{ x: g.inside[0], z: g.inside[1] }, { x: g.x, z: g.z }], { road: g.road });
    }
    return this.routes.find(pose, { ...spot, gate: field ? { ...FIELD_GATE, inside: [-40, 1617], via: [spot.x, 1617] } : /* past the row of parked cars */ spot.yard ? this.gateOf(spot.yard, spot.x, spot.z) : null }, lead);
  }

  // ---------------------------------------------------------------- red lights
  /** @param p {x, z, yaw} of the car now @param old where it was @returns true at the moment it drives over a red light */
  ranRed(p, old, time) {
    for (const n of this.lamps) {
      if (Math.abs(p.x - n.x) > 60 || Math.abs(p.z - n.z) > 60) continue;
      for (const leg of n.legs) {
        const { road } = leg.edge;
        if (road.oneway && leg.out) continue;
        const c = legPoint(leg, leg.cut, 0);
        const [dx, dz] = [Math.sin(c.yaw), Math.cos(c.yaw)]; // from the junction to the arriving driver
        const out = (q) => (q.x - c.x) * dx + (q.z - c.z) * dz;
        const side = (p.x - c.x) * dz - (p.z - c.z) * dx;
        if (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz > -0.5 || Math.abs(side) > road.edge || !(out(old) > 0 && out(p) <= 0) || Math.abs((p.up || 0) - c.y) > 3) continue;
        if (metroLight(n, leg, time) === 'red' && metroLight(n, leg, Math.max(0, time - 1)) === 'red') return true;
      }
    }
    return false;
  }
}
export { DISTRICTS };
