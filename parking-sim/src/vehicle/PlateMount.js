// The number plates on a car: sheets of metal with rounded corners in black holders, one in front
// and one at the back, in place of the flat ones that come with the model.
import * as THREE from 'three';
import { PLATE, drawPlate, drawRelief } from './plates.js';

const MM = 0.001;
const STRIP = 20; // millimetres of the picture under the plate: the black of the holder and bare metal
const TALL = PLATE.height + STRIP;
const BLACK = [0.25, (STRIP / 2) / TALL];
const METAL = [0.75, (STRIP / 2) / TALL];

/** A rounded box as a ring of points. */
function ring(w, h, r, n, steps = 5) {
  const out = [];
  for (const [i, [sx, sy]] of [[1, 1], [-1, 1], [-1, -1], [1, -1]].entries()) {
    for (let k = 0; k <= steps; k++) {
      const a = ((i + k / steps) * Math.PI) / 2;
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r, n]);
    }
  }
  return out;
}

/** Triangles of a plate and its holder: to the viewer's right, up, towards the viewer; in millimetres. */
function shape() {
  const tris = [];
  const add = (a, b, c, uv) => tris.push([a, b, c, uv]);
  const band = (from, to, uv) => {
    for (let i = 0; i < from.length; i++) {
      const j = (i + 1) % from.length;
      add(from[i], from[j], to[j], uv);
      add(from[i], to[j], to[i], uv);
    }
  };
  const { width: w, height: h, corner } = PLATE;
  const face = ring(w, h, corner, 4);
  for (let i = 0; i < face.length; i++) add([0, 0, 4], face[i], face[(i + 1) % face.length], null);
  band(ring(w, h, corner, 2), face, METAL);
  // the holder: its lip goes round the sheet and stands a little prouder
  const outer = ring(w + 9, h + 9, corner + 5, 4.6);
  band(ring(w + 11, h + 11, corner + 6, -14), ring(w + 11, h + 11, corner + 6, 3.4), BLACK);
  band(ring(w + 11, h + 11, corner + 6, 3.4), outer, BLACK);
  band(outer, ring(w + 1.2, h + 1.2, corner + 0.6, 5.6), BLACK);
  band(ring(w + 1.2, h + 1.2, corner + 0.6, 5.6), ring(w + 0.6, h + 0.6, corner, 1), BLACK);
  return tris;
}

/** A plate for a front that came without one: upright, in the middle of the bumper. */
function added([low, high], nose) {
  const [right, up, out] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  return { front: true, middle: new THREE.Vector3(0, (low + high) / 2, nose + 0.008), out, up, right, panel: 0 };
}

/** Where the flat plate of the model hangs: middle of its outer face, and which way that looks. */
function hangs(geometry, front) {
  const { index, attributes: { position: p, aPanel } } = geometry;
  const n = index ? index.count : p.count;
  const at = (i, v) => v.fromBufferAttribute(p, index ? index.getX(i) : i);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const sum = new THREE.Vector3();
  const mean = new THREE.Vector3();
  let area = 0;
  let panel = 0;
  for (let i = 0; i < n; i += 3) {
    at(i, a), at(i + 1, b), at(i + 2, c);
    if (a.z > 0 !== front) continue;
    const middle = a.clone().add(b).add(c).divideScalar(3);
    const cross = b.sub(a).cross(c.sub(a));
    if ((front ? cross.z : -cross.z) < cross.length() * 0.6) continue;
    const size = cross.length();
    sum.add(cross);
    mean.addScaledVector(middle, size);
    area += size;
    if (aPanel) panel = aPanel.getX(index ? index.getX(i) : i);
  }
  if (!area) return null;
  const out = sum.normalize();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(out, -out.y).normalize();
  return { front, middle: mean.divideScalar(area), out, up, right: new THREE.Vector3().crossVectors(up, out), panel };
}

// how far a plate has to come out (metres) where the panel behind it bulges
const OUT = { innova: { rear: 0.034 } };

/** Where the two plates of a car hang. @param geometry the flat plates of the model @param data of the model */
export function placesOf(geometry, { plate_f: front, length }, id) {
  const places = [hangs(geometry, true) ?? added(front, length / 2), hangs(geometry, false)];
  for (const p of places) p.middle.addScaledVector(p.out, OUT[id]?.[p.front ? 'front' : 'rear'] ?? 0);
  return places;
}

export function plateGeometry(places, panels) {
  const [position, normal, uv, uv1, panel] = [[], [], [], [], []];
  const tris = shape();
  const [e1, e2] = [new THREE.Vector3(), new THREE.Vector3()];
  for (const { front, middle, out, up, right, panel: id } of places) {
    for (const [a, b, c, spot] of tris) {
      const pts = [a, b, c].map(([x, y, n]) => middle.clone().addScaledVector(right, x * MM).addScaledVector(up, y * MM).addScaledVector(out, n * MM));
      const N = e1.subVectors(pts[1], pts[0]).cross(e2.subVectors(pts[2], pts[0])).normalize();
      for (const [i, q] of [a, b, c].entries()) {
        const at = spot ?? [q[0] / PLATE.width + 0.5, (STRIP + q[1] + PLATE.height / 2) / TALL];
        position.push(...pts[i].toArray());
        normal.push(N.x, N.y, N.z);
        uv.push(...at);
        uv1.push(...(front ? BLACK : at)); // only the plate at the back has a lamp of its own
        panel.push(id);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  const set = (name, list, size) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), size));
  set('position', position, 3);
  set('normal', normal, 3);
  set('uv', uv, 2);
  set('uv1', uv1, 2);
  if (panels) set('aPanel', panel, 1);
  return g;
}

export class PlateMount {
  /** @param mesh the flat plates of the model @param material its material, painted here @param data of the model */
  constructor(mesh, material, detail, data, id) {
    const old = mesh.geometry;
    this.places = placesOf(old, data, id);
    mesh.geometry = plateGeometry(this.places, !!old.attributes.aPanel);
    mesh.castShadow = true;
    old.dispose();
    this.width = detail === 'high' ? 2048 : 1024;
    this.material = material;
    const canvas = () => {
      const c = document.createElement('canvas');
      c.width = this.width;
      c.height = this.width / 4;
      return c;
    };
    this.canvases = [canvas(), canvas()];
    const texture = (c, srgb) => {
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    material.map = texture(this.canvases[0], true);
    material.normalMap = texture(this.canvases[1], false);
    material.normalScale.set(0.9, 0.9);
    material.emissiveMap = texture(this.canvases[0], true);
    material.emissiveMap.channel = 1;
    material.emissive.set(0xfff1d8);
    material.emissiveIntensity = 0;
  }

  /** @param number as in 01A123BC */
  set(number) {
    if (number === this.number) return;
    this.number = number;
    const [w, tall] = [this.width, this.width / 4];
    const h = Math.round((tall * PLATE.height) / TALL);
    const [look, relief] = this.canvases.map((c) => c.getContext('2d'));
    look.fillStyle = '#0d0e0f';
    look.fillRect(0, 0, w, tall);
    look.fillStyle = '#b9bdc0';
    look.fillRect(w / 2, h, w / 2, tall - h);
    drawPlate(look, 0, 0, w, h, number);
    relief.fillStyle = 'rgb(128, 128, 255)';
    relief.fillRect(0, 0, w, tall);
    drawRelief(relief, w, h, number, this.width / 700);
    const { map, normalMap, emissiveMap } = this.material;
    map.needsUpdate = normalMap.needsUpdate = emissiveMap.needsUpdate = true;
  }

  /** The lamp over the plate at the back. @param dark 0..1 */
  light(on, dark) {
    this.material.emissiveIntensity = on ? 0.05 + 0.3 * dark : 0;
  }

  dispose() {
    for (const key of ['map', 'normalMap', 'emissiveMap']) this.material[key].dispose();
  }
}
