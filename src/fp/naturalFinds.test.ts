import { expect, test } from 'vitest';
import { createTerrain, findStart } from './terrain';
import { NaturalFinds } from './naturalFinds';

test('off-route peaks count only when snow-capped, and each is one find however you come at it', () => {
  const terrain = createTerrain('world-2'), at = findStart(terrain);
  const finds = new NaturalFinds(terrain, () => []);
  const peaks = new Map<string, { x: number; y: number }>();
  for (let dx = -900; dx <= 900; dx += 45) for (let dy = -900; dy <= 900; dy += 45) {
    const p = finds.peakAt(at.x + dx, at.y + dy);
    if (p) peaks.set(p.id, p);
  }
  expect(peaks.size).toBeGreaterThan(0);
  const list = [...peaks.values()];
  for (const p of list) {
    expect(terrain.biomeOf(terrain.sample(p.x, p.y))).toBe('snow');
    for (const q of list) if (q !== p) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(30);
  }
}, 120000);
