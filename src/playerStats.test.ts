import { describe, it, expect } from 'vitest';
import type { BiomeProperties } from './biomes';
import { getWarmthLabel, createStats, updateStats, wetAfter, SECONDS_PER_DAY } from './playerStats';
import { BARE_SHEDS, SHELTERS } from './fp/trees';
import type { WeatherEvent } from './weather';

// Minimal biome for use in updateStats tests
const plainsBiome: BiomeProperties = {
  color: '#6aaa38', elevMin: 0.42, elevMax: 0.55, speedMultiplier: 1.0,
  baseResources: { timber: 2 },
  energyDrainPerTile: 0.3,
};

// ─── getWarmthLabel ──────────────────────────────────────────────────────────

describe('getWarmthLabel', () => {
  it('names each band of warmth', () => {
    expect([0, 21, 41, 61, 81, 100].map(getWarmthLabel)).toEqual(['Freezing', 'Cold', 'Chilled', 'Comfy', 'Warm', 'Warm']);
  });
});

// ─── createStats ─────────────────────────────────────────────────────────────

describe('createStats', () => {
  it('starts healthy, rested and warm, without a canoe or an action', () => {
    const stats = createStats();
    expect([stats.health, stats.energy, stats.warmth, stats.canoes]).toEqual([100, 100, 100, 0]);
    expect(stats.activeAction).toBeNull();
  });

  it('starts at 9 AM (daysTraveled = 9/24)', () => {
    expect(createStats().daysTraveled).toBeCloseTo(9 / 24);
  });
});

// ─── updateStats — movement ──────────────────────────────────────────────────

describe('updateStats movement', () => {
  it('drains energy in proportion to tiles moved, and counts the miles', () => {
    const stats = createStats();
    stats.daysTraveled = 12 / 24;
    updateStats(stats, 0, 10, plainsBiome);
    expect(stats.energy).toBeCloseTo(100 - 10 * plainsBiome.energyDrainPerTile, 5);
    expect(stats.milesTraveled).toBeCloseTo(10 / 50, 5);
  });

  it('does not drain energy below zero', () => {
    const stats = createStats();
    stats.energy = 1;
    updateStats(stats, 0, 100, plainsBiome);
    expect(stats.energy).toBe(0);
  });

  it('changes nothing while paused and still', () => {
    const stats = createStats(), before = { ...stats };
    updateStats(stats, 0, 0, plainsBiome);
    expect(stats).toEqual(before);
  });
});

// ─── updateStats — build action ───────────────────────────────────────────────

describe('updateStats build action', () => {
  const building = (durationDays: number) => ({ id: 'build_canoe', label: 'Building canoe', durationDays, progressDays: 0 });

  it('advances progressDays while building, as the clock goes', () => {
    const stats = createStats();
    stats.daysTraveled = 12 / 24;
    stats.activeAction = building(1);
    updateStats(stats, SECONDS_PER_DAY / 24, 0, plainsBiome);
    expect(stats.activeAction?.progressDays).toBeCloseTo(1 / 24, 4);
  });

  it('nulls the action when progressDays reaches durationDays', () => {
    const stats = createStats();
    stats.daysTraveled = 12 / 24;
    stats.activeAction = building(1 / 24);
    updateStats(stats, SECONDS_PER_DAY / 24 + 0.1, 0, plainsBiome);
    expect(stats.activeAction).toBeNull();
  });

  it('stops the build action at night', () => {
    const stats = createStats();
    stats.daysTraveled = 20 / 24; // 8 PM — just at sunset
    stats.activeAction = building(8 / 24);
    updateStats(stats, 0.016, 0, plainsBiome);
    expect(stats.activeAction).toBeNull();
  });
});

// ─── updateStats — rest ──────────────────────────────────────────────────────

describe('updateStats rest', () => {
  const rest = () => ({ id: 'rest', label: 'Resting', durationDays: 0.5, progressDays: 0 });

  it('restores energy', () => {
    const stats = createStats();
    stats.daysTraveled = 12 / 24;
    stats.energy = 20;
    stats.activeAction = rest();
    updateStats(stats, 0.5, 0, plainsBiome);
    expect(stats.energy).toBeGreaterThan(20);
  });

  it('restores warmth to near 82 after resting in a shelter', () => {
    const stats = createStats();
    stats.daysTraveled = 20 / 24; // 8 PM
    stats.warmth = 60;
    // Half-day rest: realSecs = max(min(0.5, 5), 1) * 1.5 = 1.5 s, so 1.5 s is the whole rest.
    stats.activeAction = rest();
    updateStats(stats, 1.5, 0, plainsBiome, 28, 'shelter');
    expect(stats.warmth).toBeCloseTo(82, 0);
  });

  it('still loses warmth in the cold when resting without shelter or fire', () => {
    const stats = createStats();
    stats.daysTraveled = 20 / 24;
    stats.warmth = 80;
    stats.activeAction = rest();
    updateStats(stats, 1.5, 0, plainsBiome, 28, false);
    expect(stats.warmth).toBeLessThan(80);
  });
});

// ─── updateStats — health ────────────────────────────────────────────────────

describe('updateStats health', () => {
  it('heals while there is energy left', () => {
    const stats = createStats();
    stats.daysTraveled = 12 / 24;
    stats.health = 50;
    updateStats(stats, SECONDS_PER_DAY / 4, 0, plainsBiome);
    expect(stats.health).toBeGreaterThan(50);
  });

  it('stops healing and slowly fails when starving, and faster when wasting', () => {
    const after = (hunger: number) => {
      const stats = { ...createStats(), health: 50, hunger };
      updateStats(stats, SECONDS_PER_DAY / 24, 0, plainsBiome);
      return stats.health - 50;
    };
    expect(after(15)).toBeGreaterThan(0);
    expect(after(30)).toBeCloseTo(-5 / 24);
    expect(after(60)).toBeCloseTo(-25 / 24);
  });

  it('takes about six days to starve, waking and sleeping', () => {
    const stats = createStats();
    while (stats.health > 0 && stats.daysTraveled < 20) {
      stats.activeAction = stats.daysTraveled % 1 < 6 / 24 || stats.daysTraveled % 1 > 20 / 24
        ? { id: 'rest', label: 'Resting', durationDays: 1, progressDays: 0 } : null;
      updateStats(stats, stats.activeAction ? 1.5 / 24 : SECONDS_PER_DAY / 24, 0, plainsBiome);
      stats.energy = 100;
    }
    expect(stats.daysTraveled - 9 / 24).toBeGreaterThan(5.5);
    expect(stats.daysTraveled - 9 / 24).toBeLessThan(7);
  });

  it('suffers from exhaustion', () => {
    const stats = createStats();
    stats.daysTraveled = 12 / 24;
    stats.health = 80; stats.energy = 0;
    updateStats(stats, SECONDS_PER_DAY / 4, 0, plainsBiome);
    expect(stats.health).toBeLessThan(80);
  });

  it('suffers from freezing', () => {
    const stats = createStats();
    stats.daysTraveled = 2 / 24;
    stats.health = 80; stats.warmth = 10;
    updateStats(stats, SECONDS_PER_DAY / 4, 0, plainsBiome, -10);
    expect(stats.health).toBeLessThan(80);
  });
});

// ─── wetness ─────────────────────────────────────────────────────────────────

describe('wetAfter', () => {
  const heavy: WeatherEvent = { type: 'rain', intensity: 3, durationHours: 6, startDays: 0 }, light: WeatherEvent = { ...heavy, intensity: 1 };

  it('comes to the same however finely time is cut', () => {
    for (const [from, hours, how] of [[0, 1.2, { weather: heavy, airF: 60 }], [0, 3, { weather: heavy, cover: 0.4, airF: 60 }], [100, 2.5, { byFire: true, airF: 10 }], [30, 4, { airF: 70 }]] as const) {
      let wet: number = from;
      for (let i = 0; i < 1000; i++) wet = wetAfter(wet, hours / 1000, how);
      expect(wet).toBeCloseTo(wetAfter(from, hours, how), 6);
    }
  });

  it('never dries you in rain, however light, nor makes you wetter than that rain can', () => {
    expect(wetAfter(30, 5, { weather: light, airF: 60 })).toBe(30);
    expect(wetAfter(0, 50, { weather: light, airF: 60 })).toBe(10);
  });

  it('keeps you dry right under a tree, or dries you slowly there, except in a blizzard', () => {
    const under = { weather: heavy, cover: SHELTERS, airF: 50 };
    expect(wetAfter(0, 6, under)).toBe(0);
    expect(wetAfter(30, 3, under)).toBe(wetAfter(30, 3, { airF: 50 }));
    expect(wetAfter(30, 3, under)).toBeLessThan(30);
    expect(wetAfter(30, 3, under)).toBeGreaterThan(wetAfter(30, 3, { ...under, byFire: true }));
    expect(wetAfter(0, 2, { ...under, weather: { ...heavy, type: 'blizzard' } })).toBeGreaterThan(0);
    // Between the trees you only get wet more slowly, and bare boughs are no shelter.
    expect(wetAfter(0, 1, { ...under, cover: 0.5 })).toBe(10);
    expect(wetAfter(0, 1, { ...under, cover: SHELTERS * BARE_SHEDS })).toBeGreaterThan(15);
  });

  it('dries you sooner by a fire the more of the rain is kept off', () => {
    const hours = (cover: number) => 30 / (30 - wetAfter(30, 1, { weather: heavy, cover, byFire: true, airF: 45 }));
    expect([0, 0.5, 1].map(hours)).toEqual([3, 2.4, 2]);
  });

  it('dries you sooner in warm air than cold', () => {
    const lost = (airF: number) => 30 - wetAfter(30, 1, { airF });
    expect([20, 35, 80, 95].map(lost)).toEqual([1, 1, 6, 6]);
    expect(lost(60)).toBeGreaterThan(lost(45));
  });
});
