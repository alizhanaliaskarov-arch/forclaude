// The track on the airfield: where it runs. Its kerbs are only painted, so that one may slide over them.
import { CatmullRomCurve3, Vector3 } from 'three';

const POINTS = [[-150, 1648], [-60, 1636], [60, 1642], [160, 1634], [250, 1640], [284, 1676], [250, 1714], [195, 1706], [150, 1672], [98, 1668], [72, 1696], [48, 1728], [4, 1736], [-40, 1712], [-90, 1712], [-136, 1736], [-178, 1722], [-188, 1680]];
const curve = new CatmullRomCurve3(POINTS.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal');
curve.arcLengthDivisions = 1200;

export const COURSE = {
  half: 5,
  middle: { x: 50, z: 1685 },
  length: curve.getLength(),
  /** @param s metres along @param q metres to the right */
  at(s, q = 0) {
    const u = (((s / this.length) % 1) + 1) % 1;
    const p = curve.getPointAt(u);
    const d = curve.getTangentAt(u);
    return { x: p.x - d.z * q, z: p.z + d.x * q, yaw: Math.atan2(d.x, d.z) };
  },
};
