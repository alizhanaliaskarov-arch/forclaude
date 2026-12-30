// Many copies of a few things. Every kind of house, tree or lamp is one geometry; which copies are drawn is
// decided again whenever the camera has moved a little. So a city of thousands of things stays small in memory.
import * as THREE from 'three';

const SHADOW = 200; // metres up to which a copy can throw its shadow into the picture
const UP = new THREE.Vector3(0, 1, 0);

export class Herd {
  /** @param far scale of all distances: small on slow devices */
  constructor(far = 1) {
    this.far = far;
    this.group = new THREE.Group();
    this.group.name = 'herd';
    this.kinds = new Map();
    this.last = null;
  }

  /** @param parts [{geometry, material, from, to: metres from the camera, cast, receive}] */
  define(name, parts) {
    this.kinds.set(name, { parts, list: [] });
  }

  has(name) {
    return this.kinds.has(name);
  }

  put(name, x, y, z, yaw = 0, { size = 1, tall = size, tint = null } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(size, tall, size));
    this.kinds.get(name).list.push({ x, z, m: m.elements, tint: tint && new THREE.Color(tint) });
  }

  /** Call this when everything has its place. */
  build() {
    for (const [name, k] of this.kinds) {
      if (!k.list.length) continue;
      k.xs = Float32Array.from(k.list, (o) => o.x);
      k.zs = Float32Array.from(k.list, (o) => o.z);
      const tinted = k.list.some((o) => o.tint);
      k.reach = 0;
      for (const p of k.parts) {
        const mesh = (p.mesh = new THREE.InstancedMesh(p.geometry, p.material, k.list.length));
        mesh.name = name;
        mesh.frustumCulled = false;
        mesh.castShadow = p.cast !== false;
        mesh.receiveShadow = p.receive !== false;
        mesh.matrixAutoUpdate = false;
        // the near ones come first in the list, and only they are drawn into the shadow map
        mesh.onBeforeShadow = () => { mesh.count = p.dark; };
        mesh.onAfterShadow = () => { mesh.count = p.n; };
        if (tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(k.list.length * 3).fill(1), 3);
        p.near = (p.from || 0) * (p.steady ? 1 : this.far);
        p.end = p.to * (p.steady ? 1 : this.far);
        k.reach = Math.max(k.reach, p.end);
        this.group.add(mesh);
      }
    }
    return this.group;
  }

  /** @param look unit vector the camera looks along */
  update(eye, look) {
    const l = this.last;
    if (l && Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z) < 5 && l.lx * look.x + l.lz * look.z > 0.975) return;
    this.last = { x: eye.x, y: eye.y, z: eye.z, lx: look.x, lz: look.z };
    const flat = Math.hypot(look.x, look.z);
    const high = Math.max(0, eye.y - 12);
    for (const { list, parts, xs, zs, reach } of this.kinds.values()) {
      if (!list.length) continue;
      for (const p of parts) p.n = p.dark = 0;
      for (const near of [true, false]) for (let i = 0; i < list.length; i++) {
        const [dx, dz] = [xs[i] - eye.x, zs[i] - eye.z];
        const d = Math.sqrt(dx * dx + dz * dz + high * high);
        if (d > reach || d < SHADOW !== near) continue;
        if (d > 230 && flat > 0.5 && dx * look.x + dz * look.z < 0.3 * d * flat) continue; // behind the camera; what is near may still throw a shadow or be mirrored
        for (const p of parts) {
          if (d < p.near || d >= p.end || (p.aside && eye.y > p.aside && d < 30)) continue; // a roof steps aside for a camera above it
          const at = p.n++;
          if (near) p.dark = p.n;
          p.mesh.instanceMatrix.array.set(list[i].m, at * 16);
          if (list[i].tint) list[i].tint.toArray(p.mesh.instanceColor.array, at * 3);
        }
      }
      for (const p of parts) {
        const { mesh } = p;
        mesh.count = p.n;
        mesh.visible = p.n > 0;
        if (!p.n) continue;
        for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) {
          if (!a) continue;
          a.clearUpdateRanges();
          a.addUpdateRange(0, p.n * size);
          a.needsUpdate = true;
        }
      }
    }
  }

  /** Where the copies of a kind stand. */
  all(name) {
    return this.kinds.get(name)?.list || [];
  }
}
