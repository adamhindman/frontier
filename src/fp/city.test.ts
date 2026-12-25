import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { City } from './city';
import { INSCRIPTIONS, MESSAGE, lineWidth, strokesOf } from './cityInscriptions';
import { AVENUE, CityGround, GROUNDS, STAIR, STREETS, WALL, cityFacing, cornerOf, fromWall, into, outOf, planCity, type Lot } from './cityPlan';
import { Journey } from './journey';
import { createStats } from '../playerStats';
import { Solids } from './solids';
import { METRES_PER_TILE, createTerrain, findStart } from './terrain';

const SEEDS = ['a', 'b', 'c', 'expedition-1'];
// Where to come upon each of the wonders, and within how many metres.
const SIGHTS: Record<string, [x: number, z: number, r: number]> = {
  avenue: [0, 84, 9], doorway: [-8, 61, 7], colossus: [4, 26, 9], ship: [50, 50, 13], map: [-44, 18, 7], orrery: [-49, -14, 9],
  observatory: [0, -34, 12], twelve: [-47, -62, 8], coil: [58, -40, 13], theatre: [54, -2, 9], 'north gate': [0, -80, 11],
};

describe.each(SEEDS)('the plan of the City (seed %s)', seed => {
  const plan = planCity(seed);
  const corners = (l: Lot) => { const side = Math.abs(Math.sin(l.facing)) > 0.5, w = side ? l.d : l.w, d = side ? l.w : l.d; return { x0: l.x - w / 2, x1: l.x + w / 2, z0: l.z - d / 2, z1: l.z + d / 2 }; };

  it('is the same each time', () => { expect(planCity(seed)).toEqual(plan); });

  it('has a good many houses, none in another, in a street or in the wall', () => {
    expect(plan.lots.length).toBeGreaterThan(40);
    const boxes = plan.lots.map(corners);
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) expect(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1).toBe(false);
      for (const s of STREETS) expect(a.x0 < s.x + s.w / 2 && s.x - s.w / 2 < a.x1 && a.z0 < s.z + s.d / 2 && s.z - s.d / 2 < a.z1).toBe(false);
      for (const x of [a.x0, a.x1]) for (const z of [a.z0, a.z1]) expect(fromWall(x, z)).toBeLessThan(-3);
    });
  });

  it('has nothing growing in the way down the avenue', () => {
    for (const t of plan.trees) expect(Math.abs(t.x) < 3 && t.z > AVENUE.z0 && t.z < AVENUE.z1).toBe(false);
  });
});

describe('what’s written in the City', () => {
  it('fits on its tablets', () => {
    for (const [text, high] of MESSAGE.cut) expect(lineWidth(text, high)).toBeLessThan(MESSAGE.w - 0.17);
    for (const { title, cut, w, h } of INSCRIPTIONS) {
      for (const [text, high] of cut) expect(lineWidth(text, high), title).toBeLessThan(w * 0.95);
      expect(cut.reduce((t, [, high]) => t + high, 0), title).toBeLessThan(h * 0.8);
    }
  });

  it('has a letter of its own for each of ours, and for each numeral', () => {
    const shapes = [...'abcdefghijklmnopqrstuvwxyz0123456789'].map(c => JSON.stringify(strokesOf(c, 1).sort((a, b) => a.x - b.x || a.y - b.y || a.w - b.w)));
    expect(new Set(shapes).size).toBe(36);
  });
});

it('turns between its own frame and the world’s and back', () => {
  const [x, z] = outOf(500, -300, 0.7, 12, 34), [a, b] = into(500, -300, 0.7, x, z);
  expect(a).toBeCloseTo(12); expect(b).toBeCloseTo(34);
});

it('faces its gate the way you come', () => {
  const facing = cityFacing({ tileX: 10, tileY: 10 }, { tileX: 60, tileY: 10 }), [x, z] = outOf(0, 0, facing, 0, 1);
  expect(x).toBeCloseTo(1); expect(z).toBeCloseTo(0);
});

// Walks all over it from outside the south gate, on a grid, stepping up and down as you can.
describe.each(['a', 'b', 'expedition-1'])('walking about the City (seed %s)', seed => {
  const STEP = 0.5, R = 128, n = 2 * R / STEP;
  const highest = new Map<number, number[]>(); // floors reached, by cell
  let boxes = 0, city: City;
  const traps: string[] = []; // spots you can get to but not back from
  beforeAll(() => {
    const solids = new Solids();
    city = new City(seed, 0, 0, 0, 0, { warm: true, species: ['oak', 'birch'] }, solids);
    city.update(0, 0, 0, Infinity);
    boxes = city.group.children.length;
    const cell = (x: number, z: number) => Math.round((x + R) / STEP) * n + Math.round((z + R) / STEP);
    const queue: [number, number, number][] = [[0, 124, 0]];
    highest.set(cell(0, 124), [0]);
    const at = new Map<string, number>([[`${cell(0, 124)}:0.00`, 0]]), cameFrom: number[][] = [[]];
    for (let i = 0; i < queue.length; i++) {
      const [x, z, feet] = queue[i], against = solids.blocked(x, z, feet); // just dropped off something, as in main.ts
      for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
        const nx = x + dx, nz = z + dz, key = cell(nx, nz), been = highest.get(key) ?? [];
        if (Math.abs(nx) >= R - 1 || Math.abs(nz) >= R - 1 || solids.blocked(nx, nz, feet, against ? 0 : undefined)) continue;
        const floor = Math.max(0, solids.floorAt(nx, nz, feet) ?? 0), id = `${key}:${floor.toFixed(2)}`, known = at.get(id);
        if (known !== undefined) { cameFrom[known].push(i); continue; }
        at.set(id, queue.length);
        cameFrom.push([i]);
        highest.set(key, [...been, floor]);
        queue.push([nx, nz, floor]);
      }
    }
    // Back the way you came from the start: whatever isn't met can't get out. Chinks too
    // narrow to stand in don't count, as you're let out of those (`wedged` in main.ts).
    const out = new Set([0]);
    for (const i of out) for (const j of cameFrom[i]) out.add(j);
    queue.forEach(([x, z, floor], i) => { if (!out.has(i) && !solids.blocked(x, z, floor)) traps.push(`${x},${z} at ${floor.toFixed(1)}`); });
  }, 60_000);
  const reached = (x: number, z: number, r: number) => {
    const found: { x: number; z: number; floor: number }[] = [];
    for (const [key, floors] of highest) {
      const px = Math.floor(key / n) * STEP - R, pz = key % n * STEP - R;
      if (Math.hypot(px - x, pz - z) < r) for (const floor of floors) found.push({ x: px, z: pz, floor });
    }
    return found;
  };

  it('is built', () => { expect(boxes).toBeGreaterThan(20); });

  it('has nowhere you can get into and not out of', () => { expect(traps).toEqual([]); });

  it.each(Object.entries(SIGHTS))('lets you come upon the %s', (_, [x, z, r]) => {
    expect(reached(x, z, r).length).toBeGreaterThan(20);
  });

  it.each(INSCRIPTIONS.map(i => [i.title, i] as const))('lets you read what’s cut for %s', (_, i) => {
    const at = new THREE.Vector3(i.x, i.y, i.z), readers = reached(i.x, i.z, 3.5).filter(p => {
      const eye = new THREE.Vector3(p.x, p.floor + 1.65, p.z);
      return city.inscriptionUnder(new THREE.Ray(eye, at.clone().sub(eye).normalize()), 4) === i;
    });
    expect(readers.length).toBeGreaterThan(5);
  });

  it('lets you stand on the observatory’s floor', () => {
    expect(reached(0, -38, 12).filter(p => p.floor > 2 && p.floor < 3).length).toBeGreaterThan(100);
  });

  it('lets you up onto the wall by its stair', () => {
    const a = cornerOf(STAIR - 1), b = cornerOf(STAIR), up = reached((a.x + b.x) / 2, (a.z + b.z) / 2, 22).filter(p => p.floor > 5 && Math.abs(fromWall(p.x, p.z)) < 3);
    expect(up.length).toBeGreaterThan(10);
  });

  it('lets you out through the north gate', () => {
    // Every half metre through it, with room for more than one abreast.
    for (let z = -WALL - 3; z <= -WALL + 5; z += 0.5) expect(reached(0, z, 1.6).filter(p => Math.abs(p.z - z) < 0.1 && p.floor < 1.5).length, `${z}`).toBeGreaterThanOrEqual(5);
  });

  it('lets you read what’s painted beside it, and only in the first city', () => {
    const at = new THREE.Vector3(MESSAGE.x, 2.2, MESSAGE.z), other = new City(seed, 0, 0, 0, 0, { warm: true, species: ['oak'] }, new Solids(), false);
    other.isBuilt = true;
    const reading = (c: City) => reached(MESSAGE.x, MESSAGE.z, 3.5).filter(p => {
      const eye = new THREE.Vector3(p.x, p.floor + 1.65, p.z);
      return c.inscriptionUnder(new THREE.Ray(eye, at.clone().sub(eye).normalize()), 4) === MESSAGE;
    }).length;
    expect(reading(city)).toBeGreaterThan(20);
    expect(reading(other)).toBe(0);
  });
});

describe('the ground each city stands on', () => {
  const worlds = new Map<string, { land: ReturnType<typeof createTerrain>; journey: Journey }>(); // slow to plan, and only looked at
  const worldOf = (seed: string) => {
    if (!worlds.has(seed)) {
      const land = createTerrain(seed), start = findStart(land);
      worlds.set(seed, { land, journey: new Journey(land, createStats(), seed, { tileX: Math.round(start.x), tileY: Math.round(start.y) }) });
    }
    return worlds.get(seed)!;
  };

  it.each(['expedition-1', 'a', 'b'].flatMap(s => [[s, 0], [s, 1]] as const))('is level, dry and clear of everything else, and joins the land about it (seed %s, city %i)', (seed, which) => {
    const { land, journey } = worldOf(seed), { tileX, tileY } = journey.cities[which].tile, ground = new CityGround(land, tileX, tileY);
    const at = (r: number, a: number) => {
      const x = tileX + Math.cos(a) * r / METRES_PER_TILE, y = tileY + Math.sin(a) * r / METRES_PER_TILE, s = land.sample(x, y), was = s.height;
      ground.ease(x, y, s);
      return { ...s, was };
    };
    for (let a = 0; a < 6.28; a += 0.1) {
      for (let r = 0; r <= GROUNDS; r += 8) {
        const s = at(r, a);
        expect(s.height).toBeCloseTo(ground.level, 5);
        expect(s.wet).toBeLessThan(0);
      }
      expect(at(250, a).height).toBe(at(250, a).was);
      for (let r = GROUNDS; r < 250; r += 2) expect(Math.abs(at(r + 2, a).height - at(r, a).height)).toBeLessThan(6); // no cliffs
    }
    // No directions send you to a stop inside it.
    for (const stop of journey.routes.flatMap(r => r?.stops ?? [])) expect(ground.covers(stop.x, stop.y, 5)).toBe(false);
  }, 60_000);
});
