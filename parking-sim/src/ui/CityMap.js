// The map of the city: a small one that turns with the car, and a big one to choose a place on.
import { BLOCK, BUILDINGS, EDGES, ISLANDS, LAWNS, NODES, PARK_PATHS, POND, STREETS, TOWN, HALF, FUEL, WASHING, blockOutline, notchRect } from '../city/plan.js';
import { BLOCKS, LOT, ROAD, SHOP, STREET } from '../world/layout.js';

const EDGE = 40; // metres shown around the ring road
const W = TOWN.x1 - TOWN.x0 + 2 * EDGE;
const H = TOWN.z1 - TOWN.z0 + 2 * EDGE;
const C = { land: '#2b3a2c', block: '#50555a', lawn: '#3f5a3c', street: '#9ea2a5', house: '#c9c3b4', water: '#4f8fae', path: '#8a8f86', yard: '#83878b', route: '#ffc928', me: '#ffffff' };
const FONT = '"Sofia Sans Condensed", "Arial Narrow", Arial, sans-serif';
const PLACES = [['Супермаркет', SHOP.x, SHOP.front - SHOP.depth / 2], ['Заправка', FUEL.x - 30, FUEL.z - 12], ['Автосервис', FUEL.x - 62, FUEL.z + 26], ['Автомойка', WASHING.x, WASHING.z + 13], ['Офисы', 235, 60], ['Парк', 60, 335], ['Торговый центр', 225, 385]];

function paint(k) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round(W * k), Math.round(H * k)];
  const g = c.getContext('2d');
  g.scale(k, k);
  g.translate(EDGE - TOWN.x0, EDGE - TOWN.z0);
  const box = (color, x0, z0, x1, z1) => {
    g.fillStyle = color;
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
  };
  box(C.land, TOWN.x0 - EDGE, TOWN.z0 - EDGE, TOWN.x1 + EDGE, TOWN.z1 + EDGE);
  g.strokeStyle = C.street;
  g.lineWidth = 2 * HALF;
  g.lineCap = 'round';
  for (const e of EDGES) {
    g.beginPath();
    g.moveTo(NODES[e.a].x, NODES[e.a].z);
    g.lineTo(NODES[e.b].x, NODES[e.b].z);
    g.stroke();
  }
  for (const [id, b] of Object.entries(BLOCK)) {
    g.beginPath();
    for (const p of blockOutline(b)) g.lineTo(...p);
    g.closePath();
    g.fillStyle = C.block;
    g.fill();
    for (const n of b.notches) if (!n.count) box(C.yard, ...notchRect(b, n));
    for (const r of LAWNS[id] || []) box(C.lawn, ...r);
  }
  for (const i of ISLANDS) box(C.lawn, i.x - i.halfW, i.z - i.halfL, i.x + i.halfW, i.z + i.halfL);
  for (const r of PARK_PATHS()) box(C.path, ...r);
  g.beginPath();
  g.ellipse(POND.x, POND.z, POND.a, POND.b, 0, 0, Math.PI * 2);
  g.fillStyle = C.water;
  g.fill();
  // the block with the car park
  box(C.lawn, -145, -175, 145, 156);
  box(C.yard, -LOT.width / 2, -LOT.depth / 2, LOT.width / 2, LOT.depth / 2);
  box(C.street, -ROAD.half, LOT.depth / 2, ROAD.half, STREET.z);
  box(C.house, SHOP.x - SHOP.width / 2, SHOP.front - SHOP.depth, SHOP.x + SHOP.width / 2, SHOP.front);
  for (const b of BUILDINGS) box(C.house, ...b.rect);
  for (const b of BLOCKS) {
    const [w, d] = b.side === 'e' || b.side === 'w' ? [b.d, b.w] : [b.w, b.d];
    box(C.house, b.x - w / 2, b.z - d / 2, b.x + w / 2, b.z + d / 2);
  }
  box(C.house, WASHING.x - WASHING.l / 2, WASHING.z - WASHING.w / 2, WASHING.x + WASHING.l / 2, WASHING.z + WASHING.w / 2);
  for (const k2 of [FUEL.shop, FUEL.wash]) box(C.house, k2.x - k2.w / 2, k2.z - k2.d / 2, k2.x + k2.w / 2, k2.z + k2.d / 2);
  return c;
}

const line = (g, points, width, color) => {
  g.beginPath();
  for (const p of points) g.lineTo(...p);
  g.lineWidth = width;
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = color;
  g.stroke();
};

/** Sign with a P, `r` = half its size. */
function sign(g, x, y, r) {
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(x - r - 1.5, y - r - 1.5, 2 * r + 3, 2 * r + 3, r * 0.4);
  g.fill();
  g.fillStyle = '#1b57b5';
  g.beginPath();
  g.roundRect(x - r, y - r, 2 * r, 2 * r, r * 0.3);
  g.fill();
  g.fillStyle = '#fff';
  g.font = `800 ${r * 1.8}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('P', x, y + r * 0.12);
}

function arrow(g, r) {
  g.beginPath();
  for (const [x, y] of [[0, -1.15], [0.8, 0.95], [0, 0.5], [-0.8, 0.95]]) g.lineTo(x * r, y * r);
  g.closePath();
  g.fillStyle = C.me;
  g.strokeStyle = '#14181d';
  g.lineWidth = r * 0.25;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
}

export class CityMap {
  /** @param canvas the small map @param fine a sharper picture for devices with enough memory */
  constructor(canvas, fine) {
    this.small = canvas;
    this.k = fine ? 2.2 : 1.6; // pixels per metre of the stored picture
    this.timer = 0;
  }

  get base() {
    return (this.picture ??= paint(this.k)); // painted when it is needed for the first time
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
    g.drawImage(this.base, TOWN.x0 - EDGE, TOWN.z0 - EDGE, W, H);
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
    const k = Math.min(w / W, h / H);
    const [ox, oy] = [(w - W * k) / 2, (h - H * k) / 2];
    this.view = { k, ox, oy };
    const at = (x, z) => [ox + (x - TOWN.x0 + EDGE) * k, oy + (z - TOWN.z0 + EDGE) * k];
    g.fillStyle = C.land;
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.base, ox, oy, W * k, H * k);
    if (route) {
      const pts = route.points.map((p) => at(...p));
      line(g, pts, 8, '#1d1a10');
      line(g, pts, 5, C.route);
    }
    const label = (text, x, y, size, weight = 700) => {
      g.font = `${weight} ${size}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(24,28,32,.85)';
      g.strokeText(text, x, y);
      g.fillStyle = '#fff';
      g.fillText(text, x, y);
    };
    const size = Math.max(11, Math.min(15, w / 44));
    for (const s of STREETS) {
      const name = s.name.replace(' улица', '');
      if (s.z !== undefined) label(name, ...at(s.z === -180 || s.z === 161 ? 75 : s.z === -10 ? 225 : -75, s.z), size, 600);
      else {
        g.save();
        g.translate(...at(s.x, s.x === 0 ? 365 : -95));
        g.rotate(-Math.PI / 2);
        label(name, 0, 0, size, 600);
        g.restore();
      }
    }
    const small = w < 460; // too small for the names of three neighbours
    for (const [text, x, z] of PLACES) if (!small || !/^Авто/.test(text)) label(text, ...at(x, z), size + 1, 800);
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
    const { k, ox, oy } = this.view;
    return [(clientX - r.left - ox) / k + TOWN.x0 - EDGE, (clientY - r.top - oy) / k + TOWN.z0 - EDGE];
  }
}
