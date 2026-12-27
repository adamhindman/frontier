// When there's a rainbow. No Three.js here; environment.ts (`rainbow`) draws it,
// across the sky from the sun. That's what makes them rare: it only shows
// while the sun is low, so rain must clear in the morning or late in the day.
// Worked out from the weather, so it's never saved.

import type { WeatherEvent } from '../weather';
import { randomFrom } from './landmarks';
import { smoothstep } from './terrain';

const LASTS = 2.5; // hours after the rain has gone by, as it draws off
const RAIN = new Set(['rain', 'thunderstorm']);

const DOUBLE = 0.25; // the share with a second, fainter bow outside the first

/** Whether the one that comes with this weather is double. */
export const isDouble = (weather: WeatherEvent) => randomFrom(`rainbow ${weather.startDays}`)() < DOUBLE;

// How bright it is, 0 to 1, but for the sun, which must be out and low. `before` is the
// weather there was till the present one began, as it was where you are.
export function rainbowAt(daysTraveled: number, weather: WeatherEvent, before: WeatherEvent | null): number {
  if (weather.type !== 'clear' || !before || !RAIN.has(before.type)) return 0;
  const hours = (daysTraveled - weather.startDays) * 24;
  return hours < 0 ? 0 : 1 - smoothstep(LASTS * 0.4, LASTS, hours);
}
