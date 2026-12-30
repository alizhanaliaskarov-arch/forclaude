// Proves that every contest can be driven: real cars, rivals and traffic, the rules, the medals and the prizes.
// Run: npm run test:race          node tests/race.test.mjs rules drift park     (only these parts)
import { fork } from 'node:child_process';
import { CUP_POINTS, EVENTS, eventById, layoutOf, medalOf, score, stageOf } from '../src/race/events.js';
import { CARS } from '../src/vehicle/specs.js';

const parts = process.argv.slice(2);
if (!parts.length) {
  // the longest first, four at a time
  const jobs = ['ring', 'night', 'country', 'knockout', 'cup1', 'cup2', 'quarters', 'across', 'storm', 'cup0', 'duel', 'clock', 'straight', 'rush', 'drift', 'easydrift', 'park', 'trials', 'rules', 'wet', 'wetpark'];
  let bad = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (jobs.length) {
      const code = await new Promise((done) => fork(new URL(import.meta.url), [jobs.shift()]).on('exit', done));
      if (code !== 0) bad++; // counted after the wait: the other three count, too
    }
  }));
  console.log(bad ? `${bad} parts FAILED` : 'races: all passed');
  process.exit(bad ? 1 : 0);
}

const { loadSite } = await import('./site.mjs');
const { ALL, race } = await import('./racing.mjs');
const { Contest, COUNTDOWN } = await import('../src/race/Contest.js');
const { toKerb } = await import('../src/race/track.js');
const { Progress } = await import('../src/game/Progress.js');
const { STEP } = await import('../src/physics/PhysicsWorld.js');
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
};
const site = await loadSite();
const told = (r) => (r.result ? `${r.result.time.toFixed(1)} s, place ${r.result.place}, ${r.log.hits} touches` : `stopped at gate ${r.gate}, lap ${r.contest.lap}`);

for (const part of parts) {
  if (part === 'wet') {
    for (const id of ['snake', 'stop', 'reverse', 'loop']) for (const car of ['bmw']) {
      const r = race(site, eventById(id), { car, skill: 0.8, wet: true });
      check(`${id} in the rain with the ${car}: gold is possible`, r.result?.medal === 3 && r.result.cones <= 1, `${told(r)}, cones ${r.result?.cones}`);
    }
  } else if (part === 'wetpark') {
    const all = [['bmw', 0.8], ['bmw', 0.7]].map(([car, skill]) => [car, race(site, eventById('park'), { car, skill, wet: true })]);
    for (const [car, r] of all) check(`a race in the rain with the ${car}: arrives`, !!r.result, told(r));
    check('a good driver wins in the rain, too', all.some(([, r]) => r.result?.place === 1));
    check('the rivals get round', all[0][1].rivals.every((c) => c.done || c.s > 700));
  } else if (part === 'trials') {
    for (const id of ['snake', 'stop', 'reverse', 'loop']) {
      for (const { id: car } of CARS) {
        // so fast that it has to be held back between the cones; a wide car needs a little more patience
        let r = race(site, eventById(id), { car, skill: 0.8 });
        for (const skill of [0.7, 0.6]) if (r.log.hits > 1) r = race(site, eventById(id), { car, skill });
        check(`${id} with the ${car}: gold is possible`, r.result?.medal === 3 && r.log.hits <= 1, `${told(r)}, cones ${r.result?.cones}`);
      }
      const calm = race(site, eventById(id), { skill: 0.55 });
      check(`${id}: a calm driver gets a medal too`, calm.result?.medal >= 1, told(calm));
    }
  } else if (part === 'drift') {
    for (const { id: car, drive } of CARS) {
      const deep = drive === 'rear' ? 0.44 : 0.5; // all four wheels pull the car straight sooner
      let was = 0;
      const r = race(site, eventById('drift'), {
        car, skill: 0.7, soft: 0.45, help: 'normal',
        steer: (input, contest, pose) => {
          if (contest.state !== 'drive') return input;
          const bend = contest.layout.line.at((contest.s || 0) + 4).bend;
          const angle = Math.abs(pose.drift);
          const rate = (angle - was) * 60;
          was = angle;
          // a tug at the handbrake where the bend begins, then the gas holds the angle
          if (Math.abs(bend) > 0.02 && pose.speed > 7 && angle < deep * 0.55) return { ...input, handbrake: true, throttle: 0, brake: 0 };
          if (angle < 0.12) return input;
          const hold = Math.abs(bend) > 0.01 ? deep : 0.2;
          return { ...input, brake: 0, throttle: Math.max(0, Math.min(1, (pose.speed < 14 ? 0.6 : 0.25) + (hold - angle) * 1.5 - rate * 0.25)) };
        },
      });
      check(`drift with the ${car}: at least silver, nobody rolls over`, r.result?.medal >= 2, `${r.result?.points} points, ${r.log.hits} touches`);
    }
    const r = race(site, eventById('drift'), { skill: 0.6 });
    check('driving round without sliding brings nothing', r.result?.medal === 0, `${r.result?.points} points`);
  } else if (part === 'easydrift') {
    // the easy slide: a tug at the handbrake, then nothing but gas
    for (const { id: car } of CARS.filter((c) => c.drive === 'rear')) {
      // a light car wants a careful foot and a heavy one a bold foot: people find out, so both are tried
      const drive = (gas, limit) => race(site, eventById('drift'), {
        car, skill: 0.7, soft: 0.45,
        steer: (input, contest, pose) => {
          if (contest.state !== 'drive') return input;
          const bend = Math.abs(contest.layout.line.at((contest.s || 0) + 4).bend);
          if (bend > 0.02 && pose.speed > 7 && Math.abs(pose.drift) < 0.2) return { ...input, handbrake: true, throttle: 0, brake: 0 };
          return Math.abs(pose.drift) > 0.12 ? { ...input, brake: 0, throttle: pose.speed > limit ? 0 : bend > 0.01 ? gas : 0.4 } : input;
        },
      });
      let r = drive(0.8, 13);
      if (!r.result?.medal) r = drive(0.9, Infinity);
      check(`easy drift with the ${car}: a medal`, r.result?.medal >= 1, `${r.result?.points} points, ${r.log.hits} touches`);
    }
  } else if (part === 'rush') {
    // now and then there is a queue at the first corner, and this driver does not go around it
    const times = [];
    let [medals, touched] = [0, 0];
    for (const [seed, car] of [1, 2, 3, 4, 5, 6].map((n) => [n, 'bmw'])) {
      const r = race(site, eventById('rush'), { seed, car });
      times.push(r.result?.time);
      if (r.result?.medal >= 1) medals++;
      touched = Math.max(touched, r.log.hits);
      console.log(`      ${seed} ${car} ${told(r)}`);
    }
    check('rush hour: a medal without overtaking anybody, four times out of six', medals >= 4 && touched < 4, `${medals} medals`);
    check('and nobody gets gold for just rolling along', times.some((t) => t > eventById('rush').medals[0]));
  } else if (part === 'rules') {
    for (const event of EVENTS.flatMap((e) => (e.stages ? e.stages.map((s, i) => ({ ...stageOf(e, i), id: `cup${i}` })) : e.route ? [e] : []))) {
      const { line, start, gates, grid } = layoutOf(event);
      let least = Infinity;
      for (let s = line.from; s <= line.to; s += 1) least = Math.min(least, toKerb(line.at(s).x, line.at(s).z, event.route));
      check(`${event.id}: the line stays on the street`, least > 1.1 && toKerb(start.x, start.z, event.route) > 1.2, `${least.toFixed(1)} m to the kerb, ${gates.length} gates`);
      check(`${event.id}: the grid is not crowded`, grid.every((a, i) => grid.every((b, k) => i === k || Math.hypot(a.x - b.x, a.z - b.z) > (event.side ? 4 : 5))));
    }
    const event = eventById('snake');
    const layout = layoutOf(event);
    const contest = new Contest(event, layout, CARS[0]);
    const at = (x, z, more) => contest.update(STEP, { x, z, yaw: layout.start.yaw, speed: 5 }, { slip: 0, hit: null, cones: 0, rivals: [], ...more });
    let e;
    for (let i = 0; i <= COUNTDOWN / STEP + 2 && e !== 'go'; i++) e = at(layout.start.x, layout.start.z);
    check('the clock starts after the countdown', e === 'go' && contest.time < 0.1);
    check('a cone costs two seconds, once', at(layout.start.x, layout.start.z, { cones: 1 }) === 'cone' && contest.penalty === 2 && at(layout.start.x, layout.start.z, { cones: 1 }) !== 'cone');
    const last = contest.gates.at(-1);
    at(last.x - 1, last.z);
    at(last.x + 1, last.z);
    check('the finish does not count without the gates', contest.state === 'drive' && contest.gate === 0);
    check('medals follow the time', medalOf(event, { time: 20 }) === 3 && medalOf(event, { time: 20.5 }) === 2 && medalOf(event, { time: 29 }) === 1 && medalOf(event, { time: 29.5 }) === 0);

    const duel = eventById('duel');
    check('against one rival the medal follows the gap', [[1, 0], [2, 2], [2, 6], [2, 6.5]].map(([place, gap]) => medalOf(duel, { place, gap })).join() === '3,2,1,0');
    const table = score(score(score([], [0, 'me', 1, 2]), ['me', 0, 2, 1]), [1, 2, 'me', 0]);
    check('a cup adds up the points', table.map((r) => `${r.id}:${r.points}`).join() === 'me:10,0:9,1:8,2:6' && CUP_POINTS.length === 4, table.map((r) => `${r.id}:${r.points}`).join());
    const even = score(score([], ['me', 0]), [0, 'me']);
    check('equal points: the last race decides', even[0].id === 0 && even[0].points === even[1].points);

    const store = {};
    globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
    store['parking-sim'] = JSON.stringify({ levels: { 1: { stars: 3, time: 9 } }, money: 500 });
    const p = new Progress(30);
    check('an older save has no medals and keeps its money', p.medals === 0 && p.money === 500 && p.stars === 3);
    const bronze = p.compete(event, { medal: 1, time: 28 });
    const same = p.compete(event, { medal: 1, time: 28.4 });
    const gold = p.compete(event, { medal: 3, time: 19 });
    check('the prize is paid once, improving pays the rest', bronze.pay === 900 && same.pay === 100 && gold.pay === 2100 && bronze.pay + gold.pay === event.prize, [bronze.pay, same.pay, gold.pay].join(', '));
    check('no medal, no money', p.compete(eventById('ring'), { medal: 0, time: 200 }).pay === 0);
    p.compete(eventById('drift'), { medal: 2, points: 3300, time: 75 });
    p.compete(eventById('drift'), { medal: 1, points: 1600, time: 75 });
    p.compete(eventById('clock'), { medal: 1, points: 12, time: 60 });
    p.compete(eventById('clock'), { medal: 2, points: 22, time: 90 });
    const q = new Progress(30);
    check('more gates are a better record', q.events.clock.best === 22 && q.events.clock.medal === 2);
    check('medals and records are kept', q.medals === 3 && q.events.snake.best === 19 && q.events.drift.best === 3300 && q.events.drift.medal === 2 && q.money === p.money, JSON.stringify(q.events));
  } else if (part === 'straight' || part === 'duel') {
    // the rival is as quick as the player's car, whatever that is
    const event = eventById(part);
    for (const { id: car } of CARS) {
      const r = race(site, event, { car, skill: 0.8 });
      check(`${part} with the ${car}: a medal for a good driver`, r.result?.medal >= 1, `${told(r)}, ${r.rivals[0].done ? `${r.result.gap.toFixed(1)} s behind` : `ahead`}`);
      const best = r.result?.place === 1 ? r : race(site, event, { car, skill: 0.92 });
      check(`${part}: it can be won`, best.result?.place === 1, told(best));
    }
    const slow = race(site, event, { skill: 0.42, top: 17 });
    check(`${part}: a slow driver gets nothing`, slow.result?.medal === 0, told(slow));
  } else if (part === 'knockout') {
    const event = eventById(part);
    for (const [car, skill] of [['bmw', 0.8], ['bmw', 0.72]]) {
      const r = race(site, event, { car, skill });
      check(`knockout with the ${car}: can be won, one goes out per lap`, r.result?.place === 1 && r.gone.map((g) => g.lap).join() === '2,3,4', told(r));
    }
    const slow = race(site, event, { skill: 0.42, top: 14 });
    check('knockout: a slow driver is the first to go, after two laps', slow.result?.place === 5 && slow.contest.lap === 2 && slow.result.medal === 0, told(slow));
  } else if (part === 'clock') {
    const event = eventById(part);
    for (const [car, skill, least] of [['bmw', 0.8, 3], ['bmw', 0.6, 1]]) {
      const r = race(site, event, { car, skill });
      check(`clock with the ${car} (skill ${skill}): medal ${least} or better, and it ends`, r.result?.medal >= least, `${r.result?.points} gates in ${r.result?.time.toFixed(0)} s`);
    }
    const slow = race(site, event, { skill: 0.42, top: 14 });
    check('clock: rolling along brings nothing', slow.result?.medal === 0, `${slow.result?.points} gates`);
  } else {
    const event = /^cup/.test(part) ? stageOf(eventById('cup'), +part[3]) : eventById(part);
    const runs = [['bmw', 0.8, {}], ['bmw', 0.7, {}], ['bmw', 0.7, ALL]];
    const all = runs.map(([car, skill, tuning]) => [car, skill, race(site, event, { car, skill, tuning })]);
    for (const [car, skill, r] of all) check(`${part} with the ${car} (skill ${skill}): arrives`, !!r.result, told(r));
    const best = race(site, event, { skill: 0.8, tuning: ALL });
    check(`${part}: a good driver wins`, best.result?.place === 1 || all.some(([, , r]) => r.result?.place === 1), told(best));
    const slow = race(site, event, { skill: 0.42, top: 17 });
    check(`${part}: a slow driver does not`, slow.result?.place >= Math.min(3, slow.rivals.length) && slow.rivals.every((c) => c.done || c.s > 0), told(slow));
    check(`${part}: the rivals reach the finish themselves`, slow.rivals.filter((c) => c.done).length >= 2, slow.rivals.map((c) => `${c.car} ${c.done ? c.done.toFixed(1) : 'at ' + c.s.toFixed(0)}`).join(', '));
  }
}
console.log(failed ? `${parts}: ${failed} FAILED` : `${parts}: passed`);
process.exit(failed ? 1 : 0);
