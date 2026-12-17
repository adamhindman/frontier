import { describe, it, expect } from 'vitest';
import { RuinSites } from './ruinSites';
import { testCarvings } from './ruinWalks';
import { Solids } from './solids';

describe('a town', () => {
  testCarvings('town');

  it.each(['a', 'b', 'c'])('has a way in from outside to its forum (seed %s)', seed => {
    const solids = new Solids();
    new RuinSites(seed, solids).sync([{ id: 'ruins_0', tile: { tileX: 0, tileY: 0 }, isCapital: false, kind: 'town' }], 6, () => 10);
    // Flood fill on a half-metre grid, from the edge of the square round it.
    const STEP = 0.5, R = 140, n = (2 * R) / STEP;
    const seen = new Uint8Array(n * n), queue: number[] = [0];
    seen[0] = 1;
    let nearest = Infinity;
    while (queue.length) {
      const c = queue.pop()!, i = c % n, j = Math.floor(c / n), x = i * STEP - R, z = j * STEP - R;
      nearest = Math.min(nearest, Math.hypot(x, z));
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, k = b * n + a;
        if (a < 0 || b < 0 || a >= n || b >= n || seen[k]) continue;
        seen[k] = 1;
        if (!solids.blocked(a * STEP - R, b * STEP - R, 10)) queue.push(k);
      }
    }
    expect(nearest).toBeLessThan(6);
  });
});
