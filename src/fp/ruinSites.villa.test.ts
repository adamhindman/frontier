import { describe, it, expect } from 'vitest';
import { testCarvings, walkAll, walks } from './ruinWalks';

describe('a villa', () => {
  testCarvings('villa');

  it.each(walks)('lets you walk to every carving, round its court and rooms and up to its hall and garden pavilion (seed %s, %s ground)', (seed, name) => {
    const { up } = walkAll('villa', seed, name);
    expect(up(0, -10.5, -1), 'the court').toBe(true);
    expect(up(0, -31, 0.2), 'the hall').toBe(true);
    for (const x of [-13, 13]) for (const z of [-29, -22.5, -16, -9.5, -3]) {
      expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => up(x + dx, z + dz, -1)), `the room at ${x}, ${z}`).toBe(true);
    }
    expect([-34.5, 34.5].some(x => up(x, -16, 1.5)), 'the garden pavilion').toBe(true);
    expect([-27, 27].some(x => up(x, -11, -1)), 'the baths').toBe(true);
  });
});
