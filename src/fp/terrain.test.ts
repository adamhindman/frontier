import { describe, it, expect } from 'vitest';
import { createTerrain, elevationToHeight } from './terrain';
import { createNoiseGenerators, sampleElevation, sampleMoisture, sampleRiver, sampleLake } from '../noise';
import { getBiome } from '../biomes';

const SEED = 'expedition-1';
const t = createTerrain(SEED);
const n = createNoiseGenerators(SEED);

function* grid() {
  for (let y = -3000; y < 3000; y += 37) for (let x = -3000; x < 3000; x += 37) yield [x, y];
}

describe('first-person terrain', () => {
  it('maps elevation monotonically with sea level at zero', () => {
    expect(elevationToHeight(0.38)).toBeCloseTo(0);
    for (let e = 0.01; e <= 1; e += 0.01) {
      expect(elevationToHeight(e)).toBeGreaterThan(elevationToHeight(e - 0.01));
    }
  });

  it('agrees with the 2D game biome everywhere except river mouths', () => {
    let mouths = 0, total = 0;
    for (const [x, y] of grid()) {
      const elev = sampleElevation(x, y, n.elevation);
      const expected = getBiome(
        elev, sampleMoisture(x, y, n.moisture), sampleRiver(x, y, n.river), sampleLake(x, y, n.river));
      const actual = t.biomeOf(t.sample(x, y));
      total++;
      if (actual === expected) continue;
      expect([expected, actual]).toEqual(['beach', 'shallow_water']);
      expect(elev).toBeLessThan(0.40);
      mouths++;
    }
    expect(mouths / total).toBeLessThan(0.02);
  });

  it('puts the ground below the water surface exactly where it is wet', () => {
    for (const [x, y] of grid()) {
      const s = t.sample(x, y);
      if (s.wet > 0.05) expect(s.height).toBeLessThan(s.waterLevel);
    }
  });

  it('has no cliffs between near-identical points', () => {
    let worst = 0;
    for (const [x, y] of grid()) {
      worst = Math.max(worst, Math.abs(t.sample(x, y).height - t.sample(x + 0.01, y).height));
    }
    expect(worst).toBeLessThan(0.5);
  });
});
