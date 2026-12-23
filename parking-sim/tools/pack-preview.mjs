// Packs dist/ into preview/: the same game, ready for a static page host that only serves
// ordinary web files. Two things differ from dist/: the page is a fragment without <html>,
// and the 3D models travel inside a JavaScript module, because such hosts refuse .glb files.
// Run: npm run pack
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync } from 'node:fs';

const OUT = 'preview';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/assets`, { recursive: true });
for (const f of readdirSync('dist/assets')) copyFileSync(`dist/assets/${f}`, `${OUT}/assets/${f}`);

// one module per model, so that a car is only fetched when somebody wants to see it
const models = readdirSync('dist/models');
for (const f of models) writeFileSync(`${OUT}/assets/${f.replace('.glb', '.model.js')}`, `export default '${readFileSync(`dist/models/${f}`).toString('base64')}';\n`);

const html = readFileSync('dist/index.html', 'utf8');
const tags = html.match(/<script type="module"[^>]*><\/script>|<link rel="(?:stylesheet|modulepreload)"[^>]*>/g);
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(
  `${OUT}/index.html`,
  `<title>Парковка: симулятор</title>
<meta name="claude:search" content="Парковка: 3D car parking simulator, a game in Russian. 30 parking tasks, an open city with traffic and trips by address, driving trials, drift and street races. Day, sunset or night; clear, cloudy, rain with wet reflecting roads, or fog; headlights and wipers. Crashes dent the cars, a workshop repairs them. Filling station, car wash, opening doors, bonnet and boot. Earn money, buy five cars, rims and tints, tuning. Stars, parking sensors, engine sound, five cameras, automatic or manual gearbox. Keyboard on a computer, on-screen wheel and pedals on a phone. Progress is saved in the browser.">
<meta name="claude:viewport-fit-sides" content="cover">
<script>
  // answers the game's request for models/*.glb from the bundled modules
  const netFetch = window.fetch.bind(window);
  window.fetch = async (req, init) => {
    const name = String(req && req.url ? req.url : req).match(/models\\/([\\w-]+)\\.glb$/)?.[1];
    if (!name) return netFetch(req, init);
    const data = (await import('./assets/' + name + '.model.js')).default;
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': 'model/gltf-binary' } });
  };
</script>
${tags.map((t) => t.replace(/ crossorigin/g, '')).join('\n')}
${body.trim()}
`,
);
console.log('packed', readdirSync(`${OUT}/assets`).length, 'assets,', models.join(', '));
