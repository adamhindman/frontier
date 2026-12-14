import { describe, it, expect } from 'vitest';
import { createTerrain, elevationToHeight, METRES_PER_TILE } from './terrain';
import { createNoiseGenerators, sampleElevation } from '../noise';

const SEED = 'expedition-1';
const t = createTerrain(SEED);
const n = createNoiseGenerators(SEED);

function* grid() {
  for (let y = -3000; y < 3000; y += 37) for (let x = -3000; x < 3000; x += 37) yield [x, y];
}

describe('terrain', () => {
  it('maps elevation monotonically with sea level at zero', () => {
    expect(elevationToHeight(0.38)).toBeCloseTo(0);
    for (let e = 0.01; e <= 1; e += 0.01) {
      expect(elevationToHeight(e)).toBeGreaterThan(elevationToHeight(e - 0.01));
    }
  });

  it('runs rivers nearly level, with only short drops near the sea', () => {
    const slopes: number[] = [];
    for (const [x, y] of grid()) {
      const s = t.sample(x, y);
      if (s.wet <= 0.3 || s.elev < 0.40) continue;
      let steepest = 0;
      for (const [dx, dy] of [[2, 0], [0, 2], [1.4, 1.4], [1.4, -1.4]]) {
        const s2 = t.sample(x + dx, y + dy);
        if (s2.wet > 0.3) steepest = Math.max(steepest, Math.abs(s2.waterLevel - s.waterLevel) / (2 * METRES_PER_TILE));
      }
      slopes.push(steepest);
    }
    slopes.sort((a, b) => a - b);
    expect(slopes.length).toBeGreaterThan(100);
    expect(slopes[Math.floor(slopes.length * 0.5)]).toBeLessThan(0.015);
    expect(slopes[Math.floor(slopes.length * 0.9)]).toBeLessThan(0.03);
  });

  it('keeps dry ground by the water above the water surface', () => {
    let flooded = 0, near = 0;
    for (const [x, y] of grid()) {
      const s = t.sample(x, y);
      if (s.wet <= -0.3 || s.wet > 0) continue;
      near++;
      if (s.height < s.waterLevel - 0.05) flooded++;
    }
    expect(flooded / near).toBeLessThan(0.005);
  });

  it('lowers the land into valleys along rivers', () => {
    let lowered = 0, rivers = 0;
    for (const [x, y] of grid()) {
      const s = t.sample(x, y);
      if (s.wet <= 0.3 || s.elev < 0.43) continue;
      rivers++;
      if (s.elev < sampleElevation(x, y, n.elevation) - 0.01) lowered++;
    }
    expect(lowered / rivers).toBeGreaterThan(0.5);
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
