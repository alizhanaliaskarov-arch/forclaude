// A whole contest without a browser: the track, the rivals and somebody at the wheel.
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.js';
import { VehiclePhysics } from '../src/vehicle/VehiclePhysics.js';
import { stock, tune } from '../src/vehicle/tuning.js';
import { carById } from '../src/vehicle/specs.js';
import { carSolids } from '../src/world/ParkedCars.js';
import { BARRIER } from '../src/game/levels.js';
import { Contest } from '../src/race/Contest.js';
import { Rivals } from '../src/race/Rivals.js';
import { Pilot } from '../src/race/Pilot.js';
import { boardsOf, boardSolids } from '../src/race/boards.js';
import { WET_GRIP } from '../src/world/atmosphere.js';
import { FIRST_MODE, modeById, modeOf } from '../src/vehicle/modes.js';
import { besideArches, inRain, LANES, layoutOf, setup } from '../src/race/events.js';
import { pathOf } from '../src/race/track.js';
import { Traffic } from '../src/city/Traffic.js';
import { TrafficBodies } from '../src/city/TrafficBodies.js';
import { fallen } from '../src/race/cones.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Drives in its lane through the traffic: overtakes nobody, stops for whoever is in front. */
function inLane(route, spec, traffic, top) {
  const path = pathOf(route);
  const end = route.to + 20;
  let d = route.from - 3;
  const drive = (p) => {
    let aim;
    for (; d <= end; d += 0.5) {
      aim = path.at(d, 1.9);
      if (Math.hypot(aim.x - p.x, aim.z - p.z) > 7 + p.speed * 0.4) break;
    }
    aim ??= path.at(end);
    const err = wrap(Math.atan2(aim.x - p.x, aim.z - p.z) - p.yaw);
    let want = Math.abs(err) > 0.2 ? 6 : top;
    const next = path.at(d + p.speed * 2.2);
    if (Math.abs(wrap(next.yaw - p.yaw)) > 0.5) want = Math.min(want, 6.5);
    for (const c of traffic.cars) {
      const [dx, dz] = [c.x - p.x, c.z - p.z];
      const ahead = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
      const side = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw));
      if (ahead > 0 && ahead < 12 + c.length / 2 + p.speed * 1.6 && side < 2.3 + ahead * 0.05) want = Math.min(want, Math.max(0, (ahead - c.length / 2 - 4.5) * 0.7));
    }
    const steer = Math.atan((2 * spec.wheelbase * Math.sin(err)) / Math.max(4, Math.hypot(aim.x - p.x, aim.z - p.z))) / spec.steer.max;
    return { throttle: want > p.speed ? Math.min(0.8, (want - p.speed) * 0.4) : 0, brake: want < p.speed - 0.4 ? Math.min(1, (p.speed - want) * 0.35) : 0, steer: Math.max(-1, Math.min(1, steer)), handbrake: false, autoReverse: false, reverse: false };
  };
  /** Put back on the track: the way starts again from the nearest point of it, not far from there. */
  drive.back = (x, z) => {
    let best = Infinity;
    for (let q = Math.max(0, d - 300), last = d; q <= last; q += 1) {
      const a = path.at(q);
      const l = Math.hypot(a.x - x, a.z - z);
      if (l < best) [best, d] = [l, q];
    }
  };
  return drive;
}

export const ALL = { engine: 3, brakes: 3, chassis: 3, weight: 3 };

/**
 * @param o {car, tuning, skill, alone, limit, wet, steer(input, contest, pose): changes what the pilot does}
 * @returns the contest and what happened
 */
export function race(site, event, o = {}) {
  o.wet ??= event.sky?.weather === 'rain';
  const grip = o.wet ? WET_GRIP : 1;
  if (o.wet) event = inRain(event);
  const physics = new PhysicsWorld(site.RAPIER);
  const layout = layoutOf(event, site.site.graph);
  const parked = besideArches(layout, site.site.cars(1));
  // only what stands near the course
  const cells = new Set((event.route ? layout.line.points : [[layout.start.x, layout.start.z]]).flatMap(([x, z]) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => `${Math.floor(x / 90) + i},${Math.floor(z / 90) + j}`))));
  const near = (s) => event.kind === 'rush' || Math.max(s.w || 0, s.d || 0) > 60 || cells.has(`${Math.floor((s.x || 0) / 90)},${Math.floor((s.z || 0) / 90)}`) || (s.points && !s.x);
  for (const s of [...site.solids, ...carSolids(parked, site.shapes)]) if (near(s)) physics.addNear(s);
  for (const [x, z, rot] of layout.barriers) physics.add({ type: 'box', x, z, w: BARRIER.length, d: BARRIER.width, h: BARRIER.height, rot, kind: 'barrier' });
  for (const s of boardSolids(boardsOf(layout, (x, z) => site.site.clear(x, z)))) physics.add(s);
  const cones = layout.cones.map(([x, z]) => ({ x, z, body: physics.addCone(x, z) }));
  const spec = setup(tune(carById(o.car || 'bmw'), { ...stock(), ...o.tuning }), event);
  const car = new VehiclePhysics(physics, spec, layout.start);
  car.grip = grip;
  car.mode = o.set ? modeOf({ mode: o.mode, ...o.set }) : modeById(o.mode || FIRST_MODE);
  car.tyres.tail(o.set?.tail || 0);
  const rivals = new Rivals(physics);
  if (!o.alone) rivals.start(event, layout, grip, spec);
  const contest = new Contest(event, layout, spec);
  const { line } = layout;
  const pilot = new Pilot(line, spec, { skill: o.skill ?? 0.9, soft: o.soft, s: event.route ? line.locate(layout.start.x, layout.start.z, line.from - 12, 25).s : 0, back: !!event.back, top: o.top, wet: grip, room: event.route?.wide ? event.route.edge - 1.6 : event.route ? 2.6 : 0, mode: car.mode, base: event.side ? -LANES : 0 });
  let lane = null;
  let step = () => {};
  let town = null;
  if (event.kind === 'rush') {
    const half = Math.max(...spec.outline.map(([, w]) => w));
    const bodies = new TrafficBodies(physics);
    const types = [...site.shapes.map((s) => ({ ...s, weight: 4 })), { length: 11.6, halfWidth: 1.25, weight: 1, bus: true }];
    const traffic = new Traffic(types, { count: 40, seed: o.seed || 1, bodies, near: [40, 260], net: site.site.net });
    const me = (pose) => ({ ...pose, length: spec.length, halfWidth: half });
    town = traffic;
    traffic.start(me(layout.start));
    step = (pose) => {
      traffic.step(STEP, me(pose), () => true);
      bodies.watch(traffic, me(pose));
    };
    lane = inLane(event.route, spec, traffic, o.top || 16);
  }
  const log = { events: [], hits: 0, top: 0, apart: 0 };
  let wasHit = false;
  let still = 0;
  let furthest = 0;
  let since = 0;
  for (let t = 0; t < (o.limit || 260) && contest.state !== 'done'; t += STEP) {
    const pose = car.pose();
    const running = contest.state === 'drive';
    rivals.before(STEP, pose, running, contest.s);
    step(pose);
    let input = running && lane ? lane(pose) : running && pilot.drive(STEP, pose, rivals.cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, speed: c.v })));
    if (running && layout.target && contest.gate >= layout.gates.length) {
      // stop in the box
      const left = Math.max(0, line.length - pilot.s);
      const want = left < 0.4 ? 0 : Math.min(60, Math.sqrt(2 * 6.4 * grip * (o.skill ?? 0.9) * Math.max(0, left - 0.3)) + 0.1);
      const v = Math.abs(pose.speed);
      input = { ...input, throttle: v < want ? Math.min(1, (want - v) * 0.4) : 0, brake: v > want ? Math.min(1, (v - want) * 0.7 + 0.1) : 0 };
    }
    if (!running) input = { throttle: 0, brake: 0, steer: 0, handbrake: true, autoReverse: false, reverse: !!event.back };
    if (o.watch) o.watch(car, contest);
    car.step(STEP, o.steer ? o.steer(input, contest, pose) : input);
    physics.world.step();
    car.afterStep();
    const hit = car.touching();
    if (hit && !wasHit) log.hits++, (log.what ??= []).push(`${hit}@${pose.x.toFixed(0)},${pose.z.toFixed(0)}`);
    wasHit = !!hit;
    rivals.after(running ? contest.time : null);
    const e = contest.update(STEP, car.pose(), { slip: car.slip, hit, cones: fallen(cones), rivals: rivals.cars });
    if (e === 'out') rivals.retire(contest.gone, contest.round - 1);
    if (e && e !== 'gate') log.events.push(e);
    // like the button in the game: past a gate, or stuck for long (a queue at the lights is not that)
    still = running && Math.abs(pose.speed) < 1 && !layout.target ? still + STEP : 0;
    // somebody jammed behind a pole rocks to and fro: no way made for long is stuck as well
    if ((contest.s ?? 0) > furthest + 1 || !running || lane || layout.target) [furthest, since] = [contest.s ?? 0, t];
    if (event.route && (e === 'missed' || still > (lane ? 25 : 6) || t - since > 12)) {
      since = t;
      let { x, z, yaw } = contest.rescue;
      for (let i = 0; i < 8 && town?.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 5.5); i++) [x, z] = [x - Math.sin(yaw) * 3, z - Math.cos(yaw) * 3]; // as the game does
      car.place(x, 0.05, z, yaw);
      pilot.s = line.locate(x, z, contest.gate ? contest.marks[contest.gate - 1] : line.from, 12).s + (contest.lap - 1) * (line.closed ? line.length : 0);
      lane?.back(x, z);
      still = 0;
    }
    log.top = Math.max(log.top, pose.speed * 3.6);
    log.apart = Math.max(log.apart, Math.abs(pilot.side || 0));
  }
  const cars = rivals.cars.map((c) => ({ car: c.spec.id, done: c.done, s: c.pilot.s }));
  const { gone } = rivals;
  physics.world.free();
  return { gone, contest, result: contest.result, log, rivals: cars, gate: contest.gate, pose: car.pose };
}
