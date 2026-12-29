// The number plates: only true Uzbek numbers, saved per car, and on every car one in front and one at the back.
// Run: npm run test:plates
import * as THREE from 'three';
import { loadModel } from './models.mjs';
import { CARS } from '../src/vehicle/specs.js';
import { DIGITS, KINDS, LETTERS, REGIONS, codesOf, isPlate, kindOf, randomPlate, recast, regionOf, spaced } from '../src/vehicle/plates.js';
import { placesOf, plateGeometry } from '../src/vehicle/PlateMount.js';
import { mulberry32 } from '../src/world/random.js';

let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
};

// ---------------------------------------------------------------- the rules
const codes = REGIONS.flatMap(codesOf);
check('the codes 01 to 99 belong to one region each', codes.length === 99 && new Set(codes).size === 99 && codes[0] === '01' && codes[98] === '99');
check('codes at the borders', [['09', 'tashkent'], ['10', 'tashkent-region'], ['24', 'syrdarya'], ['25', 'jizzakh'], ['30', 'samarkand'], ['49', 'fergana'], ['50', 'namangan'], ['69', 'andijan'], ['74', 'kashkadarya'], ['75', 'surkhandarya'], ['84', 'bukhara'], ['85', 'navoi'], ['94', 'khorezm'], ['95', 'karakalpakstan']].every(([c, id]) => regionOf(`${c}A123BC`).id === id));
check('a private car: 01 A 123 BC', isPlate('01A123BC') && kindOf('01A123BC').id === 'private' && spaced('01A123BC') === '01 A 123 BC');
check('an organisation: 01 123 ABC', isPlate('01123ABC') && kindOf('01123ABC').id === 'company' && spaced('01123ABC') === '01 123 ABC');
const wrong = ['', null, 7, '01A123B', '01A123BCD', '00A123BC', '01AB12CD', '01A12BCD', '0112ABCD', '01A000BC', '01000ABC', '01I123BC', '01A123BI', '01а123вс', '01a123bc', 'A1A123BC', '01 A123BC', '011234BC'];
check('nothing else is a number', wrong.every((n) => !isPlate(n)), wrong.filter(isPlate).join());
check('the other kind keeps code, letters and digits', recast('35X777OZ', 'company') === '35777XOZ' && recast('35777XOZ', 'private') === '35X777OZ' && recast('35X777OZ', 'private') === '35X777OZ');
const rnd = mulberry32(5);
const many = Array.from({ length: 4000 }, (_, i) => randomPlate(rnd, { kind: KINDS[i % 2].id }));
check('random numbers are true ones of the kind asked for', many.every((n, i) => isPlate(n) && kindOf(n) === KINDS[i % 2]));
check('every letter, digit and region turns up', [...LETTERS, ...DIGITS].every((c) => many.some((n) => n.slice(2).includes(c))) && REGIONS.every((r) => many.some((n) => regionOf(n) === r)));

// ---------------------------------------------------------------- saved
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
const { Progress } = await import('../src/game/Progress.js');
const p = new Progress(60);
check('every car starts with a number of its own', new Set(Object.values(p.plates)).size === CARS.length && CARS.every((c) => isPlate(p.plates[c.id]) && kindOf(p.plates[c.id]).id === 'private'));
const before = { ...p.plates };
check('a wrong number is not taken', !p.setPlate('audi', '01A000BC') && p.plates.audi === before.audi);
check('a true one is', p.setPlate('audi', '95123XYZ'));
const again = new Progress(60);
check('and is there after a restart, on this car only', CARS.every((c) => again.plates[c.id] === (c.id === 'audi' ? '95123XYZ' : before[c.id])));
const saved = JSON.parse(store['parking-sim']);
store['parking-sim'] = JSON.stringify({ ...saved, plates: { audi: 'NONSENSE', bmw: 5 } });
check('a damaged save falls back to the first number', new Progress(60).plates.audi === before.audi && new Progress(60).plates.bmw === before.bmw);
delete saved.plates;
store['parking-sim'] = JSON.stringify({ ...saved, money: 1234 });
check('an old save without plates keeps the rest', new Progress(60).money === 1234 && new Progress(60).plates.bmw === before.bmw);

// ---------------------------------------------------------------- on the cars
const ray = new THREE.Raycaster();
await Promise.all(CARS.map(async ({ id }) => {
  const scene = await loadModel(id);
  const body = scene.getObjectByName('body');
  const others = [];
  let flat = null;
  body.traverse((m) => {
    if (!m.isMesh) return;
    m.material.side = THREE.DoubleSide;
    if (m.material.name === 'plate') flat = m;
    else others.push(m);
  });
  const places = placesOf(flat.geometry, body.userData, id);
  const g = plateGeometry(places, false);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const n = g.attributes.normal;
  const fine = Array.from({ length: n.count }, (_, i) => Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).every((l) => Math.abs(l - 1) < 1e-3);
  // nothing of the body may stand in front of the sheet (its face lies 4 mm out)
  let worst = -Infinity;
  for (const { middle, out, up, right } of places) {
    for (const x of [-0.25, -0.17, -0.08, 0, 0.08, 0.17, 0.25]) {
      for (const y of [-0.048, 0, 0.048]) {
        const from = middle.clone().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(out, 0.3);
        ray.set(from, out.clone().negate());
        const hit = ray.intersectObjects(others, false)[0];
        if (hit) worst = Math.max(worst, 0.3 - hit.distance);
      }
    }
  }
  check(`${id}: one plate in front, one behind, both in full view`, places[0].out.z > 0.9 && places[1].out.z < -0.8 && max.z - min.z > 3.8 && max.x < 0.27 && min.x > -0.27 && fine && worst < 0.003, `nearest panel ${(worst * 1000).toFixed(0)} mm`);
}));

console.log(failed ? `${failed} FAILED` : 'plates: all passed');
process.exit(failed ? 1 : 0);
