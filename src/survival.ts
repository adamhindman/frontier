// Survival rules shared by the 2D game (main.ts) and the first-person version
// (fp/). Pure logic: no DOM, no Three.js, no module state.

import { BIOMES, type Biome, type BiomeProperties } from './biomes';
import { getWeightMultiplier, isDaylight, type ActiveAction, type PlayerStats } from './playerStats';
import type { WeatherEffects, WeatherEvent } from './weather';

// ── Travel ────────────────────────────────────────────────────────────────────

const DEEP_WADE_SPEED_MULT = 0.20;

export interface TravelOptions {
  slopeMult: number;    // 1 on the flat, lower when climbing
  deepWading?: boolean; // on foot in shallow water, beyond safe reach of shore
}

// How fast the player travels here (as a multiple of base speed), and the biome
// properties adjusted for what the travel costs them.
export function getTravel(stats: PlayerStats, biome: Biome, weather: WeatherEffects, opts: TravelOptions) {
  const props = BIOMES[biome];
  const inWater = biome === 'deep_water' || biome === 'shallow_water';
  const usingCanoe = inWater && stats.canoes > 0;
  const carryingCanoe = !inWater && stats.canoes > 0;

  // Low morale saps energy — small speed penalty below the "Weary" threshold.
  const moraleMult = stats.morale < 40 ? 0.85 : 1;
  const cramponsMult = stats.crampons > 0 && (biome === 'mountains' || biome === 'hills') ? 1.5 : 1;
  const nightBootsMult = stats.nightBoots > 0 && !isDaylight(stats.daysTraveled) && !usingCanoe ? 1.5 : 1;

  const speed =
    (usingCanoe ? 1.5 : props.speedMultiplier * (carryingCanoe ? 0.45 : 1)) *
    getWeightMultiplier(stats) *
    weather.moveMult *
    moraleMult *
    cramponsMult *
    nightBootsMult *
    opts.slopeMult *
    (opts.deepWading ? DEEP_WADE_SPEED_MULT : 1);

  // Canoeing is easy; portaging is exhausting; uphill drains extra energy.
  const slopeEnergyMult = inWater ? 1 : Math.max(1, 2 - opts.slopeMult);
  const energyDrainPerTile = usingCanoe
    ? 0.1
    : props.energyDrainPerTile * (carryingCanoe ? 2.75 : 1) * slopeEnergyMult;
  const effectiveBiome: BiomeProperties = { ...props, energyDrainPerTile };

  return { inWater, usingCanoe, carryingCanoe, speed, effectiveBiome, moraleMult, cramponsMult, nightBootsMult };
}

// ── Rest ──────────────────────────────────────────────────────────────────────

// No resting or campfires above this elevation.
export const TREELINE_ELEV = 0.76;

// Below this, warmth reads as "Freezing" — an unsheltered rest that reaches
// this wakes the player up early.
export const FREEZING_WARMTH_THRESHOLD = 21;

const DAWN = 6 / 24;

// Game hours until the next 6 AM.
export function hoursUntilNextDawn(daysTraveled: number): number {
  const frac = daysTraveled % 1;
  return (frac < DAWN ? DAWN - frac : 1 + DAWN - frac) * 24;
}

// Length of a "rest until dawn". Starting just before dawn sleeps through to the next one.
export function restUntilDawnDays(daysTraveled: number): number {
  const days = hoursUntilNextDawn(daysTraveled) / 24;
  return days < 2 / 24 ? days + 1 : days;
}

export function createRestAction(durationDays: number, inShelter: boolean, sleepingInTent: boolean): ActiveAction {
  return {
    id: 'rest',
    label: 'Resting',
    durationDays,
    progressDays: 0,
    energyMultiplier: inShelter ? 8 : 1.5,
    sleepingInTent,
  };
}

// ── Campfire ──────────────────────────────────────────────────────────────────

// Build time is a base duration scaled by timber scarcity and by weather. The
// worst case is heavy rain × scarce timber (×4 × ×2.5 = 150 min).
const CAMPFIRE_BASE_DAYS = 15 / 60 / 24;
// Timber availability is read straight off the biome's baseResources.timber
// (0–9) rather than tracked timber piles — piles are for canoe/shelter material,
// not fun to manage as a fire-starting gate. Below 1 (water/beach/desert)
// there's nothing to burn at all; at 9 (forest) timber isn't a limiting factor.
const CAMPFIRE_MIN_TIMBER = 1;
const CAMPFIRE_IDEAL_TIMBER = 9;
// A fire lasts 4 hours, or until dawn + a 2-hour buffer, whichever is longer.
export const CAMPFIRE_MIN_BURN_HOURS = 4;
const CAMPFIRE_DAWN_BURN_BUFFER_HOURS = 2;
// Scaled by intensity (1=light, 3=heavy). Thunderstorms use the rain curve.
const CAMPFIRE_RAIN_MULT_BY_INTENSITY     = [1.3, 2.2, 4] as const;
const CAMPFIRE_BLIZZARD_MULT_BY_INTENSITY = [1.2, 2,   3] as const;

export function campfireBurnHours(daysTraveled: number): number {
  return Math.max(CAMPFIRE_MIN_BURN_HOURS, hoursUntilNextDawn(daysTraveled) + CAMPFIRE_DAWN_BURN_BUFFER_HOURS);
}

// Null means a fire is impossible here: the biome has nothing to burn.
export function campfireBuildDays(biome: Biome, weather: WeatherEvent): number | null {
  const timber = BIOMES[biome].baseResources.timber;
  if (timber < CAMPFIRE_MIN_TIMBER) return null;
  const plenty = Math.min(1, (timber - CAMPFIRE_MIN_TIMBER) / (CAMPFIRE_IDEAL_TIMBER - CAMPFIRE_MIN_TIMBER));
  const timberMult = 2.5 - plenty * 1.5;

  const i = weather.intensity - 1;
  const weatherMult =
    weather.type === 'blizzard' ? CAMPFIRE_BLIZZARD_MULT_BY_INTENSITY[i] :
    weather.type === 'rain' || weather.type === 'thunderstorm' ? CAMPFIRE_RAIN_MULT_BY_INTENSITY[i] : 1;
  return CAMPFIRE_BASE_DAYS * timberMult * weatherMult;
}

// ── Display ───────────────────────────────────────────────────────────────────

export function formatTime(daysFractional: number): string {
  const day = Math.floor(daysFractional) + 1;
  const hour = Math.floor((daysFractional % 1) * 24);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `Day ${day}, ${h12}${ampm}`;
}
