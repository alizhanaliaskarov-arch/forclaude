// Kinds of tyres that can be put on any car, all of them free. grip, wet, soft: how well they hold on a dry
// road, on a wet one and off the road; peak: how far they give way before they hold best (1 = a road tyre);
// after: what is left of the grip when they slide for good. A low `after` lets go all of a sudden.
// wears: how fast the rubber goes (1 = a road tyre).
export const COMPOUNDS = [
  { id: 'road', name: 'Дорожные', about: 'Ровные на любой дороге', grip: 1, wet: 1, soft: 0.72, peak: 1, after: 0.78 },
  { id: 'sport', name: 'Спортивные', about: 'Цепкие на сухом, срываются резче', grip: 1.09, wet: 0.95, soft: 0.6, peak: 0.88, after: 0.72, wears: 1.35 },
  { id: 'drift', name: 'Дрифт', about: 'Легко пускают в занос и мягко его держат', grip: 0.86, wet: 0.97, soft: 0.6, peak: 1.25, after: 0.92, wears: 1.15 },
  { id: 'rain', name: 'Дождевые', about: 'Почти не теряют сцепления в дождь', grip: 0.96, wet: 1.12, soft: 0.76, peak: 1.1, after: 0.82, wears: 1.25 },
  { id: 'offroad', name: 'Внедорожные', about: 'Держат на траве и земле', grip: 0.92, wet: 1.02, soft: 1, peak: 1.3, after: 0.86, wears: 0.8 },
];
export const compoundById = (id) => COMPOUNDS.find((c) => c.id === id) || COMPOUNDS[0];
