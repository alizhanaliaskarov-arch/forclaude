// Places to drive to, what they are called, and the cars that stand in some of them.
import { NODES, DIR, BOX, HALF, SPOTS, STREETS, TOWN } from './plan.js';
import { lightAt } from './network.js';
import { onStreet } from './route.js';
import { PAINTS } from '../world/ParkedCars.js';
import { mulberry32 } from '../world/random.js';

const NEAR = { W4: 'у магазинов', S2: 'у магазинов', S3: 'у парка', W1: 'у частных домов', E1: 'у частных домов' };

/** @returns {title, about}: a name for the place and how to stand there */
export function describe(spot) {
  const p = onStreet(spot.x, spot.z);
  const { edge } = p;
  const node = NODES[edge.a];
  const street = STREETS.find((s) => (edge.alongX ? s.z === node.z : s.x === node.x)).name;
  if (spot.kind === 'service') return { title: 'Автосервис', about: 'Остановитесь у ворот, машину починят.' };
  if (spot.kind === 'wash') return { title: 'Автомойка', about: 'Заезжайте под крышу и остановитесь посередине. Выезд сзади.' };
  if (spot.kind === 'pump') return { title: `Заправка, ${street}`, about: 'Остановитесь у колонки, лучше лючком к ней: он справа сзади.' };
  if (spot.kind === 'stall') return { title: `${spot.block === 'E4' ? 'Торговый центр' : 'Офисы'}, ${street}`, about: 'Встаньте на место, можно любой стороной.' };
  // odd numbers on one side of the street, even ones on the other
  const metres = edge.alongX ? spot.x - TOWN.x0 : spot.z - TOWN.z0;
  const even = edge.alongX ? spot.z > node.z : spot.x > node.x;
  const number = Math.floor(metres / 24) * 2 + (even ? 2 : 1);
  return { title: `${street}, ${number}`, about: `Встаньте вдоль бордюра${NEAR[spot.block] ? ` ${NEAR[spot.block]}` : ''}.` };
}

/** Fills about 60 % of the places by the kerb and in the yards with cars; pumps stay free. */
export function townCars(count, seed = 21) {
  const rnd = mulberry32(seed);
  const cars = [];
  const list = SPOTS.map((spot, i) => ({ spot, i, k: rnd() })).filter((s) => s.spot.kind !== 'pump').sort((a, b) => a.k - b.k);
  for (const { spot, i } of list.slice(0, Math.min(count, Math.round(list.length * 0.6)))) {
    const bay = spot.kind === 'bay';
    const slip = (rnd() - 0.5) * (bay ? 0.8 : 0.3);
    cars.push({
      type: Math.floor(rnd() * 3),
      x: spot.x + Math.sin(spot.yaw) * slip,
      z: spot.z + Math.cos(spot.yaw) * slip,
      yaw: spot.yaw + (rnd() - 0.5) * 0.04 + (!bay && rnd() < 0.3 ? Math.PI : 0),
      paint: PAINTS[Math.floor(rnd() * PAINTS.length)],
      plate: Math.floor(rnd() * 255),
      spot: i,
    });
  }
  return cars;
}

export function freeSpots(cars) {
  const taken = new Set(cars.map((c) => c.spot));
  return SPOTS.filter((_, i) => !taken.has(i));
}

/** A place that is neither around the corner nor the one we have just been to. */
export function pickSpot(free, from, rnd = Math.random) {
  // the few pumps and the many stalls get the same chance as the kerb
  const far = free.filter((s) => Math.hypot(s.x - from.x, s.z - from.z) > 130);
  const kinds = ['bay', 'bay', 'bay', 'stall', 'stall', 'pump'];
  const kind = kinds[Math.floor(rnd() * kinds.length)];
  const list = far.filter((s) => s.kind === kind);
  const from2 = list.length ? list : far;
  return from2[Math.floor(rnd() * from2.length)];
}

export const nearestSpot = (free, x, z) => free.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));

/**
 * Watches one car for driving through a red light. Whoever stands a little over the line, or
 * enters on yellow, is left alone.
 */
export class RedLights {
  /** @param p {x, z, yaw} @returns true at the moment of the offence */
  update(p, time) {
    let caught = false;
    const old = this.last;
    this.last = { x: p.x, z: p.z };
    if (!old || Math.hypot(p.x - old.x, p.z - old.z) > 3) return false; // the car was put somewhere else
    for (const n of NODES) {
      if (!n.lights || Math.abs(p.x - n.x) > BOX + 4 || Math.abs(p.z - n.z) > BOX + 4) continue;
      for (const leg of Object.keys(n.legs)) {
        const [dx, dz] = DIR[leg]; // from the junction to the arriving driver
        const out = (q) => (q.x - n.x) * dx + (q.z - n.z) * dz;
        const side = (p.x - n.x) * dz - (p.z - n.z) * dx;
        const inwards = -(Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) > 0.5;
        if (!inwards || Math.abs(side) > HALF || !(out(old) > BOX && out(p) <= BOX)) continue;
        if (lightAt(n, leg, time) === 'red' && lightAt(n, leg, Math.max(0, time - 1)) === 'red') caught = true;
      }
    }
    return caught;
  }
}
