// For the tests of ruins, which are split up by kind (ruinSites.*.test.ts) so
// they run side by side: walking all over a site, and what must hold for the
// carvings of every kind.

import { expect, it } from 'vitest';
import * as THREE from 'three';
import { siteRandom, type RuinKind } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Solids, turn, type Block } from './solids';

export const grounds = {
  level: () => 10, sloping: (x: number, z: number) => 30 + x * 0.12 - z * 0.08,
  hilly: (x: number, z: number) => 30 + 5 * Math.sin(x / 14) + 4 * Math.cos(z / 11),
};

// Seeds and grounds to walk each kind on. s38 once had a tower you couldn't get to.
export const walks = (['level', 'sloping'] as const).flatMap(g => ['a', 'b', 'c', 'd', 's38'].map(seed => [seed, g] as const));

// Everywhere you could walk to from outside, climbing steps and dropping off
// ledges: for each half-metre square, the heights your feet could be at.
function explore(blocks: Block[], ground: (x: number, z: number) => number) {
  const STEP = 0.5, R = 63, n = (2 * R) / STEP, CELL = 4; // R: out past the corners of a town's wall
  // The blocks near each small square, so as not to look through them all every step.
  const cells = new Map<string, Solids>();
  const near = (x: number, z: number) => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = `${i},${j}`;
    let s = cells.get(key);
    if (!s) {
      const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL;
      s = new Solids();
      s.add(key, cx, cz, blocks.filter(b => Math.hypot(b.x - cx, b.z - cz) < CELL + (b.w + b.d) / 2));
      cells.set(key, s);
    }
    return s;
  };
  const seen = new Map<number, number[]>(), queue: [number, number][] = [[0, ground(-R, -R)]];
  seen.set(0, [queue[0][1]]);
  while (queue.length) {
    const [c, feet] = queue.pop()!, i = c % n, j = Math.floor(c / n);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, k = b * n + a;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      // In short paces, so as to climb one stair at a time.
      let next: number | null = feet;
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const x = (i + di * t) * STEP - R, z = (j + dj * t) * STEP - R;
        const solids = near(x, z);
        if (solids.blocked(x, z, next)) { next = null; break; }
        next = Math.max(ground(x, z), solids.floorAt(x, z, next) ?? -Infinity);
      }
      if (next === null) continue;
      const height = next, known = seen.get(k) ?? [];
      if (known.some(h => Math.abs(h - height) < 0.3)) continue;
      seen.set(k, [...known, height]);
      queue.push([k, height]);
    }
  }
  return (x: number, z: number) => seen.get(Math.round((z + R) / STEP) * n + Math.round((x + R) / STEP)) ?? [];
}

// Builds a site, walks all over it, and checks every carving can be stood
// before. up says whether you can get to a spot, in the site's own
// coordinates, more than so far above the bare ground.
export function walkAll(kind: RuinKind, seed: string, name: keyof typeof grounds, carvings = 12) {
  const bare = grounds[name], solids = new Solids(), sites = new RuinSites(seed, solids);
  let blocks: Block[] = [];
  solids.add = (_id, _x, _z, all) => { blocks = all; };
  sites.sync([{ id: 'ruins_0', tile: { tileX: 0, tileY: 0 }, carvings, kind }], 6, bare);
  const heights = explore(blocks, (x, z) => bare(x, z) + sites.raised(x, z));
  expect(sites.carvingsOf('ruins_0')).toHaveLength(carvings);
  for (const p of sites.carvingsOf('ruins_0')) {
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quaternion), flat = out.y > 0.9;
    const reached = [0, 1, 2, 3, 4, 5, 6, 7].some(i => {
      const d = 1.2, x = p.position.x + (flat ? Math.cos(i) * 1.6 : out.x * d + Math.cos(i) * 0.4), z = p.position.z + (flat ? Math.sin(i) * 1.6 : out.z * d + Math.sin(i) * 0.4);
      return heights(x, z).some(h => Math.abs(p.position.y - h - 1.2) < 0.9);
    });
    expect(reached, `stage ${p.userData.stage} at ${p.position.toArray().map(v => v.toFixed(1))}`).toBe(true);
  }
  const facing = siteRandom(seed, 'ruins_0')() * Math.PI * 2;
  const up = (x: number, z: number, above: number) => { const [wx, wz] = turn(x, z, facing); return heights(wx, wz).some(h => h > bare(wx, wz) + above); };
  return { sites, heights, up };
}

// The tests of carvings that every kind must pass. Call it in each kind's file.
export function testCarvings(kind: RuinKind) {
  it.each(['a', 'b', 'c', 'd', 'e', 'f'])('hides carvings in open places you can stand before, spread out (seed %s)', seed => {
    const solids = new Solids(), sites = new RuinSites(seed, solids);
    sites.sync([{ id: 'ruins_0', tile: { tileX: 0, tileY: 0 }, carvings: 5, artifact: 'night_lenses', kind }], 6, () => 10);
    const panels = sites.carvingsOf('ruins_0');
    expect(panels.map(p => p.userData.stage)).toEqual([0, 1, 2, 3, 4]);
    for (const p of panels) {
      // Room to stand in front, with the panel at about eye height or below.
      const out = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quaternion);
      const stand = p.position.clone().addScaledVector(out, 0.8);
      const feet = solids.floorAt(stand.x, stand.z, p.position.y) ?? 10 + sites.raised(stand.x, stand.z);
      if (out.y < 0.9) expect(solids.blocked(stand.x, stand.z, feet), `stage ${p.userData.stage}`).toBe(false);
      expect(p.position.y - feet).toBeLessThan(2);
    }
    const apart = panels.flatMap((a, i) => panels.slice(i + 1).map(b => a.position.distanceTo(b.position)));
    expect(Math.min(...apart)).toBeGreaterThan(5);
    expect(sites.artifactOf('ruins_0')).not.toBeNull();
  });

  // Hills bury the foot of one wall and leave another hanging over your head.
  it.each(['a', 'b', 'c'])('puts every carving where you can get to it among hills (seed %s)', seed => {
    walkAll(kind, seed, 'hilly', 9); // as many as any has, and an artifact
  });
}
