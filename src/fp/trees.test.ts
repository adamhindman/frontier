import { describe, expect, test } from 'vitest';
import { createTerrain } from './terrain';
import { densityAt, speciesAt } from './trees';

// Every third tile of a patch of one world, with what would grow there.
function survey() {
  const terrain = createTerrain('expedition-1');
  const counts: Record<string, Record<string, number>> = {};
  let same = 0, pairs = 0, n = 0;
  const pick = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = -400; y < 400; y += 3) for (let x = -400; x < 400; x += 3) {
    const s = terrain.sample(x, y), biome = terrain.biomeOf(s);
    if (s.wet > -0.2 || s.elev > 0.75) continue;
    const species = speciesAt(biome, s, x, y, pick(), pick());
    const tally = (counts[biome] ??= {});
    tally[species] = (tally[species] ?? 0) + 1;
    const s2 = terrain.sample(x + 1, y);
    if (biome === 'forest' && terrain.biomeOf(s2) === 'forest') {
      pairs++;
      if (speciesAt('forest', s2, x + 1, y, pick(), pick()) === species) same++;
    }
  }
  return { counts, sameNeighbour: same / pairs };
}

describe('tree species', () => {
  const { counts, sameNeighbour } = survey();
  const share = (biome: string, species: string) => {
    const tally = counts[biome] ?? {};
    return (tally[species] ?? 0) / Object.values(tally).reduce((a, b) => a + b, 0);
  };

  test('grow in stands: neighbours mostly match', () => {
    expect(sameNeighbour).toBeGreaterThan(0.6);
  });

  test('suit the ground', () => {
    expect(share('swamp', 'willow')).toBeGreaterThan(0.5);
    expect(share('mountains', 'willow')).toBe(0);
    expect(share('mountains', 'oak')).toBeLessThan(0.02);
    expect(share('mountains', 'spruce')).toBeGreaterThan(0.5);
  });

  test('every species grows in the forest', () => {
    for (const species of ['pine', 'spruce', 'oak', 'birch', 'willow']) expect(share('forest', species)).toBeGreaterThan(0.01);
  });

  test('woods vary from thick to thin, averaging the biome\'s cover', () => {
    const d: number[] = [];
    for (let y = -2000; y < 2000; y += 7) for (let x = -2000; x < 2000; x += 7) d.push(densityAt(x, y));
    const mean = d.reduce((a, b) => a + b, 0) / d.length;
    expect(mean).toBeGreaterThan(0.9);
    expect(mean).toBeLessThan(1.1);
    expect(d.reduce((a, b) => Math.min(a, b))).toBeLessThan(0.5);
    expect(d.reduce((a, b) => Math.max(a, b))).toBeGreaterThan(1.5);
  });
});
