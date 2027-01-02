// Bits that fly off in a crash, and the smoke of a broken engine.
import * as THREE from 'three';

const BITS = 70;
const PUFFS = 28;
const COLORS = { glass: 0xbfd2da, red: 0x8a1014, dark: 0x17181a };

export class Debris {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'debris';
    const g = new THREE.TetrahedronGeometry(0.03);
    g.scale(1, 0.28, 0.8);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.2, flatShading: true }), BITS);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3);
    this.mesh.frustumCulled = false;
    this.bits = Array.from({ length: BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), size: 1 }));
    this.next = 0;

    const at = new Float32Array(PUFFS * 3);
    const look = new Float32Array(PUFFS * 2); // size in metres, opacity
    const smoke = new THREE.BufferGeometry();
    smoke.setAttribute('position', new THREE.BufferAttribute(at, 3));
    smoke.setAttribute('aLook', new THREE.BufferAttribute(look, 2));
    this.smoke = new THREE.Points(smoke, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { height: { value: 600 }, tone: { value: new THREE.Color(0.36, 0.36, 0.37) } },
      vertexShader: `attribute vec2 aLook; varying float vA; uniform float height;
        void main() { vA = aLook.y; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
          gl_PointSize = min(300.0, aLook.x * height * projectionMatrix[1][1] * 0.5 / max(0.3, -p.z)); }`,
      fragmentShader: `varying float vA; uniform vec3 tone;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = vA * pow(max(0.0, 1.0 - d), 1.9); if (a < 0.004) discard; gl_FragColor = vec4(tone, a); }`,
    }));
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 3;
    this.puffs = Array.from({ length: PUFFS }, () => ({ age: 9, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.puff = 0;
    this.wait = 0;
    this.group.add(this.mesh, this.smoke);
    this.clear();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
  }

  clear() {
    for (const b of this.bits) b.life = 0;
    for (const s of this.puffs) s.age = 9;
    this.group.visible = false;
    this.busy = false;
  }

  /** @param floor height of what the bits fall on
   * @param at {x, y, z, dx, dz}: the place and the push on the car @param v how hard @param kinds what breaks */
  burst(at, v, kinds, speed, floor = 0) {
    const n = Math.min(26, Math.round((v - 1.5) * 4));
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next];
      const rnd = () => Math.random() - 0.5;
      this.next = (this.next + 1) % BITS;
      b.life = 24 + Math.random() * 6;
      b.sharp = true; // until a wheel has been on it
      b.p.set(at.x + rnd() * 0.5, at.y + rnd() * 0.3, at.z + rnd() * 0.5);
      b.v.set(speed.x * 0.5 + rnd() * v * 0.55 + at.dx, 0.8 + Math.random() * v * 0.22, speed.z * 0.5 + rnd() * v * 0.55 + at.dz);
      b.r.set(Math.random() * 6, Math.random() * 6, 0);
      b.size = 0.5 + Math.random() * 1.1;
      b.still = false;
      b.floor = floor + 0.02;
      this.mesh.setColorAt(this.bits.indexOf(b), new THREE.Color(COLORS[kinds[i % kinds.length]]));
    }
    if (n > 0) this.mesh.instanceColor.needsUpdate = this.busy = true;
  }

  /** Does a wheel at this place pick up a splinter? Most of them only crunch. */
  prick(x, z) {
    if (!this.busy) return false;
    for (const b of this.bits) {
      if (b.life <= 0 || !b.still || !b.sharp || Math.abs(b.p.x - x) > 0.13 || Math.abs(b.p.z - z) > 0.13) continue;
      b.sharp = false;
      if (Math.random() < 0.12) return true;
    }
    return false;
  }

  /** @param source place where smoke comes out @param amount 0..1 */
  update(dt, source, amount, height) {
    this.wait -= dt;
    if (amount > 0.03 && this.wait <= 0 && dt > 0) {
      this.wait = 0.13 - 0.05 * amount;
      const s = this.puffs[this.puff];
      this.puff = (this.puff + 1) % PUFFS;
      s.age = 0;
      s.amount = amount;
      s.p.copy(source).add(this._s.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.3));
      s.v.set((Math.random() - 0.5) * 0.3 + 0.25, 0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3);
      this.busy = true;
    }
    this.group.visible = this.busy;
    if (!this.busy) return;
    let alive = false;
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        alive = true;
        b.life -= dt;
        if (!b.still) {
          b.v.y -= 9.8 * dt;
          b.p.addScaledVector(b.v, dt);
          b.r.x += dt * 9;
          b.r.y += dt * 6;
          if (b.p.y < b.floor) {
            b.p.y = b.floor;
            b.v.multiplyScalar(0.4);
            b.v.y = Math.abs(b.v.y);
            if (b.v.length() < 0.5) {
              b.still = true;
              b.r.x = b.r.z = 0;
            }
          }
        }
      }
      const k = b.size * Math.min(1, Math.max(0, b.life));
      this._m.compose(b.p, this._q.setFromEuler(b.r), this._s.set(k, k, k));
      this.mesh.setMatrixAt(i, this._m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    const { position, aLook } = this.smoke.geometry.attributes;
    this.puffs.forEach((s, i) => {
      s.age += dt;
      const t = s.age / 2.6;
      if (t < 1) {
        alive = true;
        s.p.addScaledVector(s.v, dt);
        s.v.y *= 1 - 0.35 * dt;
      }
      position.setXYZ(i, s.p.x, s.p.y, s.p.z);
      aLook.setXY(i, 0.45 + 1.9 * t, t < 1 ? 0.85 * s.amount * Math.min(1, t * 8) * (1 - t) : 0);
    });
    position.needsUpdate = aLook.needsUpdate = true;
    this.smoke.material.uniforms.height.value = height;
    this.busy = alive;
  }
}
