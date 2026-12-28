// The two cities, the road between them, the business district south and the works north of it, each with its own piece of the maps that are painted from
// above (the light of the lamps, where grass grows): one above the other in a single picture.
export const REGIONS = [
  { x0: -330, z0: -210, w: 660, d: 670, v0: 0, v1: 2 / 8 },
  { x0: 1350, z0: -250, w: 660, d: 670, v0: 2 / 8, v1: 4 / 8 },
  { x0: 330, z0: -90, w: 1020, d: 340, v0: 4 / 8, v1: 5 / 8 },
  { x0: 330, z0: 250, w: 1020, d: 440, v0: 5 / 8, v1: 7 / 8 },
  { x0: 330, z0: -560, w: 1020, d: 470, v0: 7 / 8, v1: 1 },
];
export const TALL = 4; // height of the picture in widths

const f = (n) => n.toFixed(6);
const at = (r) => `vec4(${f(r.x0)}, ${f(r.z0)}, ${f(1 / r.w)}, ${f(1 / r.d)})`;
const rows = (r) => `vec2(${f(r.v0)}, ${f(r.v1 - r.v0)})`;
/** Which of them a point p belongs to. */
const choose = (what) => {
  const [first, second, road, middle, works] = REGIONS.map(what);
  return `p.x > ${f(REGIONS[1].x0)} ? ${second} : p.x > ${f(REGIONS[2].x0)} ? (p.y > ${f(REGIONS[3].z0)} ? ${middle} : p.y < ${f(REGIONS[2].z0)} ? ${works} : ${road}) : ${first}`;
};
/** GLSL: place in the picture for a point (x, z) of the world; x < 0 where there is no map. */
export const REGION_GLSL = `
vec2 regionAt(vec2 p) {
  vec4 a = ${choose(at)};
  vec2 r = ${choose(rows)};
  vec2 at = (p - a.xy) * a.zw;
  if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return vec2(-1.0);
  return vec2(at.x, r.x + clamp(at.y, 0.003, 0.997) * r.y);
}
`;
