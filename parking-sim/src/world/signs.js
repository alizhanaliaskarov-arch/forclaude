// Faces of the traffic signs, painted into one 1024 x 1280 atlas of 256 px cells.
import * as THREE from 'three';

const CELLS = ['parking', 'speed10', 'speed40', 'giveway', 'stop', 'crosswalk', 'wheelchair', 'noentry', 'onewayRight', 'onewayLeft', 'carts', 'mainroad', 'speed60', 'speed90', 'hump', 'speed20', 'roundabout', 'bendRight', 'bendLeft'];
export const SIGN_ROWS = 5;
export const ROUND = new Set(['speed10', 'speed20', 'speed40', 'speed60', 'speed90', 'noentry', 'stop', 'roundabout']);

export function signCell(name) {
  const i = CELLS.indexOf(name);
  return [i % 4, Math.floor(i / 4)];
}

export function signAtlas(anisotropy) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256 * SIGN_ROWS;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = g.lineCap = 'round';

  const disc = (r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(128, 128, r, 0, 7);
    g.fill();
  };
  const poly = (pts, color) => {
    g.fillStyle = color;
    g.beginPath();
    pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.closePath();
    g.fill();
  };
  const plate = (color) => {
    g.fillStyle = '#f5f5f2';
    g.fillRect(2, 2, 252, 252);
    g.fillStyle = color;
    g.fillRect(12, 12, 232, 232);
  };
  const line = (w, pts, color) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.stroke();
  };
  const text = (t, size, y = 134, color = '#f7f7f4') => {
    g.fillStyle = color;
    g.font = `800 ${size}px Arial, sans-serif`;
    g.fillText(t, 128, y);
  };
  const limit = (t) => {
    disc(126, '#c3141c');
    disc(96, '#f7f7f4');
    text(t, 118, 136, '#141414');
  };
  const chevrons = (dir) => {
    g.fillStyle = '#c3141c';
    g.fillRect(4, 40, 248, 176);
    for (const x of [-74, 0, 74]) poly([[-26, -76], [14, -76], [46, 0], [14, 76], [-26, 76], [6, 0]].map(([a, b]) => [128 + dir * (x * 0.98 + a * 0.8 - 6), 128 + b]), '#f7f7f4');
  };
  const arrow = (dir) => {
    plate('#1b57b5');
    const f = (x) => 128 + dir * x;
    poly([[f(-88), 106], [f(18), 106], [f(18), 66], [f(92), 128], [f(18), 190], [f(18), 150], [f(-88), 150]], '#f7f7f4');
  };
  const walker = (color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(134, 88, 11, 0, 7);
    g.fill();
    line(15, [[132, 112], [126, 150]], color);
    line(11, [[126, 150], [148, 176], [152, 200]], color);
    line(11, [[126, 150], [112, 178], [92, 198]], color);
    line(9, [[134, 114], [154, 134]], color);
    line(9, [[130, 114], [108, 134]], color);
  };
  const draw = {
    parking: () => { plate('#1b57b5'); text('P', 190, 140); },
    speed10: () => limit('10'),
    speed20: () => limit('20'),
    hump: () => {
      plate('#1b57b5');
      poly([[128, 28], [236, 222], [20, 222]], '#f7f7f4');
      const arch = Array.from({ length: 21 }, (_, i) => [78 + i * 5, 190 - 46 * Math.sin((Math.PI * i) / 20)]);
      poly(arch, '#141414');
      line(9, [[52, 193], [204, 193]], '#141414');
    },
    speed40: () => limit('40'),
    speed60: () => limit('60'),
    speed90: () => limit('90'),
    giveway: () => {
      poly([[4, 24], [252, 24], [128, 240]], '#c3141c');
      poly([[46, 48], [210, 48], [128, 190]], '#f7f7f4');
    },
    stop: () => {
      const oct = (r) => Array.from({ length: 8 }, (_, i) => [128 + r * Math.cos(((i + 0.5) * Math.PI) / 4), 128 + r * Math.sin(((i + 0.5) * Math.PI) / 4)]);
      poly(oct(127), '#f7f7f4');
      poly(oct(118), '#c3141c');
      text('STOP', 76, 134);
    },
    crosswalk: () => {
      plate('#1b57b5');
      poly([[128, 28], [236, 222], [20, 222]], '#f7f7f4');
      walker('#141414');
      for (let i = 0; i < 5; i++) line(7, [[62 + i * 26, 206], [54 + i * 28, 216]], '#141414');
    },
    wheelchair: () => {
      plate('#1b57b5');
      g.fillStyle = '#f7f7f4';
      g.beginPath();
      g.arc(110, 58, 15, 0, 7);
      g.fill();
      line(17, [[112, 88], [116, 138], [160, 138], [180, 190], [200, 182]], '#f7f7f4');
      line(12, [[114, 110], [152, 110]], '#f7f7f4');
      g.lineWidth = 13;
      g.strokeStyle = '#f7f7f4';
      g.beginPath();
      g.arc(114, 160, 44, -2.2, 1.0, true);
      g.stroke();
    },
    noentry: () => {
      disc(126, '#f7f7f4');
      disc(119, '#c3141c');
      g.fillStyle = '#f7f7f4';
      g.fillRect(38, 104, 180, 48);
    },
    roundabout: () => {
      disc(126, '#f7f7f4');
      disc(119, '#1b57b5');
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - 0.5;
        g.lineWidth = 19;
        g.lineCap = 'butt';
        g.strokeStyle = '#f7f7f4';
        g.beginPath();
        g.arc(128, 128, 62, a, a - 1.25, true); // against the clock
        g.stroke();
        const e = a - 1.2;
        const at = (r, t) => [128 + Math.cos(t) * r, 128 + Math.sin(t) * r];
        poly([at(34, e), at(90, e), at(64, e - 0.52)], '#f7f7f4');
      }
    },
    bendRight: () => chevrons(1),
    bendLeft: () => chevrons(-1),
    onewayRight: () => arrow(1),
    onewayLeft: () => arrow(-1),
    carts: () => {
      plate('#1f7a46');
      line(13, [[44, 74], [74, 74], [102, 166], [188, 166]], '#f7f7f4');
      line(10, [[82, 96], [208, 96], [192, 142], [96, 142]], '#f7f7f4');
      g.fillStyle = '#f7f7f4';
      for (const x of [114, 178]) {
        g.beginPath();
        g.arc(x, 194, 14, 0, 7);
        g.fill();
      }
    },
    mainroad: () => {
      poly([[128, 4], [252, 128], [128, 252], [4, 128]], '#f7f7f4');
      poly([[128, 44], [212, 128], [128, 212], [44, 128]], '#f0b41e');
    },
  };
  for (const name of CELLS) {
    const [x, y] = signCell(name);
    g.save();
    g.translate(x * 256, y * 256);
    draw[name]();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}
