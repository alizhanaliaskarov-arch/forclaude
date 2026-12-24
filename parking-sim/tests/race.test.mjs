// Proves that every contest can be driven: real cars, rivals and traffic, the rules, the medals and the prizes.
// Run: npm run test:race          node tests/race.test.mjs rules drift park     (only these parts)
import { fork } from 'node:child_process';
import { EVENTS, eventById, layoutOf, medalOf } from '../src/race/events.js';
import { CARS } from '../src/vehicle/specs.js';

const parts = process.argv.slice(2);
if (!parts.length) {
  // the longest first, four at a time
  const jobs = ['ring', 'quarters', 'across', 'rush', 'drift', 'park', 'trials', 'rules', 'wet', 'wetpark'];
  let bad = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (jobs.length) bad += await new Promise((done) => fork(new URL(import.meta.url), [jobs.shift()]).on('exit', (c) => done(c ? 1 : 0)));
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
    for (const id of ['snake', 'stop', 'reverse', 'loop']) for (const car of ['sedan', 'van', 'coupe']) {
      const r = race(site, eventById(id), { car, skill: 0.85, wet: true });
      check(`${id} in the rain with the ${car}: gold is possible`, r.result?.medal === 3 && r.log.hits <= 1, `${told(r)}, cones ${r.result?.cones}`);
    }
  } else if (part === 'wetpark') {
    const all = [['sedan', 0.9], ['van', 0.9], ['coupe', 0.75]].map(([car, skill]) => [car, race(site, eventById('park'), { car, skill, wet: true })]);
    for (const [car, r] of all) check(`a race in the rain with the ${car}: arrives`, !!r.result, told(r));
    check('a good driver wins in the rain, too', all.some(([, r]) => r.result?.place === 1));
    check('the rivals get round', all[0][1].rivals.every((c) => c.done || c.s > 700));
  } else if (part === 'trials') {
    for (const id of ['snake', 'stop', 'reverse', 'loop']) {
      for (const { id: car } of CARS) {
        const skill = ['exec', 'super'].includes(car) ? 0.8 : 0.9; // so fast that they have to be held back between the cones
        const r = race(site, eventById(id), { car, skill });
        check(`${id} with the ${car}: gold is possible`, r.result?.medal === 3 && r.log.hits <= 1, `${told(r)}, cones ${r.result?.cones}`);
      }
      const calm = race(site, eventById(id), { skill: 0.55 });
      check(`${id}: a calm driver gets a medal too`, calm.result?.medal >= 1, told(calm));
    }
  } else if (part === 'drift') {
    for (const { id: car } of CARS) {
      const r = race(site, eventById('drift'), {
        car, skill: 0.75,
        steer: (input, contest, pose) => {
          const bend = Math.abs(contest.layout.line.at((contest.s || 0) + 3).bend);
          const angle = contest.angle || 0;
          if (contest.state !== 'drive') return input;
          if (bend > 0.03 && pose.speed > 8 && angle < 16) return { ...input, handbrake: true, throttle: 0, brake: 0 };
          return angle > 0 ? { ...input, brake: 0, throttle: pose.speed < 13 ? 0.8 : 0.2 } : input;
        },
      });
      check(`drift with the ${car}: at least silver, nobody rolls over`, r.result?.medal >= 2, `${r.result?.points} points, ${r.log.hits} touches`);
    }
    const r = race(site, eventById('drift'), { car: 'sedan', skill: 0.6 });
    check('driving round without sliding brings nothing', r.result?.medal === 0, `${r.result?.points} points`);
  } else if (part === 'rush') {
    const times = [];
    for (const [seed, car] of [[1, 'sedan'], [2, 'van'], [3, 'hatch']]) {
      const r = race(site, eventById('rush'), { seed, car });
      times.push(r.result?.time);
      check(`rush hour with the ${car}: a medal without overtaking anybody`, r.result?.medal >= 1 && r.log.hits < 3, told(r));
    }
    check('and nobody gets gold for just rolling along', times.some((t) => t > eventById('rush').medals[0]));
  } else if (part === 'rules') {
    for (const event of EVENTS.filter((e) => e.route)) {
      const { line, start, gates, grid } = layoutOf(event);
      let least = Infinity;
      for (let s = line.from; s <= line.to; s += 1) least = Math.min(least, toKerb(line.at(s).x, line.at(s).z));
      check(`${event.id}: the line stays on the street`, least > 1.1 && toKerb(start.x, start.z) > 1.2, `${least.toFixed(1)} m to the kerb, ${gates.length} gates`);
      check(`${event.id}: the grid is not crowded`, grid.every((a, i) => grid.every((b, k) => i === k || Math.hypot(a.x - b.x, a.z - b.z) > 5)));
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
    const q = new Progress(30);
    check('medals and records are kept', q.medals === 2 && q.events.snake.best === 19 && q.events.drift.best === 3300 && q.events.drift.medal === 2 && q.money === p.money, JSON.stringify(q.events));
  } else {
    const event = eventById(part);
    const runs = [['sedan', 0.9, {}], ['van', 0.9, {}], ['coupe', 0.75, {}], ['hatch', 0.75, ALL]];
    const all = runs.map(([car, skill, tuning]) => [car, skill, race(site, event, { car, skill, tuning })]);
    for (const [car, skill, r] of all) check(`${part} with the ${car} (skill ${skill}): arrives`, !!r.result, told(r));
    check(`${part}: a good driver wins`, all.some(([, , r]) => r.result?.place === 1));
    const slow = race(site, event, { skill: 0.42, top: 17 });
    check(`${part}: a slow driver does not`, slow.result?.place >= 3 && slow.rivals.every((c) => c.done || c.s > 0), told(slow));
    check(`${part}: the rivals reach the finish themselves`, slow.rivals.filter((c) => c.done).length >= 2, slow.rivals.map((c) => `${c.car} ${c.done ? c.done.toFixed(1) : 'at ' + c.s.toFixed(0)}`).join(', '));
  }
}
console.log(failed ? `${parts}: ${failed} FAILED` : `${parts}: passed`);
process.exit(failed ? 1 : 0);
