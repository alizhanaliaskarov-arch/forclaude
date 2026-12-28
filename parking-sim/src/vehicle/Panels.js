// Doors, bonnet and boot: opens and shuts them, no further than there is room beside the car.
import * as THREE from 'three';
import { panelUniforms } from './coat.js';

const TIME = { hood: 1.1, boot: 1.0, door: 0.75 };
const ease = (t) => t * t * (3 - 2 * t);
export const isDoor = (name) => name.startsWith('door');

export class Panels {
  /** @param list the hinges, as the model brings them: {id, name, pivot, axis, angle, reach (below zero: ahead of the hinge)} or {id, name, slide} */
  constructor(list) {
    this.uniforms = panelUniforms();
    this.items = list.map((h) => ({ ...h, at: 0, goal: 0, limit: 1 }));
    this.sounds = []; // {name, open} since the last look
    this._t = new THREE.Matrix4();
    this._axis = new THREE.Vector3();
  }

  get names() {
    return this.items.map((p) => p.name);
  }

  get(name) {
    return this.items.find((p) => p.name === name);
  }

  isOpen(name) {
    return !!this.get(name)?.goal;
  }

  get anyOpen() {
    return this.items.some((p) => p.goal);
  }

  /** Is anything not quite shut? */
  get ajar() {
    return this.items.some((p) => p.at > 0);
  }

  /** @param limit 0..1: how far it can go before it touches something. @returns false when there is no room at all */
  set(name, open, limit = 1) {
    const p = this.get(name);
    if (!p || !!p.goal === open) return true;
    if (open && limit < 0.12) return false;
    if (open) p.limit = limit;
    p.goal = open ? 1 : 0;
    if (open) this.sounds.push({ name, open });
    return true;
  }

  shutAll() {
    for (const p of this.items) this.set(p.name, false);
  }

  /** Shut at once, without a sound. */
  reset() {
    for (const p of this.items) p.at = p.goal = 0;
    this.pose();
  }

  update(dt) {
    let moved = false;
    for (const p of this.items) {
      if (p.at === p.goal) continue;
      const step = dt / (TIME[p.name] || (p.slide ? 1.2 : TIME.door));
      p.at = p.goal ? Math.min(1, p.at + step) : Math.max(0, p.at - step * 1.25);
      if (!p.at) this.sounds.push({ name: p.name, open: false });
      moved = true;
    }
    if (moved) this.pose();
  }

  pose() {
    for (const p of this.items) this.matrix(p, ease(p.at) * p.limit, this.uniforms.uPanels.value[p.id]);
  }

  matrix(p, k, out) {
    if (p.slide) {
      // out of its frame first, then back along the car
      const out1 = Math.min(1, k * 5);
      return out.makeTranslation(p.slide[0] * out1, 0, p.slide[2] * Math.max(0, (k - 0.12) / 0.88));
    }
    const [x, y, z] = p.pivot;
    out.makeRotationAxis(this._axis.fromArray(p.axis), p.angle * k);
    return out.premultiply(this._t.makeTranslation(x, y, z)).multiply(this._t.makeTranslation(-x, -y, -z));
  }
}

/**
 * How far a panel can open where the car stands, 0..1.
 * @param sim VehiclePhysics
 */
export function roomFor(p, spec, sim) {
  if (p.name === 'hood') return 1;
  const { physics, body } = sim;
  const { x, z, yaw } = sim.pose();
  const { y } = body.translation();
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const world = (px, py, pz) => ({ x: x + pz * s + px * c, y: y + py, z: z + pz * c - px * s });
  const way = (dx, dy, dz) => ({ x: dz * s + dx * c, y: dy, z: dz * c - dx * s });
  if (p.slide) return physics.distance(world(p.slide[0] * 8.5, 0.7, 0), way(Math.sign(p.slide[0]), 0, 0), 1, body) > 0.3 ? 1 : 0;
  if (p.name === 'boot') {
    // the lid needs its own length behind the car
    const free = Math.min(...[-0.6, 0, 0.6].map((px) => physics.distance(world(px, 1.1, -spec.length / 2 + 0.25), way(0, 0, -1), 1.1, body)));
    return free > 0.75 ? 1 : 0;
  }
  const [px, , pz] = p.pivot;
  const n = 12;
  const [long, side] = [Math.abs(p.reach), Math.sign(p.reach)]; // negative: the hinge is at the back
  for (let i = 1; i <= n; i++) {
    const a = (p.angle * i) / n;
    const d = way(-Math.sin(a) * side, 0, -Math.cos(a) * side); // from the hinge towards the edge of the door
    for (const h of [0.45, 0.95]) if (physics.distance(world(px, h, pz), d, long + 0.08, body) < long + 0.07) return (i - 1) / n;
  }
  return 1;
}
