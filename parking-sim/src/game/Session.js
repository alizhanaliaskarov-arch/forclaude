// The rules of one task: gates in order, the timer, a held stop in the marked place, crashes, stars.
// Knows nothing about rendering or the page.

const HOLD = 1.2; // seconds to stand still
const SLACK = 0.04; // metres over the line that nobody can see
export const PRECISE = { offset: 0.2, angle: 3 }; // for the star: metres from the middle, degrees

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Where the car stands in the place: metres left of (side) and beyond (along) its middle, and how crooked.
 * @param outline of the car, from its spec
 */
export function measure(pose, target, outline) {
  const dx = pose.x - target.x;
  const dz = pose.z - target.z;
  const [s, c] = [Math.sin(target.yaw), Math.cos(target.yaw)];
  const along = dx * s + dz * c;
  const side = dx * c - dz * s;
  const turn = wrap(pose.yaw - target.yaw);
  const tail = Math.abs(turn) > Math.PI / 2;
  const angle = wrap(turn - (tail ? Math.PI : 0));
  const inside = outline.every(([z, w]) =>
    [-w, w].every((x) => {
      const a = along + z * Math.cos(turn) - x * Math.sin(turn);
      const b = side + z * Math.sin(turn) + x * Math.cos(turn);
      return Math.abs(a) <= target.l / 2 + SLACK && Math.abs(b) <= target.w / 2 + SLACK;
    }),
  );
  return { along, side, turn, tail, angle: (angle * 180) / Math.PI, inside, distance: Math.hypot(dx, dz) };
}

export class Session {
  /** @param level from levels.js @param target from targetOf(level) @param spec the car */
  constructor(level, target, spec) {
    this.outline = spec.outline;
    this.level = level;
    this.target = target;
    this.gates = level.gates || [];
    this.gate = 0; // the next one to pass
    this.state = 'drive'; // -> 'done' or 'crash'
    this.time = 0;
    this.started = false;
    this.hold = 0;
    this.fit = null;
  }

  /** What to drive to next: a gate or the parking place. */
  get next() {
    return this.gates[this.gate] || this.target;
  }

  /**
   * @param pose {x, z, yaw, speed} @param hit what the car touches, or null
   * @returns 'gate', 'crash', 'done' or null
   */
  update(dt, pose, hit) {
    if (this.state !== 'drive') return null;
    if (Math.abs(pose.speed) > 0.12) this.started = true;
    if (this.started) this.time += dt;
    if (hit) {
      this.state = 'crash';
      this.hit = hit;
      return 'crash';
    }
    const g = this.gates[this.gate];
    if (g) {
      const m = measure(pose, g, this.outline);
      const before = this.along;
      this.along = m.along;
      if (before < 0 && m.along >= 0 && Math.abs(m.side) < g.w / 2) {
        this.gate++;
        this.along = undefined;
        return 'gate';
      }
      return null;
    }
    this.fit = measure(pose, this.target, this.outline);
    const right = this.level.mode === 'any' || this.fit.tail === (this.level.mode === 'tail');
    if (this.target.y !== undefined && Math.abs((pose.up || 0) - this.target.y) > 0.8) this.fit.inside = false; // on another floor
    this.fit.ok = this.fit.inside && right;
    this.fit.wrongWay = this.fit.inside && !right;
    this.hold = this.fit.ok && Math.abs(pose.speed) < 0.12 ? this.hold + dt : 0;
    if (this.hold < HOLD) return null;
    this.state = 'done';
    this.result = this.judge();
    return 'done';
  }

  get progress() {
    return Math.min(1, this.hold / HOLD);
  }

  judge() {
    const offset = Math.abs(this.fit.side);
    const angle = Math.abs(this.fit.angle);
    const precise = offset <= PRECISE.offset && angle <= PRECISE.angle;
    const quick = this.time <= this.level.par;
    return { time: this.time, offset, angle, precise, quick, stars: 1 + precise + quick };
  }
}
