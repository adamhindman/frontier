import { describe, it, expect } from 'vitest';
import { Dropping } from './dropping';

// Walks east at `speed` over stonework of this height at each metre, on bare ground of that height.
function walk(floorAt: (x: number) => number, { bareAt = () => 0, speed = 6, fps = 60, seconds = 3 }: { bareAt?: (x: number) => number; speed?: number; fps?: number; seconds?: number } = {}) {
  const d = new Dropping(), dt = 1 / fps;
  let x = 0, feet = floorAt(0), air = 0, landed = 0, lowest = 0;
  d.update(dt, feet, feet, bareAt(0), 0);
  for (let t = 0; t < seconds; t += dt) {
    x += speed * dt;
    const now = d.update(dt, feet, floorAt(x), bareAt(x), speed * dt);
    feet = now.feet;
    landed = Math.max(landed, now.landed);
    lowest = Math.max(lowest, d.dip);
    if (d.isAirborne) air += dt;
  }
  return { d, feet, air, landed, lowest };
}

describe('dropping off things', () => {
  it('takes as long as a real fall, at any frame rate', () => {
    for (const fps of [20, 60, 144]) {
      const { air, landed, feet } = walk(x => x < 2 ? 5 : 0, { fps });
      expect(Math.abs(air - Math.sqrt(2 * 5 / 9.8))).toBeLessThan(1.5 / fps + 0.01);
      expect(Math.abs(landed - Math.sqrt(2 * 5 * 9.8))).toBeLessThan(9.8 / fps + 0.1);
      expect(feet).toBe(0);
    }
  });

  it('bends your knees, more the further you fell, but never to the ground', () => {
    const low = walk(x => x < 2 ? 1 : 0), high = walk(x => x < 2 ? 5 : 0), huge = walk(x => x < 2 ? 60 : 0, { seconds: 6 });
    expect(low.lowest).toBeLessThan(high.lowest);
    expect(huge.lowest).toBeGreaterThan(high.lowest);
    expect(huge.lowest).toBeLessThan(0.9);
    expect(high.d.dip).toBeLessThan(0.01); // and up again
  });

  it('doesn’t happen on steps, stairs or steep ground', () => {
    expect(walk(x => x < 2 ? 0.45 : 0).air).toBe(0);
    for (const fps of [10, 60]) expect(walk(x => -Math.floor(x / 0.3) * 0.3, { fps }).air).toBe(0);
    const hillside = (x: number) => -x * 2;
    expect(walk(hillside, { bareAt: hillside }).air).toBe(0);
  });

  it('happens on a rock face that’s nearly sheer', () => {
    expect(walk(x => x < 2 ? 30 : Math.max(0, 30 - (x - 2) * 8)).air).toBeGreaterThan(1);
  });

  it('doesn’t happen when something else has moved you', () => {
    const d = new Dropping();
    d.update(0.016, 80, 80, 0, 0);
    d.reset();
    expect(d.update(0.016, 80, 0, 0, 0)).toEqual({ feet: 0, landed: 0 });
    expect(d.isAirborne).toBe(false);
  });
});
