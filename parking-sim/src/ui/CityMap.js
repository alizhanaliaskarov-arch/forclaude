// The map of the city: a small one that turns with the car, and a big one to choose a place on.
import { BLOCK, BUILDINGS, COAST, EDGES, HALF, ISLANDS, HIGH_PATHS, LAWNS, NODES, PARK_PATHS, PLAZA, POND, SALON, SEA_PATHS, STATIONS, STREETS, TOWN, TOWN2, TOWN3, TOWN4, TOWN5, TOWNS, WASHES, YARDS, blockOutline, notchRect, townOf } from '../city/plan.js';
import { FIELDS, MILL, VILLAGE_POND } from '../city/country.js';
import { DECKS } from '../city/decks.js';
import { FLYOVER, HIGHWAY, HILL_ROAD, LAKE, LAKE_ROAD, ROADS, SLIPS, TRACKS } from '../city/highway.js';
import { hillOutline } from '../city/LakeAndHill.js';
import { BLOCKS, LOT, ROAD, SHOP, STREET } from '../world/layout.js';

const EDGE = 40; // metres shown around the ring road
const FAR = TOWN2.x1 + 110; // how much of the sea is shown
/** The pictures the map is made of; `fine` = pixels per metre compared with the cities. */
const PIECES = [
  { x0: TOWN.x0 - EDGE, z0: TOWN.z0 - EDGE, x1: TOWN.x1 + EDGE, z1: TOWN.z1 + EDGE, fine: 1 },
  { x0: TOWN2.x0 - EDGE, z0: TOWN2.z0 - EDGE, x1: FAR, z1: TOWN2.z1 + EDGE, fine: 1 },
  { x0: TOWN3.x0 - EDGE, z0: TOWN3.z0 - EDGE, x1: TOWN3.x1 + EDGE, z1: TOWN3.z1 + EDGE, fine: 1 },
  { x0: TOWN4.x0 - EDGE, z0: TOWN4.z0 - EDGE, x1: TOWN4.x1 + EDGE, z1: TOWN4.z1 + EDGE, fine: 1 },
  { x0: TOWN5.x0 - 175, z0: TOWN5.z0 - 205, x1: TOWN.x1 + EDGE - 20, z1: TOWN.z0 - EDGE, fine: 0.9 },
  { x0: TOWN.x1 + EDGE - 20, z0: TOWN4.z0 - EDGE, x1: TOWN4.x0 - EDGE, z1: TOWN4.z1 + EDGE, fine: 0.7 },
  { x0: TOWN.x1 + EDGE, z0: TOWN4.z1 + EDGE, x1: TOWN2.x0 - EDGE, z1: TOWN3.z0 - EDGE, fine: 0.7 },
  { x0: TOWN.x1 + EDGE, z0: TOWN3.z0 - EDGE, x1: TOWN3.x0 - EDGE, z1: TOWN3.z1 + EDGE, fine: 0.7 },
  { x0: TOWN3.x1 + EDGE, z0: TOWN3.z0 - EDGE, x1: TOWN2.x0 - EDGE, z1: TOWN3.z1 + EDGE, fine: 0.7 },
];
const ALL = { x0: PIECES[4].x0, z0: PIECES[4].z0, x1: FAR, z1: PIECES[2].z1 };
/** What the big map can show. */
export const VIEWS = [...TOWNS.map((t) => t.name), 'Вся карта'];
const C = { land: '#2b3a2c', block: '#50555a', lawn: '#3f5a3c', street: '#9ea2a5', house: '#c9c3b4', water: '#4f8fae', path: '#8a8f86', sand: '#b7a47b', hill: '#3a4c36', yard: '#83878b', wheat: '#a8935a', sunflowers: '#b39a35', potatoes: '#5a5a38', stubble: '#8f8250', route: '#ffc928', me: '#ffffff' };
const FONT = '"Sofia Sans Condensed", "Arial Narrow", Arial, sans-serif';
const { W2: FUEL, A2: FUEL2, M3: FUEL3, R2: FUEL4, V8: FUEL5 } = STATIONS;
const PLACES = [
  [['Супермаркет', SHOP.x, SHOP.front - SHOP.depth / 2], ['Заправка', FUEL.x - 30, FUEL.z - 12], ['Автосервис', FUEL.x - 62, FUEL.z + 26], ['Автомойка', WASHES[0].x, WASHES[0].z + 13], ['Паркинг', 271, 98], ['Офисы', 225, 60], ['Парк', 60, 335], ['Торговый центр', 225, 385]],
  [['Автомойка', WASHES[1].x - 4, WASHES[1].z + 12], ['Заправка', FUEL2.x - 22, FUEL2.z - 12], ['Автосервис', FUEL2.x - 40, FUEL2.z + 26], ['Гостиница «Маяк»', 1725, -92], ['Гостиница «Прибой»', 1725, 192], ['Парк', 1725, 60], ['Маяк', 1862, 28], ['Море', 1862, 200]],
  [['Башня «Игла»', 835, 445], ['Заправка', FUEL3.x - 22, FUEL3.z - 12], ['Автосервис', FUEL3.x - 40, FUEL3.z + 26], ['Автосалон', SALON.x, SALON.z + 6], ['Паркинг', 925, 340], ['«Меридиан»', 980, 290], ['Парк', 733, 420], ['Магазины', 835, 540], ['Башни «Север»', 692, 284]],
  [['Электростанция', 835, -462], ['Нефтебаза', 700, -462], ['Контейнеры', 962, -474], ['Склады', 690, -312], ['Завод «Маяк»', 835, -326], ['Бетонный завод', 938, -300], ['Заправка', FUEL4.x - 14, FUEL4.z - 12], ['Автосервис', FUEL4.x - 40, FUEL4.z + 26]],
  [['Магазин и клуб', -141, -527], ['Заправка', FUEL5.x - 40, FUEL5.z - 8], ['Автосервис', FUEL5.x - 46, FUEL5.z + 26], ['Ферма', 32, -494], ['Мельница', MILL.x + 18, MILL.z + 14], ['Пруд', VILLAGE_POND.x, VILLAGE_POND.z + 28]],
  [],
];

function paint({ x0: left, z0: top, x1: right, z1: low, fine }, k0) {
  const k = k0 * fine;
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round((right - left) * k), Math.round((low - top) * k)];
  const g = c.getContext('2d');
  g.scale(k, k);
  g.translate(-left, -top);
  const box = (color, x0, z0, x1, z1) => {
    g.fillStyle = color;
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
  };
  box(C.land, left, top, right, low);
  box(C.sand, COAST.walk, top, COAST.water, low);
  box(C.water, COAST.water, top, right, low);
  box(C.block, TOWN2.x1, TOWN2.z0 - 8, COAST.walk, TOWN2.z1 + 8);
  box(C.path, COAST.walk, 6.8, 1866, 13.2);
  for (const r of SLIPS) line(g, Array.from({ length: 41 }, (_, i) => r.at((r.length * i) / 40)).map((p) => [p.x, p.z]), 2 * r.edge, C.street);
  for (const { rect, crop } of FIELDS) box(C[crop], ...rect);
  for (const r of TRACKS) line(g, Array.from({ length: 61 }, (_, i) => r.at((r.length * i) / 60)).map((p) => [p.x, p.z]), 2 * HALF, C.street);
  g.strokeStyle = C.street;
  g.lineWidth = 2 * HALF;
  g.lineCap = 'round';
  for (const e of EDGES) {
    if (e.highway) continue;
    g.beginPath();
    g.moveTo(NODES[e.a].x, NODES[e.a].z);
    g.lineTo(NODES[e.b].x, NODES[e.b].z);
    g.stroke();
  }
  g.fillStyle = C.hill;
  g.beginPath();
  for (const p of hillOutline()) g.lineTo(...p);
  g.fill();
  g.fillStyle = C.water;
  g.beginPath();
  g.ellipse(LAKE.x, LAKE.z, LAKE.a, LAKE.b, 0, 0, Math.PI * 2);
  g.fill();
  for (const r of ROADS) {
    const part = (s0, s1) => Array.from({ length: 81 }, (_, i) => r.at(s0 + ((s1 - s0) * i) / 80)).map((p) => [p.x, p.z]);
    line(g, part(0, r.length), 2 * r.edge, C.street);
    line(g, part(0, r.length), 1, C.block);
    if (r.tunnel) { // pale, for it runs under the hill
      g.globalAlpha = 0.55;
      line(g, part(r.tunnel[0] + 9, r.tunnel[1] - 9), 2 * r.edge, C.hill);
      g.globalAlpha = 1;
    }
  }
  for (const [w, color] of [[2 * FLYOVER.edge + 4, C.block], [2 * FLYOVER.edge, C.street]]) line(g, FLYOVER.bridge.map((s) => FLYOVER.at(s)).map((p) => [p.x, p.z]), w, color); // over the highway
  for (const [id, b] of Object.entries(BLOCK)) {
    g.beginPath();
    for (const p of blockOutline(b)) g.lineTo(...p);
    g.closePath();
    g.fillStyle = b.rural ? C.lawn : C.block;
    g.fill();
    if (YARDS[id]) box(C.yard, ...YARDS[id]);
    for (const n of b.notches) if (!n.count) box(C.yard, ...notchRect(b, n));
    for (const r of LAWNS[id] || []) box(C.lawn, ...r);
  }
  for (const i of ISLANDS) box(C.lawn, i.x - i.halfW, i.z - i.halfL, i.x + i.halfW, i.z + i.halfL);
  for (const r of [...PARK_PATHS(), ...SEA_PATHS, ...HIGH_PATHS]) box(C.path, ...r);
  for (const [color, x, z, a, b] of [[C.water, POND.x, POND.z, POND.a, POND.b], [C.water, VILLAGE_POND.x, VILLAGE_POND.z, VILLAGE_POND.a, VILLAGE_POND.b], [C.house, MILL.x, MILL.z, 5, 5], [C.path, PLAZA.x, PLAZA.z, PLAZA.r, PLAZA.r], [C.water, PLAZA.x, PLAZA.z, 3, 3], [C.block, 1877, 10, 8, 8], [C.house, 1877, 10, 3, 3]]) {
    g.beginPath();
    g.ellipse(x, z, a, b, 0, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  // the block with the car park
  box(C.lawn, -145, -175, 145, 156);
  box(C.yard, -LOT.width / 2, -LOT.depth / 2, LOT.width / 2, LOT.depth / 2);
  box(C.street, -ROAD.half, LOT.depth / 2, ROAD.half, STREET.z);
  box(C.house, SHOP.x - SHOP.width / 2, SHOP.front - SHOP.depth, SHOP.x + SHOP.width / 2, SHOP.front);
  for (const b of BUILDINGS) {
    if (!b.round) {
      box(C.house, ...b.rect);
      continue;
    }
    g.fillStyle = C.house;
    g.beginPath();
    g.arc(b.x, b.z, b.w / 2, 0, Math.PI * 2);
    g.fill();
  }
  for (const b of BLOCKS) {
    const [w, d] = b.side === 'e' || b.side === 'w' ? [b.d, b.w] : [b.w, b.d];
    box(C.house, b.x - w / 2, b.z - d / 2, b.x + w / 2, b.z + d / 2);
  }
  for (const { x, z, l, w } of WASHES) box(C.house, x - l / 2, z - w / 2, x + l / 2, z + w / 2);
  for (const { rect: [x0, z0, x1, z1] } of DECKS) {
    box('#6f8fb5', x0, z0, x1, z1);
    sign(g, (x0 + x1) / 2, (z0 + z1) / 2, 7);
  }
  for (const k2 of [FUEL.shop, FUEL.wash, FUEL2.shop, FUEL2.wash, FUEL3.shop, FUEL3.wash, FUEL4.shop, FUEL4.wash, FUEL5.shop, FUEL5.wash]) box(C.house, k2.x - k2.w / 2, k2.z - k2.d / 2, k2.x + k2.w / 2, k2.z + k2.d / 2);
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
    this.pictures = [];
    this.shown = 0; // see VIEWS
  }

  /** Draws the pieces that touch an area; each is painted when it is needed for the first time. */
  ground2d(g, { x0, z0, x1, z1 }) {
    PIECES.forEach((p, i) => {
      if (p.x0 > x1 || p.x1 < x0 || p.z0 > z1 || p.z1 < z0) return;
      g.drawImage((this.pictures[i] ??= paint(p, this.k)), p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0);
    });
  }

  /** The big map opens with the city the car is in. */
  center(me) {
    this.shown = townOf(me.x, me.z);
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
    this.ground2d(g, { x0: me.x - 190, z0: me.z - 190, x1: me.x + 190, z1: me.z + 190 });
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
    const area = this.shown < TOWNS.length ? PIECES[this.shown] : ALL;
    const [W, H] = [area.x1 - area.x0, area.z1 - area.z0];
    const k = Math.min(w / W, h / H);
    const [ox, oy] = [(w - W * k) / 2, (h - H * k) / 2];
    this.view = { k, ox, oy, area };
    const at = (x, z) => [ox + (x - area.x0) * k, oy + (z - area.z0) * k];
    g.fillStyle = C.land;
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.save();
    g.translate(...at(0, 0));
    g.scale(k, k);
    // the sea and its beach go on beyond the pictures
    const [far, high, deep] = [area.x1 + w / k, area.z0 - h / k, 3 * (h / k)];
    for (const [color, x] of [[C.sand, COAST.walk], [C.water, COAST.water]]) {
      g.fillStyle = color;
      g.fillRect(x, high, far - x, deep);
    }
    this.ground2d(g, { x0: area.x0 - ox / k, z0: area.z0 - oy / k, x1: area.x1 + ox / k, z1: area.z1 + oy / k });
    g.restore();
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
    if (area === ALL) {
      TOWNS.forEach((t) => label(t.name, ...at((t.x0 + t.x1) / 2, t.z0 - 55), size + 3, 800));
      label(HIGHWAY.name, ...at(850, 120), size, 600);
      if (w > 600) label(LAKE_ROAD.name, ...at(470, 540), size - 1, 600);
      if (w > 600) label(HILL_ROAD.name, ...at(1215, 390), size - 1, 600);
    } else {
      for (const [text, x, z] of [
        [['Шоссе, Белая Бухта', 278, 143], ['Мост, Сити', 292, 282], ['Сосновка', -150, -207]],
        [['Шоссе, Громов', 1408, 30], ['Тоннель, Сити', 1408, 170]],
        [['Мост, Громов', 652, 362], ['Тоннель, Бухта', 1018, 362], ['Шоссе, Промзона', 900, 222]],
        [['Шоссе, Сити', 900, -218], ['Сосновка', 636, -396]],
        [['Громов', -150, -228], ['Промзона', 285, -548]],
      ][this.shown]) label(text, ...at(x, z), size - 1, 600);
    }
    for (const s of STREETS) {
      if (area === ALL || s.town !== this.shown) continue;
      const name = s.name.replace(' улица', '');
      if (s.z !== undefined) label(name, ...at(s.town === 4 ? (s.z === -620 ? -105 : -228) : s.town > 1 ? 965 : s.town ? 1595 : s.z === -180 || s.z === 161 ? 75 : s.z === -10 ? 225 : -75, s.z), size, 600);
      else {
        g.save();
        g.translate(...at(s.x, s.town === 4 ? -580 : s.town === 3 ? -447 : s.town === 2 ? 575 : s.town ? (s.x === 1400 ? 215 : -60) : s.x === 0 ? 365 : -95));
        g.rotate(-Math.PI / 2);
        label(name, 0, 0, size, 600);
        g.restore();
      }
    }
    const small = w < 460; // too small for the names of three neighbours
    for (const [text, x, z] of PLACES[this.shown]) if (!small || !/^Авто(сервис|мойка)/.test(text)) label(text, ...at(x, z), size + 1, 800);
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
