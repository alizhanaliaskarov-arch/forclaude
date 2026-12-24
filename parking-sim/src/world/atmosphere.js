// Time of day and weather as plain numbers: how the sky, the light, the haze and the road are for each
// pair. No rendering here, so the tests can read it, too.

export const TIMES = [
  { id: 'day', name: 'День' },
  { id: 'sunset', name: 'Закат' },
  { id: 'night', name: 'Ночь' },
];
export const WEATHERS = [
  { id: 'clear', name: 'Ясно' },
  { id: 'cloudy', name: 'Пасмурно' },
  { id: 'rain', name: 'Дождь' },
  { id: 'fog', name: 'Туман' },
];
export const FIRST_SKY = { time: 'day', weather: 'clear', vary: false };

/** Tyres on a wet road hold this much of what they hold on a dry one. */
export const WET_GRIP = 0.86;
/** ...so contests against the clock allow that much more time. */
export const WET_TIME = 1.08;

// elevation and azimuth of the sun in degrees; at night it is the moon that casts the shadows
const LIGHT = {
  day: { elevation: 36, azimuth: 38, sun: 7.16, color: [1, 0.96, 0.9], exposure: 0.76, env: 1, hemi: 0.25, lamps: 0, windows: 0, stars: 0 },
  sunset: { elevation: 7.5, azimuth: -62, sun: 4.6, color: [1, 0.6, 0.32], exposure: 0.95, env: 1.3, hemi: 0.75, lamps: 0.55, windows: 0.3, stars: 0 },
  night: { elevation: 40, azimuth: -28, sun: 0.62, color: [0.58, 0.72, 1], exposure: 1.35, env: 1.45, hemi: 1.05, lamps: 1, windows: 0.46, stars: 1 },
};
// sun: what comes through the clouds; cover: from which height of the noise there is cloud (less = more);
// gloom: how much of the sky is one grey sheet; near/far: where the haze begins and ends, in metres
const AIR = {
  clear: { sun: 1, cover: 0.545, gloom: 0, near: 220, far: 2200, wet: 0, rain: 0 },
  cloudy: { sun: 0.16, cover: 0.4, gloom: 0.82, near: 120, far: 1300, wet: 0, rain: 0 },
  rain: { sun: 0.07, cover: 0.3, gloom: 0.93, near: 25, far: 520, wet: 1, rain: 1 },
  fog: { sun: 0.09, cover: 0.3, gloom: 1, near: 6, far: 125, wet: 0.25, rain: 0 },
};
// the grey sheet: light it gives off (linear); and the haze as it is seen on the screen (sRGB)
const DOME = {
  day: { clear: [1, 1, 1], cloudy: [0.98, 1.05, 1.16], rain: [0.56, 0.62, 0.7], fog: [0.95, 0.99, 1.03] },
  sunset: { clear: [1, 1, 1], cloudy: [0.5, 0.42, 0.46], rain: [0.28, 0.27, 0.33], fog: [0.62, 0.5, 0.44] },
  night: { clear: [1, 1, 1], cloudy: [0.055, 0.052, 0.06], rain: [0.06, 0.063, 0.078], fog: [0.075, 0.074, 0.078] },
};
const HAZE = {
  day: { clear: 0x9fb6cc, cloudy: 0xb4bcc4, rain: 0x8d979f, fog: 0xbfc5c9 },
  sunset: { clear: 0xd3a184, cloudy: 0x9a8b93, rain: 0x706c78, fog: 0xb09a8f },
  night: { clear: 0x1b2333, cloudy: 0x2a2b33, rain: 0x2b2f39, fog: 0x484a50 },
};

/** Everything that depends on the time and the weather. */
export function atmosphere({ time, weather }) {
  const light = LIGHT[time];
  const air = AIR[weather];
  const murky = weather === 'rain' || weather === 'fog';
  return {
    ...light,
    ...air,
    time,
    weather,
    sun: light.sun * air.sun,
    hemi: light.hemi + (weather === 'clear' ? 0 : 0.35),
    exposure: light.exposure * (time === 'day' && weather === 'rain' ? 1.2 : 1),
    // under heavy clouds the evening is as good as over
    windows: time === 'day' ? (murky ? 0.12 : 0) : time === 'sunset' && murky ? 0.4 : light.windows,
    lamps: time === 'sunset' && weather !== 'clear' ? 0.8 : light.lamps,
    dome: DOME[time][weather],
    haze: HAZE[time][weather],
    dark: time !== 'day' || murky, // people drive with their headlights on
    grip: weather === 'rain' ? WET_GRIP : 1,
  };
}

/** Driving in the dark, in rain or fog pays a little more. */
export const hardship = ({ time, weather }) => (time === 'night' ? 0.1 : 0) + (weather === 'rain' || weather === 'fog' ? 0.1 : 0);

/** Another time and weather than before; bright and dry ones come more often. */
export function varySky(sky, rnd = Math.random) {
  const pick = (list, weights) => {
    let r = rnd() * weights.reduce((a, b) => a + b);
    return list.find((_, i) => (r -= weights[i]) < 0) || list[0];
  };
  for (let i = 0; i < 50; i++) {
    const [time, weather] = [pick(TIMES, [4, 3, 3]).id, pick(WEATHERS, [5, 2, 3, 1]).id];
    if (time !== sky.time || weather !== sky.weather) return { ...sky, time, weather };
  }
  return sky;
}
