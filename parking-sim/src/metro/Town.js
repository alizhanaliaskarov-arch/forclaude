// Fills the streets of the new city: every house, tree, lamp and sign of lots.js gets its picture here.
// Kinds are built once (Prefabs) and drawn as herds; what exists only a few times is drawn on its own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Boards } from '../city/Boards.js';
import { CarParks } from '../city/CarParks.js';
import { CarWash } from '../city/CarWash.js';
import { Showroom } from '../city/Showroom.js';
import { Batch } from '../world/geometry.js';
import { Glare } from '../world/Glare.js';
import { crownGeometry, litBothSides } from '../world/Greenery.js';
import { glowTexture, lightsOf, worldLight } from '../world/ambience.js';
import { streetUV } from '../world/groundMaps.js';
import { Props } from '../world/Props.js';
import { mulberry32 } from '../world/random.js';
import { barkTextures, foliageTexture } from '../world/textures.js';
import { furnishHill } from './hill.js';
import { Herd } from './Herd.js';
import { Market } from './Market.js';
import { WALK_Y, from } from './lots.js';
import { metroLight } from './network.js';
import { Prefabs } from './Prefabs.js';
import { STANDS } from './stands.js';
import { STOCK } from './stock.js';
import { THINGS, ARMS, billboard, bladesOf, fencePiece, gantry, guard, lampPost, roadPost, wheelParts } from './things.js';
import { ribbon } from './Streets.js';

const UP = new THREE.Vector3(0, 1, 0);
const LIGHT = { x0: -1920, z0: -1560, w: 3840, d: 3360 };
export class Town {
  constructor(lots, quality, anisotropy, paving) {
    this.lots = lots;
    this.group = new THREE.Group();
    this.group.name = 'metro-town';
    this.lights = [];
    this.covered = [];
    this.beacons = [];
    this.quality = quality;
    const slow = quality.name !== 'high';
    this.herd = new Herd(slow ? 0.62 : 1);
    this.prefabs = new Prefabs(quality, anisotropy, this.herd);
    this.solids = [];
    this.boards = this.prefabs.boards = new Boards(anisotropy);
    this.market = new Market(paving, quality, anisotropy, this.prefabs.materials);
    this.group.add(this.market.group);
    this.solids.push(...this.market.solids);
    this.lights.push(...this.market.lights);
    this.ground(paving);
    this.houses();
    this.things();
    this.streetFurniture(anisotropy);
    this.trees(slow);
    this.services(anisotropy);
    this.signals(anisotropy);
    this.throughHill();
    this.group.add(this.herd.build());
    this.red = new Glare(this.beacons, [1, 0.1, 0.06]);
    this.group.add(this.red.points);
  }

  /** Yards, car parks and paved ground. */
  ground(paving) {
    const area = (o, y, kind) => {
      const n = Math.max(1, Math.ceil(o.d / 9));
      const m = Math.max(1, Math.ceil(o.w / 9));
      const rows = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => {
        const p = from(o, (0.5 - j / m) * o.w, (i / n - 0.5) * o.d);
        return [p.x, y, p.z];
      }));
      const s = kind === 'asphalt' ? 6 : 2.4;
      const g = ribbon(rows, (x, _, z) => [x / s, -z / s]);
      if (kind === 'asphalt') {
        const p = g.attributes.position;
        const w = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) w.set(streetUV(p.getX(i) * 0.7 + p.getZ(i) * 0.7, (((p.getX(i) - p.getZ(i)) * 0.3) % 5) + 0.2), i * 2);
        g.setAttribute('aWear', new THREE.BufferAttribute(w, 2));
      }
      paving.zone = `y${Math.floor(o.x / 420)}_${Math.floor(o.z / 420)}`;
      paving.add(kind === 'asphalt' ? 'asphalt' : 'slabs', g);
      return paving.zone;
    };
    for (const p of this.lots.pads) if (p.kind !== 'market') area(p, p.kind === 'drive' ? 0.01 : 0, p.kind);
    for (const p of this.lots.aprons) area(p, WALK_Y, 'slab');
    for (const s of this.lots.spots) if (s.kind === 'stall' && !s.market) { // lines between the places
      for (const k of [-1, 1]) {
        const o = { ...from(s, k * 1.3, 0), yaw: s.yaw, w: 0.1, d: 5 };
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => from(o, (-a * o.w) / 2, (b * o.d) / 2)).map((p) => [p.x, 0.012, p.z]);
        paving.zone = `y${Math.floor(o.x / 420)}_${Math.floor(o.z / 420)}`;
        paving.add('white', ribbon([[c[0], c[1]], [c[3], c[2]]], (x, y, z) => [x / 2.3, -z / 2.3]));
      }
    }
  }

  /** Puts a kind somewhere and remembers its lights. */
  place(name, o, more, extra = this.prefabs.extras.get(name)) {
    this.herd.put(name, o.x, o.y || 0, o.z, o.yaw, more);
    if (!extra) return;
    for (const l of extra.lights) this.lights.push({ ...l, ...from(o, l.x, l.z) });
    for (const [x, y, z] of extra.beacons) {
      const p = from(o, x, z);
      this.beacons.push([p.x, y + (o.y || 0), p.z]);
    }
  }

  houses() {
    for (const h of this.lots.houses) {
      this.prefabs.get(h.name);
      this.place(h.name, h);
    }
  }

  things() {
    const reach = { monument: 1500, stadium: 1700, wheel: 1700, archBridge: 1500, stackA: 420, stackB: 420, trailer: 340, beds: 150, windmill: 3600, pylon: 1300, control: 1300, stele: 1000, plane: 900, liner: 1600, windsock: 400, course: 900, gazebo: 360, hay: 260, tractor: 260, arch: 700, fountain: 420, play: 320, court: 340, kiosk: 380, tyres: 340, bench: 160 };
    for (const t of this.lots.things) {
      if (t.kind === 'bush') continue;
      if (t.kind === 'pond') {
        this.pond(t);
        continue;
      }
      if (!this.herd.has(t.kind)) this.prefabs.make(t.kind, reach[t.kind], THINGS[t.kind], t.kind === 'course' ? 900 : reach[t.kind] > 1000 ? 300 : undefined);
      this.place(t.kind, t);
      if (t.kind === 'wheel') {
        const b = new Batch();
        const R = wheelParts(b);
        this.wheel = new THREE.Group();
        this.wheel.position.set(t.x, 29, t.z);
        this.wheel.rotation.y = t.yaw;
        this.rim = b.mesh(this.prefabs.materials.metal, 'wheel');
        const cabin = new Batch();
        cabin.box(0xffffff, 0, -2.6, 0, 1.9, 1, 1.7).box(0x2b3036, 0, -1.6, 0, 1.7, 0.9, 1.5).box(0xffffff, 0, -0.75, 0, 2, 0.16, 1.8);
        this.cabins = new THREE.InstancedMesh(mergeGeometries(cabin.parts), this.prefabs.materials.matte, 24);
        for (let i = 0; i < 24; i++) this.cabins.setColorAt(i, new THREE.Color([0xd8432f, 0xf0b62b, 0x2b7cc4, 0x38a05a][i % 4]));
        this.cabins.castShadow = true;
        this.cabins.frustumCulled = false;
        this.wheel.add(this.rim, this.cabins);
        this.turn = (a) => {
          this.rim.rotation.z = a;
          const m = new THREE.Matrix4();
          for (let i = 0; i < 24; i++) this.cabins.setMatrixAt(i, m.makeTranslation(Math.cos(a + (i / 24) * Math.PI * 2) * R, Math.sin(a + (i / 24) * Math.PI * 2) * R, 0));
          this.cabins.instanceMatrix.needsUpdate = true;
        };
        this.turn(0);
        this.group.add(this.wheel);
      }
    }
    this.blades();
    this.wires();
    for (const b of this.lots.bills) {
      const name = `board${b.style}`;
      if (!this.herd.has(name)) this.prefabs.make(name, 520, billboard(b.style), 300);
      this.place(name, b);
    }
    this.prefabs.make('post', 220, roadPost, 220);
    for (const p of this.lots.posts) this.herd.put('post', p.x, -0.06, p.z, p.yaw);
    this.prefabs.make('guard', 330, guard, 330);
    for (const g of this.lots.guards) this.herd.put('guard', g.x, g.y, g.z, g.yaw);
    for (const g of this.lots.gantries) {
      if (!this.herd.has(g.name)) this.prefabs.make(g.name, 900, gantry(g.name), 300);
      this.herd.put(g.name, g.x, 0, g.z, g.yaw);
    }
    for (const style of [0, 1, 2]) this.prefabs.make(`fence${style}`, 260, fencePiece(style), 140);
    for (const f of this.lots.fences) {
      const n = Math.max(1, Math.round(f.d / 3));
      for (let i = 0; i < n; i++) {
        const p = from(f, 0, n > 1 ? ((i + 0.5) / n - 0.5) * f.d : 0);
        this.herd.put(`fence${f.style}`, p.x, -0.06, p.z, f.yaw);
      }
    }
  }

  /** The wind turbines turn slowly, each a little out of step. */
  blades() {
    const mills = this.lots.things.filter((t) => t.kind === 'windmill');
    const b = new Batch();
    bladesOf(b);
    const mesh = new THREE.InstancedMesh(mergeGeometries(b.parts), this.prefabs.materials.matte, mills.length);
    mesh.frustumCulled = false;
    const [m, spin] = [new THREE.Matrix4(), new THREE.Matrix4()];
    this.wind = (a) => {
      mills.forEach((t, i) => mesh.setMatrixAt(i, m.makeRotationY(t.yaw).setPosition(t.x + Math.sin(t.yaw) * 4.6, 72.4, t.z + Math.cos(t.yaw) * 4.6).multiply(spin.makeRotationZ(-a - i * 0.8))));
      mesh.instanceMatrix.needsUpdate = true;
    };
    this.wind(0);
    this.group.add(mesh);
  }

  /** The wires of the power line hang from mast to mast. */
  wires() {
    const list = this.lots.things.filter((t) => t.kind === 'pylon');
    const pos = [];
    for (let i = 1; i < list.length; i++) for (const [y, w] of ARMS) for (const s of [-w, w]) {
      const [p, q] = [from(list[i - 1], s, 0), from(list[i], s, 0)];
      const at = (k) => [p.x + (q.x - p.x) * k, y - 1.5 - 4 * 3.2 * k * (1 - k), p.z + (q.z - p.z) * k];
      for (let k = 0; k < 8; k++) pos.push(...at(k / 8), ...at((k + 1) / 8));
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2b3034, transparent: true, opacity: 0.6 })));
  }

  pond({ x, z }) {
    const b = new Batch();
    const shape = (k) => new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2).scale(46 * k, 1, 30 * k);
    const water = new THREE.Mesh(shape(1), new THREE.MeshStandardMaterial({ color: 0x1d3a3c, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.3 }));
    water.position.set(x, -0.03, z);
    b.add(shape(1.05), 0xb9b2a2, x, -0.045, z);
    this.group.add(water, b.mesh(this.prefabs.materials.matte, 'shore', { cast: false }));
    if (!this.herd.has('bench')) this.prefabs.make('bench', 160, THINGS.bench);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.place('bench', { x: x + Math.cos(a) * 52, z: z + Math.sin(a) * 36, y: -0.06, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) });
    }
  }

  /** Lamps, signs, benches. */
  streetFurniture(anisotropy) {
    const spots = [...this.market.glows];
    for (const l of this.lots.lamps) {
      const h = l.h || 7.5;
      const name = `lamp${h}${l.two ? 'x2' : ''}`;
      if (!this.herd.has(name)) this.prefabs.make(name, 620, lampPost(h, l.two), 160);
      this.herd.put(name, l.x, l.y, l.z, l.yaw);
      for (const s of l.two ? [1, -1] : [1]) {
        const p = from(l, 0, s * 2);
        spots.push([p.x, l.y + h, p.z]);
        this.lights.push({ ...p, power: h > 9 ? 1.15 : 1, h, color: [1, 0.76, 0.47] });
      }
    }
    this.glare = new Glare(spots);
    this.group.add(this.glare.points);
    const tool = (this.signTool = new Props({ matte: new Batch(), metal: new Batch() }, anisotropy, { empty: true }));
    for (const s of this.lots.signs) {
      const name = `sign-${s.name}`;
      if (!this.herd.has(name)) {
        this.prefabs.make(name, 230, (t) => {
          tool.b = t.b;
          tool.sign(s.name, 0, 0, 0, { y: 0 });
        }, 230);
        this.herd.kinds.get(name).parts.push({ geometry: mergeGeometries(tool.signQuads), material: tool.signMaterial, to: 230, cast: false });
        tool.signQuads = [];
      }
      this.herd.put(name, s.x, s.y, s.z, s.yaw);
    }
  }

  trees(slow) {
    const rnd = mulberry32(77);
    const leaves = litBothSides(new THREE.MeshStandardMaterial({ map: foliageTexture(this.quality.textureSize / 2), alphaTest: 0.5, vertexColors: true, roughness: 0.85 }));
    const bark = new THREE.MeshStandardMaterial({ ...barkTextures(this.quality.textureSize / 4), roughness: 0.95 });
    const [fine, plain, light] = [crownGeometry(19, 5), crownGeometry(7, 6), crownGeometry(4, 9)];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    // a tree of 3 m trunk and 1.7 m crown, in a few shapes
    const crown = (src, balls, fat = 1) => mergeGeometries(balls.map(([x, y, z, turn, sx, sy]) => src.clone().applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(UP, turn), new THREE.Vector3(sx * fat, sy * fat, sx * fat)))));
    const trunk = mergeGeometries([
      new THREE.LatheGeometry([[0.34, 0], [0.23, 0.15], [0.185, 0.6], [0.16, 1.9], [0.1, 3.4]].map(([r, y]) => new THREE.Vector2(r, y)), 8),
      ...[0, 1, 2, 3].map((i) => new THREE.CylinderGeometry(0.03, 0.075, 1.5, 5).translate(0, 0.7, 0).rotateZ(0.6).rotateY(i * 1.7).translate(0, 2.2 + i * 0.15, 0)),
    ]);
    const stick = new THREE.CylinderGeometry(0.1, 0.2, 3.4, 5, 1, true).translate(0, 1.7, 0);
    for (let v = 0; v < 5; v++) {
      const tall = v === 4;
      const turn = rnd() * 6.28;
      const balls = Array.from({ length: 5 }, (_, k) => {
        const c = 1.7;
        if (tall) {
          const s = c * [0.9, 1, 0.88, 0.68, 0.42][k];
          return [0, 3 + c * [0.1, 1.15, 2.2, 3.2, 4.1][k], 0, rnd() * 6.28, s, s * 1.35];
        }
        const out = c * (k < 3 ? 0.52 + rnd() * 0.2 : k === 3 ? 0.1 : 0.16);
        const a = turn + k * 2.1 + rnd() * 0.5;
        const s = c * [0.66, 0.62, 0.58, 0.8, 0.6][k] * (0.9 + rnd() * 0.22);
        return [Math.cos(a) * out, 3 + c * ([0.1, 0.42, 0.66, 0.6, 1.25][k] + rnd() * 0.12), Math.sin(a) * out, rnd() * 6.28, s, s * 0.84];
      });
      const near = slow ? 34 : 55;
      this.herd.define(`tree${v}`, [
        { geometry: trunk, material: bark, to: 90, steady: true },
        { geometry: stick, material: bark, from: 90, to: 300, steady: true, cast: false },
        { geometry: crown(fine, balls), material: leaves, to: near, steady: true },
        { geometry: crown(plain, balls), material: leaves, from: near, to: slow ? 130 : 230, steady: true },
        { geometry: crown(light, balls, 1.12), material: leaves, from: slow ? 130 : 230, to: slow ? 520 : 1000, steady: true, cast: false },
      ]);
    }
    const col = new THREE.Color();
    for (const t of this.lots.trees) {
      col.setHSL(0.19 + rnd() * 0.08, 0.16 + rnd() * 0.15, (t.tall ? 0.29 : 0.36) + rnd() * 0.11);
      this.herd.put(`tree${t.tall ? 4 : Math.floor(rnd() * 4)}`, t.x, t.y, t.z, rnd() * 6.28, { size: t.crown / 1.7, tall: t.h / 3, tint: col.getHex() });
    }
    this.herd.define('bush', [{ geometry: crownGeometry(15, 9, 1.35).translate(0, 0.36, 0), material: leaves, to: slow ? 60 : 110, steady: true }, { geometry: crownGeometry(6, 9, 1.35).scale(1.15, 1.15, 1.15).translate(0, 0.36, 0), material: leaves, from: slow ? 60 : 110, to: 260, steady: true, cast: false }]);
    const row = mergeGeometries([-1.05, 0, 1.05].map((z, i) => crownGeometry(9, 11 + i, 1.35).scale(0.62, 0.62, 0.95).translate(0, 0.3, z)));
    const far = mergeGeometries([-0.8, 0.8].map((z, i) => crownGeometry(4, 14 + i, 1.35).scale(0.66, 0.66, 1.3).translate(0, 0.3, z)));
    this.herd.define('hedge', [{ geometry: row, material: leaves, to: slow ? 40 : 75, steady: true }, { geometry: far, material: leaves, from: slow ? 40 : 75, to: slow ? 170 : 280, steady: true, cast: false }]);
    for (const h of this.lots.hedges) {
      col.setHSL(0.23 + rnd() * 0.04, 0.26, 0.27 + rnd() * 0.05);
      this.herd.put('hedge', h.x, h.y, h.z, h.yaw + (rnd() < 0.5 ? Math.PI : 0), { tint: col.getHex() });
    }
    for (const t of this.lots.things) if (t.kind === 'bush') {
      if (rnd() < 0.3) col.setHSL(0.95 + rnd() * 0.12, 0.5, 0.42);
      else col.setHSL(0.22 + rnd() * 0.06, 0.24, 0.32 + rnd() * 0.08);
      this.herd.put('bush', t.x, t.y, t.z, rnd() * 6.28, { size: t.size || 0.85 + rnd() * 0.35, tint: col.getHex() });
    }
  }

  /** Filling stations, washes, showrooms, car parks with floors. */
  services(anisotropy) {
    const { matte, metal } = this.prefabs.materials;
    this.prefabs.roofed('station', 700, (t) => t.filling({
      x: 0, z: 0, canopy: [16, 34], shop: { x: -23, z: 0, w: 11, d: 26 }, wash: { x: -23, z: 28.5, w: 11, d: 14 },
      pumps: [-4.5, 4.5].flatMap((x) => [-9, 9].map((z) => ({ x, z }))),
    }));
    for (const s of this.lots.stations) this.place('station', s);

    const { boards } = this;
    this.washes = [];
    this.lights.push(...lightsOf(() => {
      this.washes = this.lots.washes.map((w) => new CarWash(w, matte, metal));
      this.decks = new CarParks(matte, metal, anisotropy, boards, this.lots.decks);
    }));
    for (const w of this.washes) {
      this.group.add(w.group);
      this.solids.push(...w.solids);
    }
    this.group.add(this.decks.group);
    this.solids.push(...this.decks.solids);
    this.group.add(boards.mesh());
    boards.parts = [];

    let hall = null;
    const glow = lightsOf(() => (hall = new Showroom(matte, metal, boards, { hall: { x: 0, z: 0, w: 40, d: 38, h: 7.6 }, stands: STANDS.map(([x, z]) => ({ x, z })), along: 35.7 })));
    hall.group.add(boards.mesh());
    boards.parts = []; // or the next thing built gets them too
    this.halls = this.lots.salons.map((s) => {
      const g = hall.group.clone();
      g.position.set(s.x, 0, s.z);
      g.rotation.y = s.yaw;
      this.group.add(g);
      for (const l of glow) this.lights.push({ ...l, ...from(s, l.x, l.z) });
      return g;
    });
  }

  /** Traffic lights: the posts are herds, their lamps change colour. */
  signals() {
    const spots = [];
    for (const s of this.lots.signals) {
      const arm = Math.round(s.arm * 2) / 2;
      const name = `signal${arm}`;
      if (!this.herd.has(name)) this.prefabs.make(name, 420, ({ b: { matte, metal } }) => {
        metal.pole(0x4a5056, 0, 0, 0, 0.1, 5.7, 10, 0.075);
        matte.pole(0x33373b, 0, 0, 0, 0.17, 0.5, 10, 0.15);
        metal.bar(0x4a5056, [0, 5.55, 0], [-arm, 5.75, 0], 0.055, 8);
        for (const [x, y] of [[0, 2.65], [-arm, 4.95]]) {
          matte.box(0x1b1d1f, x, y, 0.2, 0.36, 1.02, 0.22);
          matte.box(0x24272a, x, y - 0.12, 0.12, 0.6, 1.26, 0.03);
          for (let i = 0; i < 3; i++) matte.box(0x101112, x, y + 0.31 + i * 0.33, 0.39, 0.3, 0.02, 0.2, 0, 0.1);
        }
      }, 420);
      // the frame looks at the arriving driver; the arm reaches over the lanes, which lie to its left
      this.herd.put(name, s.x, s.y, s.z, s.yaw);
      for (const [x, y] of [[0, 2.65], [-arm, 4.95]]) for (let i = 0; i < 3; i++) spots.push({ ...from(s, x, 0.317), y: s.y + y + 0.18 + i * 0.33, lamp: i, of: s });
    }
    this.spots = spots;
    const lamp = (geometry, material, name, off) => {
      const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
      const [m, q, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)];
      spots.forEach((s, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x + Math.sin(s.of.yaw) * off, s.y, s.z + Math.cos(s.of.yaw) * off), q.setFromAxisAngle(UP, s.of.yaw), one)));
      mesh.name = name;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.lamps = lamp(new THREE.CircleGeometry(0.125, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), 'signal-lamps', 0);
    this.halos = lamp(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }), 'signal-glare', 0.03);
    this.halos.visible = false;
    this.states = this.lots.signals.map(() => '');
    this.clock(0);
  }

  /** @param time seconds of the city clock */
  clock(time) {
    const c = new THREE.Color();
    let changed = false;
    this.lots.signals.forEach((s, k) => {
      const state = metroLight(s.node, s.leg, time);
      if (state === this.states[k]) return;
      this.states[k] = state;
      changed = true;
      const lit = [state === 'green', state === 'yellow' || state === 'ready', state === 'red' || state === 'ready'];
      for (let i = k * 6; i < k * 6 + 6; i++) {
        const on = lit[i % 3];
        this.lamps.setColorAt(i, c.set(on ? [0x2bff8a, 0xffc021, 0xff3322][i % 3] : [0x0c2417, 0x2b2208, 0x2c0c0a][i % 3]));
        this.halos.setColorAt(i, on ? c.multiplyScalar(0.6) : c.set(0));
      }
    });
    if (changed) this.lamps.instanceColor.needsUpdate = this.halos.instanceColor.needsUpdate = true;
  }

  /** The light of all lamps, painted once. */
  /** The tunnel in the north. */
  throughHill() {
    const [stone, steel] = [new Batch(), new Batch()];
    const { lampGeometry, covered } = furnishHill(stone, steel, this.boards);
    this.covered.push(...covered);
    this.tunnel = new THREE.Group();
    const { matte, metal } = this.prefabs.materials;
    const lamps = new THREE.Mesh(mergeGeometries(lampGeometry), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.9, 2.3), fog: false }));
    this.tunnel.add(stone.mesh(matte, 'tunnel'), steel.mesh(metal, 'tunnel-rails'), this.boards.mesh(), lamps);
    this.boards.parts = [];
    this.group.add(this.tunnel);
  }

  lampLight() {
    return (this.light ||= worldLight(this.lights, this.covered, LIGHT, this.quality.name === 'high' ? 2048 : 1536));
  }

  update(eye, look, time = 0) {
    this.herd.update(eye, look);
    this.market.update(eye);
    this.turn?.(time * 0.045);
    this.wind(time * 0.9);
    this.clock(time);
  }
}
export { STOCK };
