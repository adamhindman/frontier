// Pure terrain functions for the first-person prototype: turns the 2D game's
// noise fields into a continuous heightfield plus a water surface. No Three.js
// or DOM here so it can be unit-tested and later shared with game logic.
//
// All horizontal inputs are in tile space (same coordinates as the 2D game, Y
// down/south). Heights are in metres with sea level at 0.

import { type NoiseFunction2D } from 'simplex-noise';
import { createNoiseGenerators, sampleElevation, sampleMoisture, sampleRiver, sampleLake } from '../noise';
import { getBiome, type Biome } from '../biomes';

const SEA_ELEV = 0.38;
export const METRES_PER_TILE = 6; // default; adjustable in the tuning panel

export interface TerrainSample {
  height: number;      // ground height, metres
  waterLevel: number;  // local water surface height, metres
  wet: number;         // > 0 inside a river, lake or sea; negative on land
  elev: number;
  moist: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Elevation [0,1] → metres. Gentle lowlands, then steepening into mountains;
// a linear mapping makes either the plains lumpy or the mountains flat.
export function elevationToHeight(elev: number): number {
  if (elev < SEA_ELEV) return -(SEA_ELEV - elev) * 150;
  const x = (elev - SEA_ELEV) / (1 - SEA_ELEV);
  return 40 * x + 620 * Math.pow(x, 2.6);
}

// The large-scale half of sampleElevation() only. Water surfaces follow this so
// rivers don't climb over every local hill.
function sampleBroadElevation(wx: number, wy: number, noise: NoiseFunction2D): number {
  return (noise(wx / 900, wy / 900) * 0.55 + noise(wx / 300, wy / 300) * 0.25 + 1) / 2;
}

export function createTerrain(seed: string) {
  const { elevation, moisture, river } = createNoiseGenerators(seed);

  function sample(wx: number, wy: number): TerrainSample {
    const elev  = sampleElevation(wx, wy, elevation);
    const moist = sampleMoisture(wx, wy, moisture);
    const riverVal = sampleRiver(wx, wy, river);
    const lakeVal  = sampleLake(wx, wy, river);

    // Signed versions of getBiome()'s river/lake tests: positive exactly where
    // it returns water. One deliberate difference: rivers have no lower
    // elevation cutoff, so they reach the sea instead of stopping at the beach.
    const riverWet = Math.min((0.07 - riverVal) / 0.07, (0.65 - elev) / 0.05);
    const lakeWet  = Math.min((lakeVal - 0.78) / 0.04, (0.52 - elev) / 0.03, (elev - 0.42) / 0.02);
    const inland   = Math.max(riverWet, lakeWet);

    // Inland water sits on the broad landform and eases down to 0 at the coast.
    const coast = smoothstep(SEA_ELEV, 0.46, elev);
    const waterLevel = Math.max(0, elevationToHeight(sampleBroadElevation(wx, wy, elevation))) * coast;

    let height = elevationToHeight(elev);
    // Sharp ridgelines in the mountains, where the base noise alone is too round.
    const craggy = smoothstep(0.60, 0.80, elev);
    if (craggy > 0) {
      const ridge = (size: number) => 0.5 - Math.abs(elevation(wx / size + 47, wy / size + 13));
      height += craggy * (ridge(40) * 45 + ridge(15) * 16 + ridge(5) * 4);
    }
    // Pull the land near a channel towards the water level to form a valley…
    const valley = smoothstep(-2.5, 0, inland);
    if (valley > 0) {
      const bank = waterLevel + 1.2 * coast * smoothstep(0, -0.4, inland);
      height += (bank - height) * valley;
    }
    // …then cut the bed below it.
    if (inland > 0) height = Math.min(height, waterLevel) - 4 * smoothstep(0, 0.7, inland);

    // Sub-tile roughness, for close-up ground only; fades out at the waterline.
    const wet = Math.max(inland, (SEA_ELEV - elev) / 0.05);
    const dry = smoothstep(0, -0.5, wet);
    height += dry * (elevation(wx / 5 + 91, wy / 5 + 17) * 0.35 + elevation(wx / 1.7, wy / 1.7) * 0.08);

    return { height, waterLevel, wet, elev, moist };
  }

  function biomeOf(s: TerrainSample): Biome {
    if (s.elev < 0.28) return 'deep_water';
    if (s.wet > 0) return 'shallow_water';
    return getBiome(s.elev, s.moist);
  }

  return { sample, biomeOf };
}

export type Terrain = ReturnType<typeof createTerrain>;

// Nearest dry ground next to water, spiralling out from the 2D game's default tile.
export function findStart(terrain: Terrain): { x: number; y: number } {
  for (let r = 0; r < 3000; r += 4) {
    for (let a = 0; a < 24; a++) {
      const x = 24 + Math.cos(a * Math.PI / 12) * r, y = 12 + Math.sin(a * Math.PI / 12) * r;
      const { wet, elev } = terrain.sample(x, y);
      if (wet > -0.6 && wet < -0.2 && elev > 0.42 && elev < 0.5) return { x, y };
    }
  }
  return { x: 24, y: 12 };
}
