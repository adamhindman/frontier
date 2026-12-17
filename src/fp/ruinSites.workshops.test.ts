import { describe, it, expect } from 'vitest';
import { testCarvings, walkAll, walks } from './ruinWalks';

describe('workshops', () => {
  testCarvings('workshops');

  it.each(walks)('let you walk to every carving, through both sheds and into a broken kiln (seed %s, %s ground)', (seed, name) => {
    const { up } = walkAll('workshops', seed, name);
    expect(up(0, -5, -1), 'the yard').toBe(true);
    // The sheds are on one side and the kilns on the other, either way round.
    const ways = [-1, 1].map(s => ({
      sheds: [[15, -20], [15, -10], [15, 0], [28, -18], [28, -8], [28, 2]].every(([x, z]) => up(s * x, z, -1)),
      kiln: [-21, -12, -3, 6].some(z => up(-s * 13.5, z, -1)),
    }));
    expect(ways.some(w => w.sheds && w.kiln), JSON.stringify(ways)).toBe(true);
  });
});
