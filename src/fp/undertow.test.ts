import { describe, it, expect } from 'vitest';
import { createTerrain } from './terrain';
import { struggling, washUp, type Swim } from './undertow';

const fit: Swim = { current: 1, lost: 1, energy: 100, warmth: 90, storm: false };
const secondsToGoUnder = (s: Partial<Swim>) => { const rate = struggling({ ...fit, ...s }); return rate > 0 ? 1 / rate : Infinity; };

describe('struggling', () => {
  it('takes about 7 seconds in water at walking speed, and 2.5 in the worst rapids', () => {
    expect(secondsToGoUnder({})).toBeCloseTo(7.3, 0);
    expect(secondsToGoUnder({ current: 1.65 })).toBeCloseTo(2.6, 0);
  });

  it('never happens in lakes and level rivers, however weak you are', () => {
    for (const current of [0, 0.22, 0.4]) expect(secondsToGoUnder({ current, energy: 0, warmth: 0, storm: true })).toBe(Infinity);
  });

  it('comes sooner when you are tired, cold or in a storm', () => {
    for (const worse of [{ energy: 5 }, { warmth: 15 }, { storm: true }]) expect(secondsToGoUnder(worse)).toBeLessThan(secondsToGoUnder({}) * 0.75);
    expect(secondsToGoUnder({ current: 0.6 })).toBe(Infinity);
    expect(secondsToGoUnder({ current: 0.6, energy: 5 })).toBeLessThan(20);
  });

  it('eases off in calm water, and faster with your feet on the ground', () => {
    expect(struggling({ ...fit, current: 0.2 })).toBeLessThan(0);
    expect(struggling({ ...fit, lost: 0 })).toBeLessThan(struggling({ ...fit, current: 0.2 }));
  });
});

describe('washUp', () => {
  it('leaves you on dry, gentle ground by the water, downstream', () => {
    let tried = 0, carried = 0;
    for (const seed of ['a', 'b']) {
      const t = createTerrain(seed);
      let found = 0;
      for (let i = 0; i < 40000 && found < 25; i++) {
        const x = (i * 37.7) % 4000 - 2000, y = (i * 91.3) % 4000 - 2000;
        const f = t.flow(x, y);
        if (t.sample(x, y).wet <= 0 || Math.hypot(f.x, f.y) < 0.9) continue;
        found++; tried++;
        const spot = washUp(t, x, y, () => true);
        expect(spot, `${seed} ${x}, ${y}`).not.toBeNull();
        expect(t.sample(spot!.x, spot!.y).wet).toBeLessThanOrEqual(0);
        expect(t.sample(spot!.x - Math.sin(spot!.yaw), spot!.y - Math.cos(spot!.yaw)).wet).toBeGreaterThan(-0.5); // facing the water
        expect(t.sample(spot!.x, spot!.y).height).toBeLessThan(t.sample(x, y).waterLevel + 6);
        if (Math.hypot(spot!.x - x, spot!.y - y) > 15) carried++;
      }
    }
    expect(tried).toBeGreaterThan(20);
    expect(carried / tried).toBeGreaterThan(0.7);
  });
});
