// The live gauges and the centre screen inside the cabin, drawn on canvas textures.
import * as THREE from 'three';

const W = 640;
const H = 220;
const START = Math.PI * 0.78; // dial angles, clockwise from three o'clock
const SWEEP = Math.PI * 1.44;

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function dial(g, cx, cy, r, max, step, label, redFrom) {
  g.beginPath();
  g.arc(cx, cy, r, 0, 7);
  const bg = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
  bg.addColorStop(0, '#11161d');
  bg.addColorStop(1, '#05070a');
  g.fillStyle = bg;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = '#59616b';
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 17px Arial, sans-serif';
  for (let v = 0; v <= max + 1e-6; v += step / 2) {
    const a = START + (SWEEP * v) / max;
    const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
    const red = v >= redFrom;
    g.strokeStyle = red ? '#ff4438' : '#e9edf2';
    g.lineWidth = major ? 4 : 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    g.lineTo(cx + Math.cos(a) * (r - (major ? 20 : 14)), cy + Math.sin(a) * (r - (major ? 20 : 14)));
    g.stroke();
    if (major) {
      g.fillStyle = red ? '#ff6a5e' : '#dfe4ea';
      g.fillText(String(Math.round(v)), cx + Math.cos(a) * (r - 34), cy + Math.sin(a) * (r - 34));
    }
  }
  g.fillStyle = '#8b95a1';
  g.font = '500 14px Arial, sans-serif';
  g.fillText(label, cx, cy + r * 0.62);
}

function needle(g, cx, cy, r, share) {
  const a = START + SWEEP * Math.min(1.02, Math.max(0, share));
  g.strokeStyle = '#ff5a36';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx - Math.cos(a) * 14, cy - Math.sin(a) * 14);
  g.lineTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
  g.stroke();
  g.fillStyle = '#20262d';
  g.beginPath();
  g.arc(cx, cy, 13, 0, 7);
  g.fill();
}

export class GaugeCluster {
  constructor() {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    this.g = c.getContext('2d');
    this.face = document.createElement('canvas');
    this.face.width = W;
    this.face.height = H;
    const f = this.face.getContext('2d');
    f.fillStyle = '#030406';
    f.fillRect(0, 0, W, H);
    dial(f, 118, 112, 100, 7, 1, 'об/мин ×1000', 6.45);
    dial(f, W - 118, 112, 100, 240, 40, 'км/ч', Infinity);
    this.texture = texture(c);
    this.shown = '';
    this.update(0, 0, 'D1');
  }

  update(kmh, rpm, gear) {
    const key = `${kmh.toFixed(0)}|${(rpm / 40).toFixed(0)}|${gear}`;
    if (key === this.shown) return;
    this.shown = key;
    const g = this.g;
    g.drawImage(this.face, 0, 0);
    needle(g, 118, 112, 100, rpm / 7000);
    needle(g, W - 118, 112, 100, kmh / 240);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffc928';
    g.font = '700 58px Arial, sans-serif';
    g.fillText(gear, W / 2, 84);
    g.fillStyle = '#f2f4f7';
    g.font = '700 40px Arial, sans-serif';
    g.fillText(String(Math.round(kmh)), W / 2, 150);
    g.fillStyle = '#8b95a1';
    g.font = '500 16px Arial, sans-serif';
    g.fillText('км/ч', W / 2, 184);
    this.texture.needsUpdate = true;
  }
}

/** A calm picture for the centre screen: a small map with the car on it. */
export function centreScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#121a24';
  g.fillRect(0, 0, 384, 200);
  g.fillStyle = '#1b2735';
  for (const [x, y, w, h] of [[14, 16, 92, 58], [128, 16, 108, 58], [14, 110, 92, 76], [128, 110, 108, 76]]) g.fillRect(x, y, w, h);
  g.strokeStyle = '#3b7cff';
  g.lineWidth = 9;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(117, 200);
  g.lineTo(117, 92);
  g.lineTo(246, 92);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(117, 142);
  g.lineTo(129, 170);
  g.lineTo(117, 163);
  g.lineTo(105, 170);
  g.fill();
  g.fillStyle = '#0c1219';
  g.fillRect(256, 0, 128, 200);
  g.fillStyle = '#2167d8';
  g.fillRect(296, 24, 48, 48);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 34px Arial, sans-serif';
  g.fillText('P', 320, 50);
  g.font = '600 20px Arial, sans-serif';
  g.fillText('80 м', 320, 104);
  g.fillStyle = '#8b95a1';
  g.font = '500 16px Arial, sans-serif';
  g.fillText('Парковка', 320, 132);
  g.fillText('21 °C', 320, 170);
  return texture(c);
}
