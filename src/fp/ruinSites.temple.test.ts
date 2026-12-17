import { describe, it, expect } from 'vitest';
import { RuinSites } from './ruinSites';
import { testCarvings } from './ruinWalks';
import { Solids } from './solids';

// Walks from outside a site towards its centre the way the player does.
function approach(sites: Solids, angle: number, groundAt: number, from = 60) {
  let feet = groundAt, highest = feet;
  for (let r = from; r > 0; r -= 0.25) {
    const x = Math.sin(angle) * r, z = Math.cos(angle) * r;
    if (sites.blocked(x, z, feet)) return { reached: r, highest };
    feet = Math.max(groundAt, sites.floorAt(x, z, feet) ?? -Infinity);
    highest = Math.max(highest, feet);
  }
  return { reached: 0, highest };
}

describe('a temple', () => {
  testCarvings('temple');

  it.each(['ruins_0', 'ruins_1', 'ruins_2', 'capital'])('lets you climb the stairs of %s but not its sides', id => {
    const sites = new Solids();
    new RuinSites('seed', sites).sync([{ id, tile: { tileX: 0, tileY: 0 }, isCapital: id === 'capital', kind: 'temple' }], 6, () => 10);
    let climbed = 0, stopped = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.04) {
      const { reached, highest } = approach(sites, a, 10);
      if (reached === 0 && highest >= 19) climbed++;
      if (reached > 5) stopped++;
    }
    expect(climbed).toBeGreaterThan(0);
    expect(stopped).toBeGreaterThan(climbed * 3);
  });
});
