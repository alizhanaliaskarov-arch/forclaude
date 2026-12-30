// The training ground: the streets on which the tasks and the races take place.
import { onGrass, streetAt, SPOTS } from './plan.js';
import { underDeck } from './decks.js';
import { deckAt, inTunnel, lowRoof, outOfTown } from './highway.js';
import { groundAt, humpAt } from './ground.js';
import { TOWN } from './Traffic.js';
import { townCars } from './places.js';

export const OLD = {
  id: 'ground',
  net: TOWN,
  spots: SPOTS,
  cars: townCars,
  groundAt,
  onGrass,
  streetAt: (x, z) => streetAt(x, z) || '',
  open: outOfTown,
  /** 0..1: how deep in a tunnel. */
  tunnel: inTunnel,
  lowRoof,
  underDeck,
  /** Height of the road for a car of the traffic. */
  roadAt: (x, z, up) => humpAt(x, z) + (up ? deckAt(x, z) : 0),
};
