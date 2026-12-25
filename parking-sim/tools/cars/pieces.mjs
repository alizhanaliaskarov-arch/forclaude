// Lists the pieces of single meshes of a downloaded car, largest first.
// Run: node tools/cars/pieces.mjs FOLDER LENGTH TURN MESH[,MESH] [smallest number of triangles]
import * as THREE from 'three';
import { islands } from './lib.mjs';
import { load } from './build.mjs';

const [dir, length, turn, which, least = '0'] = process.argv.slice(2);
const { parts } = await load(dir, +length, +turn);
for (const n of which.split(',').map(Number)) {
  console.log('#', n, parts[n].mat, parts[n].name);
  islands(parts[n].g).sort((a, b) => b.faces.length - a.faces.length).forEach((o, i) => {
    if (o.faces.length < +least) return;
    const f = (a) => `${o.box.min[a].toFixed(2)}..${o.box.max[a].toFixed(2)}`;
    console.log(n + '.' + i, o.faces.length, 'x', f('x'), 'y', f('y'), 'z', f('z'));
  });
}
