// The picture on the centre screen while reversing: what a small camera above the rear number plate
// sees, and the lines along which the car will roll with the wheels turned as they are.
import * as THREE from 'three';

const [W, H] = [384, 200];
const DOWN = 0.5; // the camera's pitch, radians
const HFOV = 1.9;
const TAN = Math.tan(HFOV / 2);
const MARKS = [[0.45, '#ff4b3a'], [1.2, '#ffc928'], [2.6, '#4fd08a']]; // metres behind the bumper

export class RearCamera {
  /** @param mesh the screen @param ud notes of the model @param dims of the car */
  constructor(mesh, ud, dims) {
    this.mesh = mesh;
    this.dims = dims;
    this.at = [0, ud.plate_r[1] + 0.10, -dims.length / 2 - 0.01];
    this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
    const { texture } = this.target;
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.x = -1; // left on the screen is left of the car, as in a mirror
    this.camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan((TAN * H) / W)), W / H, 0.05, 6000);
    this.live = new THREE.MeshBasicMaterial({ map: texture });
    this.dark = mesh.material;
    const c = document.createElement('canvas');
    [c.width, c.height] = [W, H];
    this.g = c.getContext('2d');
    this.lines = new THREE.CanvasTexture(c);
    this.lines.colorSpace = THREE.SRGBColorSpace;
    this.overlay = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ map: this.lines, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.overlay.visible = false;
    this.overlay.userData.surface = 'screen';
    mesh.add(this.overlay);
    // the mirrors draw it as one of theirs
    this.item = { out: 0, down: DOWN, hideCar: true, at: this.at, camera: this.camera, target: this.target };
  }

  /** @returns whether it has just been switched on */
  set(on) {
    if (on === this.overlay.visible) return false;
    this.overlay.visible = on;
    this.mesh.material = on ? this.live : this.dark;
    return on;
  }

  /** A place behind the car (x to its left, d behind the bumper, on the ground) in the picture. */
  point(x, d) {
    const depth = Math.max(0.05, d * Math.cos(DOWN) + this.at[1] * Math.sin(DOWN));
    const up = d * Math.sin(DOWN) - this.at[1] * Math.cos(DOWN);
    return [W * (0.5 - x / depth / TAN / 2), H * 0.5 - (W * up) / depth / TAN / 2];
  }

  /** @param steer angle of the front wheels, + = left */
  guide(steer) {
    if (Math.abs(steer - (this.drawn ?? 9)) < 0.004) return;
    this.drawn = steer;
    const { g } = this;
    const { length, wheelbase, rearAxleZ, trackHalf } = this.dims;
    const start = length / 2 + rearAxleZ; // from the rear axle to the bumper
    const k = Math.tan(steer) / wheelbase || 1e-6;
    const half = trackHalf + 0.13;
    const at = (side, d) => {
      const a = k * (start + d);
      return this.point((1 - Math.cos(a)) / k + side * half * Math.cos(a), Math.sin(a) / k - start - side * half * Math.sin(a));
    };
    g.clearRect(0, 0, W, H);
    g.lineCap = g.lineJoin = 'round';
    let from = 0.12;
    for (const [to, color] of MARKS) {
      g.strokeStyle = color;
      g.lineWidth = 5;
      g.beginPath();
      for (const side of [1, -1]) {
        for (let i = 0; i <= 8; i++) g[i ? 'lineTo' : 'moveTo'](...at(side, from + ((to - from) * i) / 8));
        const inward = [at(side, to), at(side * 0.72, to)];
        g.moveTo(...inward[0]);
        g.lineTo(...inward[1]);
      }
      g.stroke();
      from = to;
    }
    g.fillStyle = 'rgba(8,12,17,.62)';
    g.beginPath();
    g.roundRect(10, 10, 118, 28, 6);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '600 17px "Sofia Sans Condensed", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('Камера сзади', 20, 25);
    this.lines.needsUpdate = true;
  }

  dispose() {
    this.target.dispose();
    this.live.dispose();
    this.lines.dispose();
    this.overlay.material.dispose();
  }
}
