import { describe, it, expect } from 'vitest';
import { BIRDS, Flocks, flockIn, type BirdTerrain, type Flock } from './birds';

// A round lake 720 m across in open grassland, metres = tiles * 6.
const M = 6, LAKE: [number, number, number] = [200, 200, 60]; // tiles: middle and radius
const inLake = (x: number, y: number) => Math.hypot(x - LAKE[0], y - LAKE[1]) < LAKE[2];
const world: BirdTerrain = {
  sample: (x, y) => inLake(x, y)
    ? { height: -2, waterLevel: 1, wet: 1, elev: 0.4, moist: 0.6, lake: 1 }
    : { height: 2, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 },
  biomeOf: s => s.wet > 0 ? 'shallow_water' : 'plains',
  flow: () => ({ x: 0, y: 0, fall: 0 }),
};

// The first flock of a kind about the lake, alone, and a way to move it on.
function flockOf(kind: string) {
  const flocks = new Flocks(world, 'test');
  const k = BIRDS[kind];
  for (let cy = 0; cy < 400 / k.cell; cy++) for (let cx = 0; cx < 400 / k.cell; cx++) {
    const plan = flockIn(world, 'test', kind, cx, cy);
    if (!plan || (k.on === 'water' && Math.hypot(plan.x - LAKE[0], plan.y - LAKE[1]) > LAKE[2] - 25)) continue;
    flocks.update(0, plan.x * M, plan.y * M, M, 1);
    const keep = () => { for (const key of [...flocks.live.keys()]) if (key !== plan.id) flocks.live.delete(key); };
    keep();
    const flock = flocks.live.get(plan.id)!;
    return { flocks, flock, step: (dt: number, px: number, pz: number) => { flocks.update(dt, px, pz, M, 1); keep(); } };
  }
  throw new Error(`no ${kind}`);
}
const nearest = (flock: Flock, px: number, pz: number) => Math.min(...flock.birds.map(b => Math.hypot(b.x - px, b.z - pz)));

describe('birds', () => {
  it('ducks and geese sit on the water, crows and sparrows on dry land', () => {
    let water = 0, land = 0;
    for (const kind of Object.keys(BIRDS)) for (let cy = 0; cy < 30; cy++) for (let cx = 0; cx < 30; cx++) {
      const plan = flockIn(world, 'test', kind, cx, cy);
      if (!plan) continue;
      for (const b of plan.members) {
        const wet = inLake(plan.x + b.dx / M, plan.y + b.dy / M) || inLake(plan.x, plan.y);
        if (BIRDS[kind].on === 'water') { expect(inLake(plan.x, plan.y)).toBe(true); water++; }
        else { expect(inLake(plan.x, plan.y)).toBe(false); land++; }
        void wet;
      }
    }
    expect(water).toBeGreaterThan(10);
    expect(land).toBeGreaterThan(10);
  });

  it('are the same each time; geese go south for the winter', () => {
    expect(flockIn(world, 'test', 'duck', 5, 5)).toEqual(flockIn(world, 'test', 'duck', 5, 5));
    let geese = 0;
    for (let c = 0; c < 400; c++) {
      if (flockIn(world, 'test', 'goose', c % 20, Math.floor(c / 20))) geese++;
      expect(flockIn(world, 'test', 'goose', c % 20, Math.floor(c / 20), true)).toBeNull();
    }
    expect(geese).toBeGreaterThan(0);
  });

  it('ducks swim off as you come, then fly together and come down on the water further off', () => {
    const { flock, step } = flockOf('duck');
    const k = flock.kind;
    const px = flock.x;
    let pz = flock.z + k.wary + 10, closest = Infinity, apart = 0, flew = false;
    for (let t = 0; t < 60 * 20; t++) {
      if (flock.mode === 'flying') flew = true;
      if (flew && flock.mode === 'rest') break; // settled again
      if (!flew) pz -= 1.4 / 20;
      const was = flock.mode;
      step(1 / 20, px, pz);
      if (was === 'rest' && flock.mode === 'wary') expect(nearest(flock, px, pz)).toBeLessThan(k.wary + 0.5);
      const up = flock.birds.filter(b => b.aloft);
      if (flock.mode === 'flying' && flock.since > 1.5 && up.length > 1) {
        for (const a of up) for (const b of up) if (a !== b) closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
        const cx = up.reduce((s, b) => s + b.x, 0) / up.length, cz = up.reduce((s, b) => s + b.z, 0) / up.length;
        apart = Math.max(apart, ...up.map(b => Math.hypot(b.x - cx, b.z - cz)));
      }
    }
    expect(flock.mode).toBe('rest');
    expect(closest).toBeGreaterThan(0.3);       // none collide
    expect(apart).toBeLessThan(30);             // and they stay together
    for (const b of flock.birds) expect(inLake(b.x / M, b.z / M)).toBe(true);
    expect(nearest(flock, px, pz)).toBeGreaterThan(k.settle[0] * 0.8);
  });

  it('geese fly in a V behind the leader', () => {
    let behind = 0, samples = 0;
    // Several flights, as some, by chance, are too short to form up in.
    for (let flight = 0; flight < 8; flight++) {
      const { flock, step } = flockOf('goose');
      const px = flock.x, pz = flock.z + 10;
      for (let t = 0; t < 20 * 20; t++) {
        step(1 / 20, px, pz);
        const [lead, ...rest] = flock.birds;
        if (flock.mode !== 'flying' || flock.since < 3 || !lead.aloft) continue;
        // Near where they come down, the V breaks up.
        if (flock.target && Math.hypot(flock.target[0] - lead.x, flock.target[1] - lead.z) < 40) continue;
        const speed = Math.hypot(lead.vx, lead.vz) || 1;
        for (const b of rest) if (b.aloft) {
          samples++;
          if ((b.x - lead.x) * lead.vx / speed + (b.z - lead.z) * lead.vz / speed < 0) behind++;
        }
      }
    }
    expect(samples).toBeGreaterThan(20);
    expect(behind / samples).toBeGreaterThan(0.8);
  });

  it('sparrows stay hidden until you nearly tread on them, then flit off and drop into cover', () => {
    const { flock, step } = flockOf('sparrow');
    expect(flock.birds.every(b => !b.shown)).toBe(true);
    const px = flock.x;
    let pz = flock.z + 25, seen = false;
    for (let t = 0; t < 30 * 20; t++) {
      if (flock.mode === 'rest') pz -= 1.4 / 20;
      step(1 / 20, px, pz);
      if (flock.birds.some(b => b.shown)) seen = true;
      if (seen && flock.mode === 'rest') break;
    }
    expect(seen).toBe(true);
    expect(flock.mode).toBe('rest');
    expect(flock.birds.every(b => !b.shown && !inLake(b.x / M, b.z / M))).toBe(true);
  });
});
