import { describe, it, expect } from 'vitest';
import { afterSnacks, afterSteak, BERRY_HOURS, CAP_HOURS, FAMISHED, growHungry, hungerHealthLoss, hungerStage, HUNGRY, snacksAtOnce, STARVING, STEAK_HOURS, Stomach, WASTING, weakness } from './hunger';

describe('hunger', () => {
  it('goes from fed to wasting', () => {
    expect([0, HUNGRY, FAMISHED, STARVING, WASTING, 500].map(hungerStage)).toEqual(['fed', 'hungry', 'famished', 'starving', 'wasting', 'wasting']);
  });

  it('weakens you only once you are starving, and then steadily', () => {
    expect([0, HUNGRY, STARVING].map(weakness)).toEqual([0, 0, 0]);
    expect(weakness(WASTING)).toBeCloseTo(0.5);
    expect(weakness(500)).toBe(1);
    expect([HUNGRY, STARVING, WASTING].map(hungerHealthLoss)).toEqual([0, 5, 25]);
  });

  it('grows at half the pace while you rest', () => {
    expect(growHungry(0, 1, false)).toBe(24);
    expect(growHungry(0, 1, true)).toBe(12);
  });

  it('is put off by a steak, and the first always stops you wasting', () => {
    expect(afterSteak(30)).toBe(30 - STEAK_HOURS);
    expect(afterSteak(5)).toBe(0);
    expect(hungerStage(afterSteak(500))).toBe('starving');
  });

  it('is sated by enough mushrooms, though a few do little', () => {
    const meal = snacksAtOnce(HUNGRY, 1000, CAP_HOURS);
    expect(meal).toBeGreaterThan(20);
    expect(afterSnacks(HUNGRY, meal, CAP_HOURS)).toBe(0);
    expect(snacksAtOnce(HUNGRY, 5, CAP_HOURS)).toBe(5);
    expect(snacksAtOnce(60, 1000, CAP_HOURS) * CAP_HOURS).toBeCloseTo(STEAK_HOURS); // no more at a sitting than a steak
    expect(hungerStage(afterSnacks(60, 8, CAP_HOURS))).toBe('wasting');
  });

  it('is sated by several bushes of berries, but not by one', () => {
    expect(snacksAtOnce(HUNGRY, 1000, BERRY_HOURS)).toBe(200);
    expect(afterSnacks(HUNGRY, 40, BERRY_HOURS)).toBeCloseTo(6.4);
    expect(afterSnacks(HUNGRY, 200, BERRY_HOURS)).toBe(0);
  });
});

describe('Stomach', () => {
  // Hours go by at `rate` real seconds each, with hunger held or growing.
  function listen(s: Stomach, from: number, hours: number, asleep = false, rate = 25) {
    const heard: string[] = [], step = 0.05;
    for (let h = 0; h < hours; h += step) { const n = s.update(from + h, step / 24, step * rate, asleep); if (n) heard.push(n); }
    return heard;
  }

  it('is quiet when fed, rumbles when hungry and growls when starving', () => {
    expect(listen(new Stomach(0), 0, HUNGRY - 1)).toEqual([]);
    expect(new Set(listen(new Stomach(0), HUNGRY - 1, 12))).toEqual(new Set(['rumble']));
    expect(new Set(listen(new Stomach(STARVING), STARVING, 40))).toEqual(new Set(['growl']));
  });

  it('is heard as soon as a stage begins', () => {
    expect(new Stomach(0).update(HUNGRY, 0, 0.1, false)).toBe('rumble');
    expect(new Stomach(HUNGRY).update(FAMISHED, 0, 0.1, false)).toBe('rumble');
    expect(new Stomach(FAMISHED).update(STARVING, 0, 0.1, false)).toBe('growl');
  });

  it('announces a new stage soon after another noise, but not over it', () => {
    const s = new Stomach(0);
    expect(s.update(HUNGRY, 0, 0.1, false)).toBe('rumble');
    expect(s.update(STARVING, 0, 1, false)).toBeNull();
    expect(s.update(STARVING, 0, 4, false)).toBe('growl');
  });

  it('keeps until you wake', () => {
    const s = new Stomach(0);
    expect(listen(s, STARVING, 10, true)).toEqual([]);
    expect(s.update(STARVING + 10, 0, 0.1, false)).toBe('growl');
  });

  it('does not run together when the day speeds by', () => {
    expect(listen(new Stomach(STARVING - 1), STARVING, 8, false, 1.25).length).toBe(1); // 10 seconds
  });

  it('falls quiet once you have eaten', () => {
    const s = new Stomach(STARVING);
    listen(s, STARVING, 5);
    expect(listen(s, 0, HUNGRY - 1)).toEqual([]);
  });
});
