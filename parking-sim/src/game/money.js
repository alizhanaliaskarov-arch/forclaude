// What driving pays and what crashes cost, in roubles.
export const NEW_STAR = 1000; // for each star that a task has not given before
const AGAIN = 100; // per star of a task that brings nothing new, and of a random place

export const taskPay = (stars, before = 0) => (stars > before ? (stars - before) * NEW_STAR : stars * AGAIN);

/**
 * A trip in the city.
 * @param metres along the streets @param streak trips without a fault before this one
 * @param extra share on top for darkness and bad weather
 */
export function tripPay(metres, clean, streak, extra = 0) {
  const full = 200 + metres;
  const k = clean ? 1 + 0.1 * Math.min(10, streak) : 0.5;
  return Math.round((full * k * (1 + extra)) / 50) * 50;
}

const SHARE = [0, 0.3, 0.6, 1]; // of the prize: nothing, bronze, silver, gold
/** A contest pays for a better medal than before; repeating it brings a tenth. */
export function prizePay(prize, medal, before = 0) {
  const pay = medal > before ? prize * (SHARE[medal] - SHARE[before]) : prize * SHARE[medal] * 0.1;
  return Math.round(pay / 50) * 50;
}

export const TOWING = 500;
export const repairCost = (health) => Math.round((100 - health) * 20);

const thin = '\u00a0';
export const roubles = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, thin)}${thin}₽`;
