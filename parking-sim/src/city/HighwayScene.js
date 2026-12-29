// The highways as one sees them: asphalt, lines, barriers, lamps, signs above the road, a footbridge.
// The big bridge over the lake and the tunnel are in LakeAndHill.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sweep, worldUV } from '../world/geometry.js';
import { streetUV } from '../world/groundMaps.js';
import { PAINT_Y } from '../world/Paving.js';
import { share } from '../world/ambience.js';
import { mulberry32 } from '../world/random.js';
import { BOX, STOP_LINE } from './plan.js';
import { CROSS, FLYOVER, HIGHWAY, HILL_ROAD, LAKE_ROAD, ROADS, SLIPS, landAt, nearHighway, onLake } from './highway.js';

const BARRIER = [[-0.3, 0], [-0.24, 0.09], [-0.11, 0.34], [-0.085, 0.82], [0.085, 0.82], [0.11, 0.34], [0.24, 0.09], [0.3, 0]];
const BEAM = [[-0.05, 0.44], [-0.09, 0.52], [-0.05, 0.6], [-0.09, 0.68], [-0.05, 0.76], [0.05, 0.76], [0.05, 0.44], [-0.05, 0.44]];
const RAILS = 28; // from the junctions
const BRIDGE = { s: 250, deck: 5.7, width: 9, reach: 15.5, foot: 66 };

/** Rows of points `q` metres beside the middle line. */
export const beside = (road, q, s0, s1, step = 4) => {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = road.at(s0 + ((s1 - s0) * i) / n, q);
    return [p.x, p.z];
  });
};

/** Puts something that was built on level ground onto its road, however high that is. */
export function raise(road, g) {
  if (!road.bridge) return g;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + road.y(road.near(p.getX(i), p.getZ(i)).s));
  g.computeVertexNormals();
  return g;
}

/** A level strip from q0 to q1. */
export function strip(road, q0, q1, s0, s1, y, step = 8) {
  const [a, b] = [beside(road, q0, s0, s1, step), beside(road, q1, s0, s1, step)];
  const pos = [];
  for (let i = 1; i < a.length; i++) {
    const quad = [a[i - 1], b[i - 1], b[i], a[i - 1], b[i], a[i]];
    for (const [x, z] of quad) pos.push(x, y, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return raise(road, g);
}

/** What the wheels roll on. */
export function roadSolids(paving, road, s0, s1) {
  const step = road.bridge ? 4 : 10;
  for (let s = s0; s < s1; s += step) {
    if (road.y(s) || road.y(s + step)) {
      // a wedge from one height to the next, wider at the foot where it stands on the ground
      const points = [s, Math.min(s1, s + step + 0.05)].flatMap((at) => [-1, 1].flatMap((k) => {
        const y = road.y(at);
        const high = at > road.bridge[0] && at < road.bridge[1];
        const [top, foot] = [road.at(at, k * (road.edge + 0.6)), road.at(at, k * (road.edge + 0.6 + (high ? 0 : 1.7 * y)))];
        return [top.x, y, top.z, foot.x, high ? y - 0.8 : -0.4, foot.z];
      }));
      paving.solids.push({ type: 'hull', points: new Float32Array(points), x: 0, z: 0, low: true });
      continue;
    }
    const p = road.at(s + step / 2);
    paving.solids.push({ type: 'box', x: p.x, z: p.z, w: 2 * road.edge, d: step + 1.2, h: 1, y: -1, rot: p.yaw });
  }
}

/** Everything flat, laid with the same materials as the streets. @returns soil for the lawn */
export function buildHighwayGround(paving, road) {
  const L = road.length;
  const [s0, s1] = [BOX, L - BOX];
  const fine = road.bridge ? 4 : 8;
  for (const k of [-1, 1]) {
    for (const [a, b] of [[0, 0.9], [0.9, 4.3], [4.3, 7.7], [7.7, road.edge]]) {
      const g = strip(road, k > 0 ? a : -b, k > 0 ? b : -a, s0, s1, 0, fine);
      const p = g.attributes.position;
      const wear = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const { s, q } = road.near(p.getX(i), p.getZ(i));
        g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
        const across = Math.max(-5.8, Math.min(5.8, (Math.abs(q) - 4.3) * 1.47)); // the wheels run where the lanes are
        wear.set(streetUV(s, across), i * 2);
      }
      g.setAttribute('aWear', new THREE.BufferAttribute(wear, 2));
      paving.add('asphalt', g);
    }
  }
  roadSolids(paving, road, s0, s1);
  for (let s = 40, i = 0; s < L - 40; s += 23, i++) {
    const p = road.at(s, [4.4, -5.2, 6.2, -3.4][i % 4]);
    if (!p.y) paving.age([p.x - 2.6, p.z - 2.6, p.x + 2.6, p.z + 2.6], 60);
  }
  const paint = (q, w, a, b) => paving.add('white', worldUV(strip(road, q - w / 2, q + w / 2, a, b, PAINT_Y, Math.min(6, fine)), 2.3));
  const [m0, m1] = [STOP_LINE + 0.4, L - STOP_LINE - 0.4];
  const D = L > 600 ? 80 : 50;
  for (const k of [-1, 1]) {
    for (const [a, b] of openEdge(road, k, BOX + 6, L - BOX - 6)) paint(k * 7.75, 0.16, a, b);
    paint(k * 0.95, 0.16, m0, m1);
    // dashes between the lanes; before the junctions nobody changes over any more
    for (let s = D; s < L - D; s += 12) paint(k * 4.3, 0.14, s, s + 5);
    paint(k * 4.3, 0.14, k > 0 ? L - D + 4 : BOX + 6, k > 0 ? m1 : D - 4);
    paint(k * 4.3, 0.14, k > 0 ? BOX + 6 : L - D + 4, k > 0 ? D - 4 : L - BOX - 6);
  }
  return road === HIGHWAY ? slopes() : [];
}

/** The parts of a road's edge, right (k = 1) or left, where no slip road leaves or joins: [[from, to], ...]. */
function openEdge(road, k, s0, s1, more = 0) {
  if (road !== HIGHWAY) return [[s0, s1]];
  const cuts = SLIPS.filter((r) => r.k === k).map((r) => {
    let o = 60; // until there is room for a line and a rail between them
    for (; o < r.length; o++) {
      const p = r.at(r.place(o), -k * r.edge);
      if (HIGHWAY.near(p.x, p.z).q * k > HIGHWAY.edge) break;
    }
    const p = r.at(r.place(o + more));
    return [r.meets, HIGHWAY.near(p.x, p.z).s].sort((a, b) => a - b);
  }).sort((a, b) => a[0] - b[0]);
  const out = [];
  let from = s0;
  for (const [a, b] of cuts) {
    out.push([from, a]);
    from = b;
  }
  return [...out, [from, s1]];
}

const bridgeFrame = () => {
  const p = HIGHWAY.at(BRIDGE.s);
  const [f, r] = [[Math.sin(p.yaw), Math.cos(p.yaw)], [-Math.cos(p.yaw), Math.sin(p.yaw)]];
  return { ...p, at: (along, q) => [p.x + f[0] * along + r[0] * q, p.z + f[1] * along + r[1] * q] };
};

/** The banks that carry the road to the bridge, as [x, y, z] corners: near end, far end. */
function banks() {
  const { at } = bridgeFrame();
  const w = BRIDGE.width / 2 + 0.6;
  const h = BRIDGE.deck + 0.55;
  return [-1, 1].map((k) => {
    const c = (along, q, y) => {
      const [x, z] = at(along, k * q);
      return [x, y, z];
    };
    const near = BRIDGE.reach;
    return { k, top: [c(-w, near, h), c(w, near, h), c(w, BRIDGE.foot, -0.1), c(-w, BRIDGE.foot, -0.1)], base: [c(-w - 9, near - 3, -0.1), c(w + 9, near - 3, -0.1), c(w + 0.6, BRIDGE.foot, -0.1), c(-w - 0.6, BRIDGE.foot, -0.1)] };
  });
}

function slopes() {
  return banks().map(({ k, top: t, base: b }) => {
    const pos = [];
    const quad = (p, q, r, s) => pos.push(...(k > 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r]).flat());
    quad(t[0], t[3], t[2], t[1]);
    quad(b[0], t[0], t[1], b[1]);
    quad(b[1], t[1], t[2], b[2]);
    quad(b[3], t[3], t[0], b[0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : [pos[i] / 10, pos[i + 2] / 10])), 2));
    g.computeVertexNormals();
    return g;
  });
}

// ---------------------------------------------------------------- the panels
const [CW, CH] = [512, 256];
const GREEN = '#0c6b41';
const PANELS = ['far2', 'lanes2', 'far1', 'lanes1', 'town2', 'town1', 'hotelA', 'hotelB', 'lakeEast', 'lakeWest', 'hillEast', 'hillWest', 'town3', 'lake', 'tunnel', 'exitEast', 'exitWest', 'soonEast', 'soonWest', 'town4', 'town5', 'toVillage', 'toWorks', 'spare'];
const ROWS = 12;

function panelAtlas(anisotropy) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [1024, ROWS * CH];
  const g = c.getContext('2d');
  const font = (size, weight = 700) => (g.font = `${weight} ${size}px "Arial Narrow", Arial, sans-serif`);
  const text = (t, x, y, size, color = '#fff', align = 'left', width = 480) => {
    font(size);
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(t, x, y, width);
  };
  const plate = (color, rim) => {
    g.fillStyle = rim;
    g.fillRect(0, 0, CW, CH);
    g.fillStyle = color;
    g.fillRect(10, 10, CW - 20, CH - 20);
  };
  /** An arrow up, or one that turns; (x, y) = its foot. */
  const arrow = (x, y, turn = 0) => {
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 17;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - (turn ? 62 : 80));
    if (turn) g.lineTo(x + turn * 34, y - 62);
    g.stroke();
    g.beginPath();
    const tip = turn ? [[x + turn * 72, y - 62], [x + turn * 30, y - 92], [x + turn * 30, y - 32]] : [[x, y - 122], [x - 32, y - 74], [x + 32, y - 74]];
    tip.forEach((p) => g.lineTo(...p));
    g.closePath();
    g.fill();
  };
  const far = (name, note) => {
    plate(GREEN, '#fff');
    arrow(66, 200);
    text(name, 128, 92, 70, '#fff', 'left', 360);
    text(note, 128, 174, 46, '#fff', 'left', 360);
  };
  const lanes = (left, right) => {
    plate(GREEN, '#fff');
    g.fillStyle = '#fff';
    g.fillRect(CW / 2 - 3, 24, 6, CH - 48);
    text(left, CW / 4, 56, 42, '#fff', 'center', 226);
    arrow(CW / 4 + 26, 220, -1);
    text(right, (CW * 3) / 4, 56, 42, '#fff', 'center', 226);
    arrow((CW * 3) / 4, 226);
  };
  const exit = (first, second, note) => {
    plate(GREEN, '#fff');
    text(first, 34, 66, 66, '#fff', 'left', 340);
    text(second, 34, 138, 66, '#fff', 'left', 340);
    text(note, 34, 206, 42, '#ffd34d', 'left', 340);
    arrow(400, 206, 1);
  };
  const entry = (name) => {
    plate('#f4f4f0', '#16181a');
    text(name, CW / 2, CH / 2 + 4, 82, '#16181a', 'center', 450);
  };
  const hotel = (name) => hotelLike('Гостиница', name);
  const hotelLike = (kind, name) => {
    g.fillStyle = '#1b57b5';
    g.fillRect(0, 0, CW, CH);
    text(kind, CW / 2, 74, 62, '#f6f2e6', 'center', 460);
    text(name, CW / 2, 168, 104, '#ffd34d', 'center', 460);
  };
  const draw = {
    far2: () => far('Белая Бухта', '1 км, к морю'),
    lanes2: () => lanes('Лимонная', 'Набережная'),
    far1: () => far('Громов', '1 км, центр'),
    lanes1: () => lanes('Южная', 'Магазинная'),
    town2: () => entry('Белая Бухта'),
    town1: () => entry('Громов'),
    hotelA: () => hotel('МАЯК'),
    hotelB: () => hotel('ПРИБОЙ'),
    lakeEast: () => far('Сити', '300 м, мост'),
    lakeWest: () => far('Громов', '300 м, мост'),
    hillEast: () => far('Белая Бухта', '400 м, тоннель'),
    hillWest: () => far('Сити', '400 м, тоннель'),
    town3: () => entry('Сити'),
    lake: () => hotelLike('Озеро', 'ТИХОЕ'),
    tunnel: () => hotelLike('Тоннель', 'КАМЕННЫЙ'),
    exitEast: () => exit('Сити', 'Промзона', 'ВЫЕЗД'),
    exitWest: () => exit('Промзона', 'Сити', 'ВЫЕЗД'),
    soonEast: () => exit('Сити', 'Промзона', 'через 100 м'),
    soonWest: () => exit('Промзона', 'Сити', 'через 100 м'),
    town4: () => entry('Промзона'),
    town5: () => entry('Сосновка'),
    toVillage: () => far('Сосновка', 'деревня'),
    toWorks: () => far('Промзона', '700 м, лес'),
    spare: () => {},
  };
  PANELS.forEach((name, i) => {
    g.save();
    g.translate((i % 2) * CW, Math.floor(i / 2) * CH);
    draw[name]();
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

/** Big signs with words. They reflect the headlights, so at night they are bright. */
export class Panels {
  constructor(anisotropy) {
    this.material = new THREE.MeshStandardMaterial({ map: panelAtlas(anisotropy), roughness: 0.5 });
    this.material.onBeforeCompile = (sh) => {
      share(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.55 * uNight;');
    };
    this.parts = [];
  }

  /** @param yaw where it looks */
  add(name, x, y, z, w, h, yaw) {
    const i = PANELS.indexOf(name);
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setXY(k, ((i % 2) + uv.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - uv.getY(k)) / ROWS);
    g.rotateY(yaw);
    g.translate(x, y, z);
    this.parts.push(g);
  }

  mesh() {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), this.material);
    mesh.name = 'panels';
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

/** Things that stand by a road. @param props Props, already writing into the batches of this road */
export function furnishHighway(props, panels, road) {
  const L = road.length;
  const { matte, metal } = props.b;
  const { solids } = props;
  const [s0, s1] = [RAILS, L - RAILS];
  matte.add(raise(road, sweep(beside(road, 0, s0, s1), BARRIER)), 0xb9b7b0);
  for (const s of [s0, s1]) {
    const p = road.at(s);
    matte.box(0xffc928, p.x, 0, p.z, 0.62, 0.84, 0.5, p.yaw);
    matte.box(0x1b1d20, p.x, 0.36, p.z, 0.64, 0.2, 0.52, p.yaw);
  }
  for (const k of [-1, 1]) {
    const parts = openEdge(road, k, s0, s1, 14);
    for (const [a, b] of parts) metal.add(raise(road, sweep(beside(road, k * road.rail, a, b), BEAM)), 0xaab0b5);
    for (let s = s0; s <= s1; s += 4) {
      if (!parts.some(([a, b]) => s >= a && s <= b)) continue;
      const p = road.at(s, k * (road.rail + 0.1));
      metal.box(0x8f959b, p.x, p.y - 0.06, p.z, 0.1, 0.78, 0.14, p.yaw);
      if (Math.round(s) % 24 < 4) matte.box(k > 0 ? 0xffe9c0 : 0xc3202a, p.x - k * -Math.cos(p.yaw) * 0.12, p.y + 0.8, p.z - k * Math.sin(p.yaw) * 0.12, 0.1, 0.09, 0.04, p.yaw);
    }
  }
  for (const [q, w, from, to] of [[0, 0.5, s0, s1], ...[1, -1].flatMap((k) => openEdge(road, k, s0, s1, 14).map(([a, b]) => [k * road.rail, 0.24, a, b]))]) {
    const n = Math.ceil((to - from) / (road.bridge ? 3 : 9));
    for (let i = 0; i < n; i++) {
      const [a, b] = [road.at(from + ((to - from) * i) / n, q), road.at(from + ((to - from) * (i + 1)) / n, q)];
      solids.push({ type: 'box', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w, d: Math.hypot(b.x - a.x, b.z - a.z) + 0.1, h: 0.84, y: (a.y + b.y) / 2, rot: Math.atan2(b.x - a.x, b.z - a.z) });
    }
  }
  for (let s = 52; s < L - 40; s += 41) {
    if (road === HIGHWAY && Math.abs(s - BRIDGE.s) < 9) continue;
    if (road === HIGHWAY && Math.abs(s - CROSS.s) < 9) continue; // the flyover
    if (road.tunnel && s > road.tunnel[0] - 12 && s < road.tunnel[1] + 12) continue;
    if (road.bridge && Math.abs(s - L / 2) < 9) continue;
    const p = road.at(s);
    const r = [-Math.cos(p.yaw), Math.sin(p.yaw)];
    props.lamp(p.x, p.z, p.y + 0.02, [r, [-r[0], -r[1]]], 9.5);
  }

  // signs over the road, for one direction each; k = +1 on the way to the second city
  const gantry = (s, k, name) => {
    const p = road.at(s);
    const face = p.yaw + (k > 0 ? Math.PI : 0);
    const at = (q) => road.at(s, k * q);
    const [foot, tip] = [at(road.rail + 1.1), at(0.9)];
    metal.pole(0x6d757c, foot.x, -0.06, foot.z, 0.17, 7.9, 12, 0.14);
    for (const y of [5.9, 7.5]) metal.bar(0x6d757c, [foot.x, y, foot.z], [tip.x, y, tip.z], 0.07, 8);
    for (let q = 1.4; q < 9; q += 1.55) {
      const [a, b] = [at(q), at(q + 1.55)];
      metal.bar(0x6d757c, [a.x, 5.9, a.z], [b.x, 7.5, b.z], 0.035, 5);
    }
    const mid = at(4.3);
    const [fx, fz] = [Math.sin(face), Math.cos(face)];
    matte.box(0x5a6066, mid.x + fx * 0.12, 5.2, mid.z + fz * 0.12, 6.4, 3.2, 0.06, face);
    panels.add(name, mid.x + fx * 0.17, 6.8, mid.z + fz * 0.17, 6.3, 3.1, face);
    solids.push({ type: 'pole', x: foot.x, z: foot.z, r: 0.18, h: 7.9 });
  };
  const main = road === HIGHWAY;
  const [there, back] = main ? ['far2', 'far1'] : road === LAKE_ROAD ? ['lakeEast', 'lakeWest'] : ['hillEast', 'hillWest'];
  gantry(main ? 96 : 37, 1, there);
  gantry(L - (main ? 96 : 37), -1, back);
  if (main) {
    gantry(SLIPS[0].meets - 62, 1, 'soonEast');
    gantry(SLIPS[2].meets + 50, -1, 'soonWest');
    gantry(L - 150, 1, 'lanes2');
    gantry(150, -1, 'lanes1');
  }
  const small = (s, k, draw) => {
    const p = road.at(s, k * (road.rail + 0.8));
    draw(p, p.yaw + (k > 0 ? Math.PI : 0));
  };
  for (const [s, k, name] of main ? [[62, 1, 'speed90'], [L - 62, -1, 'speed90'], [L - 172, 1, 'speed60'], [205, -1, 'speed60']] : [[52, 1, 'speed60'], [L - 52, -1, 'speed60']]) small(s, k, (p, face) => props.sign(name, p.x, p.z, face, { y: p.y - 0.06, size: 0.9, h: 2 }));
  for (const [s, k, name] of main ? [[L - 66, 1, 'town2'], [66, -1, 'town1']] : [[L - 34, 1, road === LAKE_ROAD ? 'town3' : 'town2'], [34, -1, road === LAKE_ROAD ? 'town1' : 'town3']]) {
    small(s, k, (p, face) => {
      const [ux, uz] = [Math.cos(face), -Math.sin(face)];
      for (const e of [-1, 1]) metal.pole(0x8f959b, p.x + ux * e * 0.9, -0.06, p.z + uz * e * 0.9, 0.04, 2.9, 8);
      matte.box(0x5a6066, p.x + Math.sin(face) * 0.06, 1.75, p.z + Math.cos(face) * 0.06, 2.5, 1.25, 0.04, face);
      panels.add(name, p.x + Math.sin(face) * 0.09, 2.375, p.z + Math.cos(face) * 0.09, 2.46, 1.22, face);
      solids.push({ type: 'pole', x: p.x, z: p.z, r: 0.1, h: 2.5 });
    });
  }

  if (main) footbridge(props);
}

function footbridge({ b: { matte, metal }, solids }) {
  const { yaw, at } = bridgeFrame();
  const { deck, width, reach } = BRIDGE;
  const [x, z] = at(0, 0);
  const across = 2 * reach + 1;
  // yaw looks along the highway; the deck lies across it
  matte.box(0xa9a69e, x, deck, z, across, 0.55, width, yaw);
  matte.box(0x55575a, x, deck + 0.55, z, across + 1, 0.03, width - 1.4, yaw);
  for (const e of [-1, 1]) {
    const [px, pz] = at(e * (width / 2 - 0.15), 0);
    matte.box(0xbab7ae, px, deck - 0.35, pz, across, 1.25, 0.3, yaw);
    const [qx, qz] = at(e * (width / 2 - 0.15), 0);
    metal.box(0x3f6f8f, qx, deck + 1.75, qz, across, 0.07, 0.07, yaw);
    for (let q = -reach; q <= reach; q += 1.9) {
      const [rx, rz] = at(e * (width / 2 - 0.15), q);
      metal.box(0x3f6f8f, rx, deck + 0.9, rz, 0.06, 0.86, 0.06, yaw);
    }
    for (const q of [-10.9, 10.9]) {
      const [cx, cz] = at(e * 2.6, q);
      matte.pole(0xa9a69e, cx, -0.06, cz, 0.42, deck + 0.06, 16);
      solids.push({ type: 'pole', x: cx, z: cz, r: 0.42, h: deck });
    }
    const [cx, cz] = at(e * 2.6, 0);
    matte.pole(0xa9a69e, cx, 0, cz, 0.24, deck, 12);
    solids.push({ type: 'pole', x: cx, z: cz, r: 0.24, h: deck });
  }
  for (const q of [-10.9, 0, 10.9]) {
    const [cx, cz] = at(0, q);
    matte.box(0xa9a69e, cx, deck - 0.5, cz, 0.8, 0.5, width - 1.2, yaw);
  }
  solids.push({ type: 'box', x, z, w: across, d: width, h: 1, y: deck, rot: yaw });
  for (const { top, base } of banks()) solids.push({ type: 'hull', points: new Float32Array([...top, ...base].flat()), x: 0, z: 0, kind: 'object' });
}

/** Trees beside the roads and on the hill: {x, z, y?, h, crown, tall?}. @param share 0..1 */
export function roadsideTrees(share) {
  const rnd = mulberry32(9009);
  const { at } = bridgeFrame();
  const mid = at(0, 0);
  const out = [];
  const plant = (road, count, from, reach) => {
    const goal = out.length + Math.round(count * share);
    for (let k = 0; out.length < goal && k < count * 20; k++) {
      const p = road.at(from + rnd() * (road.length - 2 * from), (rnd() < 0.5 ? -1 : 1) * (14.5 + rnd() ** 1.6 * reach));
      if (Math.hypot(p.x - mid[0], p.z - mid[1]) < 72 && Math.abs((p.x - mid[0]) * Math.sin(p.yaw) + (p.z - mid[1]) * Math.cos(p.yaw)) < 19) continue;
      if (nearHighway(p.x, p.z, 4.2) || LAKE_ROAD.covers(p.x, p.z, 11.2) || (FLYOVER.covers(p.x, p.z, 15) && FLYOVER.y(FLYOVER.near(p.x, p.z).s) > 0.1) || onLake(p.x, p.z, 4) || out.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 5)) continue;
      if (p.x < 330 || p.x > 1368 || (p.x > 610 && p.x < 1060 && p.z > 220)) continue;
      const y = landAt(p.x, p.z);
      const tall = rnd() < 0.35;
      out.push(tall ? { x: p.x, z: p.z, y: y - 0.1, h: 2.4 + rnd() * 1.4, crown: 1.2 + rnd() * 0.5, tall } : { x: p.x, z: p.z, y: y - 0.1, h: 3 + rnd() * 3, crown: 1.9 + rnd() * 1.5 });
    }
  };
  plant(HIGHWAY, 260, 60, 52);
  plant(LAKE_ROAD, 90, 40, 60);
  plant(HILL_ROAD, 210, 40, 66);
  return out;
}
