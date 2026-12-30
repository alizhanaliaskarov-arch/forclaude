// The picture of the city for the maps, painted square by square.
import { AIRFIELD, HUB, RIVER, ROADS } from '../metro/map.js';
import { from, zoneAt } from '../metro/lots.js';
import { C, line, sign } from './mapPen.js';

export const TILE = 400; // metres
const BIG = { motorway: '#c9a35a', avenue: '#c3c6c8' };
const paths = new Map(); // road -> its line, once for all squares
const lineOf = (r) => {
  if (!paths.has(r)) {
    const n = Math.ceil(r.path.length / 8);
    const pts = Array.from({ length: n + 1 }, (_, i) => r.path.at((r.path.length * i) / n)).map((p) => [p.x, p.z]);
    const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
    paths.set(r, { pts, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
  }
  return paths.get(r);
};
const plate = (g, o, w, d, color) => {
  g.beginPath();
  for (const [a, b] of [[-w, -d], [w, -d], [w, d], [-w, d]]) {
    const p = from(o, a / 2, b / 2);
    g.lineTo(p.x, p.z);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
};
const TOWNISH = { core: '#474c51', centre: '#474c51', salons: '#474c51', shops: '#474c51', market: '#474c51', works: '#4b4a48', flats: '#3f5a3c', gardens: '#3f5a3c', park: '#3f5a3c', village: '#3f5a3c' };

/** @param site MetroSite @param size metres @param k pixels per metre */
export function paintCity({ lots }, x, z, size, k) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(size * k);
  const g = c.getContext('2d');
  g.scale(c.width / size, c.width / size);
  g.translate(-x, -z);
  g.fillStyle = C.land;
  g.fillRect(x, z, size, size);
  const S = 20;
  for (let i = Math.floor(x / S); i * S < x + size; i++) for (let j = Math.floor(z / S); j * S < z + size; j++) {
    const t = TOWNISH[zoneAt((i + 0.5) * S, (j + 0.5) * S)];
    if (!t) continue;
    g.fillStyle = t;
    g.fillRect(i * S, j * S, S + 0.5, S + 0.5);
  }
  const near = (o, m = 60) => o.x > x - m && o.x < x + size + m && o.z > z - m && o.z < z + size + m;
  for (const f of lots.fields) if (near(f, 130)) plate(g, f, f.w, f.d, C[f.crop] || (f.crop === 'plough' ? '#5f5240' : '#48663c'));
  line(g, lineOf(RIVER).pts, 2 * RIVER.half, C.water);
  for (const p of lots.pads) if (near(p, 140) && p.kind !== 'drive') plate(g, p, p.w, p.d, C.yard);
  g.fillStyle = C.yard;
  g.fillRect(AIRFIELD.x0, AIRFIELD.z0, AIRFIELD.x1 - AIRFIELD.x0, AIRFIELD.z1 - AIRFIELD.z0);
  g.fillStyle = '#fff';
  for (let a = AIRFIELD.x0 + 60; a < AIRFIELD.x1 - 60; a += 40) g.fillRect(a, (AIRFIELD.z0 + AIRFIELD.z1) / 2 - 1, 22, 2);
  for (const t of lots.things) if (t.kind === 'pond' && near(t)) {
    g.beginPath();
    g.ellipse(t.x, t.z, 46, 30, 0, 0, Math.PI * 2);
    g.fillStyle = C.water;
    g.fill();
  }
  const seen = ROADS.filter((r) => {
    const { box } = lineOf(r);
    return box[0] < x + size + 20 && box[2] > x - 20 && box[1] < z + size + 20 && box[3] > z - 20;
  });
  const order = { motorway: 5, avenue: 4, circle: 4, ramp: 1 };
  for (const r of seen.sort((a, b) => (order[a.kind] ?? 2) - (order[b.kind] ?? 2))) {
    const { pts } = lineOf(r);
    if (r.kind === 'motorway' || r.high) line(g, pts, 2 * r.edge + 5, C.land);
    line(g, r.path.closed ? [...pts, pts[0]] : pts, Math.max(2 * r.edge, 1.6 / k), BIG[r.kind] || C.street);
    if (r.mid) line(g, pts, 2 * r.mid, C.block);
  }
  g.fillStyle = C.lawn;
  g.beginPath();
  g.arc(HUB.x, HUB.z, HUB.r - 6, 0, 7);
  g.fill();
  for (const h of lots.houses) if (near(h)) plate(g, h, h.w, h.d, C.house);
  for (const s of lots.salons) if (near(s)) plate(g, s, 38, 40, '#d9b45a');
  for (const w of lots.washes) if (near(w)) plate(g, { ...w, yaw: 0 }, w.l, w.w, C.house);
  for (const d of lots.decks) if (near(d)) {
    const [x0, z0, x1, z1] = d.rect;
    g.fillStyle = '#6f8fb5';
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
    sign(g, d.x, d.z, Math.max(7, 5 / k));
  }
  return c;
}
