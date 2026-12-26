// Where the ruins and capital lie, and what they're called. Pure logic.

import { MILES_PER_TILE } from './playerStats';

export interface Tile { tileX: number; tileY: number }
// True where a site can't go. `from` is the previous stop on the chain. urgency
// climbs from 0 to 1 as candidates run out, so a filter can relax its tastes.
export type SiteFilter = (tileX: number, tileY: number, from: Tile, urgency: number) => boolean;

// How many ruins must be named before the capital's location is revealed.
export const RUINS_IN_CHAIN = 4;
export const CAPITAL_REVEAL_RADIUS_TILES = 40;

const SITE_ATTEMPTS = 2000;
const CAPITAL_ATTEMPTS = 200;
const LEG_VARIANCE  = 0.15; // each leg is its target length ±15%
const ONWARD_VARIANCE = 0.09; // or ±9%, beyond the first city
const CONE_HALF_DEG = 30;   // how far each leg may veer from the last one's heading

// ── Geometry ──────────────────────────────────────────────────────────────────

// Compass bearing in degrees (0 = north, clockwise) of a tile offset.
export function bearingOf(dx: number, dy: number): number {
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
}

// The sixteen points of the compass, as directions name them.
export const COMPASS = [
  'north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast',
  'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest',
];
export const POINT_DEG = 360 / COMPASS.length;

// The point nearest a bearing, as an index into COMPASS.
export const pointOf = (deg: number) => Math.round((((deg % 360) + 360) % 360) / POINT_DEG) % COMPASS.length;

export function milesBetween(from: Tile, to: Tile): number {
  return Math.hypot(to.tileX - from.tileX, to.tileY - from.tileY) * MILES_PER_TILE;
}

function seededRng(text: string, offset: number): () => number {
  let seed = 0;
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i) + offset) >>> 0;
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x100000000;
  };
}

// A usable tile about targetMiles from `from`, within a cone around a heading.
// Falls back to `from` itself if nothing in the cone is usable.
function findSiteInCone(from: Tile, headingDeg: number, targetMiles: number, rng: () => number, isBlocked: SiteFilter, variance = LEG_VARIANCE): Tile {
  const min = targetMiles * (1 - variance), max = targetMiles * (1 + variance);
  for (let attempt = 0; attempt < SITE_ATTEMPTS; attempt++) {
    const rad = ((headingDeg + (rng() * CONE_HALF_DEG * 2 - CONE_HALF_DEG)) * Math.PI) / 180;
    const dist = (min + rng() * (max - min)) / MILES_PER_TILE;
    const tileX = Math.round(from.tileX + Math.sin(rad) * dist);
    const tileY = Math.round(from.tileY - Math.cos(rad) * dist);
    if (!isBlocked(tileX, tileY, from, attempt / SITE_ATTEMPTS)) return { tileX, tileY };
  }
  return from;
}

// Lays out the whole chain up front, deterministically from the world seed, so
// the capital can be anchored to the heading the chain actually ends on. (Each
// leg can veer, so anchoring it to the first leg could force a long backtrack.)
// Sites are only revealed to the player one at a time.
//
// legMiles[i] is the distance to ruins i from the previous stop. `known` returns
// a site already fixed by a save, which is kept as is.
export function planRuinsChain(opts: {
  seed: string;
  start: Tile;
  legMiles: readonly number[];
  isBlocked: SiteFilter;
  known?: (index: number) => Tile | undefined;
}): { sites: Tile[]; headingDeg: number; rng: () => number } {
  const { seed, start, legMiles, isBlocked, known } = opts;

  // The first leg can go in any direction.
  const rng = seededRng(seed, 0);
  let first = start;
  const min = legMiles[0] * (1 - LEG_VARIANCE), max = legMiles[0] * (1 + LEG_VARIANCE);
  for (let attempt = 0; attempt < SITE_ATTEMPTS; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = (min + rng() * (max - min)) / MILES_PER_TILE;
    const tileX = Math.round(start.tileX + Math.cos(angle) * dist);
    const tileY = Math.round(start.tileY + Math.sin(angle) * dist);
    if (!isBlocked(tileX, tileY, start, attempt / SITE_ATTEMPTS)) { first = { tileX, tileY }; break; }
  }

  first = known?.(0) ?? first;
  const sites = [first];
  const chainRng = seededRng(seed, 0x5eed);
  let headingDeg = bearingOf(first.tileX - start.tileX, first.tileY - start.tileY);
  for (let i = 1; i < legMiles.length; i++) {
    const prev = sites[i - 1];
    // Roll even when the site is known: skipping it would shift the random
    // sequence, and reloading would move every site after this one.
    const rolled = findSiteInCone(prev, headingDeg, legMiles[i], chainRng, isBlocked);
    const next = known?.(i) ?? rolled;
    headingDeg = bearingOf(next.tileX - prev.tileX, next.tileY - prev.tileY);
    sites.push(next);
  }
  // The first leg's generator is handed back for scattering rubble at ruins 0.
  return { sites, headingDeg, rng };
}

export function planCapital(opts: {
  seed: string;
  lastRuins: Tile;
  headingDeg: number;
  legMiles: number;
  isBlocked: SiteFilter;
}): { site: Tile; rng: () => number } {
  const { seed, lastRuins, headingDeg, legMiles, isBlocked } = opts;
  const rng = seededRng(seed, 17);
  const min = legMiles * (1 - LEG_VARIANCE), max = legMiles * (1 + LEG_VARIANCE);
  const dist = (min + rng() * (max - min)) / MILES_PER_TILE;
  const roll = (): Tile => {
    const rad = ((headingDeg + (rng() * 2 - 1) * CONE_HALF_DEG) * Math.PI) / 180;
    return {
      tileX: Math.round(lastRuins.tileX + Math.sin(rad) * dist),
      tileY: Math.round(lastRuins.tileY - Math.cos(rad) * dist),
    };
  };
  let site = roll();
  for (let attempt = 0; attempt < CAPITAL_ATTEMPTS && isBlocked(site.tileX, site.tileY, lastRuins, attempt / CAPITAL_ATTEMPTS); attempt++) site = roll();
  return { site, rng };
}

// Lays out the next chapter's sites, on from the last city and each roughly
// straight on from the one before, whichever way that is. `known` is as for the first chain.
export function planOnward(opts: {
  seed: string;
  from: Tile;
  headingDeg: number;
  legMiles: readonly number[];
  isBlocked: SiteFilter;
  known?: (index: number) => Tile | undefined;
}): Tile[] {
  const rng = seededRng(opts.seed, 0xf0e);
  const sites: Tile[] = [];
  let prev = opts.from, headingDeg = opts.headingDeg;
  opts.legMiles.forEach((miles, i) => {
    const rolled = findSiteInCone(prev, headingDeg, miles, rng, opts.isBlocked, ONWARD_VARIANCE); // rolled even if known, as above
    const next = opts.known?.(i) ?? rolled;
    headingDeg = bearingOf(next.tileX - prev.tileX, next.tileY - prev.tileY);
    sites.push(prev = next);
  });
  return sites;
}

// Names in an invented language that sounds late Roman or Byzantine: stems
// built from Latin and Greek sounds, with Latin and Greek place endings, and
// now and then a Latin or Greek word before them, as in Castra Velana or
// Kastron Melenikon. Invented, so they belong to no real place.
const ONSETS = ['c', 't', 'v', 'm', 'l', 's', 'n', 'r', 'd', 'p', 'b', 'g', 'th', 'ph', 'ch', 'tr', 'cl', 'pr', 'st'];
const SIMPLE = ['c', 't', 'v', 'm', 'l', 's', 'n', 'r', 'd', 'b', 'g'];   // after a closed syllable
const VOWELS = ['a', 'a', 'e', 'e', 'i', 'i', 'o', 'o', 'u'];
const FIRST_VOWELS = [...VOWELS, 'au', 'ae'];   // diphthongs only to begin with: Aurelium, Laeton
const CODAS  = ['', '', '', 'r', 'l', 'n', 's'];
const ENDINGS = {
  latin: ['ium', 'um', 'acum', 'anum', 'inum', 'ona', 'enna', 'ia', 'ae', 'issa', 'ella', 'unum'],
  greek: ['opolis', 'ion', 'eia', 'os', 'ikon', 'ene', 'ousa', 'ara', 'issos'],
  adjective: ['ana', 'ensis', 'ina', 'iana', 'ica'],      // after a Latin word: Castra Velana
  greekAdjective: ['ikon', 'eia', 'ene', 'ousa', 'iotissa'], // after a Greek one: Kastron Melenikon
};
const LATIN_WORDS = ['Castra', 'Forum', 'Vicus', 'Colonia', 'Turris'];
const GREEK_WORDS = ['Kastron', 'Nea', 'Palaia'];
/** What the City, where the first chapter ends, is called in every game. */
export const CITY_NAME = 'Aurantium';
// Names the generator could hit on by chance: the City's, and real names and words.
const TAKEN = new Set([CITY_NAME,'Stella', 'Enna', 'Issos', 'Mousa', 'Roma', 'Romanum', 'Ravenna', 'Verona', 'Capua', 'Nola', 'Sardis', 'Tarsos', 'Delos', 'Naxos', 'Patara', 'Antium', 'Latium', 'Forum Romanum']);

export function randomRuinName(random: () => number = Math.random): string {
  const pick = <T>(arr: T[]) => arr[Math.floor(random() * arr.length)];
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  for (;;) {
    const greek = random() < 0.4;
    // Two or three syllables, a closed one only before a plain consonant, so
    // nothing tangles; Greek sounds (th, ph, ch) only in Greek names.
    const stem = (syllables: number) => {
      let s = '', coda = '';
      for (let i = 0; i < syllables; i++) {
        let onset = coda ? pick(SIMPLE.filter(c => c !== coda)) : pick(ONSETS);
        if (!greek && onset.endsWith('h')) onset = onset[0] === 'c' ? 'c' : onset[0];
        if (i === 0 && random() < 0.2) onset = '';
        coda = i < syllables - 1 && syllables < 3 ? pick(CODAS) : ''; // long stems stay open: Tevolinum, not Tilrinrona
        s += onset + pick(i ? VOWELS : FIRST_VOWELS) + coda;
      }
      return s;
    };
    // Joins a stem and ending without two vowels clashing.
    const join = (s: string, end: string) => /[aeiou]$/.test(s) && /^[aeiou]/.test(end) ? s.replace(/[aeiou]+$/, '') + end : s + end;
    const r = random(), syllables = random() < 0.8 ? 2 : 3;
    const name = r < 0.75 ? cap(join(stem(syllables), pick(greek ? ENDINGS.greek : ENDINGS.latin)))
      : greek ? `${pick(GREEK_WORDS)} ${cap(join(stem(2), pick(ENDINGS.greekAdjective)))}`
        : `${pick(LATIN_WORDS)} ${cap(join(stem(2), pick(ENDINGS.adjective)))}`;
    if (name.replace(/^\S+ /, '').length <= 11 && !TAKEN.has(name)) return name;
  }
}
