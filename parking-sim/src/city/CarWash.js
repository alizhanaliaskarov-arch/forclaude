// The car wash: a bay one drives through, with a gantry that runs along the car on rails.
import * as THREE from 'three';
import { Batch } from '../world/geometry.js';
import { shine } from '../world/ambience.js';


const DROPS = 220;
const BLUE = 0x1b57b5;
const WHITE = 0xe9ecee;
const IN = 0.02; // the floor lies just above the asphalt
const WALL = 0.95; // height of the solid part of the walls, glass above

function signTexture() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 72];
  const g = c.getContext('2d');
  g.fillStyle = '#1b57b5';
  g.fillRect(0, 0, 512, 72);
  g.fillStyle = '#f6f2e6';
  g.font = '700 50px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('АВТОМОЙКА', 256, 39);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A roll of bristles, lying along y from 0 to h. */
function brush(r, h, colors) {
  const b = new Batch();
  b.pole(0x3a3f45, 0, 0, 0, 0.07, h, 8);
  const rows = Math.round(h / 0.11);
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + i * 0.23;
      b.box(colors[Math.floor((i + k * 0.9) / 3) % colors.length], (Math.cos(a) * r) / 2, (i * h) / rows + 0.01, (Math.sin(a) * r) / 2, r, h / rows - 0.02, 0.05, -a);
    }
  }
  return b;
}

export class CarWash {
  /** @param place one of WASHES */
  constructor(place, matte, metal) {
    this.place = place;
    const { x, z, l, w, h } = place;
    this.group = new THREE.Group();
    this.group.name = 'car-wash';
    this.group.position.set(x, 0, z);
    const [m, s, roof] = [new Batch(), new Batch(), new Batch()];
    this.solids = [];
    m.box(0x85898c, 0, 0, 0, l, IN, w - 0.1);
    m.box(0x22262a, 0, 0, 0, l - 0.4, IN + 0.008, 0.34); // drain
    for (const k of [-1, 1]) {
      const at = k * (w / 2 + 0.13);
      m.box(WHITE, 0, 0, at, l, WALL, 0.24);
      m.box(BLUE, 0, WALL - 0.16, at, l + 0.02, 0.17, 0.26);
      for (let i = 0; i <= 4; i++) s.box(0xc9ced2, -l / 2 + 0.12 + (i * (l - 0.24)) / 4, 0, at, 0.2, h, 0.2);
      s.box(0x8f959b, 0, IN, k * (w / 2 - 0.28), l - 0.5, 0.05, 0.08); // rails
      for (const e of [-1, 1]) {
        m.pole(0xffc928, e * (l / 2 + 0.55), 0, k * (w / 2 - 0.1), 0.09, 1, 10);
        m.pole(0x1b1d20, e * (l / 2 + 0.55), 0.62, k * (w / 2 - 0.1), 0.093, 0.16, 10);
        this.solids.push({ type: 'pole', x: x + e * (l / 2 + 0.55), z: z + k * (w / 2 - 0.1), r: 0.1, h: 1 });
      }
      this.solids.push({ type: 'box', x, z: z + at, w: l, d: 0.3, h, wall: true });
    }
    // the pay machine beside the entrance
    m.box(BLUE, l / 2 + 1.7, 0, -w / 2 - 0.5, 0.45, 1.5, 0.5);
    m.box(0x10151b, l / 2 + 1.94, 0.95, -w / 2 - 0.5, 0.03, 0.32, 0.36);
    this.solids.push({ type: 'box', x: x + l / 2 + 1.7, z: z - w / 2 - 0.5, w: 0.45, d: 0.5, h: 1.5 });

    roof.box(0x5b6166, 0, h, 0, l + 0.5, 0.14, w + 0.9);
    for (const k of [-1, 1]) {
      roof.box(BLUE, 0, h - 0.1, k * (w / 2 + 0.42), l + 0.6, 0.85, 0.12);
      roof.box(BLUE, k * (l / 2 + 0.26), h - 0.1, 0, 0.12, 0.85, w + 0.95);
    }
    for (const at of [-4, 0, 4]) for (const k of [-1.3, 1.3]) roof.box(0xfffbe8, at, h - 0.05, k, 1.3, 0.05, 0.2);
    shine(x, z, { power: 0.9, h: 3.2, color: [0.92, 0.97, 1] });
    shine(x + l / 2 + 2, z, { power: 0.5, h: 3, color: [0.92, 0.97, 1] });

    const glass = new THREE.Mesh(new THREE.BoxGeometry(l - 0.2, h - WALL, 0.03), new THREE.MeshStandardMaterial({ color: 0xbfd8e4, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.2, depthWrite: false }));
    glass.position.set(0, (h + WALL) / 2, w / 2 + 0.13);
    const other = glass.clone();
    other.position.z *= -1;
    this.roof = new THREE.Group();
    this.roof.add(roof.mesh(matte, 'wash-roof'));
    const face = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6 });
    face.emissiveMap = face.map;
    this.face = face;
    for (const k of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.65), face);
      sign.position.set(k * (l / 2 + 0.33), h + 0.32, 0);
      sign.rotation.y = (k * Math.PI) / 2;
      this.roof.add(sign);
    }
    this.group.add(m.mesh(matte, 'wash'), s.mesh(metal, 'wash-metal'), glass, other, this.roof);
    this.buildGantry(matte, metal);
    this.buildWater();
    this.home = -l / 2 + 0.6; // parks at the far end
    this.at = this.home;
    this.pose(this.at, 1, 2.6);
  }

  buildGantry(matte, metal) {
    const { w, h } = this.place;
    const top = h - 0.35;
    const g = (this.gantry = new THREE.Group());
    const [m, s] = [new Batch(), new Batch()];
    for (const k of [-1, 1]) {
      m.box(BLUE, 0, 0.07, k * (w / 2 - 0.28), 0.62, top - 0.05, 0.3);
      m.box(0xffc928, 0, 0.07, k * (w / 2 - 0.28), 0.7, 0.18, 0.34);
      s.bar(0xb9bfc4, [-0.4, 0.4, k * (w / 2 - 0.46)], [-0.4, top - 0.3, k * (w / 2 - 0.46)], 0.03);
      s.bar(0xb9bfc4, [0.4, 0.4, k * (w / 2 - 0.46)], [0.4, top - 0.3, k * (w / 2 - 0.46)], 0.03);
    }
    m.box(BLUE, 0, top - 0.05, 0, 0.62, 0.28, w - 0.2);
    g.add(m.mesh(matte, 'gantry'), s.mesh(metal, 'gantry-metal'));
    const tall = brush(0.44, 1.75, [0x2f6fd0, 0x2f6fd0, 0xd23b2f]).mesh(matte, 'brush');
    this.sides = [-1, 1].map((k) => {
      const b = k < 0 ? tall : tall.clone();
      b.position.set(0, 0.16, k * 1.9);
      g.add(b);
      return b;
    });
    const lying = brush(0.36, w - 1.3, [0x2f6fd0, 0x2f6fd0, 0xd23b2f]).mesh(matte, 'brush-top');
    this.over = new THREE.Group();
    lying.rotation.x = Math.PI / 2; // y of the roll becomes z
    lying.position.z = -(w - 1.3) / 2;
    this.roll = new THREE.Group();
    this.roll.add(lying);
    this.over.add(this.roll);
    g.add(this.over);
    for (const o of [tall, this.sides[1], lying]) o.matrixAutoUpdate = true;
    this.group.add(g);
  }

  buildWater() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
    this.drops = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdcecf6, size: 0.075, transparent: true, opacity: 0.75, depthWrite: false }));
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.bits = Array.from({ length: DROPS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.group.add(this.drops);
  }

  /** @param apart 0 = the side brushes touch the car, 1 = at the walls @param y height of the lying brush */
  pose(at, apart, y, touch = 1.35) {
    this.gantry.position.x = at;
    this.sides.forEach((b, i) => (b.position.z = (i ? 1 : -1) * (touch + (1.86 - touch) * apart)));
    this.over.position.y = y;
  }

  /** At night the sign lights up. */
  setNight(k) {
    this.face.emissive.setScalar(0.9 * k);
  }

  /**
   * Every frame.
   * @param job null, or {washing: Washing, x, yaw, height(z), half}: a car being washed; its place in the world and its shape
   */
  update(dt, job, camera) {
    // who looks from above sees into the bay
    const near = Math.abs(camera.x - this.place.x) < 26 && Math.abs(camera.z - this.place.z) < 26;
    this.roof.visible = !(near && camera.y > this.place.h - 0.2);
    if (!near && !job && !this.moving) return;
    let spray = false;
    let goal = [this.home, 1, 2.6, 1.35];
    if (job) {
      const { washing, half } = job;
      const { i } = washing.pass;
      const { line } = washing;
      spray = i === 0 || i === 2;
      goal = [job.x - this.place.x + line * Math.sign(Math.sin(job.yaw)), i === 1 ? 0 : 1, i === 1 ? job.height(line) + 0.33 : 2.6, half + 0.36];
      const turn = (i === 1 ? 7 : 0) * dt;
      this.sides.forEach((b, k) => (b.rotation.y += k ? turn : -turn));
      this.roll.rotation.z -= turn;
    }
    const k = 1 - Math.exp(-dt * 6);
    this.now ??= [...goal];
    this.now = this.now.map((v, i) => v + (goal[i] - v) * k);
    const old = this.at;
    this.at = job ? this.now[0] : this.at + THREE.MathUtils.clamp(this.home - this.at, -1.6 * dt, 1.6 * dt);
    this.now[0] = this.at;
    this.moving = Math.abs(this.at - old) > 1e-5;
    this.pose(this.at, this.now[1], this.now[2], this.now[3]);
    this.rain(dt, spray, job);
  }

  rain(dt, spray, job) {
    if (!spray && !this.wet) return;
    const { position } = this.drops.geometry.attributes;
    const [w, top] = [this.place.w, this.place.h - 0.45];
    let alive = false;
    for (let i = 0; i < DROPS; i++) {
      const b = this.bits[i];
      if (b.life <= 0 && spray && Math.random() < dt * 7) {
        b.life = 0.55;
        const side = i % 3;
        const [r, r2] = [Math.random(), Math.random() - 0.5];
        const at = this.at + (i % 2 ? 0.4 : -0.4);
        if (side === 2) b.p.set(at, top, r2 * 3) && b.v.set(r2, -4.5, (r - 0.5) * 1.5);
        else b.p.set(at, 0.4 + r * 1.7, (side ? 1 : -1) * (w / 2 - 0.46)) && b.v.set(r2 * 1.6, 0.6, (side ? -1 : 1) * 4.2);
      }
      if (b.life > 0) {
        alive = true;
        b.life -= dt;
        b.v.y -= 6 * dt;
        b.p.addScaledVector(b.v, dt);
        // it splashes off the car
        if (job && Math.abs(b.p.z) < job.half + 0.05 && b.p.y < 1.5 && b.life > 0.12) {
          b.life = 0.12;
          b.v.multiplyScalar(-0.25);
        }
      }
      if (b.life > 0) position.setXYZ(i, b.p.x, b.p.y, b.p.z);
      else position.setXYZ(i, 0, -5, 0);
    }
    position.needsUpdate = true;
    this.wet = this.drops.visible = alive || spray;
  }
}
