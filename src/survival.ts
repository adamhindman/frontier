// Survival rules: travel, rest and campfires. Pure logic: no DOM, no
// Three.js, no module state.

import { BIOMES, type Biome, type BiomeProperties } from './biomes';
import { weakness, WEAKNESS } from './hunger';
import { isDaylight, type ActiveAction, type PlayerStats } from './playerStats';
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

  const weak = weakness(stats.hunger); // it tells on your legs, not in a canoe

  const speed =
    (usingCanoe ? 1.5 : props.speedMultiplier * (carryingCanoe ? 0.45 : 1) * (1 - WEAKNESS.slower * weak)) *
    weather.moveMult *
    opts.slopeMult *
    (opts.deepWading ? DEEP_WADE_SPEED_MULT : 1);

  // Canoeing is easy; portaging is exhausting; uphill drains extra energy.
  const slopeEnergyMult = inWater ? 1 : Math.max(1, 2 - opts.slopeMult);
  const energyDrainPerTile = usingCanoe
    ? 0.1
    : props.energyDrainPerTile * (carryingCanoe ? 2.75 : 1) * slopeEnergyMult * (1 + WEAKNESS.effort * weak);
  const effectiveBiome: BiomeProperties = { ...props, energyDrainPerTile };

  return { inWater, usingCanoe, carryingCanoe, speed, effectiveBiome };
}

// ── Rest ──────────────────────────────────────────────────────────────────────

// No resting or campfires above this elevation.
export const TREELINE_ELEV = 0.76;

// Below this, warmth reads as "Freezing" — an unsheltered rest that reaches
// this wakes the player up early.
export const FREEZING_WARMTH_THRESHOLD = 21;

export const DAWN = 6 / 24;
const BEDTIME = 18 / 24; // from 6 PM, while it's still light

// Whether resting now means sleeping until dawn, rather than a two-hour break.
export function isBedtime(daysTraveled: number): boolean {
  return daysTraveled % 1 >= BEDTIME || !isDaylight(daysTraveled);
}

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

// How fast energy comes back, by where you lie: the bare ground or your bedroll.
const REST_ENERGY_MULT = { ground: 1.5, bedroll: 3 };

export function createRestAction(durationDays: number, where: keyof typeof REST_ENERGY_MULT): ActiveAction {
  return {
    id: 'rest',
    label: 'Resting',
    durationDays,
    progressDays: 0,
    energyMultiplier: REST_ENERGY_MULT[where],
  };
}

// ── Campfire ──────────────────────────────────────────────────────────────────

// Build time is a base duration scaled by timber scarcity and by weather. The
// base is about 4 real seconds at the game's 600 seconds a day; the worst case
// is heavy rain × scarce timber (×4 × ×2.5 = 96 min, about 40 seconds).
export const CAMPFIRE_BASE_DAYS = 9.6 / 60 / 24; // also the time to make camp without a fire
// Timber availability is read straight off the biome's baseResources.timber
// (0–9) rather than tracked timber piles — piles are for canoe/shelter material,
// not fun to manage as a fire-starting gate. Below 1 (water/beach/desert)
// there's nothing to burn at all; at 9 (forest) timber isn't a limiting factor.
const CAMPFIRE_MIN_TIMBER = 1;
const CAMPFIRE_IDEAL_TIMBER = 9;
// A fire lasts 4 hours, or until dawn + a 2-hour buffer, whichever is longer.
const CAMPFIRE_MIN_BURN_HOURS = 4;
const CAMPFIRE_DAWN_BURN_BUFFER_HOURS = 2;
// Scaled by intensity (1=light, 3=heavy). Thunderstorms use the rain curve.
const CAMPFIRE_RAIN_MULT_BY_INTENSITY     = [1.3, 2.2, 4] as const;
const CAMPFIRE_SNOW_MULT_BY_INTENSITY     = [1.1, 1.3, 1.6] as const;
const CAMPFIRE_BLIZZARD_MULT = 4;

export function campfireBurnHours(daysTraveled: number): number {
  return Math.max(CAMPFIRE_MIN_BURN_HOURS, hoursUntilNextDawn(daysTraveled) + CAMPFIRE_DAWN_BURN_BUFFER_HOURS);
}

// How many times longer it takes to gather wood here than in a forest, for a
// fire or a lean-to, or null where there's none.
export function timberMult(biome: Biome): number | null {
  const timber = BIOMES[biome].baseResources.timber;
  if (timber < CAMPFIRE_MIN_TIMBER) return null;
  const plenty = Math.min(1, (timber - CAMPFIRE_MIN_TIMBER) / (CAMPFIRE_IDEAL_TIMBER - CAMPFIRE_MIN_TIMBER));
  return 2.5 - plenty * 1.5;
}

// Null means a fire is impossible here: the biome has nothing to burn. cover is
// how much of the rain or snow is kept off it, from 0 to 1.
export function campfireBuildDays(biome: Biome, weather: WeatherEvent, cover = 0): number | null {
  const scarce = timberMult(biome);
  if (scarce === null) return null;

  const i = weather.intensity - 1;
  const weatherMult =
    weather.type === 'blizzard' ? CAMPFIRE_BLIZZARD_MULT :
    weather.type === 'snow' ? CAMPFIRE_SNOW_MULT_BY_INTENSITY[i] :
    weather.type === 'rain' || weather.type === 'thunderstorm' ? CAMPFIRE_RAIN_MULT_BY_INTENSITY[i] : 1;
  return CAMPFIRE_BASE_DAYS * scarce * (1 + (weatherMult - 1) * (1 - cover));
}

// ── Display ───────────────────────────────────────────────────────────────────

export function formatTime(daysFractional: number): string {
  const day = Math.floor(daysFractional) + 1;
  const hour = Math.floor((daysFractional % 1) * 24);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `Day ${day}, ${h12}${ampm}`;
}
