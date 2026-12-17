import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RUIN_KINDS, ruinKind, siteRandom, type RuinKind } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Solids, turn, type Block } from './solids';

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
      const feet = solids.floorAt(stand.x, stand.z, p.position.y) ?? 10 + sites.raised(stand.x, stand.z);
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

  // Everywhere you could walk to from outside, climbing steps and dropping off
  // ledges: for each half-metre square, the heights your feet could be at.
  function explore(blocks: Block[], ground: (x: number, z: number) => number) {
    const STEP = 0.5, R = 56, n = (2 * R) / STEP, CELL = 4;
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

  const grounds = {
    level: () => 10, sloping: (x: number, z: number) => 30 + x * 0.12 - z * 0.08,
    hilly: (x: number, z: number) => 30 + 5 * Math.sin(x / 14) + 4 * Math.cos(z / 11),
  };
  const walks = (['level', 'sloping'] as const).flatMap(g => ['a', 'b', 'c', 'd', 's38'].map(seed => [seed, g] as const));
  // Builds a site, walks all over it, and checks every carving can be stood
  // before. up says whether you can get to a spot, in the site's own
  // coordinates, more than so far above the bare ground.
  function walkAll(kind: RuinKind, seed: string, name: keyof typeof grounds, carvings = 12) {
    const bare = grounds[name], solids = new Solids(), sites = new RuinSites(seed, solids);
    let blocks: Block[] = [];
    solids.add = (_id, _x, _z, all) => { blocks = all; };
    sites.sync([{ id: 'ruins_0', tile: { tileX: 0, tileY: 0 }, isCapital: false, carvings, kind }], 6, bare);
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

  // Hills bury the foot of one wall and leave another hanging over your head.
  it.each(RUIN_KINDS.flatMap(kind => ['a', 'b', 'c'].map(seed => [kind, seed] as const)))(
    'puts every carving where you can get to it in a %s among hills (seed %s)', (kind, seed) => { walkAll(kind, seed, 'hilly', 9); }); // as many as any has, and an artifact

  it.each(walks)('lets you walk to every carving among the tombs, into the great one and over the mounds (seed %s, %s ground)', (seed, name) => {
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

  it.each(walks)('lets you walk to every carving in a villa, round its court and rooms and up to its hall and garden pavilion (seed %s, %s ground)', (seed, name) => {
    const { up } = walkAll('villa', seed, name);
    expect(up(0, -10.5, -1), 'the court').toBe(true);
    expect(up(0, -31, 0.2), 'the hall').toBe(true);
    for (const x of [-13, 13]) for (const z of [-29, -22.5, -16, -9.5, -3]) {
      expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => up(x + dx, z + dz, -1)), `the room at ${x}, ${z}`).toBe(true);
    }
    expect([-34.5, 34.5].some(x => up(x, -16, 1.5)), 'the garden pavilion').toBe(true);
    expect([-27, 27].some(x => up(x, -11, -1)), 'the baths').toBe(true);
  });

  it.each(walks)('lets you walk to every carving among the workshops, through both sheds and into a broken kiln (seed %s, %s ground)', (seed, name) => {
    const { up } = walkAll('workshops', seed, name);
    expect(up(0, -5, -1), 'the yard').toBe(true);
    // The sheds are on one side and the kilns on the other, either way round.
    const ways = [-1, 1].map(s => ({
      sheds: [[15, -20], [15, -10], [15, 0], [28, -18], [28, -8], [28, 2]].every(([x, z]) => up(s * x, z, -1)),
      kiln: [-21, -12, -3, 6].some(z => up(-s * 13.5, z, -1)),
    }));
    expect(ways.some(w => w.sheds && w.kiln), JSON.stringify(ways)).toBe(true);
  });

  it.each(walks)(
    'lets you walk to every carving in a fortress, round its walls and up its keep (seed %s, %s ground)', (seed, name) => {
      const { up } = walkAll('fortress', seed, name);
      // High places: the corner rooms that still stand, and the keep's upper floor.
      expect([[-30, -30], [30, -30], [-30, 30], [30, 30]].filter(([x, z]) => up(x, z, 5)).length).toBeGreaterThanOrEqual(3);
      expect(up(0, -17.5, 4)).toBe(true);
      expect(up(0, 5, -1)).toBe(true); // the yard
    });

  it('builds each kind of ruins somewhere', () => {
    const kinds = new Set(Array.from({ length: 40 }, (_, i) => ruinKind(`world-${i}`, 'ruins_0')));
    expect([...kinds].sort()).toEqual([...RUIN_KINDS].sort());
  });

  it('makes each kind about as common as the others', () => {
    const counts = new Map<string, number>(), N = 2000;
    for (let i = 0; i < N; i++) { const k = ruinKind(`world-${i}`, 'ruins_1'); counts.set(k, (counts.get(k) ?? 0) + 1); }
    for (const k of RUIN_KINDS) expect(counts.get(k)! / N * RUIN_KINDS.length, k).toBeCloseTo(1, 0);
  });
});
