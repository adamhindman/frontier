// Wording for places and directions, and the air temperature. Pure logic.

// ── Compass / approximate location ─────────────────────────────────────────────

export const COMPASS_DIRS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
] as const;

// 16-point compass label for a bearing in degrees (0 = north, clockwise).
export function compassLabel(bearingDeg: number): string {
  const norm = ((bearingDeg % 360) + 360) % 360;
  return COMPASS_DIRS[Math.round(norm / 22.5) % 16];
}

// Degree figures are hidden from all location readouts for now (compass point
// alone reads cleaner) but the computation is kept intact behind this flag so
// it's a one-line flip to bring them back.
const SHOW_DEGREES = false;

// Every in-world location clue (ruins, capital, man-eater tracks, named survey
// pins, ...) reports distance and bearing as an estimate rather
// than precise surveying data: miles rounded to the nearest whole mile,
// bearing rounded to the nearest 5°. e.g. (94.7, 16) -> "About 95 mi 15° NNE".
export function formatApproxLocation(miles: number, bearingDeg: number): string {
  const roundedMiles = Math.round(miles);
  const norm = ((bearingDeg % 360) + 360) % 360;
  const roundedDeg = Math.round(norm / 5) * 5 % 360;
  const degPart = SHOW_DEGREES ? `${roundedDeg}° ` : "";
  return `About ${roundedMiles} mi ${degPart}${compassLabel(roundedDeg)}`;
}

// Same rounding as formatApproxLocation, but for the Location Display: compass
// direction leads with degrees parenthesized after. e.g. (2.6, 34) -> "About 3 mi NE (35°)".
export function formatApproxLocationCompact(miles: number, bearingDeg: number): string {
  const roundedMiles = Math.round(miles);
  const norm = ((bearingDeg % 360) + 360) % 360;
  const roundedDeg = Math.round(norm / 5) * 5 % 360;
  const degPart = SHOW_DEGREES ? ` (${roundedDeg}°)` : "";
  return `About ${roundedMiles} mi ${compassLabel(roundedDeg)}${degPart}`;
}

// ── Temperature ───────────────────────────────────────────────────────────────

// Returns ambient °F given a pre-sampled biome, elevation, and fractional day.
// Coldest at midnight (dayFrac=0), warmest at noon (dayFrac=0.5).
export function computeAmbientTemp(biome: string, elev: number, dayFrac: number): number {
  const timeMod = -Math.cos(dayFrac * Math.PI * 2) * 22; // -22 at midnight, +22 at noon
  const elevMod = -(elev - 0.5) * 45;                    // -22.5 at peaks, +22.5 in valleys

  let baseTemp: number;
  if      (biome === 'desert')        baseTemp = 88;
  else if (biome === 'beach')         baseTemp = 60;
  else if (biome === 'swamp')         baseTemp = 50;
  else if (biome === 'deep_water')    baseTemp = 40;
  else if (biome === 'shallow_water') baseTemp = 44;
  else baseTemp = 62 - Math.max(0, elev - 0.38) * 70; // plains → hills → mountains → snow

  return baseTemp + timeMod + elevMod;
}
