import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RUIN_KINDS, ruinKind } from './ruinKinds';
import { RuinSites } from './ruinSites';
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

describe('RuinSites', () => {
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

  it('is identical each time it is built', () => {
    const peak = () => {
      const s = new RuinSites('seed', new Solids());
      s.sync([{ id: 'ruins_0', tile: { tileX: 3, tileY: 4 }, isCapital: false }], 6, () => 0);
      return s.peak('ruins_0');
    };
    expect(peak()).toEqual(peak());
  });

  const kindsAndSeeds = RUIN_KINDS.flatMap(kind => ['a', 'b', 'c', 'd', 'e', 'f'].map(seed => [kind, seed] as const));
  it.each(kindsAndSeeds)('hides carvings in a %s in open places you can stand before, spread out (seed %s)', (kind, seed) => {
    const solids = new Solids(), sites = new RuinSites(seed, solids);
    sites.sync([{ id: 'ruins_0', tile: { tileX: 0, tileY: 0 }, isCapital: false, carvings: 5, artifact: 'night_boots', kind }], 6, () => 10);
    const panels = sites.carvingsOf('ruins_0');
    expect(panels.map(p => p.userData.stage)).toEqual([0, 1, 2, 3, 4]);
    for (const p of panels) {
      // Room to stand in front, with the panel at about eye height or below.
      const out = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quaternion);
      const stand = p.position.clone().addScaledVector(out, 0.8);
      const feet = solids.floorAt(stand.x, stand.z, p.position.y) ?? 10;
      if (out.y < 0.9) expect(solids.blocked(stand.x, stand.z, feet), `stage ${p.userData.stage}`).toBe(false);
      expect(p.position.y - feet).toBeLessThan(2);
    }
    const apart = panels.flatMap((a, i) => panels.slice(i + 1).map(b => a.position.distanceTo(b.position)));
    expect(Math.min(...apart)).toBeGreaterThan(5);
    expect(sites.artifactOf('ruins_0')).not.toBeNull();
  });

  it.each(['a', 'b', 'c'])('has a way in from outside a town to its forum (seed %s)', seed => {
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

  it('builds each kind of ruins somewhere', () => {
    const kinds = new Set(Array.from({ length: 40 }, (_, i) => ruinKind(`world-${i}`, 'ruins_0')));
    expect([...kinds].sort()).toEqual([...RUIN_KINDS].sort());
  });
});
