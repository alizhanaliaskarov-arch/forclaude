"""Pictures of "Mercedes E Class W212" by Peter_D (see CREDITS.md) for the game, and what colour is where.
Run: python3 -I tools/mercedes/pictures.py FOLDER_WITH_scene.gltf OUT.json
Writes src/vehicle/mercedesPictures.js (small JPEGs) and OUT.json (128 x 128 maps for convert.mjs)."""
import base64
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

src = Path(sys.argv[1]) / 'textures'
here = Path(__file__).resolve().parents[2]


def load(name):
    return Image.open(src / name).convert('RGB')


def jpeg(im, quality=80):
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=quality, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()


# parts of the atlases that keep their picture: file, box in coordinates of the atlas, size
CROPS = {
    'engine': ('mat_bottom_baseColor.jpeg', (0, 0, 0.36, 0.38), 640, 78),
    'star': ('mat_chrome_baseColor.jpeg', (0.172, 0.09, 0.25, 0.168), 128, 85),
    'wood': ('mat_inside_panel_baseColor.jpeg', (0, 0, 1, 0.75), 768, 72),
    'hide': ('mat_leather_baseColor.jpeg', (0, 0, 1, 1), 1024, 70),
    'hideNormal': ('mat_leather_normal.png', (0, 0, 1, 1), 1024, 72),
    'buttons': ('mat_inside_gauges_baseColor.jpeg', (0, 0, 1, 1), 1024, 80),
}
lines = ['// Pictures from "Mercedes E Class W212" by Peter_D, CC BY 4.0 (see CREDITS.md), cut out and scaled down', '// by tools/mercedes/pictures.py.', 'export default {']
for name, (file, (x0, y0, x1, y1), size, q) in CROPS.items():
    im = load(file)
    w, h = im.size
    im = im.crop((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h)))
    im = im.resize((size, round(size * im.height / im.width)), Image.LANCZOS)
    data = jpeg(im, q)
    print(name, im.size, len(data) // 1024, 'KB')
    lines.append(f"  {name}: '{data}',")
lines.append('};')
(here / 'src/vehicle/mercedesPictures.js').write_text('\n'.join(lines) + '\n')

N = 128
maps = {'crops': {k: v[1] for k, v in CROPS.items()}, 'size': N}
for key in ('bottom', 'inside_panel', 'lights', 'plastic', 'brakes', 'wheels', 'chrome', 'salon'):
    f = next(src.glob(f'mat_{key}_baseColor.*'))
    a = np.asarray(Image.open(f).convert('RGB').resize((1024, 1024), Image.BOX)).astype(int)
    b = a.reshape(N, 8, N, 8, 3).swapaxes(1, 2).reshape(N, N, 64, 3)
    maps[key] = np.median(b, axis=2).astype(int).reshape(-1).tolist()
# the wire mesh of the grilles is the only thing on the black plastic with a pattern
a = np.asarray(Image.open(src / 'mat_plastic_baseColor.jpeg').convert('L').resize((2048, 2048))).astype(float)
maps['mesh'] = (a.reshape(N, 16, N, 16).swapaxes(1, 2).reshape(N, N, 256).std(axis=2) > 9).astype(int).reshape(-1).tolist()
Path(sys.argv[2]).write_text(json.dumps(maps))
