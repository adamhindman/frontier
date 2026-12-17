import { describe, it, expect } from 'vitest';
import { testCarvings, walkAll, walks } from './ruinWalks';

describe('a fortress', () => {
  testCarvings('fortress');

  it.each(walks)('lets you walk to every carving, round its walls and up its keep (seed %s, %s ground)', (seed, name) => {
    const { up } = walkAll('fortress', seed, name);
    // High places: the corner rooms that still stand, and the keep's upper floor.
    expect([[-30, -30], [30, -30], [-30, 30], [30, 30]].filter(([x, z]) => up(x, z, 5)).length).toBeGreaterThanOrEqual(3);
    expect(up(0, -17.5, 4)).toBe(true);
    expect(up(0, 5, -1)).toBe(true); // the yard
  });
});
