import { describe, it, expect } from 'vitest';
import type { Biome } from '../biomes';
import { RUN_SPEED } from './expedition';
import { HERDS, Herds, herdIn, type HerdTerrain } from './herds';
import { CROUCH, coverFrom, pastTrunks, presence, type Bearing } from './stealth';

const WALK = 6; // walkSpeed in main.ts
const creep = WALK * CROUCH.pace;
const you = (change: Partial<Bearing> = {}) => presence({
  speed: 0, walk: WALK, running: false, low: 0, ground: 'grass', cover: 0, dark: 0, lamp: false,
  weather: { type: 'clear', intensity: 1 } as Bearing['weather'], water: 0, ...change,
});

describe('how plainly you show', () => {
  const walking = you({ speed: WALK }), creeping = you({ speed: creep, low: 1 }), frozen = you({ low: 1 });
  it('most running, then walking, then crouched, and least keeping still', () => {
    const running = you({ speed: WALK * RUN_SPEED, running: true });
    expect(walking.seen).toBeCloseTo(2); // twice as far off as `wary`
    for (const sense of ['seen', 'heard'] as const) {
      expect(running[sense]).toBeGreaterThan(walking[sense]);
      expect(walking[sense]).toBeGreaterThan(creeping[sense] * 2);
      expect(creeping[sense]).toBeGreaterThan(frozen[sense]);
    }
    expect(frozen.heard).toBe(0);
  });
  it('less at night or in foul weather, unless your lantern is lit', () => {
    expect(you({ speed: WALK, dark: 1 }).seen).toBeLessThan(walking.seen * 0.6);
    expect(you({ low: 1, dark: 1, lamp: true }).seen).toBeGreaterThan(walking.seen);
    expect(you({ low: 1, lamp: true }).seen).toBe(frozen.seen); // it's nothing by day
    expect(you({ speed: WALK, weather: { type: 'blizzard', intensity: 3 } as Bearing['weather'] }).seen).toBeLessThan(1);
  });
  it('plants hide you only if you crouch; leaves are noisy, and a river drowns you out', () => {
    expect(you({ speed: WALK, cover: 1 }).seen).toBe(walking.seen);
    expect(you({ low: 1, cover: 1 }).seen).toBeLessThan(frozen.seen);
    expect(you({ speed: WALK, ground: 'leaves' }).heard).toBeGreaterThan(walking.heard);
    expect(you({ speed: WALK, water: 1 }).heard).toBeLessThan(walking.heard / 2);
    expect(coverFrom({ grass: 4 })).toBe(0);
    expect(coverFrom({ reed: 1.4 })).toBe(1);
  });
  it('half as plainly through the Hunter’s Veil, but only while you go slowly, and no more quietly', () => {
    expect(you({ low: 1, veiled: true }).seen).toBeCloseTo(frozen.seen / 2);
    expect(you({ speed: creep, low: 1, veiled: true }).seen).toBeCloseTo(creeping.seen / 2);
    expect(you({ speed: creep, low: 1, veiled: true }).heard).toBe(creeping.heard);
    expect(you({ speed: WALK, veiled: true }).seen).toBeCloseTo(walking.seen);
  });
  it('trees hide you, above all one right beside you', () => {
    expect(pastTrunks([])).toBe(1);
    expect(pastTrunks([1])).toBeLessThan(pastTrunks([20]));
    expect(pastTrunks([1, 5, 9, 20])).toBeGreaterThan(0);
  });
});

describe('stalking', () => {
  const M = 6, flat = (biome: Biome): HerdTerrain => ({
    sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }), biomeOf: () => biome,
  });
  const HOME: Record<string, Biome> = { deer: 'forest', moose: 'swamp', bison: 'plains', horse: 'plains', sheep: 'hills', goat: 'mountains', wolf: 'snow' };
  const herdOf = (kind: string) => {
    for (let cx = 0; ; cx++) {
      const plan = herdIn(flat(HOME[kind]), 'test', cx, 0);
      if (plan?.kind !== kind) continue;
      const herds = new Herds(flat(HOME[kind]), 'test');
      herds.shuns = (x, y) => x !== plan.x || y !== plan.y; // no others, which are slow to build
      const step = (px: number, pz: number, as = you(), dt = 1 / 20) => {
        herds.update(dt, px, pz, M, 1, 12, as);
        for (const key of [...herds.live.keys()]) if (key !== plan.id) herds.live.delete(key);
      };
      step(plan.x * M, plan.y * M, you(), 0);
      return { herds, herd: herds.live.get(plan.id)!, step };
    }
  };
  // Goes straight at them from 220 m. How near you are when they look up, and when they bolt (or, for a moose, may turn on you).
  const approach = (kind: string, speed: number, as: ReturnType<typeof you>, hidden = false) => {
    const { herds, herd, step } = herdOf(kind);
    if (hidden) herds.sight = () => 0;
    const near = () => Math.min(...herd.animals.map(a => Math.hypot(a.x - herd.x, a.z - pz)));
    let pz = herd.z + 220, noticed = 0;
    while (herd.mode !== 'flee' && herd.mode !== 'warn' && near() > 2) {
      pz -= speed / 20;
      step(herd.x, pz, as);
      if (herd.mode === 'wary' && !noticed) noticed = near();
    }
    return { noticed, bolted: near() };
  };

  it('walking up openly, you are noticed from far off; crouched, you get much nearer, and nearest out of sight', () => {
    for (const kind of Object.keys(HOME)) {
      const { wary, flight } = HERDS[kind];
      const open = approach(kind, WALK, you({ speed: WALK }));
      const low = approach(kind, creep, you({ speed: creep, low: 1 }));
      const unseen = approach(kind, creep, you({ speed: creep, low: 1 }), true);
      expect(open.noticed, kind).toBeGreaterThan(wary * 1.4);
      expect(open.bolted, kind).toBeGreaterThan(low.bolted * 1.4);
      expect(low.bolted, kind).toBeGreaterThan(unseen.bolted);
      expect(unseen.bolted, kind).toBeLessThan(flight);
      expect(unseen.bolted, kind).toBeGreaterThan(flight * 0.2); // but never right up to them
    }
  });

  it('freeze when they look up, and they go back to grazing; keep walking, and they bolt', () => {
    for (const freeze of [true, false]) {
      const { herd, step } = herdOf('deer');
      const creeping = you({ speed: creep, low: 1 }), still = you({ low: 1 });
      let pz = herd.z + 120;
      while (herd.mode === 'calm') { pz -= creep / 20; step(herd.x, pz, creeping); }
      expect(herd.mode).toBe('wary');
      let bolted = false;
      for (let t = 0; t < 15 * 20; t++) {
        if (!freeze && !bolted) pz -= creep / 20;
        step(herd.x, pz, freeze ? still : creeping);
        bolted ||= (herd.mode as string) === 'flee';
      }
      expect(bolted).toBe(!freeze);
      if (freeze) expect(herd.mode).toBe('calm');
    }
  });

  it('they stay on edge for a while after a fright', () => {
    // How long they'd watch you, standing in the same spot.
    const watched = (frightened: boolean) => {
      const { herd, step } = herdOf('deer');
      if (frightened) herd.suspicion = 0.8;
      // Inside where they'd watch you, well outside where they'd bolt.
      const pz = herd.z + HERDS.deer.wary * 0.8 + Math.max(...herd.animals.map(a => a.z - herd.z));
      let seconds = 0;
      while (herd.mode !== 'flee' && seconds < 60) { step(herd.x, pz, { seen: 1.2, heard: 0 }); seconds += 1 / 20; }
      return seconds;
    };
    expect(watched(true)).toBeLessThan(watched(false) * 0.7);
    // And a fright wears off.
    const { herds, herd, step } = herdOf('deer');
    herds.startle(herd.x, herd.z + 50, 100);
    const px = herd.x, pz = herd.z + 50;
    step(px, pz);
    expect(herd.suspicion).toBeGreaterThan(0.5);
    for (let t = 0; t < 150 * 20; t++) step(px, pz, { seen: 0, heard: 0 });
    expect(herd.mode).toBe('calm');
    expect(herd.suspicion).toBeLessThan(0.1);
  });
});
