// The two cities and the road between them, each with its own piece of the maps that are painted from
// above (the light of the lamps, where grass grows): one above the other in a single picture.
export const REGIONS = [
  { x0: -330, z0: -210, w: 660, d: 670, v0: 0, v1: 0.4 },
  { x0: 1350, z0: -250, w: 660, d: 670, v0: 0.4, v1: 0.8 },
  { x0: 330, z0: -90, w: 1020, d: 340, v0: 0.8, v1: 1 },
];
export const TALL = 2.5; // height of the picture in widths

const f = (n) => n.toFixed(6);
/** GLSL: place in the picture for a point (x, z) of the world; x < 0 where there is no map. */
export const REGION_GLSL = `
vec2 regionAt(vec2 p) {
  vec4 a = ${REGIONS.map((r) => `vec4(${f(r.x0)}, ${f(r.z0)}, ${f(1 / r.w)}, ${f(1 / r.d)})`).reduce((all, v, i) => (i === 0 ? v : i === 1 ? `(p.x > ${f(REGIONS[1].x0)} ? ${v} : p.x > ${f(REGIONS[2].x0)} ? THIRD : ${all})` : all.replace('THIRD', v)), '')};
  vec2 r = p.x > ${f(REGIONS[1].x0)} ? vec2(0.4, 0.4) : p.x > ${f(REGIONS[2].x0)} ? vec2(0.8, 0.2) : vec2(0.0, 0.4);
  vec2 at = (p - a.xy) * a.zw;
  if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return vec2(-1.0);
  return vec2(at.x, r.x + clamp(at.y, 0.003, 0.997) * r.y);
}
`;
