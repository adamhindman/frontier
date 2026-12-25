import { describe, it, expect } from 'vitest';
import { createStats, TILES_PER_MILE } from '../playerStats';
import { inMilesOfToday, type FirstPersonSave } from './save';

const save = (extra: Partial<FirstPersonSave> = {}) => ({
  version: 1, seed: 's', x: 100, y: 200, startX: 0, startY: 0, yaw: 0,
  expedition: { stats: { ...createStats(), milesTraveled: 50 } }, milesCounted: 10,
  sketch: { track: [[1, 2]], surveys: [], notes: [], circles: [{ x: 5, y: 6, miles: 10 }, { x: 0, y: 0, miles: 1 }] },
  ...extra,
}) as unknown as FirstPersonSave;

describe('saves from when a mile was 20 tiles', () => {
  it('have their miles put into today’s, and nothing moved', () => {
    const now = inMilesOfToday(save()), k = 20 / TILES_PER_MILE;
    expect(now.expedition.stats.milesTraveled).toBeCloseTo(50 * k);
    expect(now.milesCounted).toBeCloseTo(10 * k);
    expect(now.sketch!.circles).toEqual([{ x: 5, y: 6, miles: 10 * k }, { x: 0, y: 0, miles: k }]);
    expect(now).toMatchObject({ x: 100, y: 200, tilesPerMile: TILES_PER_MILE });
    expect(now.sketch!.track).toEqual([[1, 2]]);
  });

  it('are only converted once', () => {
    const now = inMilesOfToday(save());
    expect(inMilesOfToday(now)).toBe(now);
  });
});
