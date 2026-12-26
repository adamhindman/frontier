import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { randomFrom } from './landmarks';
import { Murmur, type Speaker } from './murmur';
import type { Villager } from './village';

const NOON = 12, NIGHT = 23;

const someone = (x: number, z: number, more: Partial<Villager> = {}): Speaker =>
  ({ villager: { person: { who: {} }, heeding: 0, ...more } as unknown as Villager, x, z });
const crowd = (n: number, away = 10) => Array.from({ length: n }, (_, i) => someone(Math.sin(i) * away, Math.cos(i) * away));

// What you'd hear at the origin in a minute, facing north, and the most voices at once.
function listen(speakers: Speaker[], hour = NOON, inTent = false, dt = 0.05) {
  const said: { pan: number; level: number; dull: number; pitch: number; from: number; to: number }[] = [];
  let now = 0;
  const murmur = new Murmur({ murmur: ({ pitch }, pan, level, dull) => { said.push({ pan, level, dull, pitch, from: now, to: now + 1.5 }); return 1.5; } });
  for (; now < 60; now += 0.05) murmur.update(dt, () => speakers, 0, 0, 0, hour, inTent);
  return { said, most: Math.max(0, ...said.map(a => said.filter(b => b.from <= a.from && b.to > a.from).length)) };
}

beforeEach(() => { vi.spyOn(Math, 'random').mockImplementation(randomFrom('murmur')); });
afterEach(() => vi.restoreAllMocks());

describe('the murmur of a place', () => {
  it('has several talking at once in a village, but not without end, and one at a time in a homestead', () => {
    const village = listen(crowd(40));
    expect(village.most).toBeGreaterThan(1);
    expect(village.most).toBeLessThanOrEqual(5);
    const homestead = listen(crowd(4));
    expect(homestead.most).toBe(1);
    expect(homestead.said.length).toBeGreaterThan(4);
    expect(homestead.said.length).toBeLessThan(20); // with lulls: half the minute at least is quiet
    expect(village.said.length).toBeGreaterThan(homestead.said.length * 2);
  });

  it('is hushed at night', () => {
    expect(listen(crowd(40), NIGHT).said.length).toBeLessThan(listen(crowd(40)).said.length * 0.6);
  });

  it('fades and dulls with distance, and through a tent', () => {
    const near = listen([someone(0, -5)]).said[0], far = listen([someone(0, -50)]).said[0], muffled = listen([someone(0, -5)], NOON, true).said[0];
    expect(far.level).toBeLessThan(near.level / 3);
    expect(far.dull).toBeGreaterThan(near.dull);
    expect(muffled.level).toBeLessThan(near.level);
    expect(muffled.dull).toBeGreaterThan(near.dull);
    expect(listen(crowd(40, 100)).said).toEqual([]);
  });

  it('comes from where they are, each in one voice', () => {
    const { said } = listen([someone(8, 0)]);
    expect(said.every(s => s.pan > 0.5)).toBe(true);
    expect(new Set(said.map(s => s.pitch)).size).toBe(1);
  });

  it('leaves out those you have shot or are speaking to, and stops while the game is paused', () => {
    expect(listen([someone(3, 0, { hurt: true }), someone(4, 0, { heeding: 20 })]).said).toEqual([]);
    expect(listen(crowd(10), NOON, false, 0).said).toEqual([]);
  });
});
