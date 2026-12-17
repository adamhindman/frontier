import { describe, expect, it } from 'vitest';
import { createTerrain } from './terrain';
import { crossingBlocks, crossingsNear, type Crossing } from './crossings';
import { Solids } from './solids';

const M = 6; // metres per tile
const worlds = ['expedition-1', 'world-3', 'world-5'].map(seed => {
  const terrain = createTerrain(seed);
  return { seed, terrain, crossings: crossingsNear(terrain, 0, 0, 600) };
});
const all = worlds.flatMap(w => w.crossings.map(c => ({ ...w, c })));

describe('crossings', () => {
  it('are found every few miles where there are rivers', () => {
    for (const w of worlds) expect(w.crossings.length, w.seed).toBeGreaterThan(10);
  });

  it('run from dry bank to dry bank over water', () => {
    expect(all.filter(({ terrain: t, c }) => {
      if (t.sample(c.a.x, c.a.y).wet > 0 || t.sample(c.b.x, c.b.y).wet > 0) return true;
      return ![0.3, 0.4, 0.5, 0.6, 0.7].some(k => t.sample(c.a.x + (c.b.x - c.a.x) * k, c.a.y + (c.b.y - c.a.y) * k).wet > 0);
    }).map(x => x.c.id)).toEqual([]);
  });

  it('can be walked end to end without a wet foot or too high a step', () => {
    const bad: string[] = [];
    for (const { terrain: t, c } of all) {
      const surface = (x: number, z: number) => { const s = t.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; };
      const ground = (x: number, z: number) => t.sample(x / M, z / M).height;
      const solids = new Solids();
      solids.add(c.id, (c.a.x + c.b.x) / 2 * M, (c.a.y + c.b.y) / 2 * M, crossingBlocks(c, M, surface, ground).solid);
      bad.push(...walk(solids, c, t, surface), ...walk(solids, { ...c, a: c.b, b: c.a }, t, surface));
    }
    expect(bad).toEqual([]);
  });

  it('can be climbed onto from the water on either side', () => {
    const bad: string[] = [];
    let tried = 0, ontoStones = 0;
    for (const { terrain: t, c } of all) {
      const surface = (x: number, z: number) => { const s = t.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; };
      const ground = (x: number, z: number) => t.sample(x / M, z / M).height;
      const solids = new Solids(), { solid, stones } = crossingBlocks(c, M, surface, ground);
      solids.add(c.id, (c.a.x + c.b.x) / 2 * M, (c.a.y + c.b.y) / 2 * M, solid, stones);
      const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y), dx = (c.b.x - c.a.x) / len, dy = (c.b.y - c.a.y) / len;
      for (const k of [0.3, 0.4, 0.5, 0.6, 0.7]) for (const side of [-1, 1]) {
        // 1.4 m off the middle of the path, facing it.
        const x = (c.a.x + dx * len * k) * M - dy * side * 1.4, z = (c.a.y + dy * len * k) * M + dx * side * 1.4;
        const s = t.sample(x / M, z / M);
        if (s.wet <= 0 || s.waterLevel - s.height < 0.7) continue;
        const feet = Math.max(s.height, s.waterLevel - 1.4);
        // In steep rapids the water can drop a metre or more from one side of
        // the path to the other: too high to climb, or low enough to walk onto.
        const top = solids.floorAt((c.a.x + dx * len * k) * M, (c.a.y + dy * len * k) * M, 1000)!;
        if (top > s.waterLevel + 1.1 || top < feet + 0.7) continue;
        tried++;
        const spot = solids.ledge(x, z, dy * side, -dx * side, feet, s.waterLevel);
        if (!spot || solids.floorAt(spot.x, spot.z, spot.top) !== spot.top || solids.blocked(spot.x, spot.z, spot.top)) bad.push(`${c.id} at ${k}, side ${side}, ${(top - s.waterLevel).toFixed(2)} m above the water`);
        else if (stones.some(b => b.x === spot.x && b.z === spot.z)) ontoStones++;
        // Heading away from it, or too far off, there's nothing to climb.
        expect(solids.ledge(x, z, -dy * side, dx * side, feet, s.waterLevel)).toBeNull();
      }
    }
    expect(bad).toEqual([]);
    expect(tried).toBeGreaterThan(100);
    expect(ontoStones / tried).toBeGreaterThan(0.8); // rather than onto a gap between stones
  });
});

// Walks the crossing in 10 cm steps, as main.ts stands you: on the highest
// stone within a step's reach. Says where you'd be off the stones in water.
function walk(solids: Solids, c: Crossing, t: ReturnType<typeof createTerrain>, surface: (x: number, z: number) => number): string[] {
  const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) * M, back = 8; // metres of bank before it
  let feet = t.sample(c.a.x - (c.b.x - c.a.x) * back / len, c.a.y - (c.b.y - c.a.y) * back / len).height;
  for (let d = -back; d <= len; d += 0.1) {
    const x = (c.a.x + (c.b.x - c.a.x) * d / len) * M, z = (c.a.y + (c.b.y - c.a.y) * d / len) * M;
    const stone = solids.floorAt(x, z, feet);
    if (stone === null) {
      if (d >= 0 && t.sample(x / M, z / M).wet > 0) return [`${c.id}: in the water at ${d.toFixed(1)} of ${len.toFixed(0)} m`];
      feet = t.sample(x / M, z / M).height;
    } else feet = stone;
  }
  return [];
}
