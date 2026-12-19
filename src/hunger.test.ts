import { describe, it, expect } from 'vitest';
import { afterSteak, growHungry, hungerHealthLoss, hungerStage, HUNGRY, PECKISH, STARVING, Stomach, weakness } from './hunger';

describe('hunger', () => {
  it('goes from fed to starving', () => {
    expect([0, PECKISH, HUNGRY, STARVING, 500].map(hungerStage)).toEqual(['fed', 'peckish', 'hungry', 'starving', 'starving']);
  });

  it('weakens you only once you are hungry, and then steadily', () => {
    expect([0, PECKISH, HUNGRY].map(weakness)).toEqual([0, 0, 0]);
    expect(weakness(STARVING)).toBeCloseTo(0.5);
    expect(weakness(500)).toBe(1);
    expect([PECKISH, HUNGRY, STARVING].map(hungerHealthLoss)).toEqual([0, 5, 25]);
  });

  it('grows at half the pace while you rest', () => {
    expect(growHungry(0, 1, false)).toBe(24);
    expect(growHungry(0, 1, true)).toBe(12);
  });

  it('is put off half a day by a steak, and the first always ends starving', () => {
    expect(afterSteak(30)).toBe(18);
    expect(afterSteak(5)).toBe(0);
    expect(hungerStage(afterSteak(500))).toBe('hungry');
  });
});

describe('Stomach', () => {
  // Hours go by at `rate` real seconds each, with hunger held or growing.
  function listen(s: Stomach, from: number, hours: number, asleep = false, rate = 25) {
    const heard: string[] = [], step = 0.05;
    for (let h = 0; h < hours; h += step) { const n = s.update(from + h, step / 24, step * rate, asleep); if (n) heard.push(n); }
    return heard;
  }

  it('is quiet when fed, rumbles when peckish and growls when hungry', () => {
    expect(listen(new Stomach(0), 0, 11)).toEqual([]);
    expect(new Set(listen(new Stomach(0), 11, 12))).toEqual(new Set(['rumble']));
    expect(new Set(listen(new Stomach(HUNGRY), HUNGRY, 40))).toEqual(new Set(['growl']));
  });

  it('is heard as soon as a stage begins', () => {
    expect(new Stomach(0).update(PECKISH, 0, 0.1, false)).toBe('rumble');
    expect(new Stomach(PECKISH).update(HUNGRY, 0, 0.1, false)).toBe('growl');
  });

  it('announces a new stage soon after another noise, but not over it', () => {
    const s = new Stomach(0);
    expect(s.update(PECKISH, 0, 0.1, false)).toBe('rumble');
    expect(s.update(HUNGRY, 0, 1, false)).toBeNull();
    expect(s.update(HUNGRY, 0, 4, false)).toBe('growl');
  });

  it('keeps until you wake', () => {
    const s = new Stomach(0);
    expect(listen(s, HUNGRY, 10, true)).toEqual([]);
    expect(s.update(HUNGRY + 10, 0, 0.1, false)).toBe('growl');
  });

  it('does not run together when the day speeds by', () => {
    expect(listen(new Stomach(HUNGRY - 1), HUNGRY, 8, false, 1.25).length).toBe(1); // 10 seconds
  });

  it('falls quiet once you have eaten', () => {
    const s = new Stomach(HUNGRY);
    listen(s, HUNGRY, 5);
    expect(listen(s, 0, 11)).toEqual([]);
  });
});
