import { from } from './lots.js';

/** The stands in a showroom, from the middle of its hall. */
export const STANDS = [[12.5, -13, 2.3], [12.5, 13, 0.9], [3, -13.5, 2.6], [3, 0, 1.9], [3, 13.5, 0.5], [-7.5, 0, 1.57]];
export const showStands = (salon) => STANDS.map(([a, b, turn]) => ({ ...from(salon, a, b), y: 0.28, yaw: salon.yaw + turn }));
