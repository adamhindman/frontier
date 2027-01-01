// Shelters for your camp: a lean-to, built beside the fire and left there till
// its ring of stones goes, or a tent of hides (crafting.ts), pitched over your
// bed and taken along. They stand in the same place and are the same size: over
// the bed, open along the side towards the fire. expedition.ts builds and keeps
// them, campShelterModels.ts draws them, and campSite.ts finds room for them.
// (shelter.ts is something else: what snow is kept off.) Pure rules.

import { spotOn } from './campSite';
import type { CampLayout } from './expedition';
import { METRES_PER_TILE } from './terrain';

export type ShelterKind = 'leanTo' | 'tent';

// How much warmer each makes the air feel, in °F. That isn't much: what a
// shelter mostly does is keep you dry, and out of the wind.
export const WARMS: Record<ShelterKind, number> = { leanTo: 5, tent: 10 };
// The share of what wind and weather add to how fast you lose warmth that still
// reaches you. A blizzard makes it five times as fast in the open. With this,
// furs, a fur bedroll and either shelter just see you through a midwinter's
// blizzard with no fire, and with the plain bedroll it still wakes you.
const WIND = 0.06;

export const LEAN_TO_DAYS = 2 / 24;   // in a forest; more where wood is scarcer (timberMult in survival.ts)
export const PITCH_DAYS = 0.5 / 24;
export const TENT_NIGHTS = 20;        // a tent takes this many to wear out
const LEAKS_FROM = 0.5;               // how worn it is when it begins to let the rain in: when it's threadbare
const LEAKS = 0.4;                    // the share of the rain it lets in, worn out

// Metres from the middle of the bed. `front` is where the open side's edge is, and `back` where the roof comes down to the ground.
export const SIZE = { long: 2.4, back: 0.85, front: 1.05 };

export type Side = 1 | -1; // which side of the bed is the open one, as `across` in spotOn: 1 its right
export interface LeanTo extends CampLayout { open: Side; built: number } // where the bed goes in it, and the share of the work done
export interface Pitched { open: Side; built: number }                     // a tent, over the bed of the camp it's in

export interface Shelter {
  kind: ShelterKind;
  warms: number;    // °F
  keepsOff: number; // the share of the rain and snow, 0 to 1
  lets: number;     // the share of the wind it lets in
}

/** What one does for you. wear is how worn a tent is, from 0 to 1. */
export function shelterOf(kind: ShelterKind, wear = 0): Shelter {
  const worn = kind === 'tent' ? wear : 0;
  return { kind, warms: WARMS[kind] * (1 - worn / 2), keepsOff: 1 - LEAKS * Math.max(0, worn - LEAKS_FROM) / (1 - LEAKS_FROM), lets: WIND };
}

/** How fast you lose warmth, by what the weather multiplies it by in the open. */
export const windIn = (outside: number, shelter: Shelter | null) => shelter ? 1 + (outside - 1) * shelter.lets : outside;

/** Whether a spot is under a shelter over this bed, all in tiles. */
export function isUnder(bed: { x: number; y: number; heading: number }, open: Side, x: number, y: number, metresPerTile = METRES_PER_TILE): boolean {
  const dx = (x - bed.x) * metresPerTile, dz = (y - bed.y) * metresPerTile;
  const across = (dx * Math.cos(bed.heading) - dz * Math.sin(bed.heading)) * open, along = -dx * Math.sin(bed.heading) - dz * Math.cos(bed.heading);
  return across > -SIZE.back && across < SIZE.front && Math.abs(along) < SIZE.long / 2;
}

/** Where you stand to get into the bed, or up from it: just under the front edge, where there's headroom. In tiles. */
export function atMouth(bed: { x: number; y: number; heading: number }, open: Side, metresPerTile = METRES_PER_TILE): { x: number; y: number } {
  const p = spotOn(bed.x * metresPerTile, bed.y * metresPerTile, bed.heading, 0.9 * open, 0);
  return { x: p.x / metresPerTile, y: p.z / metresPerTile };
}

export const LEAN_TO_HIGH = 2.1; // metres up its front edge is
/** How high a lean-to's roof is, by metres from the middle of the bed towards the open side. */
export const leanToRoof = (across: number) => LEAN_TO_HIGH * (across + SIZE.back) / (SIZE.front + SIZE.back);
const HEADROOM = 0.45, UNDER_HIDES = 0.4; // metres from a roof down to your eyes, so that none of it is cut away by being too near them: the second counts the hides' sag

/** The highest your eyes can be under one, in metres above the ground under the bed: you stoop to
 *  get in. Infinity behind it, where you can't be under it. */
export function eyesUnder(kind: ShelterKind, across: number, along: number): number {
  const past = Math.abs(along) - SIZE.long / 2;
  if (across < -0.3 || past > 0.3) return Infinity;
  const roof = kind === 'leanTo' ? leanToRoof(across) - HEADROOM : 1.79 + 0.2 * across + Math.max(0, across - SIZE.front) - UNDER_HIDES;
  return roof + Math.max(0, past) * 8; // straightening up as you come out past the end
}

/** How far out you swing on the way in from beside it, in metres, so as to go round the post and guy at
 *  its corner: half of it halfway there, and less towards either end. */
export function swingOut(from: { across: number; along: number }, to: { across: number }): number {
  return Math.abs(from.along) > 0.8 ? Math.max(0, 2.5 - (from.across + to.across) / 2) : 0;
}

/** Only where the bed and the rest go. */
export const layoutOf = ({ x, y, heading, packX, packY, packFacing, seat }: CampLayout): CampLayout => ({ x, y, heading, packX, packY, packFacing, ...(seat && { seat }) });
