import { buildGraph } from './graph.js';
import { layLots } from './lots.js';
import { ROADS } from './map.js';
import { Where, shapeJunctions } from './shape.js';

/** The same picture for everybody who needs the streets without the graphics. */
export function layOut() {
  const graph = buildGraph();
  shapeJunctions(graph);
  return { graph, where: new Where(ROADS), lots: layLots(graph) };
}
