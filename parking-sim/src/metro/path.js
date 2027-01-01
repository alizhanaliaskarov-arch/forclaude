// A road's middle line: straight pieces with rounded corners, and its height along the way. Metres, x east, z south.
const STEP = 2;

/** Rounds the corners of a polyline. @param pts [{x, z, r}] @param share corners share the pieces between them as they need it, not by halves @returns dense [[x, z], ...] */
function rounded(pts, closed, share) {
  const n = pts.length;
  /** Metres before and behind a corner that its arc takes. */
  const needs = (i) => {
    const [a, p, b] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n]];
    if (!closed && (i === 0 || i === n - 1)) return 0;
    const turn = Math.atan2((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x), (p.x - a.x) * (b.x - p.x) + (p.z - a.z) * (b.z - p.z));
    return p.r * Math.tan(Math.abs(turn) / 2);
  };
  const out = [];
  const push = (x, z) => {
    const l = out.at(-1);
    if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.01) out.push([x, z]);
  };
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!closed && (i === 0 || i === n - 1)) {
      push(p.x, p.z);
      continue;
    }
    const [a, b] = [pts[(i - 1 + n) % n], pts[(i + 1) % n]];
    const [la, lb] = [Math.hypot(a.x - p.x, a.z - p.z), Math.hypot(b.x - p.x, b.z - p.z)];
    const [ux, uz, vx, vz] = [(a.x - p.x) / la, (a.z - p.z) / la, (b.x - p.x) / lb, (b.z - p.z) / lb];
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz)));
    if (turn < 0.002) {
      push(p.x, p.z);
      continue;
    }
    const room = share ? Math.min(la - needs((i - 1 + n) % n), lb - needs((i + 1) % n)) * 0.998 : Math.min(la * (closed || i > 1 ? 0.5 : 1), lb * (closed || i < n - 2 ? 0.5 : 1)) * 0.998;
    const t = Math.min(room, p.r * Math.tan(turn / 2));
    const r = t / Math.tan(turn / 2);
    const [bx, bz] = [ux + vx, uz + vz];
    const lm = Math.hypot(bx, bz);
    const far = r / Math.cos(turn / 2);
    const [cx, cz] = [p.x + (bx / lm) * far, p.z + (bz / lm) * far];
    const a0 = Math.atan2(p.z + uz * t - cz, p.x + ux * t - cx);
    const side = Math.sign(ux * vz - uz * vx) || 1; // which way round
    const m = Math.max(2, Math.ceil((r * turn) / STEP));
    for (let k = 0; k <= m; k++) {
      const w = a0 - side * (turn * k) / m;
      push(cx + Math.cos(w) * r, cz + Math.sin(w) * r);
    }
  }
  if (closed) push(...out[0]);
  return out;
}

const ease = (t) => t * t * (3 - 2 * t);

export class Path {
  /** @param pts [[x, z, r?], ...] @param heights [[s, y], ...] @param radius of corners that name none @param share see rounded() */
  constructor(pts, { closed = false, heights = [], radius = 60, share = false } = {}) {
    const line = rounded(pts.map(([x, z, r = radius]) => ({ x, z, r })), closed, share);
    this.closed = closed;
    // walk along it in even steps
    const at = [0];
    for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    this.length = at.at(-1);
    this.n = Math.max(1, Math.round(this.length / STEP));
    this.step = this.length / this.n;
    this.x = new Float64Array(this.n + 1);
    this.z = new Float64Array(this.n + 1);
    for (let i = 0, j = 0; i <= this.n; i++) {
      const s = Math.min(this.length, i * this.step);
      while (j < at.length - 2 && at[j + 1] < s) j++;
      const t = Math.min(1, (s - at[j]) / (at[j + 1] - at[j]));
      this.x[i] = line[j][0] + (line[j + 1][0] - line[j][0]) * t;
      this.z[i] = line[j][1] + (line[j + 1][1] - line[j][1]) * t;
    }
    this.heights = heights;
  }

  wrap(s) {
    return this.closed ? ((s % this.length) + this.length) % this.length : Math.max(0, Math.min(this.length, s));
  }

  y(s) {
    const h = this.heights;
    if (!h.length) return 0;
    s = this.wrap(s);
    if (s <= h[0][0]) return h[0][1];
    for (let i = 1; i < h.length; i++) if (s <= h[i][0]) return h[i - 1][1] + (h[i][1] - h[i - 1][1]) * ease((s - h[i - 1][0]) / (h[i][0] - h[i - 1][0]));
    return h.at(-1)[1];
  }

  /** @param q metres to the right of the middle @returns {x, y, z, yaw}; yaw 0 looks south, + turns left */
  at(s, q = 0) {
    s = this.wrap(s);
    const i = Math.min(this.n - 1, Math.floor(s / this.step));
    const t = s / this.step - i;
    const dir = (k) => {
      const [a, b] = this.closed ? [(k - 1 + this.n) % this.n, (k + 1) % this.n] : [Math.max(0, k - 1), Math.min(this.n, k + 1)];
      const [dx, dz] = [this.x[b] - this.x[a], this.z[b] - this.z[a]];
      const l = Math.hypot(dx, dz);
      return [dx / l, dz / l];
    };
    const [d, e] = [dir(i), dir(i + 1)];
    let [dx, dz] = [d[0] + (e[0] - d[0]) * t, d[1] + (e[1] - d[1]) * t];
    const l = Math.hypot(dx, dz);
    dx /= l;
    dz /= l;
    return { x: this.x[i] + (this.x[i + 1] - this.x[i]) * t - dz * q, y: this.y(s), z: this.z[i] + (this.z[i + 1] - this.z[i]) * t + dx * q, yaw: Math.atan2(dx, dz) };
  }

  /** Is it nearer than m to a place? Quick for those that are not. */
  close(x, z, m) {
    const b = (this.box ||= [Math.min(...this.x), Math.max(...this.x), Math.min(...this.z), Math.max(...this.z)]);
    return x > b[0] - m && x < b[1] + m && z > b[2] - m && z < b[3] + m && this.near(x, z).d < m;
  }

  /** The nearest place on it. @returns {s, q: to the right, d: distance} */
  near(x, z) {
    let [best, k] = [Infinity, 0];
    for (let i = 0; i <= this.n; i += 4) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < best) [best, k] = [d, i];
    }
    let out = null;
    for (let j = this.closed ? k - 5 : Math.max(0, k - 5); j < (this.closed ? k + 5 : Math.min(this.n, k + 5)); j++) {
      const i = (j + this.n) % this.n;
      const [dx, dz] = [this.x[i + 1] - this.x[i], this.z[i + 1] - this.z[i]];
      const l = Math.hypot(dx, dz);
      const t = Math.max(0, Math.min(1, ((x - this.x[i]) * dx + (z - this.z[i]) * dz) / (l * l)));
      const [ex, ez] = [x - this.x[i] - dx * t, z - this.z[i] - dz * t];
      const d = Math.hypot(ex, ez);
      if (!out || d < out.d) out = { s: (i + t) * this.step, q: (dx * ez - dz * ex) / l, d };
    }
    return out;
  }
}
