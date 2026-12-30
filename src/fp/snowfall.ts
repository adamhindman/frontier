// Snow lying on the ground in winter. It settles once any snow has fallen on
// you that winter, and melts once spring has begun, but only ever while you
// rest with your eyes shut, so you never see it change. The lakes freeze and
// thaw with it. main.ts puts it into the ground, trees and grass (`showSnow`).

import { isWinter, type WeatherEvent } from '../weather';
import { smoothstep, type Terrain, type TerrainSample } from './terrain';

export interface SnowSave { fallen: boolean; lying: boolean; since?: number }

export class SnowCover {
  fallen: boolean; // whether any has fallen on you this winter
  lying: boolean;
  since?: number;  // the day it settled, and the lakes froze, if that's known

  constructor(save?: SnowSave) {
    this.fallen = save?.fallen ?? false;
    this.lying = save?.lying ?? false;
    this.since = save?.since;
  }

  toSave(): SnowSave { return { fallen: this.fallen, lying: this.lying, since: this.since }; }

  // The weather where you are, as time goes by.
  feel(daysTraveled: number, weather: WeatherEvent) {
    if (!isWinter(daysTraveled)) this.fallen = false;
    else if (weather.type === 'snow' || weather.type === 'blizzard') this.fallen = true;
  }

  // While your eyes are shut: lets the snow settle or melt, and says whether it did.
  settle(daysTraveled: number): boolean {
    const lies = isWinter(daysTraveled) && (this.lying || this.fallen);
    if (lies === this.lying) return false;
    this.lying = lies;
    this.since = lies ? daysTraveled : undefined;
    return true;
  }
}

type Biomes = Pick<Terrain, 'biomeOf'>;

// How far into the desert the land at a spot is, 0 to 1, under any water. It's
// too warm there for snow or ice even in winter.
const NEARBY = [[0, 0], [0.05, 0], [-0.05, 0], [0.025, 0.009], [-0.025, -0.009]]; // in moisture and elevation
function desertAt(terrain: Biomes, s: TerrainSample): number {
  let desert = 0;
  for (const [dm, de] of NEARBY) if (terrain.biomeOf({ ...s, wet: -1, moist: s.moist + dm, elev: s.elev + de }) === 'desert') desert++;
  return desert / NEARBY.length;
}
// Whether it's too warm there for snow, on the ground or anything standing on it.
export const isWarm = (terrain: Biomes, s: TerrainSample) => desertAt(terrain, s) >= 0.5;

// How far a spot is from ever holding snow, 0 to 1: 1 in water and in the
// desert, easing off at their edges. By a lake it lies right up to the ice.
export function snowless(terrain: Biomes, s: TerrainSample): number {
  if (s.wet >= (s.lake > 0 ? LAKE_SHORE : 0)) return 1;
  return Math.max(desertAt(terrain, s), s.lake > 0 ? 0 : smoothstep(-0.1, 0, s.wet));
}
const LAKE_SHORE = 0.3; // `wet` out to which a lake's bed counts as its shore, so that the snow doesn't stop short

// ── Ice ──
// While snow lies, the lakes are frozen, though not everywhere hard enough to
// walk on: how thick the ice is, and going through it, is thinIce.ts.
// Rivers stay open, through a lake too, and so does the sea.

// Above 0 where a lake freezes in winter, and round its shore, and 0 or below everywhere else.
export function iceAt(terrain: Biomes, s: TerrainSample): number {
  return s.lake <= 0 ? s.lake : s.lake * (1 - 2 * desertAt(terrain, s));
}
// Whether there's ice at a spot in winter, rather than its shore.
export const freezes = (terrain: Biomes, s: TerrainSample) => s.wet > 0 && iceAt(terrain, s) > 0;

// A spot with the lakes frozen: ice is dry ground at the water's level.
export function frozenOver(terrain: Biomes, s: TerrainSample): TerrainSample {
  if (iceAt(terrain, s) <= 0) return s;
  return { ...s, height: s.wet > 0 ? s.waterLevel : s.height, wet: Math.min(s.wet, -0.5) };
}
