// Which mesh of the Audi A5 is what: shared by its own script and by tools/r8, whose car borrows this cabin.
const between = (n, a, b) => n >= a && n <= b;
export const kind = (p) => p.mat.replace('2021_Audi_A5_Sportback_S-Line_', '');

/** What it swings with. */
export function panelOf(n, m, b) {
  const near = Math.min(Math.abs(b.min.x), Math.abs(b.max.x));
  const far = Math.max(Math.abs(b.min.x), Math.abs(b.max.x));
  if (n === 600) return 5;
  if ([755, 756, 830, 379].includes(n) || (b.max.z < -1.7 && far < 0.606 && b.min.y > 0.68)) return 6;
  if (b.min.x * b.max.x < 0 || near < (m === 'Interior' ? 0.64 : 0.58)) return 0;
  if (m === 'Interior' && (n === 656 || n === 657 || b.max.y > 1.05)) return 0;
  if (m === 'WindowsTrims' && b.min.y > 1) return 0;
  if (n === 943 || n === 944 || n === 850 || n === 851) return 0; // the pillar between the doors, the frame around both windows
  const side = b.min.x > 0 ? 1 : 2;
  if (b.min.z > -0.36 && b.max.z < 0.9) return side;
  if (b.min.z > -1.2 && b.max.z < -0.15) return side + 2;
  return 0;
}
export function cabin(n, b) {
  if (n === 616) return 'carpet';
  if (n === 221) return 'm_gloss';
  if (between(n, 280, 292)) return 'seat';
  if (between(n, 617, 622) || between(n, 626, 629) || n === 124) return 'headliner';
  if (n === 623 || n === 132 || n === 133 || n === 856) return 'lower';
  if (n === 656 || n === 657) return 'm_belt';
  if (n === 857 || n === 858 || between(n, 320, 326) || between(n, 331, 335)) return 'interior';
  if (between(n, 327, 330)) return 'seat';
  if (between(n, 336, 347)) return 'lower';
  if (between(n, 363, 375)) return 'm_satin';
  if ([204, 205].includes(n)) return 'm_walnut';
  if (n === 122 || n === 224 || n === 225) return 'm_gloss';
  return b.max.y < 0.3 ? 'carpet' : 'm_black';
}

/** The surface of a piece of the steering wheel, or null. */
export const steering = (n, b) => (b.min.x > 0.2 && b.max.x < 0.6 && b.min.y > 0.72 && b.max.y < 1.08 && b.min.z > 0.29 && b.max.z < 0.505
  ? (n === 211 ? 'm_rim' : between(n, 970, 973) || n === 209 ? 'm_satin' : 'm_gloss') : null);
