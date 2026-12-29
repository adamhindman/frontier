import { describe, it, expect } from 'vitest';
import { getTravel, hoursUntilNextDawn, isBedtime, restUntilDawnDays, campfireBuildDays, campfireBurnHours, formatTime } from './survival';
import { createStats } from './playerStats';
import { BIOMES } from './biomes';
import { getWeatherEffects, type WeatherEvent, type WeatherType } from './weather';

const weather = (type: WeatherType, intensity: 1 | 2 | 3 = 1): WeatherEvent => ({ type, intensity, durationHours: 6, startDays: 0 });
const calm = getWeatherEffects(weather('clear'));
const light = () => ({ ...createStats(), canoes: 0 });

describe('getTravel', () => {
  it('is plain biome speed for an unburdened traveller on the flat', () => {
    const t = getTravel(light(), 'forest', calm, { slopeMult: 1 });
    expect(t.speed).toBeCloseTo(BIOMES.forest.speedMultiplier);
    expect(t.effectiveBiome).toEqual(BIOMES.forest);
  });

  it('slows and tires a traveller going uphill', () => {
    const t = getTravel(light(), 'plains', calm, { slopeMult: 0.6 });
    expect(t.speed).toBeCloseTo(0.6);
    expect(t.effectiveBiome.energyDrainPerTile).toBeCloseTo(BIOMES.plains.energyDrainPerTile * 1.4);
  });

  it('makes a canoe quick on water and a burden on land', () => {
    const stats = { ...light(), canoes: 1 };
    const water = getTravel(stats, 'shallow_water', calm, { slopeMult: 1 });
    expect([water.usingCanoe, water.speed, water.effectiveBiome.energyDrainPerTile]).toEqual([true, 1.5, 0.1]);
    const land = getTravel(stats, 'plains', calm, { slopeMult: 1 });
    expect(land.carryingCanoe).toBe(true);
    expect(land.speed).toBeCloseTo(0.45);
    expect(land.effectiveBiome.energyDrainPerTile).toBeCloseTo(BIOMES.plains.energyDrainPerTile * 2.75);
  });

  it('slows and tires the starved on foot, but not in a canoe', () => {
    const starved = { ...light(), hunger: 100 };
    const t = getTravel(starved, 'plains', calm, { slopeMult: 1 });
    expect(t.speed).toBeCloseTo(0.75);
    expect(t.effectiveBiome.energyDrainPerTile).toBeCloseTo(BIOMES.plains.energyDrainPerTile * 1.5);
    expect(getTravel({ ...starved, canoes: 1 }, 'shallow_water', calm, { slopeMult: 1 }).speed).toBe(1.5);
  });

  it('slows in blizzards and when deep wading', () => {
    expect(getTravel(light(), 'plains', getWeatherEffects(weather('blizzard', 3)), { slopeMult: 1 }).speed).toBeCloseTo(0.25);
    expect(getTravel(light(), 'shallow_water', calm, { slopeMult: 1, deepWading: true }).speed)
      .toBeCloseTo(BIOMES.shallow_water.speedMultiplier * 0.2);
  });
});

describe('rest and campfire timing', () => {
  it('counts hours to the next 6 AM', () => {
    expect(hoursUntilNextDawn(3 + 22 / 24)).toBeCloseTo(8);
    expect(hoursUntilNextDawn(3 + 2 / 24)).toBeCloseTo(4);
  });

  it('sleeps rather than takes a break from 6 PM until 5 AM', () => {
    expect([17.9, 18, 23, 0, 4.9, 5, 12].map(h => isBedtime(3 + h / 24))).toEqual([false, true, true, true, true, false, false]);
  });

  it('sleeps through to the following dawn when dawn is under 2 hours away', () => {
    expect(restUntilDawnDays(5 / 24) * 24).toBeCloseTo(25);
    expect(restUntilDawnDays(22 / 24) * 24).toBeCloseTo(8);
  });

  it('builds fires faster with more timber and slower in rain, and never without fuel', () => {
    const minutes = (d: number | null) => d! * 24 * 60;
    expect(minutes(campfireBuildDays('forest', weather('clear')))).toBeCloseTo(9.6);
    expect(minutes(campfireBuildDays('mountains', weather('clear')))).toBeCloseTo(24);
    expect(minutes(campfireBuildDays('mountains', weather('rain', 3)))).toBeCloseTo(96);
    expect(campfireBuildDays('desert', weather('clear'))).toBeNull();
  });

  it('builds them faster in rain with something overhead, as fast as in dry weather under a roof', () => {
    const minutes = (type: WeatherType, cover?: number) => campfireBuildDays('mountains', weather(type, 3), cover)! * 24 * 60;
    expect(minutes('rain', 0.5)).toBeCloseTo(60);
    expect(minutes('rain', 1)).toBeCloseTo(24);
    expect(minutes('clear', 0.5)).toBeCloseTo(24);
  });

  it('burns until after dawn, or at least 4 hours', () => {
    expect(campfireBurnHours(22 / 24)).toBeCloseTo(10);
    expect(campfireBurnHours(5 / 24)).toBeCloseTo(4);
  });
});

it('formats time', () => {
  expect(formatTime(0)).toBe('Day 1, 12AM');
  expect(formatTime(2 + 15.5 / 24)).toBe('Day 3, 3PM');
});
