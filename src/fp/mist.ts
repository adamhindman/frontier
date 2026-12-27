// Mist in low ground of a morning: when, and how thick. No Three.js here;
// environment.ts (`mist`) draws it, and main.ts keeps it. Looks only: it hides
// you from nothing, and is never saved.

import type { WeatherEvent, WeatherType } from '../weather';
import { randomFrom } from './landmarks';
import { smoothstep } from './terrain';

// Wind and rain keep it from settling, and in fog you'd not see it.
const SETTLES: Partial<Record<WeatherType, number>> = { clear: 1, overcast: 0.5 };

// How thick it is, 0 to 1. It gathers before dawn and has burnt off by half
// past nine; some mornings are thick with it and one in six or so has none.
// moist is the ground's where you are: none lies in dry country.
export function mistAt(daysTraveled: number, weather: WeatherEvent, moist: number): number {
  const hour = (daysTraveled % 1) * 24;
  const lies = smoothstep(2, 5, hour) * (1 - smoothstep(7, 9.5, hour)) * smoothstep(0.24, 0.42, moist) * (SETTLES[weather.type] ?? 0);
  return lies && lies * smoothstep(0.15, 0.75, randomFrom(`mist ${Math.floor(daysTraveled)}`)());
}
