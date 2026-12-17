import { describe, expect, it } from 'vitest';
import { crossingBlocks } from './crossings';
import { bridgeBlocks, causewayBlocks } from './roadCrossings';
import { crossingsOn, type RoadCrossing } from './roadWater';
import { Roads } from './roads';
import { Solids, type Block } from './solids';
import { createTerrain, findStart, type Terrain } from './terrain';

const M = 6; // metres per tile
const worlds = ['expedition-1', 'moss', 'amber'].map(seed => {
  const terrain = createTerrain(seed), start = findStart(terrain), roads = new Roads(terrain, seed);
  return { seed, terrain, crossings: roads.near(start.x, start.y, 1400).flatMap(r => crossingsOn(terrain, roads, r, seed)) };
});
const all = worlds.flatMap(w => w.crossings.map(c => ({ ...w, c })));
const heights = (t: Terrain) => ({
  surface: (x: number, z: number) => { const s = t.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; },
  ground: (x: number, z: number) => t.sample(x / M, z / M).height,
});

// Walks (or swims) a crossing from well before it to well past it, standing as
// main.ts stands you. Says where you got stuck, and how much of it was wet.
function walk(blocks: Block[], c: RoadCrossing, t: Terrain) {
  const { surface, ground } = heights(t), solids = new Solids();
  solids.add(c.id, (c.a.x + c.b.x) / 2 * M, (c.a.y + c.b.y) / 2 * M, blocks);
  const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) * M, spare = 16;
  let feet = -Infinity, wet = 0;
  for (let d = -spare; d <= len + spare; d += 0.1) {
    const x = (c.a.x + (c.b.x - c.a.x) * d / len) * M, z = (c.a.y + (c.b.y - c.a.y) * d / len) * M;
    const own = Math.max(ground(x, z), surface(x, z) - 1.2); // feet on the ground, or swimming
    if (feet === -Infinity) feet = own;
    if (solids.blocked(x, z, feet)) return { stuck: d, wet };
    const stone = solids.floorAt(x, z, feet);
    feet = stone === null ? own : Math.max(own, stone);
    if (surface(x, z) > ground(x, z) && feet < surface(x, z) - 0.15) wet += 0.1;
  }
  return { stuck: null, wet };
}
const bothWays = (blocks: Block[], c: RoadCrossing, t: Terrain) => [walk(blocks, c, t), walk(blocks, { ...c, a: c.b, b: c.a }, t)];

describe('crossings of the old roads', () => {
  it('have mostly washed away', () => {
    const share = (kind: string) => all.filter(({ c }) => c.kind === kind).length / all.length;
    expect(all.length).toBeGreaterThan(40);
    expect(share('nothing')).toBeGreaterThan(0.6);
    expect(share('nothing')).toBeLessThan(0.95);
  });

  it('go from dry bank to dry bank over water', () => {
    for (const { terrain: t, c } of all) {
      expect(t.sample(c.a.x, c.a.y).wet, c.id).toBeLessThan(0);
      expect(t.sample(c.b.x, c.b.y).wet, c.id).toBeLessThan(0);
    }
  });

  // Every place a crossing might be, whatever is really left there.
  it('can be walked on stepping stones', () => {
    for (const { terrain: t, c } of all) {
      const { surface, ground } = heights(t);
      for (const w of bothWays(crossingBlocks(c, M, surface, ground).solid, c, t)) expect(w, c.id).toMatchObject({ stuck: null });
    }
  });

  it('can be crossed by causeway, with at most a breach to swim', () => {
    let dry = 0;
    for (const { terrain: t, c } of all) {
      const { surface, ground } = heights(t);
      for (const w of bothWays(causewayBlocks(c, M, surface, ground), c, t)) {
        expect(w.stuck, c.id).toBeNull();
        expect(w.wet, c.id).toBeLessThan(10); // a breach of 3.6 m, and sunken slabs either side
        if (w.wet === 0) dry++;
      }
    }
    expect(dry).toBeGreaterThan(0);
  });

  it('can be crossed dry over a whole bridge, and not over a broken one', () => {
    let whole = 0, broken = 0;
    for (const { terrain: t, c } of all) {
      const { surface, ground } = heights(t), bridge = bridgeBlocks(c, M, surface, ground);
      if (bridge.whole) whole++; else broken++;
      for (const w of bothWays(bridge.blocks, c, t)) {
        if (bridge.whole) expect(w, c.id).toMatchObject({ stuck: null, wet: 0 });
        else expect(w.stuck !== null || w.wet > 0, c.id).toBe(true);
      }
    }
    expect(whole).toBeGreaterThan(0);
    expect(broken).toBeGreaterThan(whole);
  });
});
