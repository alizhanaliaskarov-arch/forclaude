// The map the player is on. There are two: the city, and the training ground with the tasks and the races.
// Whoever needs to know what lies under a point asks `here`; see oldSite.js and metro/site.js for what it can tell.
export let here = null;
export const setHere = (site) => (here = site);
