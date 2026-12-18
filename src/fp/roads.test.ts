import { describe, it, expect } from 'vitest';
import { createTerrain, findStart, METRES_PER_TILE } from './terrain';
import { HALF_WIDTH, Roads, REGION, plan, spotAlong } from './roads';

const SEEDS = ['expedition-1', 'moss', 'amber'];
const worlds = SEEDS.map(seed => {
  const terrain = createTerrain(seed), start = findStart(terrain);
  return { seed, terrain, start, roads: new Roads(terrain, seed).near(start.x, start.y, 1400) };
});
const all = worlds.flatMap(w => w.roads.map(road => ({ ...w, road })));

describe('roads', () => {
  it('are found in every world, but leave most of the country without', () => {
    for (const { seed, terrain, start, roads } of worlds) {
      expect(roads.length, seed).toBeGreaterThan(5);
      // Share of points on a grid within a mile of a road.
      let near = 0, total = 0;
      for (let y = start.y - 1200; y <= start.y + 1200; y += 40) for (let x = start.x - 1200; x <= start.x + 1200; x += 40) {
        if (terrain.sample(x, y).wet > 0) continue;
        total++;
        if (roads.some(r => r.points.some(p => Math.hypot(p.x - x, p.y - y) < 20))) near++;
      }
      expect(near / total, seed).toBeLessThan(0.35);
    }
  });

  it('are the same however you come to them', () => {
    const { seed, terrain, start, roads } = worlds[0];
    const road = roads[0], other = new Roads(terrain, seed);
    const again = other.near(road.to.x + REGION * 3, road.to.y, REGION * 3.5).find(r => r.id === road.id);
    expect(again).toEqual(road);
    expect(new Roads(terrain, seed).near(start.x, start.y, 1400).map(r => r.id)).toEqual(roads.map(r => r.id));
  });

  it('run unbroken from end to end', () => {
    for (const { road } of all) {
      expect(road.points[0]).toEqual({ x: road.from.x, y: road.from.y });
      expect(road.points[road.points.length - 1]).toEqual({ x: road.to.x, y: road.to.y });
      const gaps = road.points.slice(1).map((p, i) => Math.hypot(p.x - road.points[i].x, p.y - road.points[i].y));
      expect(Math.max(...gaps), road.id).toBeLessThan(8);
    }
  });

  it('keep out of lakes and the sea, and go easy on the slopes', () => {
    let points = 0, inStill = 0, steep = 0, longestWade = 0;
    for (const { terrain, road } of all) {
      let wade = 0;
      road.points.forEach((p, i) => {
        points++;
        const s = terrain.sample(p.x, p.y), f = terrain.flow(p.x, p.y);
        const still = (s.wet > 0.05 && !f.x && !f.y) || s.elev < 0.28;
        if (still) inStill++;
        wade = still ? wade + 1 : 0;
        longestWade = Math.max(longestWade, wade);
        const q = road.points[i + 1];
        if (q) {
          const grade = Math.abs(terrain.sample(q.x, q.y).height - s.height) / (Math.hypot(q.x - p.x, q.y - p.y) * METRES_PER_TILE);
          if (grade > 0.2) steep++;
        }
      });
    }
    // Brushing a shore here and there, never out across a lake.
    expect(longestWade).toBeLessThanOrEqual(4);
    expect(inStill / points).toBeLessThan(0.02);
    expect(steep / points).toBeLessThan(0.03);
  });

  it('end on dry land', () => {
    for (const { terrain, road } of all) for (const e of [road.from, road.to]) expect(terrain.sample(e.x, e.y).wet, e.id).toBeLessThan(0);
  });

  it('climb less than the straight line would', () => {
    const climb = (terrain: typeof worlds[0]['terrain'], pts: { x: number; y: number }[]) =>
      pts.slice(1).reduce((sum, p, i) => sum + Math.abs(terrain.sample(p.x, p.y).height - terrain.sample(pts[i].x, pts[i].y).height), 0);
    let road = 0, straight = 0;
    for (const { terrain, road: r } of all) {
      road += climb(terrain, r.points);
      const line = Array.from({ length: 101 }, (_, k) => ({ x: r.from.x + (r.to.x - r.from.x) * k / 100, y: r.from.y + (r.to.y - r.from.y) * k / 100 }));
      straight += climb(terrain, line);
    }
    expect(road).toBeLessThan(straight);
  });

  it('are well kept in about half, nearly gone in places, and give out where they lead nowhere', () => {
    const { seed, terrain, start, roads } = worlds[0], net = new Roads(terrain, seed);
    const kept: number[] = [];
    let deadEnds = 0;
    for (const road of roads) {
      const length = road.along[road.along.length - 1];
      for (let s = 0; s < length; s += 2) kept.push(net.kept(road, s));
      if (!roads.some(r => r !== road && [r.from.id, r.to.id].includes(road.to.id)) && Math.hypot(road.to.x - start.x, road.to.y - start.y) < 1000) {
        deadEnds++;
        expect(net.kept(road, length), road.id).toBe(0);
      }
    }
    expect(deadEnds).toBeGreaterThan(0);
    const share = (test: (k: number) => boolean) => kept.filter(test).length / kept.length;
    expect(Math.min(...kept)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...kept)).toBeLessThanOrEqual(1);
    expect(share(k => k > 0.6)).toBeGreaterThan(0.3);
    expect(share(k => k > 0.6)).toBeLessThan(0.65);
    expect(share(k => k < 0.2)).toBeGreaterThan(0.15);
  });

  it('can be found from a spot, whatever was looked at first', () => {
    const { seed, terrain, roads } = worlds[0];
    for (const road of roads.slice(0, 12)) {
      const s = road.along[road.along.length - 1] / 2, p = spotAlong(road, s), net = new Roads(terrain, seed);
      const on = net.at(p.x - p.dy * 0.3, p.y + p.dx * 0.3, HALF_WIDTH).find(o => o.road.id === road.id);
      expect(on, road.id).toBeDefined();
      expect(on!.off).toBeCloseTo(0.3, 1);
      expect(Math.abs(on!.along - s)).toBeLessThan(0.2);
      expect(net.kept(on!.road, s)).toBe(new Roads(terrain, seed).kept(road, s));
    }
  });

  it('are paved once where they share the ground', () => {
    const { seed, terrain, roads } = worlds[0], net = new Roads(terrain, seed);
    let shared = 0;
    for (const road of roads.slice(0, 30)) for (const p of road.line) {
      const here = net.at(p.x, p.y, HALF_WIDTH);
      if (here.length > 1) shared++;
      expect(here.filter(o => !net.isPavedBy(o.road, p.x, p.y))).toHaveLength(1);
    }
    expect(shared).toBeGreaterThan(0);
  });

  it('plan a way between two points on land', () => {
    const { terrain, start } = worlds[0];
    const line = plan(terrain, start, { x: start.x + 100, y: start.y });
    expect(line?.[0]).toEqual({ x: start.x, y: start.y });
    expect(line?.[line.length - 1]).toEqual({ x: start.x + 100, y: start.y });
  });
});
