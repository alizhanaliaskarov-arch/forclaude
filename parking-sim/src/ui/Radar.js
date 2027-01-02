// The small picture next to the controls: the car from above, what the parking sensors see around it,
// and the lines of the parking place once it is near.
import { RANGE } from '../vehicle/Sensors.js';

const W = 96;
const H = 128;
const K = 17; // pixels per metre
const color = (d) => (d < 0.35 ? '#ff4b3a' : d < 0.8 ? '#ffc928' : '#4fd08a');

export class Radar {
  constructor(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    [canvas.width, canvas.height] = [W * dpr, H * dpr];
    this.g = canvas.getContext('2d');
    this.dpr = dpr;
    this.timer = 0;
  }

  /** @param fit result of measure() or null @param target its place @param damage colours the dented sides */
  draw(dt, sensors, fit, target, damage, rubber) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.05;
    const { g } = this;
    const { outline, glass } = sensors.car.spec;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.translate(W / 2, H / 2);
    g.lineCap = 'round';

    if (fit && fit.distance < 7) {
      // the place as seen from the car: nose up, left is left
      const [s, c] = [Math.sin(fit.turn), Math.cos(fit.turn)];
      const at = (a, b) => {
        const [da, db] = [a - fit.along, b - fit.side];
        return [-(db * c - da * s) * K, -(da * c + db * s) * K];
      };
      const [l, w] = [target.l / 2, target.w / 2];
      g.beginPath();
      for (const p of [[-l, -w], [l, -w], [l, w], [-l, w]]) g.lineTo(...at(...p));
      g.closePath();
      g.fillStyle = fit.ok ? 'rgba(53,208,127,.3)' : fit.wrongWay ? 'rgba(255,90,60,.25)' : 'rgba(255,201,40,.14)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = fit.ok ? '#35d07f' : '#fff';
      g.stroke();
    }

    if (this.shape !== outline) {
      this.shape = outline;
      this.body = new Path2D();
      for (const side of [1, -1]) {
        const list = side > 0 ? outline : [...outline].reverse();
        for (const [z, x] of list) this.body.lineTo(side * x * K, -z * K);
      }
      this.body.closePath();
    }
    g.fillStyle = '#e9ebee';
    g.fill(this.body);
    g.fillStyle = '#1a1f26';
    g.fillRect(-0.62 * K, -glass[0] * K, 1.24 * K, (glass[0] - glass[1]) * K);
    g.fillRect(-0.58 * K, -glass[2] * K, 1.16 * K, (glass[2] - glass[3]) * K);

    // dented sides, from yellow to red
    const { zones } = damage;
    const [nose, tail] = [outline[0][0] * K, outline[outline.length - 1][0] * K];
    for (const [name, x, y] of [['front', 0, -nose], ['rear', 0, -tail], ['left', -0.95 * K, 0], ['right', 0.95 * K, 0]]) {
      const v = zones[name];
      if (v < 0.03) continue;
      g.save();
      g.clip(this.body);
      g.translate(x, y);
      if (x) g.scale(0.55, 2.1);
      else g.scale(1.25, 1);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, 1.05 * K);
      const c = `${Math.round(255 - 30 * v)},${Math.round(190 - 150 * v)},40`;
      f.addColorStop(0, `rgba(${c},${0.65 + 0.35 * v})`);
      f.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = f;
      g.fillRect(-2 * K, -2 * K, 4 * K, 4 * K);
      g.restore();
    }

    // the wheels: grey rubber turns orange and red as it wears, without air it is red
    const { trackHalf, axles, wheelbase, wheelRadius } = sensors.car.spec;
    for (let i = 0; i < 4; i++) {
      const [flat, k] = [rubber.air[i] < 0.6, Math.max(0, (rubber.wear[i] - 0.3) / 0.7)];
      g.fillStyle = flat ? '#ff3b2f' : k ? `rgb(${Math.round(74 + 181 * Math.min(1, k * 2))},${Math.round(82 + 78 * Math.min(1, k * 2) - 100 * Math.max(0, k * 2 - 1))},60)` : '#4a525c';
      const w = flat ? 0.34 : 0.24;
      const [x, z] = [(i % 2 ? 1 : -1) * (trackHalf + 0.06), axles + (i < 2 ? 0.5 : -0.5) * wheelbase];
      g.beginPath();
      g.roundRect((x - w / 2) * K, (-z - wheelRadius) * K, w * K, 2 * wheelRadius * K, 2);
      g.fill();
    }

    // arcs: one per sensor, closer to the car when the obstacle is closer
    sensors.values.forEach((d, i) => {
      if (d >= RANGE) return;
      const front = i < 4;
      const k = (front ? i : i - 4) - 1.5; // -1.5 .. 1.5 from left to right
      const cy = (front ? 1 - outline[0][0] : -1 - outline[outline.length - 1][0]) * K;
      const r = (1.12 + 0.6 * Math.min(1, d / RANGE)) * K;
      const mid = front ? -Math.PI / 2 + k * 0.5 : Math.PI / 2 - k * 0.5;
      g.beginPath();
      g.arc(0, cy, r, mid - 0.2, mid + 0.2);
      g.strokeStyle = color(d);
      g.lineWidth = d < 0.35 ? 5 : 4;
      g.stroke();
    });
  }
}
