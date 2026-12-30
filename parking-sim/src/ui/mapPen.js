// What both maps are drawn with.
export const C = { land: '#2b3a2c', block: '#50555a', lawn: '#3f5a3c', street: '#9ea2a5', house: '#c9c3b4', water: '#4f8fae', path: '#8a8f86', sand: '#b7a47b', hill: '#3a4c36', yard: '#83878b', wheat: '#a8935a', sunflowers: '#b39a35', potatoes: '#5a5a38', stubble: '#8f8250', route: '#ffc928', me: '#ffffff' };
export const FONT = '"Sofia Sans Condensed", "Arial Narrow", Arial, sans-serif';

export const line = (g, points, width, color) => {
  g.beginPath();
  for (const p of points) g.lineTo(...p);
  g.lineWidth = width;
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = color;
  g.stroke();
};

/** Sign with a P, `r` = half its size. */
export function sign(g, x, y, r) {
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(x - r - 1.5, y - r - 1.5, 2 * r + 3, 2 * r + 3, r * 0.4);
  g.fill();
  g.fillStyle = '#1b57b5';
  g.beginPath();
  g.roundRect(x - r, y - r, 2 * r, 2 * r, r * 0.3);
  g.fill();
  g.fillStyle = '#fff';
  g.font = `800 ${r * 1.8}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('P', x, y + r * 0.12);
}

export function arrow(g, r) {
  g.beginPath();
  for (const [x, y] of [[0, -1.15], [0.8, 0.95], [0, 0.5], [-0.8, 0.95]]) g.lineTo(x * r, y * r);
  g.closePath();
  g.fillStyle = C.me;
  g.strokeStyle = '#14181d';
  g.lineWidth = r * 0.25;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
}
