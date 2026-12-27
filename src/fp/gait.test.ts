import { describe, it, expect } from 'vitest';
import { Gait, gaitTuning, exertion } from './gait';

const walk = { running: false, tired: false, burdened: false };

// Walk at `speed` m/s for `seconds`, in 60 fps frames. Returns footfalls.
function stroll(g: Gait, speed: number, seconds: number, stride = walk) {
  let feet = 0;
  for (let t = 0; t < seconds; t += 1 / 60) feet += g.update(1 / 60, speed / 60, stride);
  return feet;
}

describe('Gait', () => {
  it('steps at a walking pace however fast you go, a little quicker running', () => {
    const about = (n: number, want: number) => expect(Math.abs(n - want)).toBeLessThanOrEqual(1);
    about(stroll(new Gait(), 6, 10), 19);
    about(stroll(new Gait(), 11, 10), 19);
    about(stroll(new Gait(), 11, 10, { ...walk, running: true }), 24.7);
    about(stroll(new Gait(), 6, 10, { ...walk, burdened: true }), 16.2);
  });

  it('takes real-sized steps when moving slowly', () => {
    expect(Math.abs(stroll(new Gait(), 0.75, 10) - 10)).toBeLessThanOrEqual(1);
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

  it('limps: as many steps, but every other one short, with a dip', () => {
    const g = new Gait(), sound = new Gait(), falls: number[] = [];
    let low = 0, level = 0;
    for (let i = 0; i < 600; i++) {
      if (g.update(1 / 60, 0.1, { ...walk, limp: 1 })) falls.push(i);
      sound.update(1 / 60, 0.1, walk);
      low = Math.min(low, g.offsets.up); level = Math.min(level, sound.offsets.up);
    }
    const gaps = falls.slice(3).map((f, i) => f - falls[i + 2]);
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(1.6);
    expect(Math.abs(falls.length - 19)).toBeLessThanOrEqual(1);
    expect(low).toBeLessThan(level - 0.01);
  });

  it('can be turned off', () => {
    const g = new Gait();
    stroll(g, 1.5, 2.1);
    gaitTuning.bob = 0;
    for (const v of Object.values(g.offsets)) expect(v).toBeCloseTo(0);
    gaitTuning.bob = 1;
  });
});

describe('exertion', () => {
  const calm = { running: false, rise: 0, wading: false, moving: true };
  const after = (seconds: number, effort: typeof calm, start = 0) => {
    let w = start;
    for (let t = 0; t < seconds; t += 0.1) w = exertion(w, 0.1, effort);
    return w;
  };

  it('winds you running, and more so climbing', () => {
    expect(after(25, { ...calm, running: true })).toBeGreaterThan(0.5);
    expect(after(15, { ...calm, running: true, rise: 0.4 })).toBeGreaterThan(after(15, { ...calm, running: true }));
    expect(after(30, { ...calm, running: true })).toBeLessThan(0.8); // not at once
    expect(after(5, calm)).toBe(0);
  });

  it('lets you catch your breath, faster standing still', () => {
    expect(after(5, calm, 1)).toBeGreaterThan(after(5, { ...calm, moving: false }, 1));
    expect(after(10, { ...calm, moving: false }, 1)).toBe(0);
  });

  it('never winds you walking, uphill or wading', () => {
    expect(after(60, { ...calm, rise: 0.8, wading: true })).toBe(0);
  });
});
