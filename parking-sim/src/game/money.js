// What driving pays and what crashes cost, in roubles.
export const NEW_STAR = 1000; // for each star that a task has not given before
const AGAIN = 100; // per star of a task that brings nothing new, and of a random place

export const taskPay = (stars, before = 0) => (stars > before ? (stars - before) * NEW_STAR : stars * AGAIN);

/**
 * A trip in the city.
 * @param metres along the streets @param streak trips without a fault before this one
 */
export function tripPay(metres, clean, streak) {
  const full = 200 + metres;
  const k = clean ? 1 + 0.1 * Math.min(10, streak) : 0.5;
  return Math.round((full * k) / 50) * 50;
}

export const TOWING = 500;
export const repairCost = (health) => Math.round((100 - health) * 20);

const thin = '\u00a0';
export const roubles = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, thin)}${thin}₽`;
