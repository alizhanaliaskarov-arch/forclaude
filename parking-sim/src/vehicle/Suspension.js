// Four independent corners. Each one is a wheel of its own weight between two springs: below it the
// tyre, above it the spring and the damper of the car. The road pushes the tyre, the tyre pushes the
// wheel, the wheel pushes the body; nothing here is only for show.
//
//   body ──mount──┬───────┬──────┬──────
//                spring  damper  stops, anti-roll bar to the other side
//   wheel ───────┴───────┴──────┴──────
//                tyre
//   road
import { modeById } from './modes.js';
import { rotate } from './rotate.js';

const G = 9.81;
const PARTS = 8; // the wheel is light and the tyre hard: they are worked out in finer steps than the body
const ARM = 0.35; // metres from the wheel at rest up to its mounting point
const SPARE = 0.1; // metres that the ray looks further down than the wheel can hang
const KNEE = 0.08; // m/s: up to here a damper works against the slow motions of the body, above it its valves open for the blows of the road
const FIRM = 1.75; // how stiff it is below, and
const OPEN = 0.52; // above, of its plain number
const STIFF = 1.25; // of every anti-roll bar
const SEEN = 0.75; // of what the weight of the car really does to a tyre
const STEEP = 0.7; // of the wheel's radius: what is higher is no step but a wall
// Rapier adds gravity in four parts while it moves a body: one that hangs still on its springs is left with this much speed
const RESIDUE = 0.375 * G;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The springs, dampers and bars of a car in N/m and N s/m. @param spec from specs.js or tune() @param mode one of MODES */
export function springsOf({ mass, wheelbase, comForward, trackHalf, suspension: s }, mode = modeById()) {
  const { drop = 0 } = s;
  const frontLoad = 0.5 + comForward / wheelbase;
  return [0, 0, 1, 1].map((axle) => {
    const a = axle ? s.rear : s.front;
    const m = (mass * (axle ? 1 - frontLoad : frontLoad)) / 2; // what rests on this wheel
    const w = 2 * Math.PI * a.hz * Math.sqrt(mode.spring[axle]);
    const k = m * w * w;
    return {
      axle,
      load: m * G,
      k,
      bump: 2 * a.bump * mode.damp[axle] * m * w,
      rebound: 2 * a.rebound * mode.damp[axle] * m * w,
      bar: (k * a.bar * STIFF) / 2, // N per metre that one wheel is pressed in further than the other
      up: Math.max(0.045, s.up - Math.max(0, drop) * 0.45), // a lowered car has shorter springs and shorter stops
      down: s.down,
      stop: Math.max(k * 5, 1.6e5),
      tyre: s.tyre,
      tyreDamping: 2 * 0.06 * Math.sqrt(s.tyre * s.unsprung[axle]),
      hub: s.unsprung[axle],
      centre: s.centre[axle],
      side: 1 / (2 * trackHalf),
    };
  });
}

/** Degrees that the body leans in a bend of 1 g, and those it sinks at the front when braking with 1 g. */
export function manners(spec, mode) {
  const c = springsOf(spec, mode);
  const t2 = 2 * spec.trackHalf ** 2;
  const both = (k, x) => 1 / (1 / k + 1 / x.tyre); // spring and tyre give way one after the other
  const roll = (both(c[0].k + 2 * c[0].bar, c[0]) + both(c[2].k + 2 * c[2].bar, c[2])) * t2;
  const centre = (c[0].centre + c[2].centre) / 2;
  const pitch = 2 * (both(c[0].k, c[0]) + both(c[2].k, c[2])) * (spec.wheelbase / 2) ** 2;
  const deg = 180 / Math.PI;
  return { roll: ((spec.mass * G * (spec.comHeight - centre)) / roll) * deg, dive: ((spec.mass * G * spec.comHeight * (1 - spec.suspension.anti)) / pitch) * deg };
}

/** Force of a damper: firm while the body sways slowly, giving way when a wheel is hit. */
export function damper(c, v) {
  const speed = Math.abs(v);
  return c * Math.sign(v) * (speed < KNEE ? speed * FIRM : KNEE * FIRM + (speed - KNEE) * OPEN);
}

export class Suspension {
  /** @param places [{x, z}] of the wheels: front left, front right, rear left, rear right */
  constructor(physics, spec, places) {
    this.physics = physics;
    this.spec = spec;
    this.radius = spec.wheelRadius;
    this.places = places;
    this.corners = springsOf(spec);
    this.squat = (spec.mass * spec.comHeight * spec.suspension.anti) / spec.wheelbase; // weight that goes from axle to axle through the links
    this.mount = spec.wheelRadius + (spec.suspension.drop || 0) + ARM; // height above the bottom of the car
    this.reach = ARM + Math.max(...this.corners.map((c) => c.down)) + SPARE; // of the ray, to the middle of the wheel
    // a round wheel meets a step before its middle is there: [metres ahead, what the wheel rises less
    // than the step, how steeply its edge pushes the wheel back]
    this.feelers = [0.5, 0.86].flatMap((k) => [-1, 1].map((s) => [s * k * this.radius, this.radius * (1 - Math.sqrt(1 - k * k)), (-s * k) / Math.sqrt(1 - k * k)]));
    this.sink = [0, 0, 0, 0]; // metres that a wheel stands lower because its tyre has lost air
    this.state = places.map(() => ({}));
    this.reset();
  }

  /** Other springs and dampers, also while the car drives: it stands as high as before. */
  setMode(mode) {
    this.corners = springsOf(this.spec, mode);
  }

  reset() {
    for (const s of this.state) Object.assign(s, { hub: null, v: 0, road: null, length: ARM, force: 0, load: 0, push: 0, press: 0, touching: false, wave: 0, lift: 0 });
    this.jolt = 0;
  }

  /**
   * One step of the physics: finds the road under every wheel and moves the wheels.
   * @param body the car @param flags what the wheels do not stand on @param lateral m/s² to the left @param forward m/s²
   * Afterwards every state has: force (N, on the body), load (N, on the road), length (mount to wheel),
   * push (N, forward, from the edge of a step).
   */
  step(dt, body, flags, lateral, forward) {
    const q = body.rotation();
    const at = body.translation();
    const v = body.linvel();
    const w = body.angvel();
    const com = body.worldCom();
    const up = rotate(q, { x: 0, y: 1, z: 0 });
    const ahead = rotate(q, { x: 0, y: 0, z: 1 });
    this.jolt = 0;
    if (up.y < 0.5) { // on its side: the wheels hold nothing
      this.reset();
      return this.state;
    }
    const down = { x: -up.x, y: -up.y, z: -up.z };
    const look = (o, max) => this.physics.world.castRayAndGetNormal(new this.physics.R.Ray(o, down), max, true, flags, undefined, undefined, body);

    this.places.forEach((p, i) => {
      const s = this.state[i];
      const r = rotate(q, { x: p.x, y: this.mount, z: p.z });
      const o = { x: at.x + r.x, y: at.y + r.y, z: at.z + r.z };
      s.y = o.y;
      // speed of the mounting point
      s.vy = v.y + RESIDUE * dt + w.z * (o.x - com.x) - w.x * (o.z - com.z);
      const hit = look(o, this.reach + this.radius);
      s.hit = hit && { normal: hit.normal };
      let road = hit ? o.y - hit.timeOfImpact * up.y : -Infinity;
      const flat = road;
      s.edge = 0;
      for (const [d, less, steep] of this.feelers) {
        const edge = look({ x: o.x + ahead.x * d, y: o.y + ahead.y * d, z: o.z + ahead.z * d }, this.reach + this.radius);
        if (!edge) continue;
        const y = o.y + ahead.y * d - edge.timeOfImpact * up.y;
        // on a slope the ground ahead is higher without being a step
        if (y - flat > this.radius * STEEP || y - less <= road) continue;
        road = y - less;
        s.edge = (steep > 0 ? 0.55 : 1.2) * steep * Math.min(1, (road - flat) / 0.012); // rubber gives back only a part
      }
      const now = this.physics.ground?.(o.x, o.z) || { lift: 0, wave: 0 };
      this.jolt = Math.max(this.jolt, Math.min(9, (now.lift + now.wave - s.lift - s.wave) / dt));
      s.lift = now.lift;
      s.wave = now.wave;
      s.soft = !!now.soft;
      s.from = s.road === null || s.road === -Infinity ? road : s.road;
      s.road = road + now.lift + now.wave;
      if (s.from === road) s.from = s.road;
      if (s.hub === null) {
        s.hub = Math.max(s.y - ARM * up.y, s.road + this.radius - 0.02);
        s.v = 0;
      }
    });

    for (const a of [0, 2]) this.axle(dt, a, up.y, lateral, (a ? 0.5 : -0.5) * this.squat * forward);
    return this.state;
  }

  /**
   * The tyre of wheel i as one sees it: even at rest it is pressed flat where it stands.
   * @returns {deep: metres that it is pressed in, settled: how much lower its middle is because of the car's weight}
   */
  squash(i) {
    const c = this.corners[i];
    const { press = 0 } = this.state[i];
    const settled = ((SEEN * c.load) / c.tyre) * Math.min(1, press / c.load);
    return { settled, deep: press ? Math.max(0, settled + (press - c.load) / c.tyre + this.sink[i]) : 0 };
  }

  /** Two wheels and the bar between them. */
  axle(dt, first, upright, lateral, extra) {
    const pair = [this.state[first], this.state[first + 1]];
    const c = this.corners[first];
    const h = dt / PARTS;
    const free = this.radius + c.load / c.tyre; // carrying the car, the tyre is as high as it looks
    for (const s of pair) s.sum = s.press = 0;
    for (let n = 1; n <= PARTS; n++) {
      const t = n / PARTS;
      for (const s of pair) {
        s.top = s.y + s.vy * h * (n - 1);
        s.in = ARM - (s.top - s.hub) / upright; // pressed in, metres from where it rests
      }
      const twist = (pair[0].in - pair[1].in) * c.bar;
      pair.forEach((s, k) => {
        const rate = s.v - s.vy; // + = being pressed in
        let force = Math.max(0, c.load + c.k * s.in) + damper(rate > 0 ? c.bump : c.rebound, rate) + (k ? -twist : twist);
        // rubber at both ends of the way
        const over = s.in - c.up * 0.55;
        if (over > 0) force += c.stop * over * Math.min(2.5, over / (c.up * 0.45));
        const hang = -s.in - c.down * 0.8;
        if (hang > 0) force -= c.stop * hang * Math.min(2.5, hang / (c.down * 0.2)) + 900 * Math.max(0, -rate);
        const road = s.from === -Infinity || s.road === -Infinity ? s.road : s.from + (s.road - s.from) * t;
        const flat = road + free - this.sink[first + k] - s.hub;
        const speed = s.from === -Infinity || s.road === -Infinity ? 0 : (s.road - s.from) / dt;
        const press = flat > 0 ? Math.max(0, c.tyre * flat + c.tyreDamping * clamp(speed - s.v, -3, 3)) : 0;
        // the wheel's own weight is part of the body's, so it is left out here
        s.v += ((press - force) / c.hub) * h;
        s.hub += s.v * h;
        s.sum += force / PARTS;
        s.press += press / PARTS;
      });
    }
    // what the links pass on past the springs in a bend
    const shift = ((2 * c.load) / G) * lateral * c.centre * c.side;
    pair.forEach((s, k) => {
      const end = s.y + s.vy * dt;
      s.length = clamp((end - s.hub) / upright, ARM - c.up * 1.15, ARM + c.down * 1.1);
      s.force = Math.max(0, s.sum);
      s.touching = !!s.hit && s.press > 0;
      s.load = s.touching ? Math.max(0, s.press + (k ? shift : -shift) + extra) : 0;
      s.push = s.touching ? s.press * s.edge : 0;
      if (s.hub < end - (ARM + c.down * 1.25) * upright) {
        s.hub = end - (ARM + c.down * 1.25) * upright;
        s.v = Math.max(s.v, s.vy);
      }
    });
  }
}
