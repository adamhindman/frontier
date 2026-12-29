import { describe, expect, test } from 'vitest';
import { createTerrain } from './terrain';
import { Vector3 } from 'three';
import { densityAt, SHELTERS, speciesAt, Trees } from './trees';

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

test('trunks block the way in woods, and nowhere in open country', () => {
  const terrain = createTerrain('expedition-1');
  const trees = new Trees(terrain, new Vector3(6, 1, 6), () => false);
  // Find a stretch of forest and of desert near the origin.
  const find = (biome: string) => {
    for (let r = 0; r < 2000; r += 7) for (let a = 0; a < 6.28; a += 0.3) {
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (terrain.biomeOf(terrain.sample(x, y)) === biome) return { x, y };
    }
    throw new Error(biome);
  };
  const blockedShare = (at: { x: number; y: number }) => {
    trees.update(at.x, at.y, Infinity);
    let blocked = 0, n = 0;
    for (let dy = -3; dy < 3; dy += 0.1) for (let dx = -3; dx < 3; dx += 0.1) {
      n++;
      if (trees.blocks(at.x + dx, at.y + dy, 0.3, 6)) blocked++;
    }
    return blocked / n;
  };
  const woods = blockedShare(find('forest'));
  expect(woods).toBeGreaterThan(0.005);
  expect(woods).toBeLessThan(0.2); // room to pick a way through
  expect(blockedShare(find('desert'))).toBe(0);
});

test('woods keep up to half the rain off, or most of it right under a tree, broadleaves next to none once they’re bare, and open country little', () => {
  const terrain = createTerrain('expedition-1'), trees = new Trees(terrain, new Vector3(6, 1, 6), () => false);
  // Over a few hundred metres of a biome, where the trees are mostly of one sort.
  const mean = (biome: 'forest' | 'plains', conifers: boolean | null = null) => {
    for (let r = 0; r < 3000; r += 20) for (let a = 0; a < 6.28; a += 0.3) {
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const spots = Array.from({ length: 100 }, (_, i) => ({ x: x + (i % 10) * 3 - 15, y: y + Math.floor(i / 10) * 3 - 15 }));
      if (!spots.every((p, i) => i % 9 || (s => terrain.biomeOf(s) === biome && s.wet < -0.5
        && (conifers === null || /pine|spruce/.test(speciesAt(biome, s, p.x, p.y, 1, 0.5)) === conifers))(terrain.sample(p.x, p.y)))) continue;
      trees.update(x, y, Infinity);
      const covers = spots.map(p => trees.rainCover(p.x, p.y));
      expect(Math.min(...covers)).toBeGreaterThanOrEqual(0);
      for (const c of covers) if (c !== SHELTERS) expect(c).toBeLessThanOrEqual(0.5);
      under = covers.filter(c => c === SHELTERS).length / covers.length;
      // Up against the trunk of any tree in leaf is shelter.
      if (!isBare) for (const t of trees.broadleavesNear(x, y, 20)) expect(trees.rainCover(t.x + 0.6 / 6, t.y)).toBe(SHELTERS);
      return covers.reduce((t, c) => t + c, 0) / covers.length;
    }
    throw new Error(biome);
  };
  let under = 0, isBare = false;
  const leafy = mean('forest', false);
  expect(under).toBeGreaterThan(0.2); // but it's not everywhere, even in thick woods
  expect(under).toBeLessThan(0.8);
  const pines = mean('forest', true);
  expect(under).toBeLessThan(0.5);
  expect(leafy).toBeGreaterThan(0.2);
  expect(pines).toBeGreaterThan(0.15);
  expect(mean('plains')).toBeLessThan(0.1);
  trees.setBare(isBare = true);
  expect(mean('forest', false)).toBeLessThan(leafy / 2);
  expect(mean('forest', true)).toBeGreaterThan(pines / 2);
});
