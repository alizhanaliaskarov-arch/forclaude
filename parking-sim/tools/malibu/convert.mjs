// Makes public/models/malibu.glb from "2021 Chevrolet Malibu 2LZ Premier" by twr422 (CC BY 4.0, see CREDITS.md).
// Run: node tools/cars/plain.mjs malibu-lod0.glb FOLDER, then: node tools/malibu/convert.mjs FOLDER
import { block } from '../cars/lib.mjs';
import { Builder, join, load, smooth } from '../cars/build.mjs';
import { sortMalibu } from './sort.mjs';

const LENGTH = 4.935;
const { parts } = await load(process.argv[2], LENGTH);
const car = new Builder({ id: 'malibu', rim: 'facet', length: LENGTH, dense: true, error: { paint: 0.0001, interior: 0.0004, seat: 0.0004, lower: 0.0004 }, credit: '"2021 Chevrolet Malibu 2LZ Premier" by twr422, https://sketchfab.com/3d-models/2021-chevrolet-malibu-2lz-premier-c1e8e127ce114b14a166e93100642424, CC BY 4.0, changed' });
const { road, wheel, ring } = sortMalibu(car, parts);
const shell = car.found;
for (const [k, list] of shell) if (k.startsWith('paint')) shell.set(k, [smooth(join(list))]);
car.thin();
car.pane('gauges', 0.39, 0.975, 0.742, 0.29, 0.1, 0.6);
car.put('m_black', block(-0.108, 0.128, 1.209, 1.285, 0.404, 0.424, 0.012));
car.pane('mirror_c', 0.01, 1.247, 0.402, 0.214, 0.056, 0);
car.pane('screen', 0, 0.935, 0.728, 0.19, 0.115, 0.6);
car.arches([[1.442, 0.385], [-1.428, 0.385]], 0.56, 0.9, [0.2, 0.6, -1.8, 1.9]);
car.engine({ z0: 1.25, z1: 2.1, half: 0.5, floor: 0.4, top: 0.82 });
car.plate(1, 0.47, 2.45, -0.08);
car.plate(-1, 0.82, -2.365, 0.08, 6);
car.wipers([[0.6, -0.04], [-0.02, -0.56]]);
car.wheel(wheel, ring);
const corner = (k, t, r) => car.roadWheel(parts[t].g, { rim: [['rim', parts[r].g]], tyre: road[k].filter(([s]) => s === 'brake_disc'), caliper: road[k].filter(([s]) => s !== 'brake_disc') });
car.swings([[1, 0.95], [2, 0.95], [3, -0.24], [4, -0.24]], { pivot: [1.0, 1.1], angle: -48 }, { pivot: [1.1, -1.9], angle: 62 }, 0.86);
car.extras.decor = 'wood';
car.extras.mirror_side = [0.988, 1.072, 0.52]; // just in front of the curved glass
car.write({ ahead: corner('a', 14, 15), behind: corner('b', 17, 16), eye: [0.39, 1.16, -0.02] });
