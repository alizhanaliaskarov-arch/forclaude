// Sun (shadow-casting directional light) plus soft sky/ground fill.
import * as THREE from 'three';

// Shadows end somewhere: let them fade out there instead of being cut off.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  'return mix( 1.0, shadow, shadowIntensity );',
  'vec2 edge = abs( shadowCoord.xy - 0.5 );\n\t\treturn mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.4, 0.49, max( edge.x, edge.y ) ) ) );',
);

export class Lighting {
  /**
   * @param {THREE.Scene} scene
   * @param {{shadowMapSize:number}} quality
   * @param {number} shadowRadius half-size (m) of the area that receives sharp shadows
   */
  constructor(scene, quality, shadowRadius = 48) {
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5b5146, 0.25);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1de, 3.2);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    s.camera.left = -shadowRadius;
    s.camera.right = shadowRadius;
    s.camera.top = shadowRadius;
    s.camera.bottom = -shadowRadius;
    s.camera.near = 1;
    s.camera.far = 400;
    s.bias = -0.0004;
    s.normalBias = 0.03;
    s.radius = 3;
    scene.add(this.sun, this.sun.target);

    this.texel = (2 * shadowRadius) / quality.shadowMapSize;
    this.dir = new THREE.Vector3(0, 1, 0);
  }

  /** @param radius half-size (m) of the area with shadows */
  setShadowRadius(radius) {
    const cam = this.sun.shadow.camera;
    if (cam.right === radius) return;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.updateProjectionMatrix();
    this.texel = (2 * radius) / this.sun.shadow.mapSize.x;
  }

  /** Keeps the sharp shadow area around a point. Moves in whole texels, so edges do not shimmer. */
  followShadow(p) {
    const cam = this.sun.shadow.camera;
    const local = p.clone().applyQuaternion(cam.quaternion.clone().invert());
    local.x = Math.round(local.x / this.texel) * this.texel;
    local.y = Math.round(local.y / this.texel) * this.texel;
    const c = local.applyQuaternion(cam.quaternion);
    this.sun.target.position.copy(c);
    this.sun.position.copy(this.dir).multiplyScalar(200).add(c);
  }

  /** @param dir unit vector towards the sun, or the moon @param a from atmosphere() */
  set(dir, a) {
    this.dir.copy(dir);
    this.sun.position.copy(dir).multiplyScalar(200);
    this.sun.target.position.set(0, 0, 0);
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.intensity = a.sun;
    this.sun.color.setRGB(...a.color);
    // a low sun grazes the ground: the usual bias would leave stripes there
    this.sun.shadow.normalBias = a.elevation < 15 ? 0.06 : 0.03;
    this.hemi.intensity = a.hemi;
    const night = a.time === 'night';
    this.hemi.color.set(night ? 0x8fa8e0 : a.time === 'sunset' ? 0xd9bfd0 : 0xcfe3ff);
    this.hemi.groundColor.set(night ? 0x2a2a30 : 0x5b5146);
  }
}
