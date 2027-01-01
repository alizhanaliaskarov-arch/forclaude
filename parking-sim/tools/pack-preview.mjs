// Packs dist/ into preview/: the same game, ready for a static page host that only serves
// ordinary web files. Two things differ from dist/: the page is a fragment without <html>,
// and the 3D models travel inside a JavaScript module, because such hosts refuse .glb files.
// Run: npm run pack
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync } from 'node:fs';

const OUT = 'preview';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/assets`, { recursive: true });
for (const f of readdirSync('dist/assets')) copyFileSync(`dist/assets/${f}`, `${OUT}/assets/${f}`);

// one module per model, so that a car is only fetched when somebody wants to see it; zipped, or a
// phone would download two and a half times as much
const models = ['bmw.glb', 'mercedes.glb', 'landcruiser.glb', 'porsche.glb', 'audi.glb', 'gt86.glb', 'cls.glb', 'etron.glb', 'ghost.glb', 'phantom.glb', 'innova.glb', 'r8.glb', 'mustang.glb', 'supra.glb', 'gallardo.glb', 'malibu.glb', 'gentra.glb', 'cobalt.glb', 'm8.glb', 'hilux.glb', 'parked.glb', 'wheels.glb']; // what the game loads
for (const f of models) writeFileSync(`${OUT}/assets/${f.replace('.glb', '.model.js')}`, `export default '${gzipSync(readFileSync(`dist/models/${f}`), { level: 9 }).toString('base64')}';\n`);

// for browsers that cannot unzip by themselves
copyFileSync('node_modules/three/examples/jsm/libs/fflate.module.js', `${OUT}/assets/fflate.js`);

const html = readFileSync('dist/index.html', 'utf8');
const tags = html.match(/<script type="module"[^>]*><\/script>|<link rel="(?:stylesheet|modulepreload)"[^>]*>/g);
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(
  `${OUT}/index.html`,
  `<title>Парковка: симулятор</title>
<meta name="claude:search" content="Парковка: 3D car parking simulator, a game in Russian. 60 parking tasks, two open cities joined by a highway, with traffic and trips by address, a beach and a lighthouse, driving trials, drift, street races, duels, knockout and a cup. Day, sunset or night; clear, cloudy, rain with wet roads, or fog; headlights, wipers and turn signals. Skid marks, tyre smoke and a horn. Crashes dent cars, a workshop repairs them. Filling station, car wash, opening doors, bonnet and boot. Drive a detailed BMW M4 with a full cabin; earn money; free tuning, rims, spoilers and stickers. Stars, parking sensors, a live engine sound, live reflections on the paint, living cabin view, automatic or manual gearbox. Keyboard on a computer, on-screen wheel and pedals on a phone.">
<meta name="claude:viewport-fit-sides" content="cover">
<script>
  // answers the game's request for models/*.glb from the bundled modules
  const netFetch = window.fetch.bind(window);
  window.fetch = async (req, init) => {
    const name = String(req && req.url ? req.url : req).match(/models\\/([\\w-]+)\\.glb$/)?.[1];
    if (!name) return netFetch(req, init);
    const data = (await import('./assets/' + name + '.model.js')).default;
    const zipped = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const body = zipped[0] !== 0x1f ? zipped // a copy from an older version, kept by the browser
      : window.DecompressionStream
      ? new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))
      : (await import('./assets/fflate.js')).gunzipSync(zipped);
    return new Response(body, { headers: { 'Content-Type': 'model/gltf-binary' } });
  };
</script>
${tags.map((t) => t.replace(/ crossorigin/g, '')).join('\n')}
${body.trim()}
`,
);
console.log('packed', readdirSync(`${OUT}/assets`).length, 'assets,', models.join(', '));
