// Measures a converted car: what src/vehicle/specs.js and src/vehicle/styling.js have to know about its shape.
// Run: node tools/cars/numbers.mjs malibu cobalt
import * as THREE from 'three';
import { loadModel, outlineOf } from '../../tests/models.mjs';

const r3 = (x) => Math.round(x * 1000) / 1000;
for (const id of process.argv.slice(2)) {
  const body = (await loadModel(id)).getObjectByName('body');
  const u = body.userData;
  const meshes = [];
  body.traverse((o) => o.isMesh && !['m_wing', 'm_louvre'].includes(o.material.name) && meshes.push(o));
  const ray = new THREE.Raycaster();
  const down = (x, z) => {
    ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObjects(meshes, false)[0];
  };
  /** The first window from the bumper inwards: [height of its top, of its foot, its length, z of its foot, of its top]. */
  const pane = (sign, x) => {
    const at = [];
    let gap = 0;
    for (let z = u.length / 2; z > 0 && gap < 5; z -= 0.01) {
      const h = down(x, z * sign);
      if (h?.object.material.name === 'glass') gap = at.push([h.point.y, z]) * 0;
      else if (at.length && h?.object.material.name !== 'defroster') gap++;
    }
    if (!at.length) return [0, 0, 0, 0, 0];
    const [a, b] = [at[0], at[at.length - 1]];
    return [b[0], a[0], a[1] - b[1], a[1] * sign, b[1] * sign].map(r3);
  };
  const [f, fs, r] = [pane(1, 0), pane(1, 0.5), pane(-1, 0)];
  const rs = [0.5, 0.4, 0.28].map((x) => pane(-1, x)).find((p) => p[1]);
  const z = r3(-u.length / 2 + 0.3);
  const seats = [0.2, 0.25, 0.3, 0.35, 0.4, 0.5].map((d) => [r3(-u.length / 2 + d), [0, 0.2, 0.4, 0.5, 0.59].map((x) => r3(down(x, -u.length / 2 + d)?.point.y ?? 0))]);
  const top = Math.max(...[0.1, -0.2, -0.5].map((q) => down(0.3, q).point.y));
  let wide = 0;
  for (let x = 0.3; x < 1 && down(x, -0.3)?.point.y > top - 0.13; x += 0.01) wide = x;
  const ends = [(f[3] + f[4]) / 2 - 0.14, (r[3] + r[4]) / 2 + 0.06];
  console.log(JSON.stringify({
    id, wheelbase: r3(u.wheelbase), axles: r3(u.length / 2 - u.front_axle - u.wheelbase / 2), trackHalf: r3(u.track_half), wheelRadius: r3(u.wheel_radius), length: u.length,
    outline: await outlineOf(id), roof: { y: r3(top - 0.27), z: r3((ends[0] + ends[1]) / 2), half: [r3(wide - 0.13), 0.17, r3((ends[0] - ends[1]) / 2 - 0.1)] },
    glass: [f[3], f[4], r[4], r[3]], front: [f[0], fs[0], f[1], f[2]], rear: [r[0], r[1], rs?.[1], r[2]], top: r3(top), seat: z,
  }));
  for (const s of seats) console.log('  seat', JSON.stringify(s));
}
