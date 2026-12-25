// The cars of the streets, the car park and the races: the player's own models with everything left out that
// cannot be seen from outside, in three levels of detail. Run after a model has changed:
//   node tools/traffic/make.mjs      ->  public/models/parked.glb
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { writer } from '../cars/lib.mjs';
import { loadModel } from '../../tests/models.mjs';
import { CARS } from '../../src/vehicle/specs.js';

await MeshoptSimplifier.ready;
const WANTED = [['bmw', 'rim_m4'], ['landcruiser', 'rim_lc'], ['mercedes', 'rim_e']];
const BODY = [19000, 4200, 1100]; // triangles
const WHEEL = [1500, 260];

// what the surfaces become; null: clear covers in front of the lamps, they would hide them
const AS = {
  lens: 'headlight', m_laser: 'headlight', brake_light: 'taillight', reflector: 'taillight', m_badge: 'chrome', lamp_glass: null, tail_glass: null,
  tread: 'tire', rim_dark: 'tire', brake_disc: 'rim', m_disc: 'rim', mirror_l: 'mirror_c', mirror_r: 'mirror_c',
};
const KNOWN = new Set(['paint', 'glass', 'frit', 'trim', 'chrome', 'grille', 'underbody', 'wheelwell', 'plate', 'headlight', 'drl', 'taillight', 'reverse_light', 'mirror_c', 'tire', 'rim', 'amber']);

/** Triangles of a node as {name, p: 9 numbers, n: 9 numbers}. @param to matrix @param wheel its dark parts are tyre */
function triangles(node, to, wheel = false) {
  const out = [];
  const v = new THREE.Vector3();
  const flat = new THREE.Matrix3().getNormalMatrix(to);
  node.traverse((m) => {
    if (!m.isMesh) return;
    const own = m.material.name;
    if (AS[own] === null) return;
    const { position, normal, color, _finish: finish } = m.geometry.attributes;
    const idx = m.geometry.index;
    for (let f = 0; f < idx.count; f += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => idx.getX(f + k));
      let name = AS[own] ?? own;
      if (own === 'plain') name = finish && finish.getY(a) > 0.5 && color.getY(a) > 0.25 ? 'chrome' : 'trim';
      if (!KNOWN.has(name)) name = 'trim';
      if (wheel) name = name === 'rim' || name === 'chrome' ? 'rim' : 'tire';
      const [p, n] = [[], []];
      for (const i of [a, b, c]) {
        p.push(...v.fromBufferAttribute(position, i).applyMatrix4(to).toArray());
        n.push(...v.fromBufferAttribute(normal, i).applyMatrix3(flat).normalize().toArray());
      }
      out.push({ name, p, n });
    }
  });
  return out;
}

const geo = ({ p }) => {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = p;
  const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

/** Looks at the car from all sides and keeps the triangles that come up, with their seen side outward. */
function seen(list, { low = -0.12, size = 760, views = 90 } = {}) {
  const score = new Int32Array(list.length);
  const depth = new Float32Array(size * size);
  const who = new Int32Array(size * size);
  const face = list.map(geo);
  const c = [0, 0.75, 0];
  for (let k = 0; k < views; k++) {
    const y = low + ((1 - low) * (k + 0.5)) / views;
    const a = k * 2.39996;
    const h = Math.sqrt(Math.max(0, 1 - y * y));
    const d = new THREE.Vector3(h * Math.sin(a), y, h * Math.cos(a));
    const u = new THREE.Vector3(0, 1, 0).cross(d).normalize();
    const w = d.clone().cross(u);
    const s = size / 5.6;
    depth.fill(-Infinity);
    who.fill(-1);
    for (let i = 0; i < list.length; i++) {
      const { p } = list[i];
      const q = [];
      for (let j = 0; j < 9; j += 3) {
        const [x, yy, z] = [p[j] - c[0], p[j + 1] - c[1], p[j + 2] - c[2]];
        q.push((x * u.x + yy * u.y + z * u.z) * s + size / 2, (x * w.x + yy * w.y + z * w.z) * s + size / 2, x * d.x + yy * d.y + z * d.z);
      }
      const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = q;
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue;
      const [l, r] = [Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), Math.min(size - 1, Math.floor(Math.max(x0, x1, x2) - 0.5))];
      const [t, b] = [Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), Math.min(size - 1, Math.floor(Math.max(y0, y1, y2) - 0.5))];
      for (let Y = t; Y <= b; Y++) {
        for (let X = l; X <= r; X++) {
          const [px, py] = [X + 0.5, Y + 0.5];
          const e1 = ((x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)) / area;
          const e2 = ((x0 - x2) * (py - y2) - (y0 - y2) * (px - x2)) / area;
          const e3 = 1 - e1 - e2;
          if (e1 < 0 || e2 < 0 || e3 < 0) continue;
          const z = e1 * z0 + e2 * z1 + e3 * z2;
          const at = Y * size + X;
          if (z > depth[at]) (depth[at] = z), (who[at] = i);
        }
      }
    }
    for (const i of who) if (i >= 0) score[i] += face[i][0] * d.x + face[i][1] * d.y + face[i][2] * d.z > 0 ? 1 : -1;
  }
  return list.map((t, i) => ({ t, s: score[i], g: face[i] })).filter(({ s }) => s !== 0).map(({ t, s, g }) => {
    const { p, n, name } = t;
    const o = s < 0 ? [0, 2, 1] : [0, 1, 2]; // from behind: turn it round
    const k = s < 0 ? -1 : 1;
    const pick = (a) => o.flatMap((j) => a.slice(j * 3, j * 3 + 3));
    const m = pick(n);
    for (let j = 0; j < 9; j += 3) if ((m[j] * g[0] + m[j + 1] * g[1] + m[j + 2] * g[2]) * k < 0) for (let q = 0; q < 3; q++) m[j + q] *= -1;
    return { name, p: pick(p), n: m };
  });
}

/** Fewer triangles, all surfaces together, so that no gap opens between them. */
function fewer(list, want, inset = 0) {
  const names = [...new Set(list.map((t) => t.name))];
  const at = new Map();
  const [pos, extra, mat, index] = [[], [], [], []];
  for (const t of list) {
    const id = names.indexOf(t.name);
    for (let j = 0; j < 9; j += 3) {
      const p = t.p.slice(j, j + 3).map((x) => Math.round(x * 5000) / 5000);
      const n = t.n.slice(j, j + 3).map((x) => Math.round(x * 12) / 12);
      const key = [...p, ...n, id].join();
      let i = at.get(key);
      if (i === undefined) {
        at.set(key, (i = at.size));
        pos.push(...p);
        extra.push(...n);
        mat.push(id);
      }
      index.push(i);
    }
  }
  let idx = new Uint32Array(index);
  const P = new Float32Array(pos);
  const N = new Float32Array(extra);
  for (const [error, flags] of [[0.02, ['Prune']], [0.05, ['Prune', 'Permissive']], [0.2, ['Prune', 'Permissive']]]) {
    if (idx.length / 3 <= want * 1.05) break;
    [idx] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, N, 3, [0.12, 0.12, 0.12], null, want * 3, error, ['ErrorAbsolute', ...flags]);
  }
  const sets = new Map();
  for (let f = 0; f < idx.length; f += 3) {
    const name = names[mat[idx[f]]];
    if (!sets.has(name)) sets.set(name, [[], []]);
    const [p, n] = sets.get(name);
    for (let k = 0; k < 3; k++) {
      const i = idx[f + k] * 3;
      const m = [N[i], N[i + 1], N[i + 2]];
      const l = Math.hypot(...m) || 1;
      for (let q = 0; q < 3; q++) p.push(P[i + q] - (m[q] / l) * inset), n.push(m[q] / l);
    }
  }
  const out = new Map();
  for (const [name, [p, n]] of sets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
    out.set(name, [{ g }]);
  }
  return [out, idx.length / 3];
}

const solid = (g, name) => triangles(new THREE.Mesh(g.index ? g : (g.setIndex([...Array(g.attributes.position.count).keys()]), g), new THREE.MeshBasicMaterial({ name })), new THREE.Matrix4());
const join = (...maps) => {
  const all = new Map();
  for (const m of maps) for (const [k, l] of m) all.set(k, [...(all.get(k) || []), ...l]);
  return all;
};
const moved = (sets, x, y, z, turned) => new Map([...sets].map(([k, l]) => [k, l.map(({ g }) => {
  const c = g.clone();
  if (turned) c.rotateY(Math.PI);
  return { g: c.translate(x, y, z) };
})]));
const centre = (list, name, want) => {
  const b = new THREE.Box3();
  for (const t of list) if (t.name === name && want(t.p[2])) for (let j = 0; j < 9; j += 3) if (t.p[j] > 0.3) b.expandByPoint(new THREE.Vector3(...t.p.slice(j, j + 3)));
  return b.getCenter(new THREE.Vector3());
};

const file = writer('made from the models named in CREDITS.md, CC BY 4.0, changed', {});
for (const [id, rim] of WANTED) {
  const scene = await loadModel(id);
  const spec = CARS.find((c) => c.id === id);
  const e = scene.getObjectByName('body').userData;
  const k = e.wheel_radius / 0.335;
  const size = new THREE.Matrix4().makeScale(e.tyre_width ?? 1, k, k);
  const wheel = [...['tyre', 'caliper'].flatMap((n) => triangles(scene.getObjectByName(n), size, true)), ...triangles(scene.getObjectByName(rim), size, true),
    ...solid(new THREE.CylinderGeometry(0.24 * k, 0.24 * k, 0.02, 24).rotateZ(Math.PI / 2).translate(-0.02, 0, 0), 'tire')]; // nobody looks through it
  const spots = [1, -1].flatMap((side) => [0, 1].map((r) => [side * e.track_half, e.wheel_radius, e.length / 2 - e.front_axle - r * e.wheelbase, side < 0]));
  const body = triangles(scene.getObjectByName('body'), scene.getObjectByName('body').matrixWorld);
  // the wheels stand in the way, too: what is behind them need not be drawn
  const inWay = spots.flatMap(([x, y, z]) => solid(new THREE.CylinderGeometry(e.wheel_radius * 0.96, e.wheel_radius * 0.96, 0.2, 20).rotateZ(Math.PI / 2).translate(x, y, z), 'dummy').map((t) => ({ ...t, name: 'dummy' })));
  const outer = seen([...body, ...inWay]).filter((t) => t.name !== 'dummy');
  const face = seen(wheel.map((t) => ({ ...t, p: t.p.map((x, i) => (i % 3 === 1 ? x + 0.75 : x)) })), { low: -1, size: 760, views: 120 }).filter((t) => t.p[0] > -0.13).map((t) => ({ ...t, p: t.p.map((x, i) => (i % 3 === 1 ? x - 0.75 : x)) }));
  const head = centre(outer, 'headlight', (z) => z > 0);
  const tail = centre(outer, 'taillight', (z) => z < 0);
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const extras = {
    length: e.length, wheel_r: e.wheel_radius, half_width: Math.max(...spec.outline.map(([, w]) => w)), plate_f: e.plate_f, plate_r: e.plate_r,
    lamp: [head.x, head.y, tail.y, head.z, tail.z, tail.x].map(r3), // sideways and height in front, height at the back, how far ahead and behind
  };
  const counts = BODY.map((n, level) => {
    const [sets, got] = fewer(outer, n, level === 2 ? 0.015 : 0);
    let wheels;
    let own = 0;
    if (level < 2) [wheels, own] = fewer(face, WHEEL[level]);
    else {
      const flat = (name, g) => [name, [{ g }]];
      wheels = new Map([flat('tire', new THREE.CylinderGeometry(e.wheel_radius * 0.97, e.wheel_radius * 0.97, 0.2, 10).rotateZ(Math.PI / 2)), flat('rim', new THREE.CircleGeometry(0.22 * k, 10).rotateY(Math.PI / 2).translate(0.105, 0, 0))]);
    }
    file.node(id + ['', '_far', '_low'][level], join(sets, ...spots.map((s) => moved(wheels, ...s))), level ? {} : { extras });
    return [got, own];
  });
  console.log(id, 'seen', outer.length, 'of', body.length, 'wheel', face.length, 'of', wheel.length, 'levels', JSON.stringify(counts), extras);
}
const bytes = file.finish();
writeFileSync(new URL('../../public/models/parked.glb', import.meta.url), bytes);
console.log('bytes', bytes.length, 'triangles', file.triangles);
