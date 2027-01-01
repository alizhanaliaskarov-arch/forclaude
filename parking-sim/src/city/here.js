// The city the player is in.
// Whoever needs to know what lies under a point asks `here`; see metro/site.js for what it can tell.
export let here = null;
export const setHere = (site) => (here = site);
