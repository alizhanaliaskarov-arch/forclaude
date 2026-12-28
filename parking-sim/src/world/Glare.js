// The glare around the street lamps at night: one sprite each, all in one draw call.
import * as THREE from 'three';
import { glowTexture } from './ambience.js';

export class Glare {
  /** @param spots [[x, y, z], ...] */
  constructor(spots, color = [1, 0.77, 0.48]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { color: { value: new THREE.Vector3(...color) }, map: { value: glowTexture() }, strength: { value: 0 }, size: { value: 2.4 }, haze: { value: 900 }, pixels: { value: 700 } },
      vertexShader: `
        uniform float size, pixels, haze;
        varying float vFar;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          float d = -p.z;
          vFar = exp(-d / haze);
          p.xyz *= 1.0 - 0.5 / max(d, 1.0); // a little closer than the lamp itself
          gl_Position = projectionMatrix * p;
          gl_PointSize = clamp(size * projectionMatrix[1][1] * pixels / max(d, 0.5), 2.0, 320.0);
        }`,
      fragmentShader: `
        uniform sampler2D map;
        uniform vec3 color;
        uniform float strength;
        varying float vFar;
        void main() {
          gl_FragColor = vec4(color * texture2D(map, gl_PointCoord).a * strength * vFar, 1.0);
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.name = 'glare';
    this.points.visible = false;
    this.points.frustumCulled = false;
  }

  /** @param strength 0 = off @param size metres @param haze metres after which it fades */
  set(strength, size, haze) {
    const u = this.material.uniforms;
    u.strength.value = strength;
    u.size.value = size;
    u.haze.value = haze;
    this.points.visible = strength > 0;
  }
}
