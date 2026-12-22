// The parking lot: asphalt, painted markings, wheel stops, curbs, sidewalk and access road.
// Units are metres; +y is up. The lot is centred on the origin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { asphaltTextures, concreteTexture } from './textures.js';

export const LOT = {
  width: 100, // x
  depth: 72, // z
  stallWidth: 2.6,
  stallDepth: 5.2,
  aisle: 7,
  entranceHalf: 6, // half-width of the opening in the south curb
};

/** Access road: runs south from the lot along x = 0. */
export const ROAD = { half: 5, length: 120 };

const LINE_W = 0.12;
const PAINT_Y = 0.012;
const APRON = 3.3; // depth of the entrance: the curb and the sidewalk beside it

/** A flat rectangle lying on the ground, centred at (x, z). */
function strip(x, z, w, d, rot = 0) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  if (rot) g.rotateY(rot);
  g.translate(x, PAINT_Y, z);
  return g;
}

function arrowShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 2.2);
  s.lineTo(0.9, 0.9);
  s.lineTo(0.3, 0.9);
  s.lineTo(0.3, -2.2);
  s.lineTo(-0.3, -2.2);
  s.lineTo(-0.3, 0.9);
  s.lineTo(-0.9, 0.9);
  s.closePath();
  return s;
}

export class ParkingLot {
  constructor(scene, quality, anisotropy) {
    this.group = new THREE.Group();
    this.group.name = 'parking-lot';
    this.stalls = []; // {x, z, angle} centre of each stall, angle = facing direction (for later stages)
    this.solids = [
      // the paved ground: the lot, its sidewalk ring and the access road
      { type: 'box', x: 0, z: 0, w: LOT.width + 0.6, d: LOT.depth + 0.6, h: 1, y: -1 },
      { type: 'box', x: 0, z: (LOT.depth + ROAD.length) / 2, w: ROAD.half * 2 + 0.6, d: ROAD.length, h: 1, y: -1 },
      { type: 'box', x: 0, z: LOT.depth / 2 + APRON / 2, w: LOT.entranceHalf * 2, d: APRON, h: 1, y: -1 },
    ]; // collision shapes, see PhysicsWorld
    scene.add(this.group);

    const tex = asphaltTextures(quality.textureSize, anisotropy);
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: tex.roughnessMap,
      roughness: 1,
      metalness: 0,
    });
    this.concrete = concreteTexture(quality.textureSize / 2, anisotropy);

    this.buildAsphalt(tex);
    this.buildMarkings();
    this.buildWheelStops();
    this.buildCurbsAndSidewalk();
  }

  buildAsphalt() {
    const { width, depth } = LOT;
    const tile = 6; // metres per texture repeat
    // lot + access road share the same material; uvs are world-scaled so the grain matches
    const lot = new THREE.PlaneGeometry(width, depth, 10, 7);
    const road = new THREE.PlaneGeometry(ROAD.half * 2, ROAD.length, 1, 12);
    road.translate(0, -(depth / 2 + ROAD.length / 2), 0);
    // the opening in the sidewalk is wider than the road: pave the two corners as well
    const corner = LOT.entranceHalf - ROAD.half;
    const corners = [-1, 1].map((side) => {
      const g = new THREE.PlaneGeometry(corner, APRON);
      g.translate(side * (ROAD.half + corner / 2), -(depth / 2 + APRON / 2), 0);
      return g;
    });
    const geo = mergeGeometries([lot, road, ...corners]);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tile, pos.getY(i) / tile);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.asphaltMat);
    mesh.receiveShadow = true;
    mesh.name = 'asphalt';
    this.group.add(mesh);
    this.asphalt = mesh;
  }

  buildMarkings() {
    const { width, depth, stallWidth: sw, stallDepth: sd, aisle } = LOT;
    const white = [];
    const yellow = [];
    const blue = [];

    // rows: a single row along the north edge, then double rows separated by aisles
    const rows = [];
    let z = -depth / 2 + 1;
    rows.push({ z0: z, z1: z + sd, faces: -1 }); // cars nose towards the north curb
    z += sd + aisle;
    while (z + 2 * sd < depth / 2 - aisle - 1) {
      rows.push({ z0: z, z1: z + sd, faces: -1, back: 'south' });
      rows.push({ z0: z + sd, z1: z + 2 * sd, faces: 1, back: 'north' });
      z += 2 * sd + aisle;
    }
    this.aisles = [];

    const x0 = -width / 2 + 7;
    const x1 = width / 2 - 7;
    const count = Math.floor((x1 - x0) / sw);
    const startX = -(count * sw) / 2;

    rows.forEach((r, ri) => {
      const cz = (r.z0 + r.z1) / 2;
      for (let i = 0; i <= count; i++) white.push(strip(startX + i * sw, cz, LINE_W, sd));
      // back line (the edge the car noses into)
      const backZ = r.faces < 0 ? r.z0 : r.z1;
      white.push(strip(0, backZ, count * sw, LINE_W));
      for (let i = 0; i < count; i++) {
        const x = startX + (i + 0.5) * sw;
        const angle = r.faces < 0 ? Math.PI : 0;
        this.stalls.push({ x, z: cz, angle, row: ri });
        // the two stalls nearest the entrance on the first double row are accessible
        if (ri === 1 && (i === Math.floor(count / 2) - 1 || i === Math.floor(count / 2))) {
          blue.push(strip(x, cz, sw - LINE_W * 2, sd - 0.4));
        }
      }
    });

    // driving direction arrows in the aisles
    const arrows = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const next = rows[i + 1];
      if (!next || next.z0 - r.z1 < aisle - 0.5) continue;
      const az = (r.z1 + next.z0) / 2;
      this.aisles.push(az);
      for (const ax of [-30, 0, 30]) {
        const g = new THREE.ShapeGeometry(arrowShape());
        g.rotateX(-Math.PI / 2);
        g.rotateY(i % 2 ? Math.PI / 2 : -Math.PI / 2);
        g.translate(ax, PAINT_Y, az);
        arrows.push(g);
      }
    }

    // yellow edge line and a stop bar at the entrance
    const m = 0.5;
    yellow.push(strip(0, -depth / 2 + m, width - 2 * m, 0.15));
    yellow.push(strip(-width / 2 + m, 0, 0.15, depth - 2 * m));
    yellow.push(strip(width / 2 - m, 0, 0.15, depth - 2 * m));
    const southSeg = (width - 2 * LOT.entranceHalf) / 2 - m;
    yellow.push(strip(-(LOT.entranceHalf + southSeg / 2), depth / 2 - m, southSeg, 0.15));
    yellow.push(strip(LOT.entranceHalf + southSeg / 2, depth / 2 - m, southSeg, 0.15));
    white.push(strip(0, depth / 2 + 1.5, 9, 0.4));
    // access road centre line (dashed)
    for (let d = depth / 2 + 6; d < depth / 2 + 118; d += 6) yellow.push(strip(0, d, 0.15, 3));

    const paint = (color, rough) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: rough,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    const add = (geos, mat, name) => {
      if (!geos.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.receiveShadow = true;
      mesh.name = name;
      this.group.add(mesh);
      geos.forEach((g) => g.dispose());
    };
    add(white.concat(arrows), paint(0xe9e7df, 0.6), 'markings-white');
    add(yellow, paint(0xe2b42a, 0.6), 'markings-yellow');
    add(blue, paint(0x2a5fae, 0.7), 'markings-blue');
  }

  buildWheelStops() {
    const geo = new THREE.BoxGeometry(1.8, 0.14, 0.22);
    geo.translate(0, 0.07, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xbab5ab, roughness: 0.85, map: this.concrete });
    const mesh = new THREE.InstancedMesh(geo, mat, this.stalls.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    this.stalls.forEach((s, i) => {
      // 0.7 m in front of the back line
      const back = s.angle === Math.PI ? -1 : 1;
      m.compose(new THREE.Vector3(s.x, 0, s.z + back * (LOT.stallDepth / 2 - 0.7)), q, one);
      mesh.setMatrixAt(i, m);
      this.solids.push({ type: 'bump', x: s.x, z: s.z + back * (LOT.stallDepth / 2 - 0.7), w: 1.7, d: 0.12, h: 0.14, slope: 0.08 });
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'wheel-stops';
    this.group.add(mesh);
  }

  buildCurbsAndSidewalk() {
    const { width, depth, entranceHalf } = LOT;
    const curbH = 0.15;
    const curbW = 0.3;
    const walkW = 3;
    const hw = width / 2;
    const hd = depth / 2;

    const curbMat = new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.8, map: this.concrete });
    const walkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: this.concrete });

    const curbs = [];
    const walks = [];
    const box = (list, x0, z0, x1, z1, h) => {
      const g = new THREE.BoxGeometry(x1 - x0, h, z1 - z0);
      // world-scaled uvs on the top face are enough for the concrete grain
      g.translate((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
      const pos = g.attributes.position;
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 3 + pos.getY(i) / 3, pos.getZ(i) / 3);
      list.push(g);
      // wheels roll over these, so their edges are slightly sloped
      this.solids.push({ type: 'bump', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, slope: 0.12 });
    };
    // curb ring (with the entrance gap on the south side)
    box(curbs, -hw - curbW, -hd - curbW, hw + curbW, -hd, curbH);
    box(curbs, -hw - curbW, -hd, -hw, hd + curbW, curbH);
    box(curbs, hw, -hd, hw + curbW, hd + curbW, curbH);
    box(curbs, -hw, hd, -entranceHalf, hd + curbW, curbH);
    box(curbs, entranceHalf, hd, hw, hd + curbW, curbH);
    // sidewalk ring, slightly lower than the curb top
    const o = curbW;
    box(walks, -hw - o - walkW, -hd - o - walkW, hw + o + walkW, -hd - o, curbH - 0.02);
    box(walks, -hw - o - walkW, -hd - o, -hw - o, hd + o + walkW, curbH - 0.02);
    box(walks, hw + o, -hd - o, hw + o + walkW, hd + o + walkW, curbH - 0.02);
    box(walks, -hw - o, hd + o, -entranceHalf, hd + o + walkW, curbH - 0.02);
    box(walks, entranceHalf, hd + o, hw + o, hd + o + walkW, curbH - 0.02);
    // curbs along the access road
    box(curbs, -5.3, hd + o + walkW, -5, hd + 120, curbH);
    box(curbs, 5, hd + o + walkW, 5.3, hd + 120, curbH);

    for (const [list, mat, name] of [
      [curbs, curbMat, 'curbs'],
      [walks, walkMat, 'sidewalk'],
    ]) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = name === 'curbs';
      mesh.receiveShadow = true;
      mesh.name = name;
      this.group.add(mesh);
      list.forEach((g) => g.dispose());
    }

    this.lampSpots = [];
    for (let x = -hw + 5; x <= hw - 5; x += 22.5) {
      this.lampSpots.push({ x, z: -hd - o - walkW / 2, face: 1 });
      if (Math.abs(x) > entranceHalf + 2) this.lampSpots.push({ x, z: hd + o + walkW / 2, face: -1 });
    }
    for (let z = -hd + 14; z <= hd - 10; z += 22) {
      this.lampSpots.push({ x: -hw - o - walkW / 2, z, face: 0 });
      this.lampSpots.push({ x: hw + o + walkW / 2, z, face: 2 });
    }
  }
}
