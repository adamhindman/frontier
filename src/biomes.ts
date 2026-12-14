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
  plants:   number; // edible vegetation
  game:     number; // huntable wildlife
  water:    number; // accessible fresh water
  timber:   number; // wood to burn
}

export interface BiomeProperties {
  color: string;
  elevMin: number; // elevation range for this biome (shades the ground within it)
  elevMax: number;
  speedMultiplier: number; // fraction of PLAYER_SPEED; 1.0 = unimpeded
  baseResources: TileResources;
  foodDrainPerTile:   number; // food lost per tile traveled
  waterDrainPerTile:  number; // water lost per tile traveled
  energyDrainPerTile: number; // energy lost per tile traveled
  forageYieldLbsPerHour: number; // avg lbs of plant food (berries/nuts/mushrooms) gained per hour of foraging; 0 for water biomes (fish instead)
  forageWaterGalPerHour: number; // avg gal of fresh water gathered per hour of foraging
}

// Resource values are 0–10 base amounts before any modifiers are applied.
// foodDrainPerTile / waterDrainPerTile are in pounds per tile traveled.
// energyDrainPerTile is on the 0–100 abstract scale.
export const BIOMES: Record<Biome, BiomeProperties> = {
  //               color      elevMin  elevMax  speed   resources                                   food     water    energy   forageFood  forageWater
  // Water family: all blue, deep→shallow gets lighter
  deep_water:    { color: '#1e4d7a', elevMin: 0.00, elevMax: 0.28, speedMultiplier: 0.10, baseResources: { plants: 1, game: 3, water: 9, timber: 0 }, foodDrainPerTile: 0.0079, waterDrainPerTile: 0.0020, energyDrainPerTile: 0.22, forageYieldLbsPerHour: 0.00, forageWaterGalPerHour: 3.60 },
  shallow_water: { color: '#3d80b8', elevMin: 0.28, elevMax: 0.38, speedMultiplier: 0.35, baseResources: { plants: 3, game: 4, water: 9, timber: 0 }, foodDrainPerTile: 0.0050, waterDrainPerTile: 0.0017, energyDrainPerTile: 0.14, forageYieldLbsPerHour: 0.00, forageWaterGalPerHour: 3.60 },
  // Coastal land: warm sand, clearly not water
  beach:         { color: '#c8a86e', elevMin: 0.38, elevMax: 0.42, speedMultiplier: 0.85, baseResources: { plants: 2, game: 2, water: 4, timber: 2 }, foodDrainPerTile: 0.0050, waterDrainPerTile: 0.0025, energyDrainPerTile: 0.09, forageYieldLbsPerHour: 0.025, forageWaterGalPerHour: 1.60 },
  // Land biomes
  plains:        { color: '#6aaa38', elevMin: 0.42, elevMax: 0.55, speedMultiplier: 1.00, baseResources: { plants: 6, game: 5, water: 2, timber: 2 }, foodDrainPerTile: 0.0050, waterDrainPerTile: 0.0020, energyDrainPerTile: 0.075, forageYieldLbsPerHour: 0.075, forageWaterGalPerHour: 0.80 },
  forest:        { color: '#2d6b1e', elevMin: 0.42, elevMax: 0.68, speedMultiplier: 0.70, baseResources: { plants: 8, game: 7, water: 5, timber: 9 }, foodDrainPerTile: 0.0043, waterDrainPerTile: 0.0017, energyDrainPerTile: 0.10, forageYieldLbsPerHour: 0.10,  forageWaterGalPerHour: 2.00 },
  swamp:         { color: '#4a6b3a', elevMin: 0.42, elevMax: 0.48, speedMultiplier: 0.40, baseResources: { plants: 7, game: 5, water: 8, timber: 5 }, foodDrainPerTile: 0.0072, waterDrainPerTile: 0.0020, energyDrainPerTile: 0.16, forageYieldLbsPerHour: 0.09,  forageWaterGalPerHour: 3.20 },
  desert:        { color: '#c8a035', elevMin: 0.42, elevMax: 0.55, speedMultiplier: 0.75, baseResources: { plants: 1, game: 1, water: 0, timber: 0 }, foodDrainPerTile: 0.0101, waterDrainPerTile: 0.0100, energyDrainPerTile: 0.13, forageYieldLbsPerHour: 0.01,  forageWaterGalPerHour: 0.00 },
  hills:         { color: '#8a7048', elevMin: 0.55, elevMax: 0.68, speedMultiplier: 0.66, baseResources: { plants: 4, game: 4, water: 2.7, timber: 3 }, foodDrainPerTile: 0.0072, waterDrainPerTile: 0.0025, energyDrainPerTile: 0.14, forageYieldLbsPerHour: 0.05,  forageWaterGalPerHour: 1.08 },
  // High altitude: grey→white family
  mountains:     { color: '#7a7a7a', elevMin: 0.68, elevMax: 0.82, speedMultiplier: 0.50, baseResources: { plants: 1, game: 2, water: 4, timber: 1 }, foodDrainPerTile: 0.0101, waterDrainPerTile: 0.0030, energyDrainPerTile: 0.20, forageYieldLbsPerHour: 0.01,  forageWaterGalPerHour: 1.60 },
  snow:          { color: '#d8e0e8', elevMin: 0.82, elevMax: 1.00, speedMultiplier: 0.45, baseResources: { plants: 1, game: 2, water: 6, timber: 1 }, foodDrainPerTile: 0.0086, waterDrainPerTile: 0.0017, energyDrainPerTile: 0.15, forageYieldLbsPerHour: 0.01,  forageWaterGalPerHour: 2.40 },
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
