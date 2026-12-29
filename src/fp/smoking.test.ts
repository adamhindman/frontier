import { afterEach, describe, expect, it, vi } from 'vitest';
import { Expedition } from './expedition';
import type { Raider } from './herds';
import { RACK_HOLDS, raidChance, rackState, SMOKE_DAYS, smeltFrom, type Rack } from './smoking';
import { createTerrain } from './terrain';

const terrain = createTerrain('expedition-1');
const forest = (() => {
  for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
    if (terrain.biomeOf(s) === 'forest' && s.wet < -3 && s.elev < 0.6) return { x, y };
  }
  throw new Error('no forest');
})();
function create(hour = 9) {
  const e = new Expedition(terrain);
  e.weatherOverride = { type: 'clear', intensity: 1, durationHours: 1, startDays: 0 };
  e.hour = hour;
  return e;
}
function run(e: Expedition, seconds: number, until = () => false, away = 0) {
  const messages: string[] = [];
  let t = 0;
  for (; t < seconds && !until(); t += 0.05) messages.push(...e.update(0.05, forest.x + away, forest.y, 0));
  return { messages, seconds: t };
}
const start = (e: Expedition) => e.startRack(forest.x, forest.y, forest.x + 0.3, forest.y, 0);
function withRack(hung: number[] = []) {
  const e = create(), rack: Rack = { x: forest.x + 0.3, y: forest.y, heading: 0, built: 1, hung, days: 0 };
  e.racks.push(rack);
  return { e, rack };
}

afterEach(() => vi.restoreAllMocks());

describe('smoking racks', () => {
  it('take two hours to build, which go by in seconds', () => {
    const e = create();
    expect(start(e)).toBeNull();
    const { messages, seconds } = run(e, 60, () => !e.action);
    expect(messages).toEqual([]);
    expect(e.hour).toBeCloseTo(11, 0);
    expect(seconds).toBeLessThan(6);
    expect(rackState(e.racks[0])).toBe('empty');
  });

  it('can be left half built and gone on with, and there can be several', () => {
    const e = create();
    start(e);
    run(e, 2);
    e.cancelAction();
    expect(e.racks[0].built).toBeGreaterThan(0.3);
    expect(e.unfinishedRack(forest.x, forest.y)).toBe(e.racks[0]);
    start(e);
    expect(e.racks).toHaveLength(1);
    run(e, 60, () => !e.action);
    expect(e.racks[0].built).toBe(1);
    start(e);
    expect(e.racks).toHaveLength(2);
  });

  it('need daylight, trees, and room outside camp', () => {
    expect(create(23).rackRefusal(forest.x, forest.y)).toMatch(/too dark/);
    const e = create();
    e.treesNear = () => 1;
    expect(e.rackRefusal(forest.x, forest.y)).toBe('There are no trees near enough to build a smoking rack.');
    e.treesNear = () => 2;
    expect(e.rackRefusal(forest.x, forest.y)).toBeNull();
    e.camp = { x: forest.x, y: forest.y, heading: 0, packX: 0, packY: 0, packFacing: 0, fire: null, made: true };
    expect(e.rackRefusal(forest.x, forest.y)).toMatch(/in camp/);
  });

  it('smoke up to ten pieces in eight hours, wherever you are', () => {
    const { e, rack } = withRack();
    expect(e.hang(rack, Array(14).fill(0.3))).toBeNull();
    expect(rack.hung).toHaveLength(RACK_HOLDS);
    expect(e.hang(rack, [1])).toMatch(/isn’t empty/);
    const from = e.stats.daysTraveled;
    run(e, 600, () => rackState(rack) === 'done', 1000);
    expect(e.stats.daysTraveled - from).toBeCloseTo(SMOKE_DAYS, 2);
    expect(e.takeDown(rack)).toEqual({ smoked: 10, raw: [] });
    expect(rackState(rack)).toBe('empty');
  });

  it('give back raw meat, as old as it was, if you take it down early', () => {
    const { e, rack } = withRack();
    e.hang(rack, [0.1, 0.2]);
    run(e, 5);
    expect(e.takeDown(rack)).toEqual({ smoked: 0, raw: [0.1, 0.2] });
    e.hang(rack, [0.1]);
    expect(rack.days).toBe(0);
  });

  it('are kept in a save, with what’s on them', () => {
    const { e, rack } = withRack([0.1, 0.2]);
    run(e, 5);
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.racks).toEqual([rack]);
  });
});

describe('bears and racks', () => {
  it('smell a fuller rack from further off, and an empty one not at all', () => {
    const { rack } = withRack();
    expect(smeltFrom(rack)).toBe(0);
    expect(smeltFrom({ ...rack, hung: [1] })).toBeLessThan(smeltFrom({ ...rack, hung: [1, 1, 1] }));
    expect(raidChance(8 / 24)).toBeGreaterThan(0.45);
    expect(raidChance(8 / 24)).toBeLessThan(0.6);
  });

  // Whether it's raided while you're `away` tiles off, however bad your luck.
  const raider = (away: number, change: (e: Expedition) => void = () => {}, lives: Raider[] = ['bear']) => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { e, rack } = withRack([0.1, 0.1]);
    e.raidersAbout = who => lives.includes(who);
    change(e);
    run(e, 1, undefined, away);
    return rack.raided !== undefined && rack.hung.length === 0 ? rack.raider : null;
  };
  const raided = (away: number, change?: (e: Expedition) => void, lives = true) => raider(away, change, lives ? ['bear'] : []) === 'bear';
  it('are joined by wolves, who come in winter too', () => {
    const winter = (e: Expedition) => { e.stats.daysTraveled = 50.4; };
    expect(raider(1000, undefined, ['wolves'])).toBe('wolves');
    expect(raider(1000, winter, ['bear', 'wolves'])).toBe('wolves');
    expect(raider(1000, e => e.fires.push({ x: forest.x + 2, y: forest.y, litDays: 0, burnDays: 1 }), ['wolves'])).toBeNull();
  });
  it('come while you’re far away, but not where none live, by a fire, or in winter', () => {
    expect(raided(1000)).toBe(true);
    expect(raided(1000, undefined, false)).toBe(false);
    expect(raided(1000, e => e.fires.push({ x: forest.x + 2, y: forest.y, litDays: 0, burnDays: 1 }))).toBe(false);
    expect(raided(1000, e => e.fires.push({ x: forest.x + 6, y: forest.y, litDays: 0, burnDays: 1 }))).toBe(true); // too far to guard it
    expect(raided(1000, e => { e.stats.daysTraveled = 50.4; })).toBe(false);
  });

  it('are left to herds.ts while you’re near and awake', () => {
    expect(raided(0)).toBe(false);
    expect(raided(0, e => { expect(e.startRest(forest.x, forest.y)).toBeNull(); })).toBe(true);
  });
});
