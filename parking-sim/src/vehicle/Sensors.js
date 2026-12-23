// Parking sensors: four in each bumper, measuring the distance to cars, posts, walls and cones.
import { SEDAN } from './specs.js';

export const RANGE = 1.8; // metres
const EVERY = 0.06; // seconds between measurements
const FAN = [-0.3, 0, 0.3];

// place on the bumper and the direction it looks, in car space (x = left)
const [zf, zr] = [SEDAN.outline[0][0], SEDAN.outline[SEDAN.outline.length - 1][0]];
const row = (z, s) => [[0.8, 0.95], [0.3, 0.12], [-0.3, -0.12], [-0.8, -0.95]].map(([x, a]) => ({ x, z: z - s * (Math.abs(x) > 0.5 ? 0.12 : 0), a: s > 0 ? a : Math.PI - a }));
const PLACES = [...row(zf, 1), ...row(zr, -1)];

export class Sensors {
  constructor(car) {
    this.car = car;
    this.values = PLACES.map(() => RANGE); // 0..3 front from left to right, 4..7 rear
    this.timer = 0;
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = EVERY;
    const { sim, physics } = this.car;
    const { x, z, yaw } = sim.pose();
    const y = sim.body.translation().y + 0.5;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    PLACES.forEach((p, i) => {
      // start a little inside the bumper, so a touching obstacle is still seen
      const [px, pz] = [p.x - Math.sin(p.a) * 0.1, p.z - Math.cos(p.a) * 0.1];
      const from = { x: x + pz * s + px * c, y, z: z + pz * c - px * s };
      this.values[i] = Math.min(...FAN.map((f) => {
        const a = yaw + p.a + f;
        return Math.max(0, physics.distance(from, { x: Math.sin(a), y: 0, z: Math.cos(a) }, RANGE + 0.1, sim.body) - 0.1);
      }));
    });
  }

  /** The nearest obstacle on the side the car is about to move to. */
  get nearest() {
    return Math.min(...(this.car.sim.reverse ? this.values.slice(4) : this.values.slice(0, 4)));
  }
}
