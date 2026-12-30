// The map: a small one that turns with the car, and a big one to choose a place on.
import { here } from '../city/here.js';
import { C, FONT, arrow, line, sign } from './mapPen.js';
import { PIECES, paint } from './groundPicture.js';
import { TILE, paintCity } from './cityPicture.js';
import { AIRFIELD, DISTRICTS } from '../metro/map.js';

const NEAR = 700; // metres from the car to the edge of the view around it
/** What the big map can show. */
const RECTS = [
  null,
  { x0: -520, z0: -800, x1: 560, z1: 480 },
  { x0: -1420, z0: -900, x1: -400, z1: 960 },
  { x0: 560, z0: -960, x1: 1480, z1: 960 },
  { x0: -760, z0: 940, x1: 700, z1: 1800 },
  { x0: -1920, z0: -1500, x1: 1860, z1: 1800 },
];
export const VIEWS = ['Рядом', 'Центр', 'Запад', 'Восток', 'Аэродром', 'Весь город'];
export const WHOLE_CITY = VIEWS.length - 1;
const KEPT = 20; // squares of the picture that stay in memory

export class CityMap {
  /** @param canvas the small map @param fine a sharper picture for devices with enough memory */
  constructor(canvas, fine) {
    this.small = canvas;
    this.k = fine ? 2.2 : 1.6; // pixels per metre of the stored picture
    this.timer = 0;
    this.pictures = [];
    this.tiles = new Map();
    this.shown = 0; // see VIEWS
  }

  /** Draws what lies under an area; each piece is painted when it is needed for the first time. @param k pixels per metre on the screen */
  under(g, area, k = 1) {
    if (here?.id !== 'metro') {
      PIECES.forEach((p, i) => {
        if (p.x0 > area.x1 || p.x1 < area.x0 || p.z0 > area.z1 || p.z1 < area.z0) return;
        g.drawImage((this.pictures[i] ??= paint(p, this.k)), p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0);
      });
      return;
    }
    const coarse = k < 0.45; // the whole city in a few large squares
    const size = coarse ? TILE * 4 : TILE;
    for (let u = Math.floor(area.x0 / size); u * size < area.x1; u++) for (let v = Math.floor(area.z0 / size); v * size < area.z1; v++) {
      const key = `${coarse ? 'c' : 'f'}${u},${v}`;
      const tile = this.tiles.get(key) || paintCity(here, u * size, v * size, size, coarse ? 0.55 : this.k);
      this.tiles.delete(key);
      this.tiles.set(key, tile); // the last one used is the last one in the list
      g.drawImage(tile, u * size, v * size, size, size);
    }
    for (const key of this.tiles.keys()) if (this.tiles.size > KEPT) this.tiles.delete(key);
  }

  /** The big map opens with what is around the car. */
  center() {
    this.shown = 0;
  }

  fit(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) [canvas.width, canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [g, w, h];
  }

  /** The small map, heading up. @param cars the traffic nearby */
  draw(dt, me, route, target, cars) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.06;
    const [g, w, h] = this.fit(this.small);
    if (!w) return;
    const k = w / 170; // the picture is 170 m wide
    g.fillStyle = C.land;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h * 0.64);
    g.rotate(me.yaw + Math.PI);
    g.scale(k, k);
    g.translate(-me.x, -me.z);
    this.under(g, { x0: me.x - 190, z0: me.z - 190, x1: me.x + 190, z1: me.z + 190 });
    if (route) {
      line(g, route.points, 7, '#1d1a10');
      line(g, route.points, 5, C.route);
    }
    for (const c of cars) {
      g.fillStyle = c.pilot ? '#ff5a3c' : '#20252b';
      if (Math.abs(c.x - me.x) + Math.abs(c.z - me.z) > 170) continue;
      g.save();
      g.translate(c.x, c.z);
      g.rotate(-c.yaw);
      g.fillRect(-1.6, -c.length / 2, 3.2, c.length);
      g.restore();
    }
    g.restore();
    if (target) {
      // at the rim while the place is outside the picture
      const [dx, dz] = [target.x - me.x, target.z - me.z];
      const [s, c] = [Math.sin(me.yaw + Math.PI), Math.cos(me.yaw + Math.PI)];
      let [px, py] = [(dx * c - dz * s) * k, (dx * s + dz * c) * k];
      const q = Math.min(1, (w / 2 - 11) / Math.max(1e-6, Math.abs(px)), (py < 0 ? h * 0.64 - 11 : h * 0.36 - 11) / Math.max(1e-6, Math.abs(py)));
      sign(g, w / 2 + px * q, h * 0.64 + py * q, 7);
    }
    g.translate(w / 2, h * 0.64);
    arrow(g, 7);
  }

  /** The big map, north up. */
  drawBig(canvas, me, route, target) {
    const [g, w, h] = this.fit(canvas);
    const area = RECTS[this.shown] || { x0: me.x - NEAR, z0: me.z - NEAR, x1: me.x + NEAR, z1: me.z + NEAR };
    const k = Math.min(w / (area.x1 - area.x0), h / (area.z1 - area.z0));
    const [ox, oy] = [(w - (area.x1 - area.x0) * k) / 2, (h - (area.z1 - area.z0) * k) / 2];
    this.view = { k, ox, oy, area };
    const at = (x, z) => [ox + (x - area.x0) * k, oy + (z - area.z0) * k];
    g.fillStyle = C.land;
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.save();
    g.translate(...at(0, 0));
    g.scale(k, k);
    this.under(g, { x0: area.x0 - ox / k, z0: area.z0 - oy / k, x1: area.x1 + ox / k, z1: area.z1 + oy / k }, k);
    g.restore();
    if (route) {
      const pts = route.points.map((p) => at(...p));
      line(g, pts, 8, '#1d1a10');
      line(g, pts, 5, C.route);
    }
    const used = []; // no name on top of another one
    const label = (text, x, y, size, weight = 700, turn = 0) => {
      g.font = `${weight} ${size}px ${FONT}`;
      const long = g.measureText(text).width;
      const [a, b] = [Math.abs(Math.cos(turn)) * long + Math.abs(Math.sin(turn)) * size, Math.abs(Math.sin(turn)) * long + Math.abs(Math.cos(turn)) * size].map((v) => v / 2 + 2);
      if (x - a < 0 || x + a > w || y - b < 0 || y + b > h || used.some(([p, q, c, d]) => Math.abs(p - x) < a + c && Math.abs(q - y) < b + d)) return;
      used.push([x, y, a, b]);
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(24,28,32,.85)';
      g.strokeText(text, 0, 0);
      g.fillStyle = '#fff';
      g.fillText(text, 0, 0);
      g.restore();
    };
    const size = Math.max(11, Math.min(15, w / 44));
    const all = this.shown === WHOLE_CITY;
    if (target) used.push([...at(target.x, target.z), 14, 14]);
    used.push([...at(me.x, me.z), 14, 14]);
    for (const d of DISTRICTS) label(d.name, ...at(d.x, d.z), size + (all ? 1 : 3), 800);
    label('Аэродром', ...at((AIRFIELD.x0 + AIRFIELD.x1) / 2, (AIRFIELD.z0 + AIRFIELD.z1) / 2), size + 1, 800);
    if (!all) {
      for (const [text, list] of [['Автосалон', here.salons], ['Заправка', here.lots.stations], ['Мойка', here.washes], ['Паркинг', here.lots.decks]]) for (const p of list) label(text, ...at(p.x, p.z), size, 800);
    }
    if (!all) for (const r of [...here.graph.edges].sort((a, b) => b.road.rank - a.road.rank || b.to - b.from - a.to + a.from)) {
      const { road, from, to } = r;
      if (road.kind === 'ramp' || (to - from) * k < 60) continue;
      const p = road.path.at((from + to) / 2);
      const seen = (this.named ??= new Map());
      const [x, y] = at(p.x, p.z);
      if ([...seen.values()].some((o) => o.name === road.name && Math.hypot(o.x - x, o.y - y) < 260)) continue;
      const before = used.length;
      let turn = Math.PI / 2 - p.yaw;
      while (turn > Math.PI / 2) turn -= Math.PI;
      while (turn <= -Math.PI / 2) turn += Math.PI;
      label(road.name.replace(/ (улица|переулок)$/, ''), x, y, size - 1, 600, turn);
      if (used.length > before) seen.set(seen.size, { name: road.name, x, y });
    }
    this.named = null;
    if (target) sign(g, ...at(target.x, target.z), 11);
    g.save();
    g.translate(...at(me.x, me.z));
    g.rotate(Math.PI - me.yaw);
    arrow(g, 11);
    g.restore();
  }

  /** Place on the ground under a point of the big map. */
  ground(canvas, clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const { k, ox, oy, area } = this.view;
    return [(clientX - r.left - ox) / k + area.x0, (clientY - r.top - oy) / k + area.z0];
  }
}
