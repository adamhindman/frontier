// How thick a frozen lake's ice is, and going through it. It thickens over the
// first days after a lake freezes, thins again as winter ends, and is always
// thinner in patches and beside a river's open water: dark there, with no snow
// on it, so you can see where not to tread (createWaterMaterial). But no ice is
// to be trusted: there are weak spots in what looks sound, that nothing shows.
// No dice: on ice too weak for you strain builds up, by how weak it is and how
// you're going, and you hear it groan, then crack, before it gives, sooner where
// it's dark. Where ice lies at all is snowfall.ts. No DOM or Three.js.

import { createNoise2D } from 'simplex-noise';
import { dayOfYear, DAYS_PER_SEASON } from '../weather';
import { smoothstep, type TerrainSample } from './terrain';

// ── How thick, in cm ──
export const FULL = 20;      // sound ice, in the depth of winter
const FIRST = 5;             // the morning you wake to find a lake frozen
const GROWS = 4;             // days till it's sound
const ROTS = 4;              // days before spring that it begins to go
const ROTTEN = 0.3;          // how much of it is left by the first of spring
const GONE = 3;              // days into spring by which there's next to none, if you haven't slept since
const WINTER_AT = DAYS_PER_SEASON * 3, YEAR = DAYS_PER_SEASON * 4;

// How thick sound ice is on a day, on lakes that froze on day `since` (or, if that isn't known, as winter began).
export function soundIce(daysTraveled: number, since?: number): number {
  const day = dayOfYear(daysTraveled), toSpring = day >= WINTER_AT ? YEAR - day : -day;
  const age = since === undefined ? day - WINTER_AT : daysTraveled - since;
  const grown = toSpring > 0 ? FIRST + (FULL - FIRST) * Math.min(1, Math.max(0, age) / GROWS) : FULL;
  const left = toSpring > 0 ? ROTTEN + (1 - ROTTEN) * Math.min(1, toSpring / ROTS) : ROTTEN * Math.max(0.2, 1 + toSpring / GONE);
  return grown * left;
}

const BY_RIVER = 0.8;             // how much of its thickness it loses beside open water
const PATCH = 0.5, PATCHES = 5;   // and in the middle of a patch, and how many tiles apart those are, roughly
const AGROUND = [0.3, 0.9];       // metres of water: frozen to the bottom, and deep enough to make no difference
const ON_BOTTOM = -1.5;           // how thin that counts as: it's this much thicker
const patches = createNoise2D(() => 0.37); // the same everywhere: which lakes it falls on differs with the seed

// How much thinner the ice is at a spot (in tiles) than sound ice, from 0 to 1.
// Under 0 it's thicker: by the shore, where it's frozen to the bottom.
export function thinnessAt(s: TerrainSample, x: number, y: number): number {
  // A lake's `lake` keeps in step with its `wet`, but falls short of it by a river (terrain.ts).
  const river = smoothstep(0, 1, 1 - s.lake / Math.max(0.05, s.wet + 0.3));
  const patch = smoothstep(0.25, 0.6, patches(x / PATCHES, y / PATCHES));
  const thin = 1 - (1 - BY_RIVER * river) * (1 - PATCH * patch);
  const aground = 1 - smoothstep(AGROUND[0], AGROUND[1], s.waterLevel - s.height);
  return thin + (ON_BOTTOM - thin) * aground;
}

// Weak spots in ice that looks sound: where they are changes every day, so any of it may have one.
const FLAWS = 10;            // how many tiles apart they are, roughly
const FLAWED = [0.4, 0.65];  // the noise where one begins, and at its weakest
const WEAKEST = 4.3;         // cm it's as good as there: enough to hold you crouched

// How thick the ice at a spot (in tiles) is as good as, in cm, for any weak spot
// in it, where it's `thin` (thinnessAt). What it looks like is no guide.
export function flawedAt(x: number, y: number, daysTraveled: number, thin: number): number {
  const shift = Math.floor(daysTraveled) * 37.7;
  const flaw = smoothstep(FLAWED[0], FLAWED[1], patches(x / FLAWS + shift, y / FLAWS - shift));
  return FULL + (WEAKEST - FULL) * flaw + FULL * Math.max(0, -thin); // but it's sound where it's frozen to the bottom
}

// ── What it holds ──
export const HOLDS = { crouched: 4, walking: 8, running: 11 }; // cm that hold you for good
const CANOE = 3;    // cm more, with one on your shoulders
const HAUL = 3.5;   // that hold you as you haul yourself out, spread flat
const MOST_BREAKS = 3; // times the edge can break off as you do, before you get out all the same
const GIVES = 0.8;  // strain a second where it's so thin that it holds nothing at all
const FLAW_GIVES = 0.5; // the same for a weak spot, which gives more slowly
const EASES = 0.15; // and what it loses a second on ice that holds you

export interface Load { thick: number; flawed?: number; crouched: boolean; running: boolean; canoe: boolean } // cm, and flawedAt
export const needs = ({ crouched, running, canoe }: Omit<Load, 'thick'>) =>
  (running ? HOLDS.running : crouched ? HOLDS.crouched : HOLDS.walking) + (canoe ? CANOE : 0);

export type Creak = 'groan' | 'crack' | 'split' | 'through';
const SIGNS: readonly [number, Creak][] = [[0.12, 'groan'], [0.4, 'crack'], [0.7, 'split'], [1, 'through']];

// What you're told, once each.
export const GO_LIGHTLY = 'The ice is weak here. Crouch (X) to spread your weight, or go back. Dark ice gives soonest, but any of it may.';
export const WAY_OUT = 'Climb out the way you came, where the ice held you, and stay low till you’re well clear.';

export class Ice {
  strain = 0; // 0 to 1, when it gives
  private heard = 0; // how many of SIGNS you've had
  private breaks = 0; // edges that have broken off under you since you went in

  // You're on ice, or (null) on something else. What you hear of it, if anything.
  update(dt: number, load: Load | null): Creak | null {
    const gives = load ? Math.max((1 - load.thick / needs(load)) * GIVES, (1 - (load.flawed ?? Infinity) / needs(load)) * FLAW_GIVES) : 0;
    this.strain = Math.min(1, Math.max(0, this.strain + dt * (gives > 0 ? gives : -EASES)));
    // You're warned again only once it has eased off well below where you last were.
    while (this.heard > 0 && this.strain < SIGNS[this.heard - 1][0] - 0.1) this.heard--;
    if (this.heard >= SIGNS.length || this.strain < SIGNS[this.heard][0]) return null;
    const sign = SIGNS[this.heard++][1];
    if (sign === 'through') this.reset();
    return sign;
  }

  // You're hauling yourself out onto ice this thick: whether its edge holds, or breaks off.
  haul(thick: number): boolean {
    if (thick < HAUL && this.breaks < MOST_BREAKS) { this.breaks++; return false; }
    this.reset();
    return true;
  }

  // You're off it, or somewhere else altogether.
  reset() { this.strain = this.heard = this.breaks = 0; }
}

// ── Holes ──
export interface Hole { x: number; y: number; r: number; day: number } // tiles, and when it broke
export const HOLE = { r: 1.5, edge: 1.1 }; // metres: where you go through, and each piece of its edge that breaks off
const FREEZES_OVER = 0.5;  // days
const MOST_HOLES = 12;

export const isOpen = (hole: Hole, daysTraveled: number) => daysTraveled >= hole.day && daysTraveled - hole.day < FREEZES_OVER;
/** Those not yet frozen over. */
export const stillOpen = (holes: Hole[], daysTraveled: number) => holes.filter(h => isOpen(h, daysTraveled)).slice(-MOST_HOLES);

// What you see of all that round you, drawn on the ice: a hole of radius
// `hole`, if there is one, and cracks running `cracks` metres out from it.
export interface IceMark { x: number; z: number; hole: number; cracks: number } // metres
