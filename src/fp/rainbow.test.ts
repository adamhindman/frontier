import { expect, it } from 'vitest';
import { createWeatherSystem, type WeatherEvent, type WeatherType } from '../weather';
import { isDouble, rainbowAt } from './rainbow';

const spell = (type: WeatherType, startDays: number): WeatherEvent => ({ type, intensity: 1, durationHours: 6, startDays });
const after = (hours: number, before: WeatherType | null, now: WeatherType = 'clear') => rainbowAt(10 + hours / 24, spell(now, 10), before && spell(before, 9.75));

it('comes as rain clears, and fades over the next few hours', () => {
  for (const before of ['rain', 'thunderstorm'] as const) {
    expect(after(0, before)).toBe(1);
    expect(after(1.8, before)).toBeGreaterThan(0);
    expect(after(1.8, before)).toBeLessThan(after(1.2, before));
    expect(after(2.5, before)).toBe(0);
  }
});

it('needs rain before it and a clear sky after', () => {
  for (const before of ['clear', 'overcast', 'blizzard', 'fog', null] as const) expect(after(0.5, before)).toBe(0);
  for (const now of ['rain', 'overcast', 'fog', 'blizzard'] as const) expect(after(0.5, 'rain', now)).toBe(0);
});

it('is double about one time in four', () => {
  const share = Array.from({ length: 1000 }, (_, i) => isDouble(spell('clear', i / 24))).filter(Boolean).length / 1000;
  expect(share).toBeGreaterThan(0.2);
  expect(share).toBeLessThan(0.3);
});

it('is a rare sight, but one you will see now and then', () => {
  let days = 0, seen = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const weather = createWeatherSystem(seed);
    for (let day = 0; day < 30; day++) { // spring and summer
      days++;
      // While the sun's up but low enough for one: until about 8 and from 5.
      if ([5.5, 6, 6.5, 7, 7.5, 17.5, 18, 18.5, 19, 19.5].some(hour => {
        const at = day + hour / 24;
        return rainbowAt(at, weather.getCurrentEvent(at), weather.getPrevious(at)) > 0.3;
      })) seen++;
    }
  }
  expect(seen / days).toBeGreaterThan(1 / 25);
  expect(seen / days).toBeLessThan(1 / 6);
});
