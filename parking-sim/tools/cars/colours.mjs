// The colours of a model that keeps them per vertex: how many triangles have which, and where.
// Run: node tools/cars/colours.mjs FOLDER LENGTH [quarter turns]
import { load, boxOf, byColour } from './build.mjs';
const [dir, length, turns] = process.argv.slice(2);
const { parts } = await load(dir, +length, +(turns ?? 0));
const span = (b, k) => `${k} ${b.min[k].toFixed(2)}..${b.max[k].toFixed(2)}`;
for (const [hex, g] of byColour(parts)) console.log(hex, String(g.index.count / 3).padStart(6), ['x', 'y', 'z'].map((k) => span(boxOf(g), k)).join(' '));
