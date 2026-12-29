// The colours of each sunrise and sunset. No Three.js here; environment.ts
// (`setTwilight`) paints the sky with them. Each is a blend of two of the
// palettes below, drawn by lot for the day and the time of year, so few are
// alike. Worked out from the seed, the day and the weather, so never saved.
//
// Crimson never lies: a red dusk comes only before a fair day, and a red dawn only
// before a wet one. Nothing on screen says so, and there isn't always one to warn you.

import { DAYS_PER_SEASON, dayOfYear, type WeatherType } from '../weather';
import { randomFrom } from './landmarks';

// In this order: overhead; the horizon to either side of the sun, below it, and across from
// it; the Earth's shadow; clouds towards the sun, and away; and the light on the land.
export type Colours = readonly [zenith: string, horizon: string, glow: string, anti: string, shadow: string, lit: string, dark: string, sun: string];
/** The heights of the sun (as in SKY_KEYS, environment.ts) that each palette has colours for: low, setting, just gone, and well down. */
export const HEIGHTS = [0.08, 0, -0.05, -0.13] as const;

export const PALETTES = {
  amber: [
    ['#38609e', '#e6b88a', '#ffb24e', '#a9a9c0', '#a3a6c0', '#ffc47c', '#9a90a2', '#ffb660'],
    ['#324c8a', '#e4946a', '#ff8a30', '#b296b2', '#8d8eae', '#ff9a56', '#84708a', '#ff9248'],
    ['#2a3a72', '#b07478', '#f2582c', '#bb86a2', '#5b6088', '#ff7458', '#5e4e72', '#a492b4'],
    ['#1c2858', '#4c5382', '#8e4c66', '#5c5a88', '#3a426e', '#74557a', '#323452', '#8f98c8'],
  ],
  rose: [
    ['#3f5fa0', '#e8b8a4', '#ffb08a', '#b4a6c8', '#a8a4c6', '#ffc0a8', '#a08ea8', '#ffbc8c'],
    ['#3c4a90', '#e092a0', '#ff8a78', '#c094c0', '#9490b8', '#ff9aa0', '#8a6c94', '#ff9c78'],
    ['#34387c', '#c07298', '#f4607c', '#c284b4', '#64609a', '#ff7c9c', '#664c7c', '#aa90bc'],
    ['#20285e', '#5a5290', '#9c4c82', '#68588e', '#3e4274', '#80557f', '#383456', '#9298c8'],
  ],
  crimson: [
    ['#4a5684', '#e88a50', '#ff7a1c', '#b89494', '#a4949c', '#ff9a44', '#8e6c70', '#ff8c3c'],
    ['#4c3a5c', '#dc4c24', '#ff3a04', '#b4706c', '#8a7480', '#ff5016', '#7a4048', '#ff6424'],
    ['#2c2a54', '#8c4850', '#d8401c', '#96586c', '#54486a', '#e04c34', '#50303e', '#a08494'],
    ['#1e2248', '#4c3654', '#8c3036', '#54405e', '#3a3858', '#6c343c', '#322434', '#9090b4'],
  ],
  lemon: [
    ['#3c6ea4', '#dcd2a0', '#fff0a0', '#a8b8c4', '#a2b2c4', '#fbeab4', '#94a0a8', '#ffe098'],
    ['#346094', '#cfd0a0', '#ffe27c', '#a2b0bc', '#8698b0', '#f8dc94', '#788894', '#ffd488'],
    ['#284a7c', '#98b09c', '#f0cc6c', '#8c9cb0', '#586c8c', '#dcc08a', '#50647a', '#98a8b8'],
    ['#1a2e58', '#4a6c80', '#8c9468', '#4a6080', '#3a4e70', '#6a7472', '#2e3c50', '#8ca0c4'],
  ],
  peach: [
    ['#5078a8', '#f2c298', '#ffbc7c', '#c4b0b8', '#b8b0bc', '#ffd0a4', '#aca0a8', '#ffc488'],
    ['#4a6498', '#f2a47c', '#ff9c60', '#cca4ac', '#a49eb4', '#ffb088', '#9c8490', '#ffa46c'],
    ['#3c4c80', '#cc9894', '#fa8a64', '#c498a4', '#6c6c90', '#ff9e84', '#746078', '#a898b0'],
    ['#263260', '#62608a', '#a86c74', '#6c6288', '#444a72', '#8a6a7c', '#403c58', '#949cc4'],
  ],
  violet: [
    ['#44529c', '#d4a8b4', '#ffa088', '#a898cc', '#9c98c8', '#f4b0b8', '#9484b0', '#ffac94'],
    ['#443c94', '#c080b8', '#ff7c94', '#a480cc', '#8478bc', '#ee86b8', '#7c5ca0', '#f89090'],
    ['#342f78', '#80609c', '#c8648c', '#8a6cac', '#58508e', '#bc6c9c', '#50427a', '#9c88c0'],
    ['#20235a', '#4e4484', '#744c84', '#564a88', '#3a3a70', '#604c7c', '#322e56', '#9094c8'],
  ],
} as const satisfies Record<string, readonly Colours[]>;
export type PaletteId = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];

/** `share` of `other`, from 0 to MOST_BLENDED, in with `main`. */
export interface Twilight { main: PaletteId; other: PaletteId; share: number }
const MOST_BLENDED = 0.45;

// How likely each is, from spring to winter: peach in summer's haze, and lemon in the clear cold.
const LIKELY: Record<Exclude<PaletteId, 'crimson'>, readonly number[]> = {
  amber: [3, 3, 3, 2.5], rose: [2.5, 2, 2.5, 2.5], lemon: [0.6, 0.2, 1.2, 3], peach: [1.2, 3, 0.8, 0.2], violet: [0.35, 0.35, 0.35, 0.35],
};
const RED = { dusk: 0.4, dawn: 0.6 }; // how often one gives its sign, when it would be a true one

const WET = new Set<WeatherType>(['rain', 'thunderstorm', 'snow', 'blizzard']), DAY = [7, 19]; // hours
/** How a day turns out between breakfast and evening, by the weather at each hour. */
export function dayAhead(day: number, weatherAt: (daysTraveled: number) => WeatherType): 'fair' | 'wet' | 'mixed' {
  const hours = Array.from({ length: DAY[1] - DAY[0] + 1 }, (_, i) => weatherAt(day + (DAY[0] + i) / 24));
  const wet = hours.filter(w => WET.has(w)).length, clear = hours.filter(w => w === 'clear').length;
  return wet >= 3 ? 'wet' : !wet && clear >= hours.length * 0.6 ? 'fair' : 'mixed';
}

/** The next or latest sunrise, till noon, and after that the sunset. It changes only at noon and midnight, when neither shows. */
export function twilightAt(seed: string, daysTraveled: number, weatherAt: (daysTraveled: number) => WeatherType): Twilight {
  const day = Math.floor(daysTraveled), when = daysTraveled - day < 0.5 ? 'dawn' : 'dusk';
  const random = randomFrom(`${when} ${day} ${seed}`), season = Math.floor(dayOfYear(daysTraveled) / DAYS_PER_SEASON);
  const isTold = when === 'dusk' ? dayAhead(day + 1, weatherAt) === 'fair' : dayAhead(day, weatherAt) === 'wet';
  const red = random() < RED[when] && isTold, share = random() * MOST_BLENDED;
  const drawn = (but?: PaletteId) => {
    const from = Object.entries(LIKELY).filter(([id]) => id !== but).map(([id, by]) => [id as PaletteId, by[season]] as const);
    let left = random() * from.reduce((sum, [, by]) => sum + by, 0);
    return (from.find(([, by]) => (left -= by) < 0) ?? from[0])[0];
  };
  const main = red ? 'crimson' : drawn();
  return { main, other: drawn(main), share: red ? share * 0.6 : share };
}
