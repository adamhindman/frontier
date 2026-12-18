import { describe, it, expect } from 'vitest';
import type { Biome } from '../biomes';
import { HERDS, Herds, herdIn, packAwake, type HerdTerrain } from './herds';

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
    const herd = [...herds.live.values()].find(h => h.plan.kind !== 'bison' && !h.kind.pack)!;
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

  // A herd of the kind, alone on its home ground, and you `away` metres south of it.
  const herdOf = (kind: string, biome: Biome) => {
    for (let cx = 0; ; cx++) {
      const plan = herdIn(flat(biome), 'test', cx, 0);
      if (plan?.kind !== kind) continue;
      const herds = new Herds(flat(biome), 'test');
      // Only this cell's herd: live within 450 m, the next cells' herds are dropped.
      herds.update(0, plan.x * M, plan.y * M, M, 1);
      for (const key of [...herds.live.keys()]) if (key !== plan.id) herds.live.delete(key);
      const herd = herds.live.get(plan.id)!;
      const step = (dt: number, px: number, pz: number, hour = 12) => {
        herds.update(dt, px, pz, M, 1, hour);
        for (const key of [...herds.live.keys()]) if (key !== plan.id) herds.live.delete(key);
      };
      return { herds, herd, step };
    }
  };
  const HOME: Record<string, Biome> = { deer: 'forest', moose: 'swamp', bison: 'plains', horse: 'plains', sheep: 'hills', goat: 'mountains' };

  it('bolt from their own distances: deer from far off, bison when you are nearly among them', () => {
    const bolted = new Map<string, number>();
    for (const kind of Object.keys(HOME)) {
      const { herd, step } = herdOf(kind, HOME[kind]);
      const px = herd.x;
      let pz = herd.z + 250;
      for (let t = 0; t < 400 * 20 && herd.mode !== 'flee'; t++) { pz -= 1.4 / 20; step(1 / 20, px, pz); }
      bolted.set(kind, nearest(herd, px, pz));
    }
    expect(bolted.get('deer')!).toBeGreaterThan(bolted.get('horse')!);
    expect(bolted.get('horse')!).toBeGreaterThan(bolted.get('sheep')!);
    expect(bolted.get('sheep')!).toBeGreaterThan(bolted.get('bison')!);
    expect(bolted.get('bison')!).toBeLessThan(35);
    // Walking at deer puts them to flight well before they'd go for someone standing.
    expect(bolted.get('deer')!).toBeGreaterThan(HERDS.deer.flight * 1.3);
  });

  it('settle if you keep your distance: bison soon graze again, deer keep watching', () => {
    for (const [kind, settled] of [['bison', true], ['deer', false]] as const) {
      const { herd, step } = herdOf(kind, HOME[kind]);
      const k = HERDS[kind], px = herd.x;
      // Walk up to just outside where lingering would put them to flight, and stand.
      let pz = herd.z + k.wary + 20;
      while (nearest(herd, px, pz) > (k.wary + k.flight) / 2 + 6) { pz -= 1.4 / 20; step(1 / 20, px, pz); }
      for (let t = 0; t < 25 * 20; t++) step(1 / 20, px, pz);
      expect(herd.mode, kind).toBe(settled ? 'calm' : 'wary');
      if (settled) expect(herd.animals.filter(a => a.m.graze > 0.5).length).toBeGreaterThan(herd.animals.length / 2);
    }
  });

  it('keep off tree trunks, and still get away through a wood', () => {
    // A trunk 30 cm round every 5 m.
    const trunk = (x: number, z: number, body: number) => Math.hypot(x - Math.round(x / 5) * 5, z - Math.round(z / 5) * 5) < 0.3 + body;
    const { herds, herd, step } = herdOf('deer', 'forest');
    herds.blocked = trunk;
    const px = herd.x;
    let pz = herd.z + 60, hits = 0;
    for (let t = 0; t < 40 * 20; t++) {
      if (t < 15 * 20) pz -= 1.4 / 20;
      step(1 / 20, px, pz);
      if (t > 20) hits += herd.animals.filter(a => trunk(a.x, a.z, a.body * 0.6)).length;
    }
    expect(hits).toBe(0);
    expect(nearest(herd, px, pz)).toBeGreaterThan(HERDS.deer.wary);
  });

  // An hour of the day when this pack is lying up.
  const restingHour = (offset: number) => [9, 10, 11, 12, 13, 14, 15, 16].find(h => !packAwake(h, offset))!;

  it('wolves lie up by day, travel in single file at night, and stop to howl', () => {
    const { herd, step } = herdOf('wolf', 'snow');
    const px = herd.homeX + 420, pz = herd.homeZ, day = restingHour(herd.offset);
    for (let t = 0; t < 20 * 20; t++) step(1 / 20, px, pz, day);
    expect(herd.animals.every(a => a.m.rest > 0.9)).toBe(true);
    expect(Math.hypot(herd.x - herd.homeX, herd.z - herd.homeZ)).toBeLessThan(5);

    let behind = 0, samples = 0, howled = false, raised = 0;
    for (let t = 0; t < 400 * 20; t++) {
      step(1 / 20, px, pz, 23);
      const [lead, ...rest] = [...herd.animals].sort((a, b) => a.rank - b.rank);
      if (lead.m.speed > 1.5 && t % 20 === 0) {
        const fx = Math.sin(lead.heading), fz = Math.cos(lead.heading);
        for (const a of rest) { samples++; if ((a.x - lead.x) * fx + (a.z - lead.z) * fz < 0) behind++; }
      }
      if (herd.howling >= 0) { howled = true; raised = Math.max(raised, herd.animals.filter(a => a.m.howl > 0.8).length); }
    }
    expect(samples).toBeGreaterThan(50);
    expect(behind / samples).toBeGreaterThan(0.8);
    expect(howled).toBe(true);
    expect(raised).toBeGreaterThan(1); // more than one at a time, in chorus
    expect(Math.hypot(herd.x - herd.homeX, herd.z - herd.homeZ)).toBeLessThan(HERDS.wolf.pack!.range + 60);
  });

  it('wolves get up and watch you from far off, then lope away and keep their distance', () => {
    const { herd, step } = herdOf('wolf', 'snow');
    const px = herd.x, day = restingHour(herd.offset);
    let pz = herd.z + 150, watched = Infinity, closest = Infinity, upAndAway = false;
    for (let t = 0; t < 150 * 20; t++) {
      pz -= 1.4 / 20;
      step(1 / 20, px, pz, day);
      const near = nearest(herd, px, pz);
      if (herd.mode === 'wary' && watched === Infinity) watched = near;
      if (herd.mode === 'flee' && herd.since > 3 && herd.animals.every(a => a.m.rest < 0.2 && a.m.speed > 1)) upAndAway = true;
      closest = Math.min(closest, near);
    }
    expect(watched).toBeGreaterThan(70);
    expect(closest).toBeGreaterThan(25);
    expect(upAndAway).toBe(true);
  });
});
