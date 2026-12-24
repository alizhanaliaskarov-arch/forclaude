// Working mirrors for the view from the cabin. Each is a small camera looking backwards; one of
// the three (or the rear camera, while reversing) is refreshed per frame, so the cost is one extra
// low-resolution pass at most.
import * as THREE from 'three';

// aim in car space (+x left, +z forward), horizontal field of view in degrees
const SETUP = {
  c: { out: 0, down: 0.05, hfov: 44, size: [416, 96], hideCar: true },
  l: { out: 0.1, down: 0.13, hfov: 38, size: [288, 156] },
  r: { out: -0.1, down: 0.13, hfov: 38, size: [288, 156] },
};

export class Mirrors {
  /**
   * @param faces {c, l, r} meshes with uv 0..1, u growing to the car's left
   * @param places the model's own notes: mirror_c and mirror_side, [x, y, z] of the glass
   */
  constructor(faces, places, every = 1) {
    const [sx, sy, sz] = places.mirror_side;
    const at = { c: places.mirror_c, l: [sx, sy, sz], r: [-sx, sy, sz] };
    this.every = every; // 2 = refresh on every second frame only
    this.frame = 0;
    this.items = Object.entries(SETUP).map(([key, s]) => {
      const [w, h] = s.size;
      // half floats keep the light linear; tone mapping happens once, in the main picture
      const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
      const vfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(s.hfov / 2)) * (h / w));
      const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(vfov), w / h, 0.05, 6000);
      return { ...s, at: at[key], mesh: faces[key], metal: faces[key].material, camera, target, live: new THREE.MeshBasicMaterial({ map: target.texture }) };
    });
    this.on = false;
    this.extra = this.next = null; // the rear camera takes its turn, too
  }

  setActive(on) {
    this.on = on;
    this.items.forEach((m) => (m.mesh.material = on ? m.live : m.metal));
    this.fill = on ? this.items.length : 0; // draw all of them once, straight away
  }

  /** Calls fn for the materials that show the picture. */
  eachMaterial(fn) {
    this.items.forEach((m) => fn(m.live));
  }

  dispose() {
    this.items.forEach((m) => (m.target.dispose(), m.live.dispose()));
  }

  update(renderer, scene, car) {
    if (!this.on) return;
    this.frame++;
    if (this.fill > 0) {
      this.fill = 0;
      this.items.forEach((m) => this.draw(m, renderer, scene, car));
    } else if (this.next) {
      this.draw(this.next, renderer, scene, car); // the screen must not start with an old picture
      this.next = null;
    } else if (this.frame % this.every === 0) {
      const i = (this.frame / this.every) % (this.items.length + (this.extra ? 1 : 0));
      this.draw(this.items[i] ?? this.extra, renderer, scene, car);
    }
  }

  draw(m, renderer, scene, car) {
    const { camera } = m;
    camera.position.fromArray(m.at).applyQuaternion(car.quaternion).add(car.position);
    camera.up.set(0, 1, 0).applyQuaternion(car.quaternion);
    const dir = new THREE.Vector3(Math.sin(m.out), -Math.sin(m.down), -Math.cos(m.out)).applyQuaternion(car.quaternion);
    camera.lookAt(dir.add(camera.position));
    const { root } = car.model;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false; // last frame's shadows are good enough here
    if (m.hideCar) root.visible = false;
    renderer.setRenderTarget(m.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    root.visible = true;
    renderer.shadowMap.autoUpdate = autoUpdate;
  }
}
