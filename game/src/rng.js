// rng.js — a small seeded random number generator (mulberry32) so matches
// and screenshot scenes are reproducible from a seed in the URL.

export function createRng(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** Integer in [min, max] inclusive. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
    /** Pick one element of an array. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
  };
}

/** Read an integer seed from the page URL (?seed=), defaulting to 1. */
export function seedFromUrl() {
  const raw = new URLSearchParams(location.search).get('seed');
  const value = raw === null ? NaN : Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : 1;
}
