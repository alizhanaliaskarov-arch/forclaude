// Device detection and render quality presets.

const ua = navigator.userAgent || '';
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const iPadOS = navigator.maxTouchPoints > 1 && /Macintosh/.test(ua);

export const isMobile = /Android|iPhone|iPad|iPod|Mobi/i.test(ua) || iPadOS || coarse;

const PRESETS = {
  high: { maxPixelRatio: 2, shadowMapSize: 2048, textureSize: 1024, antialias: true, trees: 300, townTrees: 1, tufts: 2600, parkedCars: 96, townCars: 130, traffic: 42 },
  low: { maxPixelRatio: 1.5, shadowMapSize: 1024, textureSize: 512, antialias: true, trees: 170, townTrees: 0.62, tufts: 700, parkedCars: 60, townCars: 70, traffic: 26 },
};

export function pickQuality() {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'high' || q === 'low') return { name: q, ...PRESETS[q] };
  const name = isMobile ? 'low' : 'high';
  return { name, ...PRESETS[name] };
}

/**
 * Lowers the render resolution when the frame rate stays low, and raises it
 * again (up to the preset's limit) when there is headroom.
 */
export class AdaptiveResolution {
  constructor(renderer, maxPixelRatio) {
    this.renderer = renderer;
    this.max = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    this.min = Math.min(1, this.max);
    this.ratio = this.max;
    this.acc = 0;
    this.frames = 0;
    this.onChange = null;
  }

  update(dt) {
    this.acc += dt;
    this.frames++;
    if (this.acc < 2) return;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    let next = this.ratio;
    if (fps < 40) next = Math.max(this.min, this.ratio - 0.25);
    else if (fps > 57) next = Math.min(this.max, this.ratio + 0.25);
    if (next !== this.ratio) {
      this.ratio = next;
      this.renderer.setPixelRatio(next);
      if (this.onChange) this.onChange(next);
    }
  }
}
