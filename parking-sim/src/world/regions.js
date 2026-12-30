// The cities, the roads between them and the country north of the first one, each with its own piece of the
// maps that are painted from above (the light of the lamps, where grass grows): one above the other in a
// single picture. `rows` = height of a piece in widths of the picture.
const PIECES = [
  { x0: -330, z0: -210, w: 660, d: 670, rows: 1 }, // the first city
  { x0: 1350, z0: -250, w: 660, d: 670, rows: 1 }, // the city by the sea
  { x0: 330, z0: -90, w: 1020, d: 340, rows: 0.5 }, // the highway
  { x0: 330, z0: 250, w: 1020, d: 440, rows: 1 }, // the business district
  { x0: 330, z0: -560, w: 1020, d: 470, rows: 0.5 }, // the works
  { x0: -430, z0: -830, w: 760, d: 620, rows: 1 }, // the village and its fields
];
export const TALL = PIECES.reduce((sum, p) => sum + p.rows, 0); // height of the picture in widths
export const REGIONS = PIECES.map((p, i) => {
  const above = PIECES.slice(0, i).reduce((sum, q) => sum + q.rows, 0);
  return { ...p, v0: above / TALL, v1: (above + p.rows) / TALL };
});

const f = (n) => n.toFixed(6);
const at = (r) => `vec4(${f(r.x0)}, ${f(r.z0)}, ${f(1 / r.w)}, ${f(1 / r.d)})`;
const rows = (r) => `vec2(${f(r.v0)}, ${f(r.v1 - r.v0)})`;
/** Which of them a point p belongs to. */
const choose = (what) => {
  const [first, second, road, middle, works, country] = REGIONS.map(what);
  return `p.x > ${f(REGIONS[1].x0)} ? ${second} : p.x > ${f(REGIONS[2].x0)} ? (p.y > ${f(REGIONS[3].z0)} ? ${middle} : p.y < ${f(REGIONS[2].z0)} ? ${works} : ${road}) : p.y < ${f(REGIONS[0].z0)} ? ${country} : ${first}`;
};
/** GLSL: place in the picture for a point (x, z) of the world; x < 0 where there is no map. */
export const REGION_GLSL = `
uniform vec4 uWorld;
vec2 regionAt(vec2 p) {
  vec4 a = ${choose(at)};
  vec2 r = ${choose(rows)};
  if (uWorld.z > 0.0) { a = uWorld; r = vec2(0.0, 1.0); } // another world has the whole picture for itself
  vec2 at = (p - a.xy) * a.zw;
  if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return vec2(-1.0);
  return vec2(at.x, r.x + clamp(at.y, 0.003, 0.997) * r.y);
}
`;
