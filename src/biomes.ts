export type Biome =
  | 'deep_water'
  | 'shallow_water'
  | 'beach'
  | 'swamp'
  | 'plains'
  | 'forest'
  | 'desert'
  | 'hills'
  | 'mountains'
  | 'snow';

export interface TileResources {
  timber: number; // wood to burn or build with
}

export interface BiomeProperties {
  color: string;
  elevMin: number; // elevation range for this biome (shades the ground within it)
  elevMax: number;
  speedMultiplier: number; // fraction of PLAYER_SPEED; 1.0 = unimpeded. Footing only: slope is counted separately
  baseResources: TileResources;
  energyDrainPerTile: number; // energy lost per tile traveled
}

// Resource values are 0–10. energyDrainPerTile is on the 0–100 scale.
export const BIOMES: Record<Biome, BiomeProperties> = {
  //               color      elevMin  elevMax  speed   resources  energy
  // Water family: all blue, deep→shallow gets lighter
  deep_water:    { color: '#1e4d7a', elevMin: 0.00, elevMax: 0.28, speedMultiplier: 0.10, baseResources: { timber: 0 }, energyDrainPerTile: 0.22 },
  shallow_water: { color: '#3d80b8', elevMin: 0.28, elevMax: 0.38, speedMultiplier: 0.35, baseResources: { timber: 0 }, energyDrainPerTile: 0.14 },
  // Coastal land: warm sand, clearly not water
  beach:         { color: '#c8a86e', elevMin: 0.38, elevMax: 0.42, speedMultiplier: 0.85, baseResources: { timber: 2 }, energyDrainPerTile: 0.09 },
  // Land biomes
  plains:        { color: '#6aaa38', elevMin: 0.42, elevMax: 0.55, speedMultiplier: 1.00, baseResources: { timber: 2 }, energyDrainPerTile: 0.075 },
  forest:        { color: '#2d6b1e', elevMin: 0.42, elevMax: 0.68, speedMultiplier: 0.85, baseResources: { timber: 9 }, energyDrainPerTile: 0.10 },
  swamp:         { color: '#4a6b3a', elevMin: 0.42, elevMax: 0.48, speedMultiplier: 0.40, baseResources: { timber: 5 }, energyDrainPerTile: 0.16 },
  desert:        { color: '#c8a035', elevMin: 0.42, elevMax: 0.55, speedMultiplier: 0.85, baseResources: { timber: 0 }, energyDrainPerTile: 0.13 },
  hills:         { color: '#8a7048', elevMin: 0.55, elevMax: 0.68, speedMultiplier: 0.95, baseResources: { timber: 3 }, energyDrainPerTile: 0.14 },
  // High altitude: grey→white family
  mountains:     { color: '#7a7a7a', elevMin: 0.68, elevMax: 0.82, speedMultiplier: 0.85, baseResources: { timber: 1 }, energyDrainPerTile: 0.20 },
  snow:          { color: '#d8e0e8', elevMin: 0.82, elevMax: 1.00, speedMultiplier: 0.70, baseResources: { timber: 1 }, energyDrainPerTile: 0.15 },
};



// The biome of land at this elevation and moisture. Rivers and lakes are the
// terrain's business (fp/terrain.ts), not this lookup's.
export function getBiome(elevation: number, moisture: number): Biome {
  if (elevation < 0.28) return 'deep_water';
  if (elevation < 0.38) return 'shallow_water';
  if (elevation < 0.42) return 'beach';
  if (elevation > 0.82) return 'snow';
  if (elevation > 0.68) return 'mountains';

  if (elevation > 0.55) {
    return moisture > 0.55 ? 'forest' : 'hills';
  }

  if (moisture < 0.22) return 'desert';
  if (moisture > 0.72 && elevation < 0.48) return 'swamp';
  if (moisture > 0.52) return 'forest';
  return 'plains';
}
