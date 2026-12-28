// The rules of a contest: the start signal, gates in order, laps, penalties, places and medals.
// Looks like a Session to the marker and the display. Knows nothing about rendering.
import { measure } from '../game/Session.js';
import { medalOf } from './events.js';

export const COUNTDOWN = 3; // seconds
export const CONE = 2; // seconds of penalty
export const TOUCH = 5;
const HOLD = 0.5;
const SLIDE = 12; // degrees from which sliding counts
const REST = 1.1; // seconds without sliding after which the points are safe

export class Contest {
  /** @param layout from layoutOf(event) @param spec the player's car */
  constructor(event, layout, spec) {
    Object.assign(this, { event, layout, spec, laps: layout.laps, gates: layout.gates });
    this.outline = spec.outline;
    this.target = layout.target || { ...layout.gates.at(-1), line: true };
    this.state = 'ready'; // -> 'drive' -> 'done'
    this.wait = COUNTDOWN;
    this.time = this.penalty = 0;
    this.gate = 0;
    this.lap = 1;
    this.hold = 0;
    this.cones = 0; // knocked over
    this.touches = 0;
    this.points = this.pending = 0;
    this.left = event.clock?.start; // seconds, for a race against the clock
    this.round = 2; // in a knockout: whoever ends this lap last is out; the first is for warming up
    this.field = 1 + (event.rivals?.length || 0); // how many are still racing
    this.quiet = 0;
    this.sinceTouch = 9;
    this.place = 1;
    this.passed = null; // the last gate
    this.missed = 0; // seconds since a gate was left out
    this.fit = null;
    if (layout.arch) {
      // where the gates are along the line; nobody counts as further than the next one
      const { line } = layout;
      let s = line.from;
      this.marks = this.gates.map((g) => {
        for (let best = Infinity, k = s; k < s + 400; k += line.step) {
          const p = line.at(k);
          const d = Math.hypot(p.x - g.x, p.z - g.z);
          if (d < best) [best, s] = [d, k];
          else if (best < 8 && d > best + 12) break;
        }
        return s;
      });
    }
  }

  get next() {
    return this.gates[this.gate] || this.target;
  }

  get total() {
    return this.time + this.penalty;
  }

  /**
   * One physics step.
   * @param pose {x, z, yaw, speed} @param slip sideways speed @param hit what the car touches, or null
   * @param cones how many are down @param rivals [{id, distance, done}]
   * @returns 'go', 'gate', 'out', 'lap', 'missed', 'cone', 'touch', 'lost', 'banked', 'done' or null
   */
  update(dt, pose, { slip = 0, hit = null, cones = 0, rivals = [] } = {}) {
    if (this.state === 'ready') {
      this.track(pose, rivals);
      this.wait -= dt;
      if (this.wait > 0) return null;
      this.state = 'drive';
      return 'go';
    }
    if (this.state !== 'drive') return null;
    this.time += dt;
    this.track(pose, rivals);
    if (this.event.clock && (this.left -= dt) <= 0) return this.finish();
    let event = null;
    if (cones > this.cones) {
      this.penalty += CONE * (cones - this.cones);
      this.cones = cones;
      event = 'cone';
    }
    this.sinceTouch += dt;
    if (hit && hit !== 'cone') {
      if (this.sinceTouch > 1.2 && this.event.kind === 'rush' && (hit === 'traffic' || hit === 'car')) {
        this.touches++;
        this.penalty += TOUCH;
        event = 'touch';
      }
      this.sinceTouch = 0;
    }
    if (this.event.kind === 'drift') event = this.slide(dt, pose, slip, hit) || event;
    event = this.advance(dt, pose) || event;
    return this.event.kind === 'knockout' && this.state === 'drive' ? this.knock(rivals) || event : event;
  }

  track(pose, rivals) {
    this.arrived = rivals.filter((r) => r.done).length;
    this.winner = Math.min(this.time, ...rivals.map((r) => r.done || Infinity));
    const { line } = this.layout.arch ? this.layout : {};
    if (!line) return;
    this.s = line.locate(pose.x, pose.z, this.s ?? line.from - 12, this.s === undefined ? 25 : 14).s;
    const before = (this.lap - 1) * line.length;
    const from = this.gate ? this.marks[this.gate - 1] : this.lap > 1 ? line.from : -Infinity;
    this.s = Math.max(before + from - 1, Math.min(before + (this.marks[this.gate] ?? line.to) + 1, this.s));
    // whoever has arrived is ahead, whatever happens on the road
    this.place = 1 + rivals.filter((r) => r.done || r.distance > this.s).length;
  }

  /** When all but one have finished the lap, that one is out. */
  knock(rivals) {
    const mark = this.round * this.layout.line.length;
    const all = [{ me: true, distance: this.lap > this.round ? Infinity : Math.min(this.s, mark - 0.01) }, ...rivals].sort((a, b) => a.distance - b.distance);
    if (all.length < 2 || all[1].distance < mark) return null;
    this.field = all.length - 1;
    this.round++;
    if (all[0].me) return this.finish(all.length);
    this.gone = all[0].id;
    // nobody left to race against
    return this.field === 1 ? this.finish(1) : 'out';
  }

  slide(dt, pose, slip, hit) {
    const angle = (Math.atan2(slip, Math.abs(pose.speed)) * 180) / Math.PI;
    const v = Math.hypot(slip, pose.speed);
    this.angle = v > 5 && pose.speed > 0 && angle > SLIDE ? Math.min(60, angle) : 0;
    if (hit && this.pending) {
      this.pending = 0;
      return 'lost';
    }
    if (this.angle) {
      this.pending += this.angle * v * dt;
      this.quiet = 0;
    } else if (this.pending && (this.quiet += dt) > REST) return this.bank();
    return null;
  }

  bank() {
    this.last = Math.round(this.pending / 10) * 10;
    this.points += this.last;
    this.pending = 0;
    return this.last ? 'banked' : null;
  }

  advance(dt, pose) {
    if (this.event.limit && this.time >= this.event.limit) return this.finish();
    const g = this.gates[this.gate];
    if (g) {
      const m = measure(pose, g, this.outline);
      const before = this.along;
      this.along = m.along;
      if (this.missed && (this.missed += dt) > 6) this.missed = 0;
      if (!(before < 0 && m.along >= 0 && m.along < 4)) return null;
      // backwards only where that is the task - but in a race one may be pushed through, that counts
      if (!this.layout.arch && pose.speed * Math.cos(m.turn) < 0) return null;
      if (Math.abs(m.side) >= g.w / 2) {
        if (this.missed || Math.abs(m.side) > 25) return null;
        this.missed = dt;
        return 'missed';
      }
      this.passed = g;
      this.along = undefined;
      this.missed = 0;
      this.gate++;
      if (this.event.clock) {
        const { first, less, least } = this.event.clock;
        this.last = Math.max(least, first - less * this.points++);
        this.left += this.last;
      }
      if (this.gate < this.gates.length || this.layout.target) return 'gate';
      if (this.lap >= this.laps) return this.finish();
      this.lap++;
      this.gate = 0;
      return 'lap';
    }
    // the box at the end
    this.fit = measure(pose, this.target, this.outline);
    this.fit.ok = this.fit.inside;
    this.hold = this.fit.ok && Math.abs(pose.speed) < 0.15 ? this.hold + dt : 0;
    return this.hold >= HOLD ? this.finish() : null;
  }

  /** @param place when it is not simply the order of arrival */
  finish(place) {
    if (this.pending) this.bank();
    this.place = place ?? 1 + this.arrived;
    this.state = 'done';
    const r = { time: this.total, clean: this.time, penalty: this.penalty, cones: this.cones, touches: this.touches, points: Math.round(this.points), place: this.place, gap: this.time - this.winner };
    this.result = { ...r, medal: medalOf(this.event, r) };
    return 'done';
  }

  get progress() {
    return Math.min(1, this.hold / HOLD);
  }

  /** Where to put a car that got stuck: at the last gate, looking along the course. */
  get rescue() {
    const { line, arch, start } = this.layout;
    if (!this.passed) return start;
    const { x, z, yaw } = this.passed;
    if (!arch) return { x, z, yaw: this.event.back ? yaw + Math.PI : yaw };
    const p = line.at(line.locate(x, z, this.s ?? 0, 60).s);
    return { x: p.x, z: p.z, yaw: p.yaw };
  }
}
