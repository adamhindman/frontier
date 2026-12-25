import { describe, expect, it } from 'vitest';
import { createStats } from '../playerStats';
import { Journey } from './journey';
import { CAMP_REACH, CampGround, findLanding } from './landing';
import { createTerrain } from './terrain';

const SEEDS = Array.from({ length: 20 }, (_, i) => `landing-${i}`);

describe('the landing', () => {
  it('is dry, level and by the sea, with ships afloat, in every world', () => {
    for (const seed of SEEDS) {
      const land = createTerrain(seed), at = findLanding(land);
      expect(at, seed).not.toBeNull();
      const { x, y, rot, shore, ships } = at!, ground = new CampGround(land, at!);
      for (let r = 0; r < CAMP_REACH; r += 0.5) for (let a = 0; a < 6.3; a += 0.3) {
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, s = land.sample(px, py);
        ground.ease(px, py, s);
        expect(s.wet, seed).toBeLessThan(0);
        expect(s.height, seed).toBeCloseTo(ground.level, 1);
      }
      const edge = land.sample(x - Math.sin(rot) * shore, y - Math.cos(rot) * shore);
      expect(edge.wet, seed).toBeGreaterThan(0);
      expect(edge.waterLevel, seed).toBeLessThan(0.01);
      for (const p of ships) expect(land.sample(p.x, p.y).height, seed).toBeLessThan(-4);
    }
  });

  it('has a way to the first ruins that can be described, with no road through the camp', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const land = createTerrain(seed), at = findLanding(land)!, ground = new CampGround(land, at);
      const journey = new Journey(land, createStats(), seed, { tileX: Math.round(at.x), tileY: Math.round(at.y) }, undefined, undefined, ground.disc);
      expect(journey.routes[0], seed).not.toBeNull();
      expect(journey.routes[0]!.stops.length, seed).toBeGreaterThan(0);
      expect(journey.roads.passes(at.x, at.y, CAMP_REACH), seed).toBe(false);
    }
  }, 60_000);
});
