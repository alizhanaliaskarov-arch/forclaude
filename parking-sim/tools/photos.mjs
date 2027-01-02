// Takes the pictures of the cars that the garage shows: src/ui/photos/<car>.webp.
// Run while `npm run dev` runs: NODE_PATH=$(npm root -g) node tools/photos.mjs [car ...]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CARS } from '../src/vehicle/specs.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const ids = process.argv.length > 2 ? process.argv.slice(2) : CARS.map((c) => c.id);
mkdirSync('src/ui/photos', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const N = 3; // at once
await Promise.all(
  Array.from({ length: N }, async (_, k) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 320 } });
    for (const id of ids.filter((_, i) => i % N === k)) {
      await page.goto(`http://localhost:5173/tools/model-viewer.html?photo&car=${id}`);
      await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
      const url = await page.evaluate(() => {
        const { r, scene } = window.__view;
        const cam = window.__cam;
        r.setAnimationLoop(null);
        const L = window.__car.dims.length;
        // all of them from the same place, so that a big car looks big
        cam.position.set(6.2, 1.75, 8.6);
        cam.lookAt(0, 0.62, 0);
        cam.fov = 15.6;
        cam.updateProjectionMatrix();
        r.render(scene, cam);
        r.render(scene, cam);
        const out = document.createElement('canvas');
        Object.assign(out, { width: 320, height: 160 });
        const c = out.getContext('2d');
        c.imageSmoothingQuality = 'high';
        c.drawImage(r.domElement, 0, 0, 320, 160);
        return [out.toDataURL('image/webp', 0.82), L];
      });
      writeFileSync(`src/ui/photos/${id}.webp`, Buffer.from(url[0].split(',')[1], 'base64'));
      console.log(id, url[1]);
    }
  }),
);
await browser.close();
