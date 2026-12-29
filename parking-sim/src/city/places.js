// Places to drive to, what they are called, and the cars that stand in some of them.
import { NODES, DIR, BOX, SHOW_STANDS, SPOTS, TOWNS, halfOf, streetOf, townOf } from './plan.js';
import { lightAt } from './network.js';
import { onStreet } from './route.js';
import { PAINTS } from '../world/ParkedCars.js';
import { mulberry32 } from '../world/random.js';

const NEAR = { W4: 'у магазинов', S2: 'у магазинов', S3: 'у парка', W1: 'у частных домов', E1: 'у частных домов', A1: 'у частных домов', B1: 'у магазинов', B2: 'у магазинов', B3: 'у магазинов', C1: 'у гостиницы', C2: 'у парка', C3: 'у гостиницы', K1: 'у башен', L1: 'у башен', M1: 'у торгового центра', K2: 'у парка с видом на озеро', L2: 'на площади у «Иглы»', M2: 'у офисов', K3: 'у жилых домов', L3: 'у магазинов', P1: 'у нефтебазы', Q1: 'у электростанции', R1: 'у контейнеров', P2: 'у складов', Q2: 'у завода', R2: 'у бетонного завода', V1: 'у палисадника', V2: 'у палисадника', V3: 'у палисадника', V4: 'у палисадника', V5: 'у сада', V7: 'у палисадника', V8: 'у палисадника' };
const YARD = { E4: 'Торговый центр', E2: 'Офисы', C1: 'Гостиница «Маяк»', C3: 'Гостиница «Прибой»', K1: 'Башни «Север»', M2: 'Банк', P2: 'Складской комплекс', Q2: 'Завод «Маяк»', V2: 'Магазин и клуб', V6: 'Ферма' };

/** @param from where the way starts @returns {title, about}: a name for the place and how to stand there */
export function describe(spot, from = null) {
  const place = name(spot);
  if (from && spot.town !== undefined && townOf(from.x, from.z) !== spot.town) {
    const { name: city, where } = TOWNS[spot.town];
    place.title += `, ${city}`;
    place.about = `Это ${where}, ${TOWNS[spot.town].rural ? 'по загородной дороге' : 'по шоссе'}. ${place.about}`;
  }
  return place;
}

function name(spot) {
  const p = onStreet(spot.x, spot.z);
  const { edge } = p;
  const node = NODES[edge.a];
  const street = streetOf(edge).name;
  if (spot.kind === 'service') return { title: 'Автосервис', about: 'Остановитесь у ворот, машину починят.' };
  if (spot.kind === 'wash') return { title: 'Автомойка', about: 'Заезжайте под крышу и остановитесь посередине. Выезд сзади.' };
  if (spot.kind === 'salon') return { title: 'Автосалон', about: 'Остановитесь у входа, здесь можно пересесть на другую машину.' };
  if (spot.kind === 'deck') {
    const { deck, level } = spot;
    const floor = level === deck.levels ? 'Крыша' : `${level + 1} этаж`;
    return { title: `${floor}, паркинг «${deck.name}»`, about: `${street}. ${level ? 'Заезжайте по рампе посередине, держитесь правой стороны.' : 'Место на первом этаже, у самого въезда.'}` };
  }
  if (spot.kind === 'pump') return { title: `Заправка, ${street}`, about: 'Остановитесь у колонки, лучше лючком к ней: он справа сзади.' };
  if (spot.kind === 'stall') return { title: `${YARD[spot.block]}, ${street}`, about: 'Встаньте на место, можно любой стороной.' };
  // odd numbers on one side of the street, even ones on the other
  const metres = edge.alongX ? spot.x - TOWNS[spot.town].x0 : spot.z - TOWNS[spot.town].z0;
  const even = edge.alongX ? spot.z > node.z : spot.x > node.x;
  const number = Math.floor(metres / 24) * 2 + (even ? 2 : 1);
  return { title: `${street}, ${number}`, about: `Встаньте ${spot.town === 4 ? 'на обочине' : 'вдоль бордюра'}${NEAR[spot.block] ? ` ${NEAR[spot.block]}` : ''}.` };
}

/** Fills about 60 % of the places by the kerb and in the yards with cars; pumps stay free. @param count for the first city */
export const townCars = (count) => [...carsOf(0, count, 21), ...carsOf(1, Math.round(count * 0.6), 22), ...carsOf(2, Math.round(count * 0.6), 23), ...carsOf(3, Math.round(count * 0.5), 24), ...carsOf(4, Math.round(count * 0.15), 27), ...carsOf(0, Math.round(count * 0.38), 25, 'deck'), ...carsOf(2, Math.round(count * 0.42), 26, 'deck'), ...showCars()];

/** The new ones in the showroom. */
const showCars = () => SHOW_STANDS.map((p, i) => ({ ...p, y: 0.28, type: [0, 2, 1, 0, 2, 1][i], paint: [0x7a1218, 0xe8e9ea, 0x16365f, 0x101113, 0xa9adb1, 0x24402f][i], plate: 255 - 1 }));

/** @param kind null: everything but the car parks with several floors */
function carsOf(town, count, seed, kind = null) {
  const rnd = mulberry32(seed);
  const cars = [];
  const list = SPOTS.map((spot, i) => ({ spot, i })).filter((s) => s.spot.town === town).map((s) => ({ ...s, k: rnd() })).filter((s) => (kind ? s.spot.kind === kind : s.spot.kind !== 'pump' && s.spot.kind !== 'deck')).sort((a, b) => a.k - b.k);
  for (const { spot, i } of list.slice(0, Math.min(count, Math.round(list.length * 0.6)))) {
    const bay = spot.kind === 'bay';
    const slip = (rnd() - 0.5) * (bay ? 0.8 : 0.3);
    cars.push({
      type: Math.floor(rnd() * 3),
      x: spot.x + Math.sin(spot.yaw) * slip,
      z: spot.z + Math.cos(spot.yaw) * slip,
      y: spot.y || 0,
      yaw: spot.yaw + (rnd() - 0.5) * 0.04 + (!bay && rnd() < 0.3 ? Math.PI : 0),
      paint: PAINTS[Math.floor(rnd() * PAINTS.length)],
      plate: Math.floor(rnd() * 255),
      spot: i,
    });
  }
  return cars;
}

/** The place for this car: a very long one may stick out of a stall, into the aisle where a wall is at the other end. */
export function roomFor(spot, length) {
  const more = length + 0.2 - spot.l;
  if (more <= 0) return spot;
  const back = spot.kind === 'deck' ? more / 2 : 0;
  return { ...spot, l: spot.l + more, x: spot.x - Math.sin(spot.yaw) * back, z: spot.z - Math.cos(spot.yaw) * back };
}

export function freeSpots(cars) {
  const taken = new Set(cars.map((c) => c.spot));
  return SPOTS.filter((_, i) => !taken.has(i));
}

/** Another city than the one somebody is in. */
export const elsewhere = ({ x, z }, rnd = Math.random) => {
  const others = TOWNS.map((_, i) => i).filter((i) => i !== townOf(x, z));
  return others[Math.floor(rnd() * others.length)];
};

/** A place that is neither around the corner nor the one we have just been to. */
export function pickSpot(free, from, rnd = Math.random, town = null) {
  // mostly in the same city, now and then in another one
  const here = townOf(from.x, from.z);
  const there = town ?? (rnd() < 0.2 ? elsewhere(from, rnd) : here);
  const far = free.filter((s) => s.town === there && Math.hypot(s.x - from.x, s.z - from.z) > 130);
  // the few pumps and the many stalls get the same chance as the kerb
  const kinds = ['bay', 'bay', 'bay', 'stall', 'deck', 'deck', 'pump'];
  const kind = kinds[Math.floor(rnd() * kinds.length)];
  const list = far.filter((s) => s.kind === kind);
  const from2 = list.length ? list : far;
  return from2[Math.floor(rnd() * from2.length)];
}

/** In a car park with floors: on any of them. */
export function nearestSpot(free, x, z, rnd = Math.random) {
  const best = nearest(free, x, z);
  if (best.kind !== 'deck') return best;
  const same = free.filter((s) => s.deck === best.deck);
  return same[Math.floor(rnd() * same.length)];
}
const nearest = (free, x, z) => free.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));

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
        if (!inwards || Math.abs(side) > halfOf(n, leg) || !(out(old) > BOX && out(p) <= BOX)) continue;
        if (lightAt(n, leg, time) === 'red' && lightAt(n, leg, Math.max(0, time - 1)) === 'red') caught = true;
      }
    }
    return caught;
  }
}
