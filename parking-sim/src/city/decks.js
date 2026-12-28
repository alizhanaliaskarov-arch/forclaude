// The multi-storey car parks as numbers: floors, ramps, places, and the way from floor to floor.
// Each stands on an opening at the edge of a block (see plan.js). Its own frame: `a` metres along the
// street, `d` metres inwards from the front of the building. The two-way ramp lies in the middle;
// one always drives round it the same way, so a turn goes from the front aisle onto the ramp.
export const H = 3.2; // from floor to floor
export const SLAB = 0.28;
export const APRON = 8; // between the street and the building
export const A = 22.2; // half its width
export const D = 32; // its depth
export const RAMP = { a: 14.2, d0: 12.2, d1: 19.8 }; // foot at +a, top at -a
export const STALL = 5.3; // the rows of places are this deep
export const WALL = 1; // height of the parapets
export const OPEN = 12.5; // the two openings to the street begin here
const EASE = 2.4; // metres at both ends of a ramp with half the slope
/** Columns stand between groups of three places. */
export const COLUMNS = [-21.8, -12.3, -4.1, 4.1, 12.3, 21.8];
export const COLUMN_ROWS = [0.35, 4.9, D - 4.9, D - 0.35];
const GROUPS = [-2, -1, 0, 1, 2];

/** Height of a ramp above its foot. */
export function climb(a) {
  const run = RAMP.a - Math.min(RAMP.a, Math.max(-RAMP.a, a));
  const steep = H / (2 * RAMP.a - EASE);
  if (run < EASE) return (run * steep) / 2;
  if (run > 2 * RAMP.a - EASE) return H - ((2 * RAMP.a - run) * steep) / 2;
  return (run - EASE / 2) * steep;
}
/** Where a ramp changes its slope, from the foot to the top. */
export const BENDS = [RAMP.a, RAMP.a - EASE, -RAMP.a + EASE, -RAMP.a];
const inStrip = (a, d, m = 0) => Math.abs(a) < RAMP.a + m && d > RAMP.d0 - m && d < RAMP.d1 + m;

export class Deck {
  /** @param x, z the middle of the opening at the edge of the block @param n unit vector inwards @param levels floors above the ground */
  constructor({ x, z, n, levels, name, block, side, town }) {
    Object.assign(this, { x, z, n, levels, name, block, side, town });
    this.u = [-n[1], n[0]]; // cars going up keep to the right, next to the back aisle
    this.top = levels * H;
    const [p, q] = [this.at(-A, 0), this.at(A, D)];
    this.rect = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
    this.spots = this.places();
  }

  at(a, d) {
    return [this.x + this.u[0] * a + this.n[0] * (APRON + d), this.z + this.u[1] * a + this.n[1] * (APRON + d)];
  }

  local(x, z) {
    const [p, q] = [x - this.x, z - this.z];
    return [p * this.u[0] + q * this.u[1], p * this.n[0] + q * this.n[1] - APRON];
  }

  covers(x, z, m = 0) {
    const [x0, z0, x1, z1] = this.rect;
    return x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m;
  }

  /** Is there a ceiling above something at the height y? */
  roofed(x, z, y) {
    if (y > this.top - 0.4 || y < -1 || !this.covers(x, z)) return false;
    const [a, d] = this.local(x, z);
    return !inStrip(a, d) || y < (this.levels - 1) * H + climb(a) - 0.5;
  }

  places() {
    const list = [];
    const add = (level, a, d, out) => {
      const [x, z] = this.at(a, d);
      const k = out ? -1 : 1;
      list.push({ x, z, y: level * H, level, yaw: Math.atan2(k * this.n[0], k * this.n[1]), w: 2.6, l: 5.1, block: this.block, side: this.side, town: this.town, kind: 'deck', deck: this, row: out ? 0 : 1 });
    };
    for (let k = 0; k <= this.levels; k++) {
      for (const out of [true, false]) {
        for (const g of GROUPS) {
          if (!k && out && Math.abs(g) > 1) continue; // the openings
          for (const i of [-1, 0, 1]) add(k, g * 8.2 + i * 2.6, out ? 2.75 : D - 2.75, out);
        }
      }
    }
    return list;
  }

  /** Collision shapes, see PhysicsWorld. */
  solids() {
    const list = [];
    const box = (a0, a1, d0, d1, y, h, more) => {
      const [p, q] = [this.at(a0, d0), this.at(a1, d1)];
      list.push({ type: 'box', x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, w: Math.abs(p[0] - q[0]), d: Math.abs(p[1] - q[1]), y, h, kind: 'wall', ...more });
    };
    const floor = { low: true, wall: true };
    const t = 0.1;
    for (let k = 0; k <= this.levels; k++) {
      const y = k * H;
      if (k) for (const r of FLOOR) box(...r, y - SLAB, SLAB, floor);
      // parapets all round; on the ground two gaps for the entrances
      const [low, h] = k ? [y - SLAB, WALL + SLAB] : [0, WALL];
      box(k ? -A : -OPEN, k ? A : OPEN, 0, 2 * t, low, h);
      box(-A, A, D - 2 * t, D, low, h);
      for (const s of [-1, 1]) box(s * A, s * (A - 2 * t), 0, D, low, h);
      if (k === this.levels) { // round the last ramp
        for (const d of [RAMP.d0, RAMP.d1]) box(-RAMP.a, RAMP.a, d - t, d + t, y - SLAB, WALL + SLAB);
        box(RAMP.a - t, RAMP.a + t, RAMP.d0, RAMP.d1, y - SLAB, WALL + SLAB);
        continue;
      }
      for (const d of [RAMP.d0, RAMP.d1]) box(-RAMP.a, RAMP.a, d - t, d + t, y, H);
      for (let i = 0; i < 3; i++) {
        const p = [];
        for (const a of [BENDS[i], BENDS[i + 1]]) for (const d of [RAMP.d0, RAMP.d1]) for (const low2 of [0, SLAB]) {
          const [x, z] = this.at(a, d);
          p.push(x, y + climb(a) - low2, z);
        }
        list.push({ type: 'hull', points: new Float32Array(p), x: 0, z: 0, kind: 'wall', ...floor });
      }
    }
    box(-RAMP.a - t, -RAMP.a + t, RAMP.d0, RAMP.d1, 0, H - SLAB); // nobody gets stuck under the lowest ramp
    for (const a of COLUMNS) for (const d of COLUMN_ROWS) box(a - 0.18, a + 0.18, d - 0.18, d + 0.18, 0, this.top);
    return list;
  }

  /** Floor a height belongs to. */
  levelOf(y) {
    return Math.max(0, Math.min(this.levels, Math.round(y / H)));
  }

  /**
   * The next point to steer for inside the building.
   * @param pose {x, z, up} @param spot a place in here, or null for the way out @returns {x, z}, or null: just drive there
   */
  way(pose, spot) {
    const up = pose.up || 0;
    const [a, d] = this.local(pose.x, pose.z);
    const point = (p, q) => {
      const [x, z] = this.at(p, q);
      return { x, z };
    };
    const gate = Math.sign(a || 1) * 17.2;
    if (d < 0.5 && up < 1) return spot ? point(gate, 3) : null;
    const goal = spot ? spot.y : 0;
    const strip = inStrip(a, d, 0.6);
    if (Math.abs(up - goal) < 0.6 && !(strip && Math.abs(up - Math.round(up / H) * H) > 0.25)) {
      if (!spot) return d > RAMP.d1 && Math.abs(a) < RAMP.a ? point(gate, D / 2) : point(gate, -2);
      // one-way round: from the ramp up through the front aisle, from the ramp down through the back one
      const back = spot.row === 1;
      const [e, near, far] = back ? [1, 8.8, 23.2] : [-1, 23.2, 8.8];
      if (back ? d > RAMP.d1 : d < RAMP.d0) return null;
      if (back ? d < RAMP.d0 : d > RAMP.d1) return a * e < 13 ? point(e * 17.2, near) : point(e * 17.6, far);
      return a * e > 0 ? point(e * 13, far) : point(-e * 16.6, near);
    }
    const rise = goal > up;
    const s = rise ? 1 : -1; // up: ramps begin at +a and are reached from the front; down: the other way round
    if (strip) return point(-s * 17.6, D / 2 + s * 1.9);
    if (a * s < 13) return point(s * 17.2, D / 2 - s * 7.6);
    return point(s * 9, D / 2 + s * 1.9);
  }
}

/** The floors without the hole for the ramps: [a0, a1, d0, d1]. */
export const FLOOR = [[-A, A, 0, RAMP.d0], [-A, A, RAMP.d1, D], [-A, -RAMP.a, RAMP.d0, RAMP.d1], [RAMP.a, A, RAMP.d0, RAMP.d1]];

export const DECKS = [];
/** The car park a point lies in, `m` metres of margin included. */
export const deckOf = (x, z, m = 0) => DECKS.find((k) => k.covers(x, z, m)) || null;
export const underDeck = (x, z, y) => DECKS.some((k) => k.roofed(x, z, y));
