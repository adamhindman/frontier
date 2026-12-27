import { expect, it } from 'vitest';
import type { WeatherEvent } from '../weather';
import { mistAt } from './mist';

const clear = { type: 'clear', intensity: 1 } as WeatherEvent, DAMP = 0.6;
const at = (day: number, hour: number, weather = clear, moist = DAMP) => mistAt(day + hour / 24, weather, moist);
const DAYS = Array.from({ length: 200 }, (_, i) => i);

it('gathers before dawn and has gone by mid-morning', () => {
  for (const day of DAYS) {
    for (const hour of [0, 1.9, 9.6, 12, 18, 23]) expect(at(day, hour)).toBe(0);
    expect(at(day, 6)).toBeGreaterThanOrEqual(at(day, 3));
    expect(at(day, 6)).toBeGreaterThanOrEqual(at(day, 8.5));
  }
});

it('is thick on some mornings and missing on others', () => {
  const mornings = DAYS.map(day => at(day, 6)), share = (test: (m: number) => boolean) => mornings.filter(test).length / mornings.length;
  expect(Math.max(...mornings)).toBeLessThanOrEqual(1);
  expect(share(m => m > 0.9)).toBeGreaterThan(0.15);
  expect(share(m => m === 0)).toBeGreaterThan(0.05);
  expect(share(m => m === 0)).toBeLessThan(0.3);
});

it("doesn't settle in dry country, rain or storms", () => {
  for (const day of DAYS) {
    expect(at(day, 6, clear, 0.2)).toBe(0);
    for (const type of ['rain', 'thunderstorm', 'blizzard', 'fog'] as const) expect(at(day, 6, { ...clear, type })).toBe(0);
  }
});
