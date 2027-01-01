// Small helpers of a trip: a point along the way, and the size of the place at its end.

/** The point `d` metres along the route. */
export function along({ points }, d) {
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= l) return { x: p[0] + ((q[0] - p[0]) * d) / l, z: p[1] + ((q[1] - p[1]) * d) / l };
    d -= l;
  }
  const last = points[points.length - 1];
  return { x: last[0], z: last[1] };
}

/** The place for this car: a very long one may stick out of a stall, into the aisle where a wall is at the other end. */
export function roomFor(spot, length) {
  const more = length + 0.2 - spot.l;
  if (more <= 0) return spot;
  const back = spot.kind === 'deck' ? more / 2 : 0;
  return { ...spot, l: spot.l + more, x: spot.x - Math.sin(spot.yaw) * back, z: spot.z - Math.cos(spot.yaw) * back };
}
