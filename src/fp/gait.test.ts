import { describe, it, expect } from 'vitest';
import { Gait, gaitTuning } from './gait';

const walk = { running: false, tired: false, burdened: false };

// Walk at `speed` m/s for `seconds`, in 60 fps frames. Returns footfalls.
function stroll(g: Gait, speed: number, seconds: number, stride = walk) {
  let feet = 0;
  for (let t = 0; t < seconds; t += 1 / 60) feet += g.update(1 / 60, speed / 60, stride);
  return feet;
}

describe('Gait', () => {
  it('lands a foot every 0.75 m walking, and less often running', () => {
    expect(stroll(new Gait(), 1.5, 10)).toBe(20);
    expect(stroll(new Gait(), 3, 10, { ...walk, running: true })).toBe(25);
  });

  it('holds the head steady when standing, and moves it when walking', () => {
    const g = new Gait();
    expect(g.offsets.up).toBeCloseTo(0);
    stroll(g, 1.5, 3);
    const heights = Array.from({ length: 40 }, () => { g.update(1 / 60, 1.5 / 60, walk); return g.offsets.up; });
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.03);
  });

  it('settles back to steady after stopping', () => {
    const g = new Gait();
    stroll(g, 1.5, 3);
    for (let i = 0; i < 120; i++) g.update(1 / 60, 0, walk);
    const o = g.offsets;
    expect(Math.abs(o.up) + Math.abs(o.right)).toBeLessThan(0.002);
  });

  it('can be turned off', () => {
    const g = new Gait();
    stroll(g, 1.5, 2.1);
    gaitTuning.bob = 0;
    expect(g.offsets).toEqual({ up: 0, right: 0, roll: -0, pitch: -0 });
    gaitTuning.bob = 1;
  });
});
