import { describe, it, expect } from 'vitest';
import { RuinSites } from './ruinSites';
import { Solids } from './solids';

// Walks from outside a site towards its centre the way the player does.
function approach(sites: Solids, angle: number, groundAt: number) {
  let feet = groundAt, highest = feet;
  for (let r = 60; r > 0; r -= 0.25) {
    const x = Math.sin(angle) * r, z = Math.cos(angle) * r;
    if (sites.blocked(x, z, feet)) return { reached: r, highest };
    feet = Math.max(groundAt, sites.floorAt(x, z, feet) ?? -Infinity);
    highest = Math.max(highest, feet);
  }
  return { reached: 0, highest };
}

describe('RuinSites', () => {
  it.each(['ruins_0', 'ruins_1', 'ruins_2', 'capital'])('lets you climb the stairs of %s but not its sides', id => {
    const sites = new Solids();
    new RuinSites('seed', sites).sync([{ id, tile: { tileX: 0, tileY: 0 }, isCapital: id === 'capital' }], 6, () => 10);
    let climbed = 0, stopped = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.04) {
      const { reached, highest } = approach(sites, a, 10);
      if (reached === 0 && highest >= 19) climbed++;
      if (reached > 5) stopped++;
    }
    expect(climbed).toBeGreaterThan(0);
    expect(stopped).toBeGreaterThan(climbed * 3);
  });

  it('is identical each time it is built', () => {
    const peak = () => {
      const s = new RuinSites('seed', new Solids());
      s.sync([{ id: 'ruins_0', tile: { tileX: 3, tileY: 4 }, isCapital: false }], 6, () => 0);
      return s.peak('ruins_0');
    };
    expect(peak()).toEqual(peak());
  });
});
