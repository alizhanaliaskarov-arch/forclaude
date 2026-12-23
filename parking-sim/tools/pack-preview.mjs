// Packs dist/ into preview/: the same game, ready for a static page host that only serves
// ordinary web files. Two things differ from dist/: the page is a fragment without <html>,
// and the 3D models travel inside a JavaScript module, because such hosts refuse .glb files.
// Run: npm run pack
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync } from 'node:fs';

const OUT = 'preview';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/assets`, { recursive: true });
for (const f of readdirSync('dist/assets')) copyFileSync(`dist/assets/${f}`, `${OUT}/assets/${f}`);

const models = Object.fromEntries(
  readdirSync('dist/models').map((f) => [f, readFileSync(`dist/models/${f}`).toString('base64')]),
);
writeFileSync(`${OUT}/assets/models.js`, `export default ${JSON.stringify(models)};\n`);

const html = readFileSync('dist/index.html', 'utf8');
const tags = html.match(/<script type="module"[^>]*><\/script>|<link rel="(?:stylesheet|modulepreload)"[^>]*>/g);
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(
  `${OUT}/index.html`,
  `<title>Парковка: симулятор</title>
<meta name="claude:search" content="Парковка: 3D car parking simulator, a game in Russian. 30 parking tasks in five chapters (nose first, tail first, cones, parallel parking along the kerb, rush hour), random places and free driving. Touching anything is a crash and the task starts again. Stars for accuracy and time, parking sensors, engine sound, five cameras, cabin with mirrors. Keyboard on a computer, on-screen wheel and pedals on a phone. Progress is saved in the browser.">
<meta name="claude:viewport-fit-sides" content="cover">
<script>
  // answers the game's request for models/*.glb from the bundled module
  const netFetch = window.fetch.bind(window);
  window.fetch = async (req, init) => {
    const name = String(req && req.url ? req.url : req).match(/models\\/([\\w-]+\\.glb)$/)?.[1];
    if (!name) return netFetch(req, init);
    const all = (await import('./assets/models.js')).default;
    const bytes = Uint8Array.from(atob(all[name]), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': 'model/gltf-binary' } });
  };
</script>
${tags.map((t) => t.replace(/ crossorigin/g, '')).join('\n')}
${body.trim()}
`,
);
console.log('packed', readdirSync(`${OUT}/assets`).length, 'assets,', Object.keys(models).join(', '));
