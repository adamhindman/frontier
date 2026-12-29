import { Color, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { FLOOR } from './boneShapes';
import { headland } from './waterfall';
import { buildFall } from './waterfallShapes';
import { randomFrom } from './landmarks';
import { Solids, turn } from './solids';
import { createTerrain } from './terrain';
import { APART, COLUMNS, OPEN_SEA, WONDERS, WONDER_KINDS, Wonders, isLivedIn, piecesOf, sway, type ShapeId, type Wonder } from './wonders';
import { SHAPE_VARIANTS, footOf, wonderModel } from './wonderShapes';

const SEEDS = ['a1', 'b2', 'expedition-1'], HALF = 2500; // tiles each way
const worlds = SEEDS.map(seed => {
  const land = createTerrain(seed), wonders = new Wonders(land, seed);
  return { seed, land, wonders, all: wonders.near(0, 0, HALF * 1.42).filter(w => Math.abs(w.x) < HALF && Math.abs(w.y) < HALF) };
});

describe('where rare sights are', () => {
  it('is the same for the same seed, whichever way you come', () => {
    const { seed, land, all } = worlds[0], again = new Wonders(land, seed);
    for (const w of all.slice(0, 12).reverse()) expect(again.near(w.x, w.y, 1)).toEqual([w]);
  });

  it('has you meet no more than one in every two stages, on average', () => {
    const TWO_STAGES = 900, rand = randomFrom('walks');
    for (const { all } of worlds) {
      let met = 0;
      const walks = 1500, from = () => (rand() - 0.5) * 2 * (HALF - TWO_STAGES);
      for (let i = 0; i < walks; i++) {
        const x = from(), y = from(), a = rand() * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
        for (const w of all) {
          const along = Math.min(TWO_STAGES, Math.max(0, (w.x - x) * dx + (w.y - y) * dy));
          if (Math.hypot(w.x - x - dx * along, w.y - y - dy * along) < WONDERS[w.kind].notice) met++;
        }
      }
      expect(met / walks).toBeLessThan(1);
      expect(met / walks).toBeGreaterThan(0.3);
    }
  });

  it('keeps them apart, and has every kind somewhere', () => {
    for (const { all } of worlds) all.forEach((w, i) => { for (const o of all.slice(i + 1)) expect(Math.hypot(w.x - o.x, w.y - o.y)).toBeGreaterThanOrEqual(APART); });
    expect(new Set(worlds.flatMap(w => w.all.map(o => o.kind))).size).toBe(WONDER_KINDS.length);
  });

  it('keeps off what it is told to', () => {
    const { seed, land, all } = worlds[0], w = all[0];
    const avoiding = new Wonders(land, seed, (x, y, r) => Math.hypot(x - w.x, y - w.y) < r + 60);
    for (const o of avoiding.near(w.x, w.y, 120)) expect(Math.hypot(o.x - w.x, o.y - w.y)).toBeGreaterThanOrEqual(60 + WONDERS[o.kind].radius);
  });
});

describe('what they stand on', () => {
  const each = (kind: string, check: (w: Wonder, land: (typeof worlds)[number]['land']) => void) => { for (const { all, land } of worlds) for (const w of all) if (w.kind === kind) check(w, land); };

  it('is dry land, but for sea stacks', () => {
    for (const { all, land } of worlds) for (const w of all) for (const p of piecesOf(land, w)) {
      if (p.shape === 'stack') expect(land.sample(p.x, p.y).wet).toBeGreaterThan(0);
      else if (p.shape !== 'falls') expect(land.sample(p.x, p.y).wet).toBeLessThan(0);
    }
  });

  it('is open sea behind the stacks, as you look from the shore', () => {
    each('stacks', (w, land) => {
      const out = (d: number, turned = 0) => land.sample(w.x - Math.sin(w.rot + turned) * d, w.y - Math.cos(w.rot + turned) * d).wet;
      expect(Math.min(...Array.from({ length: 13 }, (_, i) => out(-6 - i * 2)))).toBeLessThan(0); // the shore's the way they face
      for (const turned of [-0.5, 0, 0.5]) for (let d = 6; d <= OPEN_SEA.far; d += 6) expect(out(d, turned * OPEN_SEA.wide), `${w.id}, ${d} out`).toBeGreaterThanOrEqual(0);
    });
  });

  it('lands waterfalls in water, from a headland that runs out of the hill behind', () => {
    each('falls', (w, land) => {
      const h = headland(land, w), { lands } = buildFall(h, w.id, () => new Color());
      const [, up, v] = lands[lands.length - 1], [x, z] = turn(0, v, w.rot);
      expect(land.sample(w.x + x / 6, w.y + z / 6).wet).toBeGreaterThan(0);
      expect(up).toBe(0);
      expect(h.top(0, h.edge - 1)!.y).toBeGreaterThan(h.high - 2);
      // Going back from its edge you come to the hill without a drop or a wall, and to either side it's sunk into the ground.
      for (const u of [-10, -5, 5, 10]) for (let back = h.edge - 3, last = h.top(u, back)!.y; back > -45; back -= 0.5) {
        const y = Math.max(h.ground(u, back), h.top(u, back)?.y ?? -Infinity);
        expect(Math.abs(y - last), `${w.id} at ${u}, ${back}`).toBeLessThan(Math.max(0.6, Math.abs(h.ground(u, back) - h.ground(u, back + 0.5)) + 0.1)); // no steeper than the hill, if that's steep
        last = y;
      }
      for (const u of [-53, 53]) for (let at = -40; at < 30; at += 2) expect(h.top(u, at)?.y ?? -99).toBeLessThan(h.ground(u, at) + 1);
    });
  });

  it('has no holes in the tops of mesas and buttes, where all sides meet', () => {
    for (const shape of ['mesa', 'butte'] as const) for (let v = 0; v < SHAPE_VARIANTS[shape]; v++) {
      const { hill } = wonderModel(shape, v), round = Array.from({ length: 64 }, (_, i) => hill!.top(Math.cos(i / 10.2) * 0.01, Math.sin(i / 10.2) * 0.01)!);
      expect(Math.max(...round) - Math.min(...round)).toBeLessThan(0.02);
    }
  });

  it('lets a cliff of columns into a slope that climbs as high behind it', () => {
    each('columns', (w, land) => {
      const out = (d: number) => land.sample(w.x + Math.sin(w.rot) * d / 6, w.y + Math.cos(w.rot) * d / 6).height;
      expect(out(-COLUMNS.back) - out(COLUMNS.front)).toBeGreaterThanOrEqual(COLUMNS.heights[w.variant]);
    });
  });

  it('fills a grove with giants, none inside another', () => {
    each('giants', (w, land) => {
      const trees = piecesOf(land, w).filter(p => p.shape === 'giant' || p.shape === 'hollow');
      expect(trees.length).toBeGreaterThan(25);
      trees.forEach((t, i) => { for (const o of trees.slice(i + 1)) expect(Math.hypot(t.x - o.x, t.y - o.y) * 6).toBeGreaterThan(12); });
    });
  });

  // The parts of a model that aren't joined to one another: the box round each, and its lowest corner.
  interface Part { lo: number[]; hi: number[]; low: number[] }
  const parts = new Map<string, Part[]>();
  const partsOf = (key: string, geometry: () => BufferGeometry): Part[] => {
    let found = parts.get(key);
    if (found) return found;
    const { array } = geometry().getAttribute('position'), n = array.length / 9, group = Array.from({ length: n }, (_, i) => i), corners = new Map<string, number>();
    const root = (i: number): number => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
    for (let v = 0; v < n * 3; v++) {
      const at = [0, 1, 2].map(k => array[v * 3 + k].toFixed(3)).join(), t = Math.floor(v / 3), other = corners.get(at);
      if (other === undefined) corners.set(at, t); else group[root(t)] = root(other);
    }
    const byRoot = new Map<number, Part>();
    for (let v = 0; v < n * 3; v++) {
      const r = root(Math.floor(v / 3)), p = [array[v * 3], array[v * 3 + 1], array[v * 3 + 2]];
      if (!byRoot.has(r)) byRoot.set(r, { lo: [...p], hi: [...p], low: p });
      const part = byRoot.get(r)!;
      for (let k = 0; k < 3; k++) { part.lo[k] = Math.min(part.lo[k], p[k]); part.hi[k] = Math.max(part.hi[k], p[k]); }
      if (p[1] < part.low[1]) part.low = p;
    }
    parts.set(key, found = [...byRoot.values()]);
    return found;
  };

  it('has nothing hanging in the air', () => {
    const hanging: string[] = [];
    for (const { all, land, seed } of worlds) for (const w of all) for (const p of piecesOf(land, w)) {
      const [fx, fz] = footOf(p), foot = land.sample(p.x + fx / 6, p.y + fz / 6), base = p.shape === 'stack' || p.shape === 'falls' ? foot.waterLevel : foot.height;
      const isHeld = (part: Part) => {
        const [x, z] = turn(part.low[0] * p.size, part.low[2] * p.size, p.rot);
        return base + part.low[1] * p.size <= land.sample(p.x + x / 6, p.y + z / 6).height + 0.05;
      };
      // Held up by the ground, or by something that is.
      const held: Part[] = [];
      const all = p.shape === 'falls' ? partsOf(`${seed} ${w.id}`, () => buildFall(headland(land, w), w.id, () => new Color()).rock) : partsOf(`${p.shape}:${p.variant}`, () => wonderModel(p.shape, p.variant).geometry);
      let loose = all.filter(part => !isHeld(part) || !held.push(part));
      for (let i = 0; i < held.length && loose.length; i++) loose = loose.filter(part => [0, 1, 2].some(k => part.lo[k] > held[i].hi[k] || part.hi[k] < held[i].lo[k]) || !held.push(part));
      if (loose.length) hanging.push(`${loose.length} of ${p.shape}:${p.variant} at ${seed} ${w.id}`);
    }
    expect(hanging).toEqual([]);
  });

  it('keeps the ground from coming up through the floors of houses in the bones, or falling away from their doors', () => {
    for (const { all, land } of worlds) for (const w of all) for (const p of piecesOf(land, w)) {
      if (p.shape !== 'bonehut' && !(p.shape === 'whalechest' && p.variant === 1)) continue;
      const [mid, half, door] = p.shape === 'bonehut' ? [0, 1.8, 2.9] : [-7, 2.6, -3], base = land.sample(p.x, p.y).height;
      const up = (right: number, out: number) => { const [x, z] = turn(right, out, p.rot); return land.sample(p.x + x / 6, p.y + z / 6).height - base; };
      for (const right of [-half, 0, half]) for (const out of [-half, 0, half]) expect(up(right, mid + out), w.id).toBeLessThan(FLOOR);
      expect(FLOOR - up(0, door), w.id).toBeLessThan(0.65); // as high as you can step
    }
  });

  it('sways the ground only within its radius', () => {
    const w = worlds[0].all[0], { radius } = WONDERS[w.kind];
    expect(sway(w, w.x, w.y)).toBe(1);
    expect(sway(w, w.x + radius + 0.1, w.y)).toBe(0);
  });
});

describe('on foot', () => {
  // Walks from every side towards the middle, as move() does, going round what's in the way. True if you get up.
  const climbs = (variant: number) => {
    const { hill, solid } = wonderModel('mesa', variant), solids = new Solids(), top = hill!.top(0, 0)!, BODY = 0.3, STEP = 0.08;
    solids.add('mesa', 0, 0, solid.map(b => ({ rot: 0, ...b })), [], { x: 0, z: 0, ...hill! });
    const floor = (x: number, z: number, feet: number) => Math.max(0, solids.floorAt(x, z, feet) ?? 0);
    let ways = 0;
    for (let i = 0; i < 240; i++) {
      const a = i / 240 * Math.PI * 2;
      let r = hill!.radius + 2, feet = 0;
      while (r > 5) {
        const x = Math.cos(a) * (r - STEP), z = Math.sin(a) * (r - STEP);
        if (solids.blocked(x, z, feet, BODY)) break;
        r -= STEP; feet = floor(x, z, feet);
      }
      if (r <= 5 && feet > top - 2) ways++;
    }
    return ways;
  };
  it('gets you up every mesa, but only by the way there is', () => {
    for (let v = 0; v < SHAPE_VARIANTS.mesa; v++) {
      const ways = climbs(v);
      expect(ways, `mesa ${v}`).toBeGreaterThan(0);
      expect(ways, `mesa ${v}`).toBeLessThan(24); // a tenth of the way round
    }
  });

  it('has a hollow tree you can walk into', () => {
    const solids = new Solids();
    solids.add('hollow', 0, 0, wonderModel('hollow', 0).solid.map(b => ({ rot: 0, ...b })));
    for (let z = 8; z >= 0; z -= 0.1) expect(solids.blocked(0, z, 0)).toBe(false);
    expect(solids.blocked(3.4, 0, 0)).toBe(true);
  });

  it('has bones somebody lived in, but not everywhere, with a way into each house', () => {
    const bones = worlds.flatMap(w => w.all).filter(w => w.kind === 'whale' || w.kind === 'mammoths');
    for (const kind of ['whale', 'mammoths']) expect(new Set(bones.filter(w => w.kind === kind).map(isLivedIn)).size, kind).toBe(2);
    // Down the middle of the whale's ribs to the door and in, or straight in at the hut's.
    for (const [shape, variant, from, to] of [['whalechest', 1, 14, -8], ['whalechest', 0, 14, -14], ['bonehut', 0, 6, 1]] as const) {
      const solids = new Solids();
      solids.add('it', 0, 0, wonderModel(shape, variant).solid.map(b => ({ rot: 0, ...b })));
      let x = 0, feet = 0;
      for (let z: number = from; z >= to; z -= 0.1) {
        if (shape === 'whalechest' && variant === 1 && z < -4.5) x = Math.min(0.85, x + 0.1); // round the hearth
        expect(solids.blocked(x, z, feet), `${shape} ${variant} at ${z}`).toBe(false);
        feet = Math.max(0, solids.floorAt(x, z, feet) ?? 0);
      }
    }
  });

  it('stops you at everything else', () => {
    const lone: ShapeId[] = ['giant', 'butte', 'hoodoo', 'tor', 'stack', 'mammoth', 'mammothskull', 'whalejoint'];
    for (const shape of lone) for (let v = 0; v < SHAPE_VARIANTS[shape]; v++) {
      const { solid, hill } = wonderModel(shape, v), solids = new Solids();
      solids.add('it', 0, 0, solid.map(b => ({ rot: 0, ...b })), [], hill && { x: 0, z: 0, ...hill });
      expect(solids.blocked(0, 0, 0), `${shape} ${v}`).toBe(true);
    }
  });

  it('has every model whole', () => {
    for (const [shape, variants] of Object.entries(SHAPE_VARIANTS) as [ShapeId, number][]) for (let v = 0; v < variants; v++) {
      const { array } = wonderModel(shape, v).geometry.getAttribute('position');
      expect(array.every(Number.isFinite), `${shape} ${v}`).toBe(true);
    }
  });
});
