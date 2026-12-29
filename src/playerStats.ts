import type { BiomeProperties } from "./biomes";
import { growHungry, hungerHealthLoss, weakness, WEAKNESS } from "./hunger";
import type { WeatherEffects, WeatherEvent } from "./weather";
export type { WeatherEffects } from "./weather";

// Represents a time-consuming activity performed while stationary.
// Set stats.activeAction to start one; updateStats advances it and clears it on completion.
export interface ActiveAction {
  id: string;
  label: string; // shown in HUD
  durationDays: number; // how long it takes in game days
  progressDays: number; // how much has elapsed (mutated by updateStats)
  energyMultiplier?: number; // multiplier on energy gain/drain for this action (default 1)
}

export interface PlayerStats {
  health: number; // 0–100
  canoes: number; // canoes carried
  energy: number; // 0–100
  warmth: number; // 0–100; drops in cold, restored by campfire/shelter
  milesTraveled: number;
  daysTraveled: number;
  daysTraveledSinceRest: number; // resets when a rest completes
  activeAction: ActiveAction | null;
  artifacts: string[];   // ids of the artifacts you have, found or bought (see fp/artifacts.ts); no duplicates
  worklightLantern: number; // 1 when owned; lets you survey at night
  worklightOn: boolean;     // the lantern is lit
  coilReady: number;        // days traveled when the Shrieking Coil can next be set off
  wetPenalty: number;      // how wet you are: 0 when dry, else how many °F colder it makes the air feel (see "Wetness" below)
  hunger: number;           // hours since you were full (see hunger.ts)
}

export const SECONDS_PER_DAY    = 120;
export const TILES_PER_MILE     = 50; // still well short of a real mile's worth of ground
export const MILES_PER_TILE     = 1 / TILES_PER_MILE;

export const SUNRISE = 5  / 24; // 5 AM as a day fraction
export const SUNSET  = 20 / 24; // 8 PM as a day fraction

export function isDaylight(daysTraveled: number): boolean {
  const t = daysTraveled % 1;
  return t >= SUNRISE && t < SUNSET;
}

const REST_ENERGY_GAIN_PER_DAY  = 75;

const WARMTH_LEVELS = [
  { min: 0,  label: 'Freezing'    },
  { min: 21, label: 'Cold'        },
  { min: 41, label: 'Chilled'     },
  { min: 61, label: 'Comfy' },
  { min: 81, label: 'Warm'        },
] as const;

export function getWarmthLabel(warmth: number): string {
  for (let i = WARMTH_LEVELS.length - 1; i >= 0; i--) {
    if (warmth >= WARMTH_LEVELS[i].min) return WARMTH_LEVELS[i].label;
  }
  return WARMTH_LEVELS[0].label;
}

const HEALTH_DRAIN_NO_ENERGY_PER_DAY = 10; // ~10 days to die
const HEALTH_REGEN_PER_DAY = 12; // while you have energy left

// Threshold below which tilesMoved is treated as zero (handles fp noise at boundaries)
const MOVE_THRESHOLD = 1e-4;

export function createStats(): PlayerStats {
  return {
    health: 100,
    canoes: 0,
    energy: 100,
    warmth: 100,
    milesTraveled: 0,
    daysTraveled: 9 / 24,
    daysTraveledSinceRest: 0,
    activeAction: null,
    artifacts: [],
    worklightLantern: 0,
    worklightOn: false,
    coilReady: 0,
    wetPenalty: 0,
    hunger: 0,
  };
}

const WARMTH_DRAIN_PER_DAY_MAX    = 450;
const WARMTH_RESTORE_PER_DAY_MAX  = 60;
const WARMTH_COMFORT_F            = 65;
const WARMTH_HEALTH_DRAIN_PER_DAY = 400;

// A fire makes the air about it feel this much warmer, in °F. On a winter's
// night that isn't enough by itself.
const FIRE_HEAT = 35;
const FIRE_RATE_PER_DAY = 120 * 24; // how fast it warms you, up to fireWarmth: within the hour
const FIRE_CHILL = 3.5;             // warmth lost for each degree it still falls short of comfort

// The warmth a fire can bring you to, or keep you at, where it feels like this without one.
export function fireWarmth(feltF: number): number {
  return Math.min(100, Math.max(0, 100 - FIRE_CHILL * (WARMTH_COMFORT_F - FIRE_HEAT - feltF)));
}

// --- Wetness ---
// How wet you are is counted in the degrees colder it makes the air feel. Rain
// wets you little by little, whatever you're doing, up to as wet as that
// weather gets you; cover, from trees or a roof, keeps some or all of it off.
// Water does it at once, unless you're in a canoe. You dry slowly in the open
// once nothing's falling on you, or right under a tree while it rains, sooner
// in warm air, and in a few hours by a fire, where you never get any wetter.
export const WET_FROM = 8;     // °F: from here you're wet enough to be told
export const SOAKED_FROM = 20; // and from here, soaked
export const WET_PENALTY_SOAKED = 30; // as wet as water or heavy rain gets you: the main cost of crossing a river on foot
// Winter water, over your boots, is another matter: it goes through any clothes,
// furs too, and a couple of seconds in it leaves you freezing. You've a few
// hours to get to a fire before it kills you.
export const WET_PENALTY_ICY = 100; // °F
const ICY_WATER_DRAIN_PER_HOUR = 1250; // warmth lost while in it, whatever you wear: all of it in 2 s of play, at 25 s to the hour

// How fast the weather wets you out in the open, in °F an hour, and how wet it can get you.
function wetting({ type, intensity }: WeatherEvent): { rate: number; most: number } | null {
  if (type === 'thunderstorm' || (type === 'rain' && intensity === 3)) return { rate: 20, most: WET_PENALTY_SOAKED };
  if (type === 'rain') return intensity === 2 ? { rate: 10, most: 20 } : { rate: 3, most: 10 };
  if (type === 'blizzard') return { rate: 20, most: 20 };
  return type === 'snow' && intensity === 3 ? { rate: 3, most: 10 } : null;
}

// How fast you dry, in °F an hour.
const FIRE_DRIES = { icy: 60, dry: 15, inRain: 10 }; // by a fire: the worst of icy water, then the rest, in dry weather or with all the rain falling on you
const AIR_DRIES = { coldF: 35, atCold: 1, warmF: 80, atWarm: 6 };
function airDries(airF: number): number {
  const { coldF, atCold, warmF, atWarm } = AIR_DRIES;
  return atCold + (atWarm - atCold) * Math.min(1, Math.max(0, (airF - coldF) / (warmF - coldF)));
}

const KEEPS_DRY = 0.75; // with this much of the rain kept off, as right under a tree, what drips through no longer wets you

// How wet you are after so many hours of this, having been `wet`. cover is how
// much of what's falling is kept off you, from 0 to 1. A blizzard blows in
// under anything but a roof.
export function wetAfter(wet: number, hours: number, { weather, cover = 0, byFire = false, airF }: { weather?: WeatherEvent; cover?: number; byFire?: boolean; airF: number }): number {
  const falling = weather && cover < (weather.type === 'blizzard' ? 0.99 : KEEPS_DRY) ? wetting(weather) : null;
  if (byFire) {
    const icy = Math.min(hours, Math.max(0, wet - WET_PENALTY_SOAKED) / FIRE_DRIES.icy);
    const rate = falling ? FIRE_DRIES.inRain + (FIRE_DRIES.dry - FIRE_DRIES.inRain) * cover : FIRE_DRIES.dry;
    return Math.max(0, wet - icy * FIRE_DRIES.icy - (hours - icy) * rate);
  }
  if (falling) return Math.max(wet, Math.min(falling.most, wet + hours * falling.rate * (1 - cover)));
  return Math.max(0, wet - hours * airDries(airF));
}

const RAIN_CHILL = 4; // °F colder rain makes the air feel, for each step of its strength
/** How many °F colder rain makes the air feel, besides wetting you. It's never so in what the weather itself does, such as turn to snow. */
export const rainChill = ({ type, intensity }: WeatherEvent, cover = 0) => type === 'rain' || type === 'thunderstorm' ? RAIN_CHILL * intensity * (1 - cover) : 0;

export function updateStats(
  stats: PlayerStats,
  delta: number,
  tilesMoved: number,
  biome: BiomeProperties,
  ambientTempF = 70,
  warming: 'campfire' | 'shelter' | false = false,
  weatherEffects?: WeatherEffects,
  portaging = false,
  resolvedWeather?: WeatherEvent,
  unprotectedInWater: boolean | 'icy' = false, // 'icy' in winter, over your boots
  { cover = 0, airF = ambientTempF }: { cover?: number; airF?: number } = {}, // what keeps the rain off you (wetAfter), and the air's own temperature, whatever you wear
): void {
  // Paused (delta = 0) and standing still: nothing changes.
  if (delta <= 0 && tilesMoved <= MOVE_THRESHOLD) return;
  const isMoving = tilesMoved > MOVE_THRESHOLD;

  stats.milesTraveled += tilesMoved * MILES_PER_TILE;

  if (isMoving) {
    stats.energy = Math.max(0, stats.energy - tilesMoved * biome.energyDrainPerTile * (portaging ? 2.0 : 1.0));
  }

  {
    // Survey is passive observation — no time passes, no stats change.
    if (stats.activeAction?.id === 'survey') return;

    let gameDays = delta / SECONDS_PER_DAY;

    if (stats.activeAction?.id === "rest") {
      // Speed time up so rest completes in roughly max(min(durationDays, 5), 1) real seconds,
      // at a constant linear rate regardless of warmth (cold still drains health separately below).
      const totalDays = stats.activeAction.durationDays;
      const realSecs = Math.max(Math.min(totalDays, 5), 1) * 1.5;
      gameDays = (delta * totalDays) / realSecs;
    }

    stats.hunger = growHungry(stats.hunger, gameDays, stats.activeAction?.id === 'rest');
    const weak = weakness(stats.hunger), chill = 1 + WEAKNESS.cold * weak;

    if (unprotectedInWater) {
      stats.wetPenalty = Math.max(stats.wetPenalty, unprotectedInWater === 'icy' ? WET_PENALTY_ICY : WET_PENALTY_SOAKED);
      if (unprotectedInWater === 'icy') stats.warmth = Math.max(0, stats.warmth - gameDays * 24 * ICY_WATER_DRAIN_PER_HOUR);
    } else {
      stats.wetPenalty = wetAfter(stats.wetPenalty, gameDays * 24, { weather: resolvedWeather, cover: warming === 'shelter' ? 1 : cover, byFire: !!warming, airF });
    }
    // Not the air itself changing — you just experience it as colder while wet.
    const effectiveAmbientTempF = ambientTempF - stats.wetPenalty;

    // Warmth changes only while the clock is ticking.
    if (warming === 'campfire') {
      // Quickly up to what the fire can manage, or slowly down to it if the night's too cold for it.
      const most = fireWarmth(effectiveAmbientTempF);
      const coldFactor = Math.max(0, WARMTH_COMFORT_F - FIRE_HEAT - effectiveAmbientTempF) / WARMTH_COMFORT_F;
      const drain = gameDays * coldFactor * WARMTH_DRAIN_PER_DAY_MAX * (weatherEffects?.warmthDrainMult ?? 1) * chill;
      stats.warmth = stats.warmth < most
        ? Math.min(most, stats.warmth + gameDays * FIRE_RATE_PER_DAY)
        : Math.max(most, stats.warmth - drain);
    } else if (warming === 'shelter') {
      // Shelter blocks all outside cold and warms you instantly — snap straight into the Warm range.
      stats.warmth = Math.min(82, Math.max(81, stats.warmth + gameDays * WARMTH_RESTORE_PER_DAY_MAX * 4));
    } else if (effectiveAmbientTempF < WARMTH_COMFORT_F) {
      const coldFactor = (WARMTH_COMFORT_F - effectiveAmbientTempF) / WARMTH_COMFORT_F;
      const drainMult  = (weatherEffects?.warmthDrainMult ?? 1) * chill;
      stats.warmth = Math.max(0, stats.warmth - gameDays * coldFactor * WARMTH_DRAIN_PER_DAY_MAX * drainMult);
    } else {
      const warmFactor = Math.min(1, (effectiveAmbientTempF - WARMTH_COMFORT_F) / 35);
      stats.warmth = Math.min(100, stats.warmth + gameDays * warmFactor * WARMTH_RESTORE_PER_DAY_MAX);
    }
    // Shelter protects from cold health drain — warmth recovers at its own pace inside.
    const coldHealthDrainRate =
      stats.warmth < 50 && warming !== 'shelter'
        ? ((50 - stats.warmth) / 50) * WARMTH_HEALTH_DRAIN_PER_DAY
        : 0;

    stats.daysTraveled += gameDays;

    // Track travel fatigue (game-days spent moving without a full rest)
    if (isMoving) stats.daysTraveledSinceRest += gameDays;

    // Exhaustion energy drain: kicks in after 12 hours without rest, not during rest itself
    if (stats.daysTraveledSinceRest > 0.5 && stats.activeAction?.id !== 'rest') {
      const exhaustionDrain = Math.min((stats.daysTraveledSinceRest - 0.5) * 60, 60);
      stats.energy = Math.max(0, stats.energy - gameDays * exhaustionDrain);
    }
    stats.health = Math.max(0, stats.health - gameDays * coldHealthDrainRate);
    if (stats.energy <= 0)
      stats.health = Math.max(
        0,
        stats.health - gameDays * HEALTH_DRAIN_NO_ENERGY_PER_DAY,
      );

    const starvation = hungerHealthLoss(stats.hunger);
    stats.health = Math.max(0, stats.health - gameDays * starvation);

    // Health recovers while you have energy left and aren't starving; resting in a shelter speeds it.
    const shelterRestBonus = (warming === 'shelter' && stats.activeAction?.id === 'rest') ? 3 : 1;
    if (!starvation && stats.energy > 0 && stats.health > 0 && stats.health < 100) {
      stats.health = Math.min(100, stats.health + gameDays * HEALTH_REGEN_PER_DAY * shelterRestBonus);
    }

    if (stats.activeAction) {
      stats.activeAction.progressDays += gameDays;

      if (stats.activeAction.id === 'rest') {
        stats.energy = Math.min(100, stats.energy + gameDays * REST_ENERGY_GAIN_PER_DAY * (stats.activeAction.energyMultiplier ?? 1) * (1 - WEAKNESS.poorSleep * weak));

        if (stats.activeAction.progressDays >= stats.activeAction.durationDays) {
          stats.daysTraveledSinceRest = 0; // any completed rest clears fatigue
          stats.activeAction = null;
        }
      } else if (stats.activeAction.id === 'build_canoe' || stats.activeAction.id === 'build_rack' || stats.activeAction.id === 'build_trap' || stats.activeAction.id === 'build_shelter') {
        if (!isDaylight(stats.daysTraveled) && !stats.worklightOn) {
          stats.activeAction = null;
        } else {
          if (stats.activeAction.progressDays >= stats.activeAction.durationDays) {
            stats.activeAction = null;
          }
        }
      } else if (stats.activeAction.id === 'build_campfire' || stats.activeAction.id === 'harvest') {
        // These can be done at night.
        if (stats.activeAction.progressDays >= stats.activeAction.durationDays) {
          stats.activeAction = null;
        }
      }
    }
  }
}
