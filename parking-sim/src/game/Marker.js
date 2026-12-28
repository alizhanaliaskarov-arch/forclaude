// Shows where to go: glowing lines and a car outline in the parking place, gates on the way.
import * as THREE from 'three';

const YELLOW = new THREE.Color(0xffc21a);
const GREEN = new THREE.Color(0x35d07f);
const RED = new THREE.Color(0xff5a3c);

const glow = (o) => new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, ...o });

/** The car seen from above with its lamps and windows, so the drawing tells nose from tail. */
function footprint({ outline, glass: [a, b, c0, d] }) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [128, 320];
  const g = c.getContext('2d');
  const at = (x, z) => [64 + x * 62, 160 - z * 66];
  const path = (pts) => {
    g.beginPath();
    pts.forEach(([x, z]) => g.lineTo(...at(x, z)));
    g.closePath();
  };
  path([...outline.map(([z, w]) => [w, z]), ...[...outline].reverse().map(([z, w]) => [-w, z])]);
  g.fillStyle = 'rgba(255,255,255,.3)';
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#fff';
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)';
  path([[-0.72, a], [0.72, a], [0.58, b], [-0.58, b]]);
  g.fill();
  path([[-0.55, c0], [0.55, c0], [0.66, d], [-0.66, d]]);
  g.fill();
  const nose = outline[0][0];
  for (const s of [-1, 1]) {
    path([[s * 0.42, nose - 0.08], [s * 0.76, nose - 0.16], [s * 0.72, nose - 0.41], [s * 0.4, nose - 0.28]]);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fadeUp() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [4, 64];
  const g = c.getContext('2d');
  const f = g.createLinearGradient(0, 64, 0, 0);
  f.addColorStop(0, 'rgba(255,255,255,.62)');
  f.addColorStop(0.35, 'rgba(255,255,255,.18)');
  f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}

const flat = (w, l) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);

export class Marker {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'marker';
    this.group.visible = false;
    this.time = 0;
    this.lines = glow({ opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    this.walls = glow({ map: fadeUp() });
    this.car = glow({ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.arrow = glow({ opacity: 0.95 });
    this.place = new THREE.Group();
    this.gate = new THREE.Group();
    this.pointer = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 4).rotateX(Math.PI), this.arrow);
    this.group.add(this.place, this.gate, this.pointer);
    // gate: two posts of light and a chevron on the ground between them
    this.posts = [-1, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), this.lines));
    const chevron = new THREE.Shape([[-0.8, -0.5], [0, 0.5], [0.8, -0.5], [0.8, 0.1], [0, 1.1], [-0.8, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.chevrons = [-1.7, 0, 1.7].map((z) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(chevron).rotateX(-Math.PI / 2).rotateY(Math.PI), this.lines);
      m.position.set(0, 0.03, z);
      return m;
    });
    this.gate.add(...this.posts, ...this.chevrons);
  }

  /** Draws the outline of the car that has to be parked. */
  setCar(spec) {
    this.car.map?.dispose();
    this.car.map = footprint(spec);
    this.car.needsUpdate = true;
  }

  /** @param target {x, z, yaw, w, l} @param tail the car has to stand with its tail to the closed end */
  setPlace(target, tail) {
    this.target = target;
    this.place.visible = true;
    for (const m of this.place.children) m.geometry.dispose();
    this.place.clear();
    const { w, l } = target;
    const add = (geo, mat, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.renderOrder = 3;
      this.place.add(m);
    };
    const [a, b] = [w / 2 - 0.09, l / 2 - 0.09];
    for (const s of [-1, 1]) {
      add(flat(0.1, l - 0.08), this.lines, s * a, 0.026, 0);
      add(flat(w - 0.08, 0.1), this.lines, 0, 0.026, s * b);
      add(new THREE.PlaneGeometry(l, 0.9), this.walls, (s * w) / 2, 0.47, 0, Math.PI / 2);
    }
    add(new THREE.PlaneGeometry(w, 0.9), this.walls, 0, 0.47, l / 2);
    add(flat(1.94, 4.85), this.car, 0, 0.024, 0, tail ? 0 : Math.PI);
    this.place.position.set(target.x, target.y || 0, target.z);
    this.place.rotation.y = target.yaw;
    this.group.visible = true;
  }

  /** Gates of a contest: the same, but across a whole street they are taller. @param target to stop in, or a line */
  setCourse(target) {
    this.place.visible = !target.line;
    if (target.line) this.place.clear();
    else this.setPlace(target, true);
    this.group.visible = true;
  }

  hide() {
    this.group.visible = false;
  }

  /** @param session the running task */
  update(dt, session) {
    if (!this.group.visible) return;
    this.time += dt;
    const next = session.next;
    const gate = next !== session.target;
    this.gate.visible = gate;
    if (gate) {
      this.gate.position.set(next.x, 0, next.z);
      this.gate.rotation.y = next.yaw;
      this.posts.forEach((p, i) => p.position.set(((i ? 1 : -1) * next.w) / 2, next.w > 8 ? 1.5 : 0.75, 0));
      const wide = next.w > 8;
      for (const p of this.posts) p.scale.set(wide ? 2 : 1, wide ? 2 : 1, wide ? 2 : 1);
      for (const c of this.chevrons) c.scale.setScalar(wide ? 1.7 : 1);
      this.chevrons.forEach((c, i) => (c.position.z = (i - 1) * (wide ? 3 : 1.7)));
    }
    const { fit } = session;
    const color = fit?.wrongWay ? RED : fit?.ok ? GREEN : YELLOW;
    for (const m of [this.lines, this.walls, this.car, this.arrow]) m.color.copy(color);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.2);
    const wait = gate ? 0.35 : 1; // the place stays dim until all gates are passed
    this.walls.opacity = wait * (0.55 + 0.45 * pulse);
    this.car.opacity = wait * (fit && fit.distance < 2.6 ? 0.25 : 0.62);
    this.pointer.position.set(next.x, (next.y || 0) + (gate ? (next.w > 8 ? 3.8 : 2.5) : next.y === undefined ? 3.1 : 2.1) + (next.y === undefined ? 0.22 : 0.1) * pulse, next.z);
    this.pointer.rotation.y = this.time * 1.4;
    this.pointer.visible = !(fit && fit.distance < 3.2);
  }
}
