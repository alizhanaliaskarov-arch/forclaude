// The car park itself: markings, stall numbers, wheel stops, planted islands. The plan comes
// from layout.js; the ground materials from Paving.
import * as THREE from 'three';
import { KERB, LOT, PLAN, ROAD } from './layout.js';
import { Batch, flatShape, roundedRect, worldUV } from './geometry.js';
import { SYMBOL, glyphCell, lotUV } from './groundMaps.js';
import { ARROW } from './Roads.js';

const LINE = 0.12;

export class ParkingLot {
  constructor(paving, materials) {
    this.group = new THREE.Group();
    this.group.name = 'parking-lot';
    this.paving = paving;
    this.stalls = PLAN.stalls;
    this.solids = [];
    this.soil = []; // planted ground on the islands
    this.bushes = []; // {x, y, z, size}
    this.trees = []; // {x, z, h, crown}

    const { width, depth } = LOT;
    paving.asphalt([-width / 2, -depth / 2, width / 2, depth / 2], lotUV);
    this.buildMarkings();
    this.buildNumbers();
    this.buildIslands();
    this.buildWheelStops(materials.matte);
  }

  buildMarkings() {
    const { depth, stallWidth: sw, stallDepth: sd } = LOT;
    const p = this.paving;
    const { rows, doubles, aisles, cells, x0, x1, count } = PLAN;
    const bar = (x, z, w, d) => p.bar('white', x, z, w, d);

    for (const r of rows) for (let i = 0; i <= count; i++) bar(x0 + i * sw, (r.z0 + r.z1) / 2, LINE, sd);
    // the closed end of the stalls: along the north edge and in the middle of the double rows
    bar(0, rows[0].z0, x1 - x0 + LINE, LINE);
    for (const d of doubles) bar(0, d.mid, x1 - x0 + LINE, LINE);

    for (const c of cells) {
      if (c.kind === 'accessible') {
        p.bar('blue', c.x, c.z, sw - LINE * 2.5, sd - 0.35);
        p.symbol(SYMBOL.wheelchair, c.x, c.z - c.nose * 0.9, 1.5, 1.5, c.nose < 0 ? 0 : Math.PI);
      } else if (c.kind === 'trolleys') {
        p.symbol(SYMBOL.cart, c.x, c.z - c.nose * 3.1, 1.3, 1.3, c.nose < 0 ? 0 : Math.PI);
      } else if (c.kind === 'crossing') {
        // the way to the shop: a zebra over the aisle and between the stalls
        for (let z = rows[0].z0 + 0.6; z < rows[1].z0 - 0.3; z += 1.05) {
          const wide = z > rows[0].z1 + 0.3;
          bar(c.x, z, wide ? 3.4 : sw - 0.5, 0.5);
        }
        p.symbol(SYMBOL.walker, c.x + 2.6, rows[0].z1 + 1.2, 1.1, 1.1);
        p.symbol(SYMBOL.walker, c.x - 2.6, rows[0].z1 + 5.8, 1.1, 1.1, Math.PI);
      }
    }

    // one-way aisles in turns, two-way lane at the entrance
    for (const a of aisles) for (const x of [-34, -20, 20, 34]) p.shape('white', ARROW, x, a.z, a.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    const south = rows[rows.length - 1].z1 + 6.4;
    for (let x = -36; x <= 36; x += 6) if (Math.abs(x) > 5) bar(x, south, 3, LINE);
    for (const s of [-1, 1]) {
      p.shape('white', ARROW, s * 24, south - 2.9, Math.PI / 2);
      p.shape('white', ARROW, s * 24, south + 2.9, -Math.PI / 2);
    }
    const lane = x1 + 4.4;
    for (let z = -26; z < south - 5; z += 6) for (const s of [-1, 1]) bar(s * lane, z, LINE, 3);
    p.symbol(SYMBOL.speed, 2.6, depth / 2 - 3, 1.9, 2.8);
    bar(-ROAD.half / 2, depth / 2 - 0.4, ROAD.half - 0.4, 0.4); // cars leave on the west side

    // yellow line in front of the kerb: no stopping
    const [w, d, e] = [LOT.width / 2 - 0.45, depth / 2 - 0.45, LOT.entranceHalf + 3.4];
    const yellow = (x, z, a, b) => p.bar('yellow', x, z, a, b);
    yellow(0, -d, 2 * (x1 - 0.2), 0.14);
    for (const s of [-1, 1]) {
      yellow(s * w, 3, 0.14, 2 * d - 6);
      yellow((s * (w + e)) / 2, d, w - e, 0.14);
    }

    // manholes and drains
    for (const [x, z] of [[-31, -26.4], [9.5, -8.4], [-12, 9.1], [36, 26], [3.1, 47], [-2.8, 88]]) p.symbol(SYMBOL.manhole, x, z, 0.72, 0.72, x);
    for (const [x, z] of [[-49.6, -20], [-49.6, 12], [49.6, -6], [49.6, 24], [-24, 35.6], [27, 35.6], [-4.7, 60], [4.7, 60], [-4.7, 110], [4.7, 110]]) {
      p.symbol(SYMBOL.drain, x, z, 0.55, 0.55, Math.abs(z) > 35 && Math.abs(x) > 6 ? Math.PI / 2 : 0);
    }
    for (const [x, z] of [[-40.4, 8.1], [22, -26.9], [14, 29]]) p.symbol(SYMBOL.hatch, x, z, 0.65, 0.65);
  }

  /** A1, A2 ...: painted where a stall opens, readable for the driver who turns in. */
  buildNumbers() {
    const h = 0.42;
    const w = 0.21;
    for (const c of PLAN.stalls) {
      const heading = c.nose < 0 ? 0 : Math.PI;
      const z = c.z - c.nose * (LOT.stallDepth / 2 - 0.42);
      const right = c.nose < 0 ? 1 : -1;
      [...c.id].forEach((ch, i) => {
        this.paving.symbol(glyphCell(ch), c.x + right * (i - (c.id.length - 1) / 2) * (w + 0.03), z, w, h, heading);
      });
    }
  }

  buildIslands() {
    const top = KERB.height - 0.03;
    const island = (i, r) => {
      this.paving.kerb(roundedRect(i.x, i.z, i.halfW, i.halfL, r), true);
      const inner = roundedRect(i.x, i.z, i.halfW - KERB.width, i.halfL - KERB.width, Math.max(0.2, r - KERB.width));
      this.soil.push(worldUV(flatShape(inner, top), 5));
      this.solids.push({ type: 'bump', x: i.x, z: i.z, w: 2 * i.halfW, d: 2 * i.halfL, h: KERB.height, slope: 0.12 });
    };
    PLAN.islands.forEach((i, n) => {
      island(i, 0.78);
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        this.bushes.push({ x: i.x + (k % 2 ? 0.05 : -0.05), y: top, z: i.z + k * 1.28, size: 0.36 + 0.07 * ((k * 7 + n * 3 + 21) % 3) });
      }
      this.trees.push({ x: i.x, z: i.z, h: 2.5 + (n % 3) * 0.25, crown: 1.35 + (n % 2) * 0.2 });
    });
    PLAN.corners.forEach((c) => {
      island(c, 1.2);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * 6.28;
        this.bushes.push({ x: c.x + Math.cos(a) * 2.1, y: top, z: c.z + Math.sin(a) * 1.7, size: 0.4 + 0.08 * (k % 3) });
      }
      this.trees.push({ x: c.x, z: c.z, h: 3.2, crown: 1.9 });
    });
  }

  /** Black rubber stops with yellow reflectors, bolted to the asphalt. */
  buildWheelStops(material) {
    const profile = new THREE.Shape([[-0.1, 0], [-0.06, 0.13], [0.06, 0.13], [0.1, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    const L = 1.7;
    const bar = (from, to, grow) => {
      const g = new THREE.ExtrudeGeometry(profile, { depth: to - from, bevelEnabled: false });
      g.scale(grow, grow, 1);
      g.rotateY(Math.PI / 2);
      g.translate(from, 0, 0);
      return g;
    };
    const b = new Batch();
    b.add(bar(-L / 2, L / 2, 1), 0x1c1d1f);
    for (const x of [-0.62, 0, 0.62]) b.add(bar(x - 0.09, x + 0.09, 1.02), 0xe0a81c);
    for (const x of [-0.31, 0.31]) b.pole(0x8b8e92, x, 0.125, 0, 0.018, 0.014, 5);
    const list = PLAN.stalls.concat(PLAN.cells.filter((c) => c.kind === 'trolleys'));
    const mesh = new THREE.InstancedMesh(b.geometry(), material, list.length);
    const m = new THREE.Matrix4();
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(s.x, 0, s.stopZ));
      this.solids.push({ type: 'bump', x: s.x, z: s.stopZ, w: L, d: 0.12, h: 0.14, slope: 0.08 });
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'wheel-stops';
    this.group.add(mesh);
  }
}
