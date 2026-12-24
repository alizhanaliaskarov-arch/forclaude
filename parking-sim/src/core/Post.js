// What happens to the picture after the scene is drawn: soft shade in corners and under cars (ambient
// occlusion), a glow around bright things, and a grade like a photograph gets (contrast, colour, vignette).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const GLOWS = 4; // each one half the size of the one before

const material = (uniforms, fragmentShader, defines = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, defines, depthTest: false, depthWrite: false, toneMapped: false });

const DEPTH = `
uniform highp sampler2D depth;
uniform vec2 planes; // near and far
float metres(vec2 uv) {
  float d = texture2D(depth, uv).r;
  return planes.x * planes.y / (planes.y - d * (planes.y - planes.x));
}`;

const SHADE = `${DEPTH}
uniform vec2 pixel; // of the full picture
uniform vec2 lens; // half width and height of the view one metre away
uniform float reach; // no shade beyond this distance
vec3 place(vec2 at) { vec2 uv = (floor(at / pixel) + 0.5) * pixel; float z = metres(uv); return vec3((uv * 2.0 - 1.0) * lens * z, -z); }
void main() {
  // this picture has half the size: stand on the middle of a pixel of the full one, not between two
  vec2 here = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * pixel;
  vec3 p = place(here);
  float dist = -p.z;
  if (dist > reach) { gl_FragColor = vec4(1.0); return; }
  // the surface: of the two neighbours on each side the nearer one in depth belongs to it
  vec3 r = place(here + vec2(pixel.x, 0.0)) - p, l = p - place(here - vec2(pixel.x, 0.0));
  vec3 u = place(here + vec2(0.0, pixel.y)) - p, d = p - place(here - vec2(0.0, pixel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float sum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) + 0.5) / float(TAPS);
    float radius = mix(0.08, 1.5, k * k); // metres: fine creases as well as the space under a car
    float a = turn + float(i) * 2.39996;
    vec2 at = here + vec2(cos(a), sin(a)) * min(radius / dist, 0.35) / (2.0 * lens);
    vec3 v = place(at) - p;
    float len = length(v);
    sum += max(0.0, dot(v, n) / (len + 0.01) - 0.12 - 0.0012 * dist) * smoothstep(2.6 * radius + 0.25, radius, len);
  }
  float open = clamp(1.0 - sum * 2.0 / float(TAPS), 0.0, 1.0);
  gl_FragColor = vec4(mix(open, 1.0, smoothstep(reach * 0.45, reach, dist)));
}`;

/** Takes the grain out of the shade without smearing it over edges. */
const SMOOTH = `${DEPTH}
uniform sampler2D shade;
uniform vec2 stride;
void main() {
  float here = metres(vUv), sum = 0.0, all = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 at = vUv + stride * float(i);
    float w = exp(-0.14 * float(i * i)) * max(0.0, 1.0 - abs(metres(at) - here) / (0.12 + 0.035 * here));
    sum += texture2D(shade, at).r * w;
    all += w;
  }
  gl_FragColor = vec4(all > 0.0 ? sum / all : texture2D(shade, vUv).r);
}`;

const BRIGHT = `
uniform sampler2D picture;
uniform vec2 pixel;
uniform float knee;
void main() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 c = texture2D(picture, vUv + pixel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb;
    float top = max(c.r, max(c.g, c.b));
    sum += c * c * smoothstep(knee, 1.0, top);
  }
  gl_FragColor = vec4(sum * 0.25, 1.0);
}`;

const DOWN = `
uniform sampler2D picture;
uniform vec2 pixel;
void main() {
  vec3 c = texture2D(picture, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) c += texture2D(picture, vUv + pixel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

const UP = `
uniform sampler2D picture; // the smaller, softer glow
uniform sampler2D finer;
uniform vec2 pixel;
void main() {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 s = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    c += texture2D(picture, vUv + pixel * s).rgb * 2.0 + texture2D(picture, vUv + pixel * 2.0 * vec2(i < 2 ? s.x : 0.0, i < 2 ? 0.0 : s.x)).rgb;
  }
  gl_FragColor = vec4(mix(texture2D(finer, vUv).rgb, c / 12.0, 0.62), 1.0);
}`;

const FINISH = `
uniform sampler2D picture, shade, glow;
uniform float shading, glowing, night, aspect;
uniform vec2 pixel;
uniform vec3 warm, cool;
void main() {
  vec3 c = texture2D(picture, vUv).rgb;
  #ifdef EFFECTS
    // a touch of sharpness, never more than the neighbours allow
    vec3 a = texture2D(picture, vUv + vec2(pixel.x, 0.0)).rgb, b = texture2D(picture, vUv - vec2(pixel.x, 0.0)).rgb;
    vec3 e = texture2D(picture, vUv + vec2(0.0, pixel.y)).rgb, f = texture2D(picture, vUv - vec2(0.0, pixel.y)).rgb;
    vec3 lo = min(c, min(min(a, b), min(e, f))), hi = max(c, max(max(a, b), max(e, f)));
    c = clamp(c + (c * 4.0 - a - b - e - f) * 0.16, lo, hi);
    c *= mix(vec3(1.0), vec3(texture2D(shade, vUv).r) * vec3(0.98, 0.99, 1.02), shading);
    vec3 light = texture2D(glow, vUv).rgb * glowing;
    c = 1.0 - (1.0 - c) * (1.0 - min(light, vec3(1.0)));
  #endif
  // the grade: a little contrast, colour where there is little of it, cool shade and warm light
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.24 * (1.0 - 0.6 * night));
  float strong = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.0 + 0.2 * (1.0 - strong)));
  c *= mix(cool, warm, smoothstep(0.1, 0.75, y));
  vec2 q = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.35), 1.0);
  c *= 1.0 - 0.3 * smoothstep(0.32, 1.0, length(q));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // no bands in the sky
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  constructor(quality) {
    this.effects = true; // the player's choice
    this.shading = true; // off when the device cannot keep up, first this...
    this.glowing = true; // ...then this
    this.size = new THREE.Vector2();
    this.quad = new FullScreenQuad();
    // The scene is drawn with its usual shaders, tone mapping included, just not onto the screen: for
    // three.js such a target is a headset's, the one kind that gets the same colours as the canvas.
    const t = (this.target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, colorSpace: THREE.SRGBColorSpace, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }));
    t.isXRRenderTarget = true;
    t.texture.internalFormat = 'RGBA8'; // plain numbers, read back as they are
    const plain = { depthBuffer: false };
    this.shade = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...plain, format: THREE.RedFormat }));
    this.glows = Array.from({ length: GLOWS }, () => new THREE.WebGLRenderTarget(1, 1, plain));
    this.soft = this.glows.slice(1).map(() => new THREE.WebGLRenderTarget(1, 1, plain));

    const depth = { depth: { value: t.depthTexture }, planes: { value: new THREE.Vector2() } };
    const pixel = () => ({ value: new THREE.Vector2() });
    const picture = () => ({ value: null });
    this.shadeMaterial = material({ ...depth, pixel: pixel(), lens: pixel(), reach: { value: 90 } }, SHADE, { TAPS: quality.name === 'high' ? 14 : 8 });
    this.smoothMaterial = material({ ...depth, shade: picture(), stride: pixel() }, SMOOTH);
    this.brightMaterial = material({ picture: { value: t.texture }, pixel: pixel(), knee: { value: 0.9 } }, BRIGHT);
    this.downMaterial = material({ picture: picture(), pixel: pixel() }, DOWN);
    this.upMaterial = material({ picture: picture(), finer: picture(), pixel: pixel() }, UP);
    const finish = () => ({
      picture: { value: t.texture }, shade: { value: this.shade[0].texture }, glow: { value: this.soft[0].texture }, shading: { value: 1 }, glowing: { value: 1 },
      night: { value: 0 }, aspect: { value: 1 }, pixel: pixel(), warm: { value: new THREE.Vector3(1, 1, 1) }, cool: { value: new THREE.Vector3(1, 1, 1) },
    });
    this.uniforms = finish();
    this.finishMaterial = material(this.uniforms, FINISH, { EFFECTS: '' });
    this.plainMaterial = material(this.uniforms, FINISH);
    this.murk = 1;
  }

  /** @param a from atmosphere() */
  set(a) {
    const u = this.uniforms;
    const night = a.time === 'night';
    u.night.value = night ? 1 : a.time === 'sunset' ? 0.35 : 0;
    this.brightMaterial.uniforms.knee.value = night ? 0.62 : a.dark ? 0.78 : 0.93;
    this.glow = night ? 0.85 : a.dark ? 0.6 : 0.26;
    u.warm.value.fromArray(a.time === 'sunset' ? [1.03, 1.0, 0.95] : night ? [1.02, 1.0, 0.98] : [1.02, 1.005, 0.975]);
    u.cool.value.fromArray(night ? [0.95, 0.99, 1.06] : [0.985, 1.0, 1.015]);
    this.murk = a.weather === 'fog' ? 0.45 : a.weather === 'rain' ? 0.8 : 1;
  }

  resize(renderer) {
    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    if (this.target.width === w && this.target.height === h) return;
    this.target.setSize(w, h);
    const part = (k) => [Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k))];
    for (const s of this.shade) s.setSize(...part(2));
    this.glows.forEach((g, i) => g.setSize(...part(4 << i)));
    this.soft.forEach((g, i) => g.setSize(...part(4 << i)));
    this.uniforms.pixel.value.set(1 / w, 1 / h);
    this.uniforms.aspect.value = w / h;
    this.shadeMaterial.uniforms.pixel.value.set(1 / w, 1 / h);
    this.brightMaterial.uniforms.pixel.value.set(1 / w, 1 / h);
  }

  pass(renderer, mat, target) {
    renderer.setRenderTarget(target);
    this.quad.material = mat;
    this.quad.render(renderer);
  }

  /** Some drivers refuse such a picture: they get an error or a black screen. Looked at once, after the first frame. */
  works(renderer) {
    const gl = renderer.getContext();
    if (gl.getError() !== gl.NO_ERROR) return false;
    const { x: w, y: h } = this.size;
    const dot = new Uint8Array(4);
    return [0.2, 0.4, 0.6, 0.8].some((k) => {
      gl.readPixels(Math.floor(w * k), Math.floor(h * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
      return dot[0] + dot[1] + dot[2] > 0;
    });
  }

  render(renderer, scene, camera) {
    if (this.direct) { // the plain way: no effects at all
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      this.drawn = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      return;
    }
    this.resize(renderer);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    this.drawn = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    const { uniforms: u } = this;
    if (this.effects) {
      u.shading.value = this.shading ? this.murk : 0;
      u.glowing.value = this.glowing ? this.glow : 0;
      if (this.shading) this.drawShade(renderer, camera);
      if (this.glowing) this.drawGlow(renderer);
    }
    this.pass(renderer, this.effects ? this.finishMaterial : this.plainMaterial, null);
    if (!this.checked) {
      this.checked = true;
      if (!this.works(renderer)) {
        this.direct = true;
        this.render(renderer, scene, camera);
      }
    }
  }

  drawShade(renderer, camera) {
    const u = this.shadeMaterial.uniforms;
    u.planes.value.set(camera.near, camera.far); // shared with the smoothing
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    u.lens.value.set(half * camera.aspect, half);
    const [a, b] = this.shade;
    this.pass(renderer, this.shadeMaterial, a);
    const s = this.smoothMaterial.uniforms;
    for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]]) {
      s.shade.value = from.texture;
      s.stride.value.set(x / a.width, y / a.height);
      this.pass(renderer, this.smoothMaterial, to);
    }
  }

  drawGlow(renderer) {
    const { glows, soft, downMaterial: down, upMaterial: up } = this;
    this.pass(renderer, this.brightMaterial, glows[0]);
    for (let i = 1; i < GLOWS; i++) {
      const from = glows[i - 1];
      down.uniforms.picture.value = from.texture;
      down.uniforms.pixel.value.set(1 / from.width, 1 / from.height);
      this.pass(renderer, down, glows[i]);
    }
    let last = glows[GLOWS - 1];
    for (let i = GLOWS - 2; i >= 0; i--) {
      up.uniforms.picture.value = last.texture;
      up.uniforms.finer.value = glows[i].texture;
      up.uniforms.pixel.value.set(0.5 / last.width, 0.5 / last.height);
      this.pass(renderer, up, soft[i]);
      last = soft[i];
    }
  }

  /** Gives up the dearest effect that is still on. @returns false when nothing is left to give up */
  lighten() {
    if (!this.effects || this.direct) return false;
    if (this.shading) this.shading = false;
    else if (this.glowing) this.glowing = false;
    else return false;
    return true;
  }
}
