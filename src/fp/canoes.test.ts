import { describe, expect, it } from 'vitest';
import { DRAUGHT, lieOf } from './canoes';
import { createTerrain, drawnHeight } from './terrain';

type Support = (x: number, z: number) => number;
// How far each point of the hull is above what holds it up, least first.
const gaps = (support: Support, x: number, z: number, heading: number) => {
  const lie = lieOf(support, x, z, heading);
  return { ...lie, gaps: lie.points.map(p => lie.y + p.y - support(x + p.x, z + p.z)).sort((a, b) => a - b) };
};

describe('a canoe on land', () => {
  it('lies level on level ground', () => {
    const { rotation, gaps: [least] } = gaps(() => 5, 10, 20, 0.7);
    expect(Math.abs(rotation.x)).toBeLessThan(0.01);
    expect(Math.abs(rotation.z)).toBeLessThan(0.01);
    expect(least).toBeCloseTo(0, 5);
  });

  it('lies along a slope, whichever way it points', () => {
    for (const heading of [0, 0.6, Math.PI / 2, 2.5, 4]) {
      const slope: Support = x => x * 0.4, { points, y, gaps: [least] } = gaps(slope, 3, -8, heading);
      expect(least).toBeCloseTo(0, 5);
      // Its keel, amidships, is as near the ground as on the level.
      expect(y + Math.min(...points.map(p => p.y - p.x * 0.4)) - slope(3, -8)).toBeLessThan(0.05);
    }
  });

  it('never sinks into a real bank, however it was run ashore, nor hangs over it', () => {
    const terrain = createTerrain('canoe'), M = 6, drawn = drawnHeight(terrain);
    const support: Support = (x, z) => {
      const s = terrain.sample(x / M, z / M), land = drawn(x / M, z / M);
      return s.wet > 0 ? Math.max(land, s.waterLevel - DRAUGHT) : land;
    };
    let banks = 0, tilted = 0;
    for (let x = 0; x < 900 && banks < 150; x += 7) for (let y = 0; y < 900 && banks < 150; y += 7) {
      const s = terrain.sample(x, y);
      if (Math.abs(s.wet) > 0.1 || s.elev < 0.42) continue;
      const { rotation, gaps: [least] } = gaps(support, x * M, y * M, banks);
      banks++;
      if (Math.abs(rotation.x) > 0.05) tilted++;
      expect(least).toBeCloseTo(0, 5); // touching, and nowhere under
    }
    expect(banks).toBeGreaterThan(50);
    expect(tilted).toBeGreaterThan(10);
  });
});
