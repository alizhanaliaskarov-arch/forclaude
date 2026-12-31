// Lit signs of the car parks, the showroom and the shopping centre, all cut from one picture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { share } from '../world/ambience.js';

const BLUE = '#1b57b5';
const FONT = '"Arial Narrow", Arial, sans-serif';
const [W, HI] = [1024, 1664];
/** name: [x, y, w, h, background, text colour, text, size] in pixels of the picture */
const CELLS = {
  parking: [0, 0, 640, 128, BLUE, '#ffffff', 'ПАРКИНГ', 108],
  salon: [0, 128, 640, 128, '#14181d', '#f3f0e8', 'АВТОСАЛОН', 100],
  mall: [0, 256, 640, 128, '#5a2350', '#fff3e6', 'МЕРИДИАН', 108],
  p: [640, 0, 128, 128, BLUE, '#ffffff', 'P', 116],
  limit: [768, 0, 256, 128, '#ffc928', '#1b1d20', '↕ 2,6 м', 70],
  way: [768, 128, 256, 128, '#f1efe8', '#1b57b5', 'Въезд', 80],
  out: [768, 256, 256, 128, '#f1efe8', '#2f6b3c', 'Выезд', 80],
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n, i) => [`floor${n}`, [i * 128, 384, 128, 128, ['#2f6fb0', '#c2571b', '#2f7d4a', '#8a3a76', '#a3322a'][i], '#ffffff', String(n), 112]])),
  up: [0, 512, 256, 128, '#2f7d4a', '#ffffff', 'Наверх', 74],
  down: [256, 512, 256, 128, '#4b5259', '#ffffff', 'Вниз', 74],
  cars: [512, 512, 512, 128, '#14181d', '#f3f0e8', 'Смена автомобиля', 58],
  market: [0, 640, 512, 128, BLUE, '#ffffff', 'АВТОРЫНОК', 88],
  arena: [512, 640, 512, 128, '#1f6fb0', '#ffffff', 'СТАДИОН', 96],
  tunnel: [0, 768, 512, 128, '#1f7a46', '#ffffff', 'Тоннель «Горный», 220 м', 46],
  ...Object.fromEntries([['toWest', '↗  Проспект Мира\nЦентр, Новостройки'], ['toEast', '↗  Проспект Мира\nТорговый район'], ['toNorth', '↗  пр. Космонавтов\nАвтосалоны, Центр'], ['toSouth', '↗  пр. Космонавтов\nЦентр, Аэродром']]
    .map(([name, text], i) => [name, [(i % 2) * 512, 896 + (i >> 1) * 192, 512, 192, '#1f7a46', '#ffffff', text, 52]])),
  ...Object.fromEntries([['Дрифт на аэродроме\nплощадка открыта', '#c2321f', '#ffffff'], ['Автомойка «Блеск»\nчисто за минуту', '#1a7fc0', '#ffffff'], ['Авторынок\nМостовая улица', '#f1c531', '#1b1d20'], ['Шины пяти видов\nспросите в гараже', '#23282e', '#f1c531']]
    .map(([text, back, front], i) => [`bill${i}`, [(i % 2) * 512, 1280 + (i >> 1) * 192, 512, 192, back, front, text, 54]])),
};
/** Colour of a floor, for the walls and columns. */
export const TONES = [0x2f6fb0, 0xc2571b, 0x2f7d4a, 0x8a3a76, 0xa3322a];

export class Boards {
  constructor(anisotropy) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [W, HI];
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [x, y, w, h, back, front, text, size] of Object.values(CELLS)) {
      g.fillStyle = back;
      g.fillRect(x, y, w, h);
      g.fillStyle = front;
      g.font = `700 ${size}px ${FONT}`;
      const lines = text.split('\n');
      lines.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + size * 0.05 + (i - (lines.length - 1) / 2) * size * 1.45, w - (lines.length > 1 ? 44 : 16)));
      if (lines.length > 1) {
        g.strokeStyle = front;
        g.lineWidth = 5;
        g.strokeRect(x + 9, y + 9, w - 18, h - 18);
      }
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = anisotropy;
    this.material = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
    this.material.onBeforeCompile = (sh) => {
      share(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.95 * uNight);');
    };
    this.parts = [];
  }

  /** @param y of the lower edge @param yaw where it looks */
  add(name, x, y, z, w, h, yaw) {
    const [cx, cy, cw, ch] = CELLS[name];
    const g = new THREE.PlaneGeometry(w, h);
    const { uv } = g.attributes;
    for (let k = 0; k < 4; k++) uv.setXY(k, (cx + 1 + uv.getX(k) * (cw - 2)) / W, 1 - (cy + ch - 1 - uv.getY(k) * (ch - 2)) / HI);
    g.rotateY(yaw);
    g.translate(x, y + h / 2, z);
    this.parts.push(g);
  }

  mesh() {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), this.material);
    mesh.name = 'boards';
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}
