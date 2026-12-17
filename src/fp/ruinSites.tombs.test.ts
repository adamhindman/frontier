import { describe, it, expect } from 'vitest';
import { grounds, testCarvings, walkAll, walks } from './ruinWalks';

describe('tombs', () => {
  testCarvings('tombs');

  it.each(walks)('let you walk to every carving, into the great one and over the mounds (seed %s, %s ground)', (seed, name) => {
    const { sites, heights, up } = walkAll('tombs', seed, name);
    expect(up(0, -11.5, 0.2)).toBe(true);  // inside the chamber, by the coffin
    expect(up(0, 20, -1)).toBe(true);      // the lane
    // The tops of mounds: the highest ground for a way round.
    let tops = 0;
    for (let x = -44; x <= 44; x += 0.5) for (let z = -44; z <= 44; z += 0.5) {
      const h = sites.raised(x, z);
      if (h < 1.2 || [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]].some(([dx, dz]) => sites.raised(x + dx, z + dz) > h)) continue;
      tops++;
      expect(heights(x, z).some(y => Math.abs(y - grounds[name](x, z) - h) < 0.4), `mound at ${x}, ${z}`).toBe(true);
    }
    expect(tops).toBeGreaterThan(1);
  });
});
