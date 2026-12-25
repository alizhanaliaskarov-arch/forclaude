// Device detection and render quality presets.

const ua = navigator.userAgent || '';
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const iPadOS = navigator.maxTouchPoints > 1 && /Macintosh/.test(ua);

export const isMobile = /Android|iPhone|iPad|iPod|Mobi/i.test(ua) || iPadOS || coarse;

const PRESETS = {
  high: { maxPixelRatio: 2, shadowMapSize: 4096, textureSize: 1024, trees: 300, townTrees: 1, tufts: 1600, grass: { count: 11000, span: 64, map: 2048 }, parkedCars: 96, townCars: 130, traffic: 42, mirror: { scale: 0.5, every: 1 }, drops: 5000, trails: { marks: 4000, puffs: 150, rate: 20 }, beamShadow: 1024, around: { size: 256, every: 1 } },
  low: { maxPixelRatio: 1.5, shadowMapSize: 2048, textureSize: 512, trees: 170, townTrees: 0.62, tufts: 500, grass: { count: 4200, span: 44, map: 1024 }, parkedCars: 60, townCars: 70, traffic: 26, mirror: { scale: 0.34, every: 2 }, drops: 2400, trails: { marks: 2200, puffs: 70, rate: 11 }, beamShadow: 0, around: { size: 128, every: 2 } },
};

export function pickQuality() {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'high' || q === 'low') return { name: q, fixed: true, ...PRESETS[q] };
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
    this.onStruggle = null; // still too slow at the lowest resolution
    this.slow = 0;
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
    this.slow = fps < 30 && this.ratio === this.min ? this.slow + 1 : 0;
    if (this.slow === 3) {
      this.slow = 0;
      this.onStruggle?.(); // drops one effect each time
    }
    if (next !== this.ratio) {
      this.ratio = next;
      this.renderer.setPixelRatio(next);
      if (this.onChange) this.onChange(next);
    }
  }
}
