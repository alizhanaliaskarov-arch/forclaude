// The multi-storey car parks as one sees them: concrete floors and ramps, painted places, fins on
// the front, stairs in a glass tower. What is where comes from decks.js.
import * as THREE from 'three';
import { Batch, worldUV } from '../world/geometry.js';
import { fractalNoise, makeCanvas } from '../world/textures.js';
import { ARROW, TURN_ARROW } from '../world/Roads.js';
import { shine } from '../world/ambience.js';
import { TONES } from './Boards.js';
import { A, BENDS, COLUMNS, COLUMN_ROWS, D, DECKS, FLOOR, H, OPEN, RAMP, SLAB, STALL, WALL, climb } from './decks.js';

const CONCRETE = 0xb9b6ae;
const FLOOR_TONE = 0x9d9b95;
const PAINT = 0.006;
const LAMP_Y = H - SLAB - 0.05;

function concrete(anisotropy) {
  const size = 512;
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const [fine, wide] = [fractalNoise(size, 6, 31), fractalNoise(size, 3, 77)];
  for (let i = 0; i < size * size; i++) {
    const v = 232 + (fine[i] - 0.5) * 60 + (wide[i] - 0.5) * 20;
    img.data.set([v, v * 0.99, v * 0.97, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(60,58,54,0.16)'; // joints between the slabs
  g.fillRect(0, 0, size, 2);
  g.fillRect(0, 0, 2, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

/** A plate along the ramp between two distances `d`: its top `up` metres above the way, `h` thick. */
function sloping(deck, y, d0, d1, up, h) {
  const pos = [];
  const p = (a, d, low) => {
    const [x, z] = deck.at(a, d);
    return [x, y + climb(a) + up - (low ? h : 0), z];
  };
  const quad = (q, r, s, t) => pos.push(...q, ...r, ...s, ...q, ...s, ...t);
  for (let i = 0; i < 3; i++) {
    const [a, b] = [BENDS[i], BENDS[i + 1]];
    quad(p(a, d0), p(a, d1), p(b, d1), p(b, d0));
    quad(p(a, d1, 1), p(a, d0, 1), p(b, d0, 1), p(b, d1, 1));
    quad(p(a, d0, 1), p(a, d0), p(b, d0), p(b, d0, 1));
    quad(p(a, d1), p(a, d1, 1), p(b, d1, 1), p(b, d1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

export class CarParks {
  constructor(matte, metal, anisotropy, boards, decks = DECKS) {
    this.group = new THREE.Group();
    this.group.name = 'car-parks';
    this.solids = decks.flatMap((k) => k.solids());
    this.meshes = []; // [mesh, how far one sees it]
    const stone = new THREE.MeshStandardMaterial({ map: concrete(anisotropy), vertexColors: true, roughness: 0.86 });
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const light = new THREE.MeshBasicMaterial({ color: 0xfff4dc });
    for (const deck of decks) {
      this.b = { stone: new Batch(), paint: new Batch(), lamps: new Batch(), matte: new Batch(), metal: new Batch() };
      this.deck = deck;
      this.build(boards);
      const add = (mesh, reach) => {
        this.group.add(mesh);
        this.meshes.push([mesh, reach]);
      };
      add(this.b.stone.mesh(stone, 'deck', { uvSize: 4.1 }), 1500);
      add(this.b.paint.mesh(paint, 'deck-paint', { cast: false }), 160);
      add(this.b.lamps.mesh(light, 'deck-lamps', { cast: false, receive: false }), 700);
      add(this.b.matte.mesh(matte, 'deck-details'), 1500);
      add(this.b.metal.mesh(metal, 'deck-metal'), 500);
    }
  }

  /** Box between two corners of the car park's own frame. */
  box(kind, color, a0, a1, d0, d1, y, h) {
    const [p, q] = [this.deck.at(a0, d0), this.deck.at(a1, d1)];
    this.b[kind].box(color, (p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, Math.abs(p[0] - q[0]), h, Math.abs(p[1] - q[1]));
  }

  /** Flat paint on a floor. */
  mark(color, a0, a1, d0, d1, y) {
    const [p, q] = [this.deck.at(a0, d0), this.deck.at(a1, d1)];
    const g = new THREE.PlaneGeometry(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])).rotateX(-Math.PI / 2);
    this.b.paint.add(g, color, (p[0] + q[0]) / 2, y + PAINT, (p[1] + q[1]) / 2);
  }

  /** @param to [along a, along d]: where the arrow points @param tilt slope of the floor that way */
  arrow(shape, a, d, y, [ta, td], tilt = 0) {
    const { u, n } = this.deck;
    const [dx, dz] = [u[0] * ta + n[0] * td, u[1] * ta + n[1] * td];
    const g = new THREE.ShapeGeometry(new THREE.Shape(shape.map(([p, q]) => new THREE.Vector2(p, q)))).rotateX(-Math.PI / 2 + tilt);
    const [x, z] = this.deck.at(a, d);
    this.b.paint.add(g, 0xf2f0e8, x, y + PAINT, z, Math.atan2(-dx, -dz));
  }

  /** A sign; `look` = [along a, along d] is where it faces. */
  board(boards, name, a, d, y, w, h, [la, ld]) {
    const { u, n } = this.deck;
    const [x, z] = this.deck.at(a, d);
    boards.add(name, x, y, z, w, h, Math.atan2(u[0] * la + n[0] * ld, u[1] * la + n[1] * ld));
  }

  build(boards) {
    const { deck } = this;
    const { levels, top } = deck;
    const box = (...a) => this.box(...a);
    for (const r of FLOOR) box('stone', FLOOR_TONE, ...r, -0.2, 0.215);
    for (let k = 0; k <= levels; k++) {
      const y = k * H;
      const tone = TONES[k];
      const high = k ? y - SLAB : 0;
      const wall = k ? WALL + SLAB : WALL;
      if (k) for (const r of FLOOR) box('stone', FLOOR_TONE, ...r, y - SLAB, SLAB);
      box('stone', CONCRETE, k ? -A : -OPEN, k ? A : OPEN, 0, 0.2, high, wall);
      box('stone', CONCRETE, -A, A, D - 0.2, D, high, wall);
      for (const s of [-1, 1]) box('stone', CONCRETE, s * A, s * (A - 0.2), 0, D, high, wall);
      box('metal', 0xb9bfc4, k ? -A : -OPEN, k ? A : OPEN, 0.02, 0.18, y + WALL, 0.05);
      this.floorPaint(k, y, tone);
      if (k === levels) {
        for (const d of [RAMP.d0, RAMP.d1]) box('stone', CONCRETE, -RAMP.a, RAMP.a, d - 0.1, d + 0.1, y - SLAB, WALL + SLAB);
        box('stone', CONCRETE, RAMP.a - 0.1, RAMP.a + 0.1, RAMP.d0, RAMP.d1, y - SLAB, WALL + SLAB);
        continue;
      }
      // the ramp with its kerbs; beside it a parapet, so that nobody falls down between the floors
      this.b.stone.add(sloping(deck, y, RAMP.d0, RAMP.d1, 0, SLAB), FLOOR_TONE);
      for (const [d0, d1] of [[RAMP.d0 - 0.1, RAMP.d0 + 0.1], [RAMP.d1 - 0.1, RAMP.d1 + 0.1]]) {
        this.b.stone.add(sloping(deck, y, d0, d1, WALL * 0.86, WALL * 0.86 + SLAB), CONCRETE);
        this.b.matte.add(sloping(deck, y, d0 - 0.005, d1 + 0.005, WALL * 0.86 + 0.004, 0.13), tone);
        box('stone', CONCRETE, -RAMP.a, RAMP.a, d0, d1, y, k ? WALL : 0.6);
        for (const a of [-RAMP.a + 0.15, -4.7, 4.7, RAMP.a - 0.15]) box('stone', CONCRETE, a - 0.16, a + 0.16, (d0 + d1) / 2 - 0.16, (d0 + d1) / 2 + 0.16, y, H - SLAB);
      }
      for (const [d, s] of [[RAMP.d1 - 1.9, -1], [RAMP.d0 + 1.9, 1]]) {
        const steep = Math.atan(H / (2 * RAMP.a - 2.4)) * -s;
        for (const a of [-6, 6]) this.arrow(ARROW, a, d, y + climb(a) + 0.004, [s, 0], steep);
      }
      this.b.paint.add(sloping(deck, y, D / 2 - 0.07, D / 2 + 0.07, PAINT, 0.01), 0xe3ac22);
      this.board(boards, `floor${k + 1}`, RAMP.a + 0.02, RAMP.d0 + 0.9, y + 1.15, 0.9, 0.9, [1, 0]);
      // strip lights under the next floor
      const under = y + LAMP_Y;
      for (const a of [-16.4, -8.2, 0, 8.2, 16.4]) for (const d of [2.7, 8.8, D - 8.8, D - 2.7]) box('lamps', 0xffffff, a - 0.75, a + 0.75, d - 0.07, d + 0.07, under, 0.05);
      for (const s of [-1, 1]) for (const d of [13, 19]) box('lamps', 0xffffff, s * 18 - 0.07, s * 18 + 0.07, d - 0.7, d + 0.7, under, 0.05);
      // pipes, as in every car park
      this.b.metal.bar(0xa33a2e, [deck.at(-A + 0.4, 6)[0], under - 0.08, deck.at(-A + 0.4, 6)[1]], [deck.at(A - 0.4, 6)[0], under - 0.08, deck.at(A - 0.4, 6)[1]], 0.05, 6);
    }
    box('stone', CONCRETE, -RAMP.a - 0.1, -RAMP.a + 0.1, RAMP.d0, RAMP.d1, 0, H - SLAB);
    for (const a of COLUMNS) {
      for (const d of COLUMN_ROWS) {
        box('stone', CONCRETE, a - 0.18, a + 0.18, d - 0.18, d + 0.18, 0, top);
        for (let k = 0; k < levels; k++) {
          box('matte', TONES[k], a - 0.19, a + 0.19, d - 0.19, d + 0.19, k * H + 0.95, 0.5);
          box('matte', 0xffc928, a - 0.195, a + 0.195, d - 0.195, d + 0.195, k * H + 0.1, 0.5);
          box('matte', 0x1b1d20, a - 0.197, a + 0.197, d - 0.197, d + 0.197, k * H + 0.26, 0.16);
        }
      }
    }
    for (let k = 0; k < levels; k++) for (const d of [4.9, D - 4.9]) for (const a of [-12.3, 12.3]) this.board(boards, `floor${k + 1}`, a, d + (d < 9 ? 0.2 : -0.2), k * H + 1.75, 0.62, 0.62, [0, d < 9 ? 1 : -1]);
    this.front(boards);
    this.stairs(boards);
    this.roof();
  }

  floorPaint(k, y, tone) {
    const line = 0xf2f0e8;
    for (const out of [true, false]) {
      const [d0, d1] = out ? [0.25, STALL] : [D - STALL, D - 0.25];
      for (const g of [-2, -1, 0, 1, 2]) {
        if (!k && out && Math.abs(g) > 1) continue;
        this.mark(tone, g * 8.2 - 3.9, g * 8.2 + 3.9, out ? d1 - 0.02 : d0 - 0.16, out ? d1 + 0.16 : d0 + 0.02, y);
        for (const i of [-1.5, -0.5, 0.5, 1.5]) this.mark(line, g * 8.2 + i * 2.6 - 0.05, g * 8.2 + i * 2.6 + 0.05, d0, d1, y);
        // low rubber stops at the closed end
        for (const i of [-1, 0, 1]) this.box('matte', 0x202224, g * 8.2 + i * 2.6 - 0.8, g * 8.2 + i * 2.6 + 0.8, out ? 0.3 : D - 0.42, out ? 0.42 : D - 0.3, y, 0.09);
      }
    }
    this.arrow(ARROW, 0, 8.7, y, [1, 0]);
    this.arrow(ARROW, 0, D - 8.7, y, [-1, 0]);
    if (k < this.deck.levels) this.arrow(TURN_ARROW.map(([a, b]) => [-a, b]), 17.6, 9.6, y, [0, 1]);
    if (k) this.arrow(TURN_ARROW.map(([a, b]) => [-a, b]), -17.6, D - 9.6, y, [0, -1]);
  }

  /** The side to the street: fins, the name, two entrances with raised barriers. */
  front(boards) {
    const { deck } = this;
    const { top } = deck;
    const box = (...a) => this.box(...a);
    const tones = [0xdfe3e4, 0xdfe3e4, 0xaeb7bd, 0xdfe3e4, 0x5f86ad];
    let i = 0;
    for (let a = -A + 0.35; a <= A; a += 1.375) box('metal', tones[(i++ * 7) % 5], a - 0.035, a + 0.035, -0.42, -0.08, H + 0.2, top - H + 0.9);
    for (const s of [-1, 1]) for (let d = 0.6; d <= D; d += 1.62) box('metal', tones[(i++ * 7) % 5], s * (A + 0.08), s * (A + 0.42), d - 0.035, d + 0.035, H + 0.2, top - H + 0.9);
    box('matte', 0xe9ecee, -A - 0.45, A + 0.45, -0.46, -0.02, H - 0.42, 0.62);
    box('matte', 0x1b57b5, -6.4, 6.4, -0.72, -0.4, top - 1.35, 2.3);
    this.board(boards, 'parking', 0, -0.74, top - 1.3, 11, 2.2, [0, -1]);
    for (const s of [-1, 1]) {
      const mid = s * 17.2;
      this.board(boards, s > 0 ? 'out' : 'way', mid - 1.6, -0.49, H - 0.4, 1.16, 0.58, [0, -1]);
      this.board(boards, 'limit', mid + 1.6, -0.49, H - 0.4, 1.16, 0.58, [0, -1]);
      // the barrier stands open
      const post = s * (OPEN + 0.3);
      box('matte', 0xffc928, post - 0.16, post + 0.16, -1.5, -1.1, 0, 1.05);
      const [p, q] = [deck.at(post, -1.3), deck.at(post + s * 0.5, -1.3)];
      this.b.metal.bar(0xe6e8ea, [p[0], 0.95, p[1]], [q[0], 3.6, q[1]], 0.05, 6);
      this.b.matte.bar(0xc3202a, [p[0] + (q[0] - p[0]) * 0.45, 2.15, p[1] + (q[1] - p[1]) * 0.45], [p[0] + (q[0] - p[0]) * 0.7, 2.8, p[1] + (q[1] - p[1]) * 0.7], 0.056, 6);
      this.solids.push({ type: 'pole', x: p[0], z: p[1], r: 0.18, h: 1.1 });
      shine(...deck.at(mid, -2.5), { power: 0.85, h: 5, color: [1, 0.93, 0.8] });
      shine(...deck.at(mid, 6), { power: 0.7, h: 5, color: [1, 0.93, 0.8] });
      this.arrow(ARROW, mid, -4.4, 0.004, [0, 1]);
    }
  }

  /** A glass tower with the stairs and the lift, at the side of the building. */
  stairs(boards) {
    const { deck } = this;
    const high = deck.top + 3;
    const [a0, a1, d0, d1] = [-A - 4.4, -A - 0.45, 12, 18.4];
    this.box('stone', CONCRETE, a0, a1, d0, d1, 0, 0.35);
    this.box('stone', CONCRETE, a0 + 0.2, a1, d1 - 0.35, d1, 0, high);
    this.box('stone', CONCRETE, a0, a1, d0, d1, high, 0.3);
    this.box('metal', 0x8fa9b8, a0 + 0.12, a1, d0 + 0.12, d1 - 0.35, 0.35, high - 0.35);
    for (let k = 0; k <= deck.levels; k++) this.box('matte', 0xe9ecee, a0, a1, d0, d1, k * H - 0.1 + (k ? 0 : 0.3), 0.26);
    for (const a of [a0 + 0.06, (a0 + a1) / 2, a1 - 0.06]) this.box('metal', 0x4b5259, a - 0.05, a + 0.05, d0, d0 + 0.14, 0, high);
    this.box('matte', 0x1b57b5, a0 - 0.05, a1 + 0.05, d0 - 0.1, d1, high + 0.3, 2.6);
    this.board(boards, 'p', (a0 + a1) / 2, d0 - 0.12, high + 0.4, 2.4, 2.4, [0, -1]);
    this.board(boards, 'p', a0 - 0.07, (d0 + d1) / 2, high + 0.4, 2.4, 2.4, [-1, 0]);
    const [p, q] = [deck.at(a0, d0), deck.at(a1 + 0.4, d1)];
    this.solids.push({ type: 'box', x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, w: Math.abs(p[0] - q[0]), d: Math.abs(p[1] - q[1]), h: high, wall: true });
  }

  /** Lamps on the open top floor. They stand on the parapets, out of the way. */
  roof() {
    const { deck } = this;
    for (const d of [0.1, D - 0.1]) {
      for (const a of [-14, 0, 14]) {
        const [x, z] = deck.at(a, d);
        const s = d < 1 ? 1 : -1;
        this.b.metal.pole(0x5b6167, x, deck.top + WALL, z, 0.07, 4.2, 8, 0.05);
        this.box('metal', 0x4b5056, a - 0.16, a + 0.16, d, d + s * 1.3, deck.top + WALL + 4.15, 0.09);
        this.box('lamps', 0xffffff, a - 0.12, a + 0.12, d + s * 0.5, d + s * 1.25, deck.top + WALL + 4.12, 0.03);
      }
    }
  }
}
