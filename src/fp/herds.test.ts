import { describe, it, expect } from 'vitest';
import type { Biome } from '../biomes';
import { HERDS, Herds, herdIn, type HerdTerrain } from './herds';

// Level, dry ground, all of one country.
const flat = (biome: Biome): HerdTerrain => ({
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5 }),
  biomeOf: () => biome,
});
const M = 6; // metres a tile

describe('herds', () => {
  it('live in their own country, as often as their chances say', () => {
    for (const biome of ['plains', 'mountains', 'swamp'] as Biome[]) {
      const kinds = new Map<string, number>();
      let cells = 0;
      for (let cx = 0; cx < 60; cx++) for (let cy = 0; cy < 60; cy++, cells++) {
        const plan = herdIn(flat(biome), 'test', cx, cy);
        if (plan) kinds.set(plan.kind, (kinds.get(plan.kind) ?? 0) + 1);
      }
      for (const kind of kinds.keys()) expect(HERDS[kind].home[biome], `${kind} in ${biome}`).toBeGreaterThan(0);
      const share = [...kinds.values()].reduce((a, b) => a + b, 0) / cells;
      const chance = Object.values(HERDS).reduce((s, h) => s + (h.home[biome] ?? 0), 0);
      expect(share).toBeGreaterThan(chance * 0.85);
      expect(share).toBeLessThan(chance * 1.15);
    }
  });

  it('are the same each time', () => {
    expect(herdIn(flat('plains'), 'test', 3, 4)).toEqual(herdIn(flat('plains'), 'test', 3, 4));
  });

  it('a stag leads the hinds; horses differ in colour', () => {
    let deer = 0, horses = new Set<string>();
    for (let c = 0; c < 400; c++) {
      const forest = herdIn(flat('forest'), 'test', c, 0);
      if (forest?.kind === 'deer') { deer++; expect(forest.members.map(m => m.kind)).toEqual(['stag', ...forest.members.slice(1).map(() => 'doe')]); }
    }
    expect(deer).toBeGreaterThan(10);
    const herds = new Herds(flat('plains'), 'test');
    herds.update(0, 0, 0, M, 1);
    for (let x = 0; x < 20; x++) herds.update(0, x * 400, 0, M, 1), [...herds.live.values()].filter(h => h.plan.kind === 'horse')
      .forEach(h => h.animals.forEach(a => horses.add(a.coat.name)));
    expect(horses.size).toBeGreaterThanOrEqual(4);
  });

  const herdNear = () => {
    const herds = new Herds(flat('plains'), 'test');
    herds.update(0, 0, 0, M, 1);
    const herd = [...herds.live.values()].find(h => h.plan.kind !== 'bison')!;
    return { herds, herd };
  };
  const nearest = (herd: ReturnType<typeof herdNear>['herd'], px: number, pz: number) =>
    Math.min(...herd.animals.map(a => Math.hypot(a.x - px, a.z - pz)));

  it('graze in peace while you keep away, staying about home', () => {
    const { herds, herd } = herdNear();
    const px = herd.x + 400, pz = herd.z; // well off, but near enough to keep them alive
    for (let t = 0; t < 120 * 20; t++) herds.update(1 / 20, px, pz, M, 1);
    expect(herd.mode).toBe('calm');
    expect(Math.hypot(herd.x - herd.homeX, herd.z - herd.homeZ)).toBeLessThan(160);
  });

  it('watch you as you come near, then bolt away and keep their distance', () => {
    const { herds, herd } = herdNear();
    const k = herd.kind;
    const px = herd.x, pz = herd.z + (k.wary + k.flight) / 2 + 3;
    herds.update(0.05, px, pz, M, 1);
    expect(herd.mode).toBe('wary');
    for (let t = 0; t < 20; t++) herds.update(0.05, px, pz, M, 1);
    expect(herd.animals.every(a => a.m.speed < 0.5)).toBe(true); // standing, watching
    // Walk at them.
    let at = pz;
    for (let t = 0; t < 30 * 20; t++) { at -= 1.4 / 20; herds.update(1 / 20, px, at, M, 1); }
    expect(nearest(herd, px, at)).toBeGreaterThan(k.wary);
    expect(herd.z).toBeLessThan(at); // away north, the way you were walking them
  });
});
