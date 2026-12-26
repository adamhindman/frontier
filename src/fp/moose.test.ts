import { afterEach, describe, it, expect, vi } from 'vitest';
import { HERDS, Herds, herdIn, MAUL_REACH, type HerdTerrain } from './herds';
import type { Presence } from './stealth';

const swamp: HerdTerrain = {
  sample: () => ({ height: 10, waterLevel: 0, wet: -1, elev: 0.5, moist: 0.5, lake: -1 }),
  biomeOf: () => 'swamp',
};
const M = 6;
const WALK = 6; // walkSpeed in main.ts
const WALKING: Presence = { seen: 2, heard: 0.8 };
const STANDING: Presence = { seen: 1.5, heard: 0 };
const RUNNING: Presence = { seen: 2.9, heard: 1.8, running: true };
const K = HERDS.moose;

// A moose on its own ground, and you `away` metres south of it.
function mooseAt(away: number) {
  for (let cx = 0; ; cx++) {
    const plan = herdIn(swamp, 'test', cx, 0);
    if (plan?.kind !== 'moose') continue;
    const herds = new Herds(swamp, 'test');
    herds.shuns = (x, y) => x !== plan.x || y !== plan.y; // no others
    herds.update(0, plan.x * M, plan.y * M, M, 1);
    const herd = herds.live.get(plan.id)!, a = herd.animals[0], you = { x: a.x, z: a.z + away };
    const step = (seconds: number, as = STANDING, move = (_: number) => {}) => {
      for (let t = 0; t < seconds; t += 0.05) { move(0.05); herds.update(0.05, you.x, you.z, M, 1, 12, as); }
    };
    const near = () => Math.hypot(a.x - you.x, a.z - you.z);
    return { herds, herd, a, you, step, near };
  }
}

afterEach(() => vi.restoreAllMocks());

describe('moose', () => {
  it('live in forests by rivers more than in others, without taking another herd’s place', () => {
    // Forest, with a river down the middle of every cell, or a lake, or neither.
    const forest = (water: 'river' | 'lake' | null): HerdTerrain => ({
      sample: x => {
        const wet = water && Math.abs((x % 60 + 60) % 60 - 30) < 4;
        return { height: 10, waterLevel: 0, wet: wet ? 1 : -1, elev: 0.5, moist: 0.8, lake: wet && water === 'lake' ? 1 : -1 };
      },
      biomeOf: s => s.wet > 0 ? 'shallow_water' : 'forest',
    });
    const [river, lake, dry] = (['river', 'lake', null] as const).map(forest), count = { river: 0, lake: 0, dry: 0 };
    for (let cx = 0; cx < 60; cx++) for (let cy = 0; cy < 20; cy++) {
      const r = herdIn(river, 'test', cx, cy), l = herdIn(lake, 'test', cx, cy), d = herdIn(dry, 'test', cx, cy);
      if (r?.kind === 'moose') count.river++;
      if (l?.kind === 'moose') count.lake++;
      if (d?.kind === 'moose') count.dry++;
      if (r && d) expect(r).toEqual(d);
      if (r && !d) expect(r.kind).toBe('moose');
    }
    expect(count.river).toBeGreaterThan(count.dry * 2);
    expect(count.lake).toBeLessThanOrEqual(count.dry);
  });

  it('stand and watch you from a little way off, then browse again, without running or charging', () => {
    const { herds, herd, a, step } = mooseAt(K.wary * 1.2);
    herds.strike = () => { throw new Error('struck'); };
    const { x, z } = a, seen = new Set<string>();
    for (let t = 0; t < 60; t++) { step(1); seen.add(herd.mode); }
    expect([...seen].sort()).toEqual(['calm', 'wary']);
    expect(herd.mode).toBe('calm');
    expect(Math.hypot(a.x - x, a.z - z)).toBeLessThan(12);
  });

  it('warn you if you walk up to them, then charge and knock you down', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { herds, herd, you, step, near } = mooseAt(80);
    const struck: number[] = [];
    herds.strike = () => { struck.push(near()); return true; };
    let warned = 0;
    for (let t = 0; t < 40 && !struck.length; t += 0.05) {
      step(0.05, WALKING, dt => { if (near() > 3) you.z -= WALK * dt; });
      if (herd.mode === 'warn' && !warned) warned = near();
    }
    expect(warned).toBeGreaterThan(15); // time to think better of it
    expect(warned).toBeLessThan(35);
    expect(struck.length).toBe(1);
    expect(struck[0]).toBeLessThan(MAUL_REACH);
    expect(herd.mode).toBe('maul');
    // You come round to find it gone, and it leaves you be.
    herds.sendOff(herd, you.x, you.z, M, 260);
    expect(near()).toBeGreaterThan(200);
    step(60);
    expect(struck.length).toBe(1);
  });

  it('charge if you stand there too long once warned, but let you go if you back away', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    for (const back of [false, true]) {
      const { herds, herd, you, step } = mooseAt(K.flight * 1.2);
      let struck = false;
      herds.strike = () => (struck = true);
      step(0.5);
      expect(herd.mode).toBe('warn');
      step(8, back ? WALKING : STANDING, dt => { if (back) you.z += WALK * dt; });
      expect(struck).toBe(!back);
    }
  });

  it('don’t come after you for running past at a distance', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { herds, you, step } = mooseAt(K.wary * 1.6);
    herds.strike = () => { throw new Error('struck'); };
    you.x -= 100;
    step(20, RUNNING, dt => { you.x += 12 * dt; });
  });

  it('mostly stand their ground when you crowd them, but now and then make off', () => {
    let stood = 0;
    for (let i = 0; i < 100; i++) {
      const roll = i / 100;
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      const { herd, step } = mooseAt(K.flight);
      step(0.2);
      expect(['warn', 'flee']).toContain(herd.mode);
      if (herd.mode === 'warn') stood++;
      vi.restoreAllMocks();
    }
    expect(stood).toBe(80);
  });

  it('run from a shot, or a wound, even when charging', () => {
    const shot = mooseAt(80);
    shot.herds.startle(shot.you.x, shot.you.z, 300);
    expect(shot.herd.mode).toBe('flee');

    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const hit = mooseAt(K.flight * 0.4);
    hit.step(0.15);
    expect(hit.herd.mode).toBe('charge');
    hit.herds.wound(hit.herd, hit.a, 'body', 0, -1, hit.you.x, hit.you.z);
    expect(hit.herd.mode).toBe('flee');
  });
});
