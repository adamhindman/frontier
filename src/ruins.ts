// Where the ruins and capital lie, what they're called, and what clues the
// player gets about them. Pure logic shared by the 2D game and fp/.

import { MILES_PER_TILE } from './playerStats';
import { formatApproxLocation } from './worldQueries';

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
const CONE_HALF_DEG = 30;   // how far each leg may veer from the last one's heading

// ── Geometry ──────────────────────────────────────────────────────────────────

// Compass bearing in degrees (0 = north, clockwise) of a tile offset.
export function bearingOf(dx: number, dy: number): number {
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
}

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
function findSiteInCone(from: Tile, headingDeg: number, targetMiles: number, rng: () => number, isBlocked: SiteFilter): Tile {
  const min = targetMiles * (1 - LEG_VARIANCE), max = targetMiles * (1 + LEG_VARIANCE);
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

// ── Survey fixes ──────────────────────────────────────────────────────────────

// A survey fix's bearing is randomly off, more so the farther away the target:
// an exact bearing at long range would be an unrealistic freebie, while telling
// the player nothing leaves them guessing. Floored so it doesn't read as fake
// precision up close.
const JITTER_MIN_DEG = 5;
const JITTER_MAX_DEG = 55;
const JITTER_DEG_PER_MILE = 0.08;
// Even a towering vantage doesn't fully eliminate the error.
const JITTER_BEST_VANTAGE_FACTOR = 0.4;

// vantage runs from 0 (barely high enough) to 1 (towering). Seeded by the
// observer's rough position, so surveying again from the same spot gives the
// same reading rather than letting you average the error away.
export function jitteredBearingDeg(from: Tile, to: Tile, vantage: number): number {
  const dx = to.tileX - from.tileX, dy = to.tileY - from.tileY;
  const base = Math.min(JITTER_MAX_DEG, Math.max(JITTER_MIN_DEG, milesBetween(from, to) * JITTER_DEG_PER_MILE));
  const jitter = base * (1 - vantage * (1 - JITTER_BEST_VANTAGE_FACTOR));
  const BUCKET_TILES = 20; // ~1 mile
  const bx = Math.round(from.tileX / BUCKET_TILES), by = Math.round(from.tileY / BUCKET_TILES);
  const x = Math.sin(bx * 374761393 + by * 668265263 + to.tileX * 2654435761 + to.tileY * 2246822519) * 43758.5453;
  return bearingOf(dx, dy) + ((x - Math.floor(x)) * 2 - 1) * jitter;
}

// ── Text ──────────────────────────────────────────────────────────────────────

const ORDINALS = ['first', 'second', 'third', 'fourth'];

// What the player learns from naming ruins number `index`.
export function ruinsClue(opts: {
  index: number;
  start: Tile;
  next?: Tile;        // the next ruins; absent once the chain is finished
  finalHint: string;  // shown instead, pointing to the capital
}): string[] {
  const { index, start, next, finalHint } = opts;
  if (!next) return ["You've found the fourth and final clue about the location of the ancient capital.", finalHint];
  const where = formatApproxLocation(milesBetween(start, next), bearingOf(next.tileX - start.tileX, next.tileY - start.tileY));
  return [
    `You've found the ${ORDINALS[index] ?? `${index + 1}th`} of four clues about the location of the ancient capital.`,
    `Another clue can be found at nameless ruins ${where} of your starting location.`,
  ];
}

// Names draw from Quechua and Sanskrit phonetics to evoke a lost civilization.
const ROOTS_A = [
  'Pacha', 'Huayna', 'Inti', 'Qori', 'Saxa', 'Rumi', 'Puma', 'Cusi',
  'Wira', 'Yana', 'Tupa', 'Vica', 'Urco', 'Paucar', 'Tampu', 'Caxas',
  'Maha', 'Vara', 'Naga', 'Soma', 'Deva', 'Mani', 'Surya', 'Hema',
  'Jaya', 'Chandra', 'Kavi', 'Indra', 'Patta', 'Dhara',
];
const ROOTS_B = [
  'camac', 'marca', 'tambo', 'cocha', 'pampa', 'cancha', 'bamba',
  'huasi', 'picchu', 'pura', 'vati', 'giri', 'nagar', 'kota',
  'pur', 'puram', 'garh', 'nath', 'wadi', 'yoc',
];

export function randomRuinName(): string {
  const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
  const cap  = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const a = pick(ROOTS_A), b = pick(ROOTS_B), r = Math.random();
  if (r < 0.55) return `${a}${b}`;          // compound: "Pachacamac"
  if (r < 0.85) return `${a} ${cap(b)}`;    // two words: "Huayna Tambo"
  return `${a}${pick(ROOTS_A).toLowerCase()} ${cap(b)}`; // "Pachainti Marca"
}
