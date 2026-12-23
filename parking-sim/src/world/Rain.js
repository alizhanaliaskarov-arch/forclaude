// Falling rain around the camera, and the splashes it makes. The drops live on the graphics card: each
// has its own place in a box that moves along with the viewer and wraps around at the edges.
import * as THREE from 'three';
import { LAMP_GLSL, shared } from './ambience.js';

const BOX = [34, 17, 34];

function quads(count, shape) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  return g;
}

export class Rain {
  constructor({ drops }) {
    this.group = new THREE.Group();
    this.group.name = 'rain';
    this.group.visible = false;
    this.uniforms = {
      ...shared,
      eye: { value: new THREE.Vector3() },
      fall: { value: 0 }, // metres fallen since the start
      drift: { value: new THREE.Vector2() }, // blown sideways by the wind
      wind: { value: new THREE.Vector2(1.6, 0.9) },
      rush: { value: new THREE.Vector3() }, // speed of the viewer: it leans the streaks
      car: { value: new THREE.Matrix4() }, // into the space of the car
      cabin: { value: new THREE.Vector3(0.9, 1.5, 2.3) },
      sky: { value: new THREE.Vector3(1, 1, 1) },
    };
    const material = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uniforms, vertexShader, fragmentShader });
    const HEAD = `
      attribute vec4 seed;
      uniform vec3 eye, rush, cabin, sky;
      uniform vec2 drift, wind;
      uniform float fall, uTime;
      uniform mat4 car;
      varying vec2 vAt;
      varying vec4 vLight;
      ${LAMP_GLSL}
      const vec3 BOX = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')});
      bool indoors(vec3 p) {
        vec3 q = (car * vec4(p, 1.0)).xyz;
        return abs(q.x) < cabin.x && abs(q.z) < cabin.z && q.y < cabin.y && q.y > -0.5;
      }`;
    const streaks = new THREE.Mesh(
      quads(drops, [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]),
      material(`${HEAD}
        void main() {
          vec3 p = seed.xyz * BOX;
          p.y -= fall * (0.85 + 0.3 * seed.w);
          p.xz += drift;
          vec3 low = eye - BOX * vec3(0.5, 0.42, 0.5);
          p = low + mod(p - low, BOX);
          vec3 v = vec3(wind.x, -8.6, wind.y) - rush * 0.8;
          vec3 tail = v * -0.034;
          vec3 look = p - eye;
          vec3 side = normalize(cross(tail, look));
          float d = length(look);
          vec3 at = p + tail * position.y + side * position.x * (0.0026 + 0.0008 * d);
          vAt = position.xy;
          vec3 lamps = lampLight(p);
          float a = smoothstep(0.35, 1.6, d) * smoothstep(17.0, 9.0, d);
          vLight = vec4(sky + lamps * 0.75, a * (0.5 + 0.35 * min(1.0, length(lamps))));
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
          if (p.y < 0.0 || indoors(p) || indoors(at)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`, `
        varying vec2 vAt;
        varying vec4 vLight;
        void main() {
          gl_FragColor = vec4(vLight.rgb, vLight.a * (1.0 - abs(vAt.x)) * vAt.y * (2.0 - vAt.y));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`),
    );
    const splashes = new THREE.Mesh(
      quads(Math.round(drops / 6), [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]),
      material(`${HEAD}
        void main() {
          float t = uTime * 2.6 + seed.w * 9.0, life = fract(t);
          float turn = floor(t);
          vec2 place = fract(seed.xy + vec2(turn * 0.618, turn * 0.381)) * 26.0;
          vec2 low = eye.xz - 13.0;
          vec3 p = vec3(low + mod(place - low, 26.0), 0.0).xzy;
          vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
          float s = (0.018 + 0.05 * life) * (0.7 + 0.6 * seed.z);
          vec3 at = p + right * position.x * s + vec3(0.0, 0.015 + position.y * s * 1.1, 0.0);
          vAt = position.xy;
          vLight = vec4(sky + lampLight(p) * 0.8, (1.0 - life) * 0.55 * smoothstep(13.0, 7.0, distance(p, eye)));
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
          if (indoors(p + vec3(0.0, 0.5, 0.0))) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`, `
        varying vec2 vAt;
        varying vec4 vLight;
        void main() {
          // a little crown: thin at the bottom, open at the top
          float r = length(vec2(vAt.x, vAt.y * 0.9));
          float crown = smoothstep(0.55, 0.8, r) * smoothstep(1.0, 0.85, r);
          gl_FragColor = vec4(vLight.rgb, vLight.a * crown);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`),
    );
    for (const m of [streaks, splashes]) {
      m.frustumCulled = false;
      m.renderOrder = 5;
      this.group.add(m);
    }
    this.last = new THREE.Vector3();
    this.speed = new THREE.Vector3();
  }

  /** @param a from atmosphere() */
  set(a) {
    this.group.visible = a.rain > 0;
    const k = a.time === 'night' ? 0.05 : a.time === 'sunset' ? 0.36 : 0.95;
    this.uniforms.sky.value.set(k * 0.93, k * 0.97, k * 1.05);
  }

  update(dt, camera, car) {
    if (!this.group.visible) return;
    const u = this.uniforms;
    u.fall.value = (u.fall.value + dt * 8.6) % 1700;
    u.drift.value.addScaledVector(u.wind.value, dt);
    if (dt > 0) {
      this.speed.copy(camera.position).sub(this.last).divideScalar(dt);
      if (this.speed.length() > 80) this.speed.set(0, 0, 0); // the picture has jumped
      u.rush.value.lerp(this.speed, Math.min(1, dt * 6));
    }
    this.last.copy(camera.position);
    u.eye.value.copy(camera.position);
    u.car.value.copy(car.model.root.matrixWorld).invert();
    u.cabin.value.set(car.spec.trackHalf + 0.12, car.spec.roof.y + car.spec.roof.half[1] + 0.12, car.spec.length / 2);
  }
}
