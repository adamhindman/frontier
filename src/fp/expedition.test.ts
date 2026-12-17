import { describe, it, expect } from 'vitest';
import { Expedition, SECONDS_PER_DAY, wadingPace } from './expedition';
import { createTerrain } from './terrain';
import type { WeatherEvent, WeatherType } from '../weather';

const terrain = createTerrain('expedition-1');
const event = (type: WeatherType): WeatherEvent => ({ type, intensity: 1, durationHours: 1, startDays: 0 });

// First tile matching a predicate, scanning outwards from the origin.
function find(ok: (s: ReturnType<typeof terrain.sample>, biome: string) => boolean) {
  for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
    if (ok(s, terrain.biomeOf(s))) return { x, y };
  }
  throw new Error('no such place');
}
const plains = find((s, b) => b === 'plains' && s.wet < -3);
const desert = find((_, b) => b === 'desert');
const peak   = find(s => s.elev > 0.8);
const river  = find(s => s.wet > 0.5);
const forest = find((s, b) => b === 'forest' && s.wet < -3 && s.elev < 0.6);

function create(hour = 10) {
  const e = new Expedition(terrain, undefined);
  e.weatherOverride = event('clear');
  e.hour = hour;
  return e;
}
function run(e: Expedition, at: { x: number; y: number }, seconds: number, until = () => false) {
  const messages: string[] = [];
  for (let t = 0; t < seconds && !until(); t += 0.05) messages.push(...e.update(0.05, at.x, at.y, 0));
  return messages;
}

describe('Expedition', () => {
  it('runs a game day in SECONDS_PER_DAY', () => {
    const e = create(10);
    const start = e.stats.daysTraveled;
    run(e, plains, SECONDS_PER_DAY / 10);
    expect(e.stats.daysTraveled - start).toBeCloseTo(0.1, 2);
  });

  it('builds a campfire that warms you and burns out', () => {
    const e = create(20);
    e.stats.warmth = 30;
    const fire = { x: plains.x + 0.4, y: plains.y };
    expect(e.startCampfire(plains.x, plains.y, fire.x, fire.y)).toBeNull();
    expect(e.isByFire(plains.x, plains.y)).toBe(false);
    expect(run(e, plains, 120, () => !e.action)).toContain('The fire catches.');
    expect(e.isByFire(plains.x, plains.y)).toBe(true);
    run(e, plains, 0.1);
    expect(e.stats.warmth).toBeGreaterThanOrEqual(81);
    e.fires[0].burnDays = 0;
    expect(run(e, plains, 0.1)).not.toContain('A campfire has burned out.');
    expect(e.fires).toHaveLength(0);
    expect(e.ashes).toEqual([fire]);
  });

  it('can be put out, which leaves cold ashes until a fire is built on them again', () => {
    const e = create();
    e.startCampfire(plains.x, plains.y, plains.x + 0.4, plains.y);
    expect(e.douse(e.fires[0])).toBe(false); // not lit yet
    run(e, plains, 120, () => !e.action);
    const fire = e.fires[0];
    expect(e.douse(fire)).toBe(true);
    expect(e.douse(fire)).toBe(false);
    expect(e.fires).toHaveLength(0);
    expect(e.isByFire(plains.x, plains.y)).toBe(false);
    expect(e.ashes).toEqual([{ x: fire.x, y: fire.y }]);
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.ashes).toEqual(e.ashes);
    loaded.startCampfire(plains.x, plains.y, plains.x + 0.4, plains.y);
    expect(loaded.ashes).toHaveLength(0);
  });

  it('builds a fire in about four seconds, given good wood and fair weather', () => {
    const e = create(10);
    e.startCampfire(forest.x, forest.y, forest.x + 0.4, forest.y);
    let seconds = 0;
    while (e.action && seconds < 60) { e.update(0.05, forest.x, forest.y, 0); seconds += 0.05; }
    expect(seconds).toBeGreaterThan(3.5);
    expect(seconds).toBeLessThan(4.5);
  });

  it('abandons an unfinished fire when you walk off', () => {
    const e = create();
    e.startCampfire(plains.x, plains.y, plains.x, plains.y);
    e.update(0.05, plains.x + 1, plains.y, 1);
    expect(e.action).toBeNull();
    expect(e.fires).toHaveLength(0);
  });

  it('refuses camps in impossible places', () => {
    const e = create();
    expect(e.startCampfire(desert.x, desert.y, desert.x, desert.y)).toMatch(/nothing to burn/);
    expect(e.startRest(peak.x, peak.y)).toMatch(/treeline/);
    expect(e.startRest(river.x, river.y)).toMatch(/water/);
    expect(e.action).toBeNull();
  });

  it('sleeps by the fire until 6 AM within a few real seconds', () => {
    const e = create(22);
    e.fires.push({ ...plains, litDays: 0, burnDays: 1 });
    e.startRest(plains.x, plains.y);
    let seconds = 0;
    while (e.action && seconds < 60) { e.update(0.05, plains.x, plains.y, 0); seconds += 0.05; }
    expect(e.hour).toBeCloseTo(6, 0);
    expect(seconds).toBeLessThan(10);
  });

  it('wakes a freezing sleeper, and will not let them back to sleep without a fire', () => {
    const e = create(22);
    e.startRest(plains.x, plains.y);
    e.stats.warmth = 15;
    expect(run(e, plains, 0.1)).toContain('Too cold to sleep. You wake up freezing.');
    expect(e.startRest(plains.x, plains.y)).toMatch(/Too cold/);
  });

  it('soaks you in a river', () => {
    const e = create();
    run(e, river, 10);
    expect(e.stats.wetPenalty).toBeGreaterThan(0);
  });

  it('slows you uphill, carries you down gentle slopes and slows steep descents', () => {
    const e = create();
    const at = (rise: number) => e.travel(plains.x, plains.y, rise, false).speed;
    expect(at(0.3)).toBeLessThan(at(0));
    expect(at(-0.2)).toBeGreaterThan(at(0));
    expect(at(-1)).toBeLessThan(at(0));
  });

  it('wades slower the deeper the water', () => {
    expect(wadingPace(0.1)).toBeGreaterThan(wadingPace(0.6));
    expect(wadingPace(0.6)).toBeGreaterThan(wadingPace(1.5));
    expect(wadingPace(0)).toBeLessThan(1);
    expect(wadingPace(5)).toBeGreaterThan(0);
  });

  it('only runs while there is energy', () => {
    const e = create();
    const walk = e.travel(plains.x, plains.y, 0, false), dash = e.travel(plains.x, plains.y, 0, true);
    expect(dash.speed).toBeGreaterThan(walk.speed * 1.5);
    e.stats.energy = 0;
    expect(e.travel(plains.x, plains.y, 0, true).running).toBe(false);
  });

  it('round-trips through a save, dropping half-built fires', () => {
    const e = create();
    e.stats.energy = 7;
    e.fires.push({ ...plains, litDays: 0.1, burnDays: 1 }, { ...plains, litDays: null, burnDays: 1 });
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.stats.energy).toBe(7);
    expect(loaded.fires).toHaveLength(1);
    expect(loaded.weatherSeed).toBe(e.weatherSeed);
  });

  describe('canoes', () => {
    it('builds one in the woods over most of a day', () => {
      const e = create(8);
      expect(e.canoeOption(forest.x, forest.y)).toBe('build');
      expect(e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0)).toBeNull();
      const messages = run(e, forest, SECONDS_PER_DAY, () => !e.action);
      expect(messages).toContain('The canoe is finished. Press B to carry it.');
      expect(e.hour).toBeGreaterThan(15);
      expect(e.canoes).toHaveLength(1);
      expect(e.canoeOption(forest.x, forest.y)).toBe('carry');
    });

    it('needs trees and daylight', () => {
      expect(create(10).startCanoe(desert.x, desert.y, desert.x, desert.y, 0)).toMatch(/no trees/);
      expect(create(23).startCanoe(forest.x, forest.y, forest.x, forest.y, 0)).toMatch(/too dark/);
    });

    it('can be built wherever a few trees stand near, whatever the country', () => {
      const e = create(10);
      e.treesNear = () => 3;
      expect(e.startCanoe(desert.x, desert.y, desert.x, desert.y, 0)).toBeNull();
      const f = create(10);
      f.treesNear = () => 2;
      expect(f.startCanoe(forest.x, forest.y, forest.x, forest.y, 0)).toMatch(/no trees/);
      f.treesNear = () => null; // trees not counted: the biome decides
      expect(f.startCanoe(forest.x, forest.y, forest.x, forest.y, 0)).toBeNull();
    });

    it('keeps the work done when stopped, and carries on from there', () => {
      const e = create(8);
      e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      run(e, forest, 10);
      e.cancelAction();
      const built = e.canoes[0].built;
      expect(built).toBeGreaterThan(0.05);
      expect(built).toBeLessThan(1);
      expect(e.canoeOption(forest.x, forest.y)).toBe('resume');
      e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      expect(e.action!.progressDays / e.action!.durationDays).toBeCloseTo(built);
      expect(e.canoes).toHaveLength(1);
    });

    it('stops at nightfall and waits for morning', () => {
      const e = create(18);
      e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      const messages = run(e, forest, SECONDS_PER_DAY, () => !e.action);
      expect(messages.some(m => /too dark/.test(m))).toBe(true);
      expect(e.canoes[0].built).toBeGreaterThan(0);
      expect(e.canoes[0].built).toBeLessThan(1);
    });

    it('is carried, set down, paddled dry and pulled up the bank', () => {
      const e = create(10);
      e.canoes.push({ x: forest.x, y: forest.y, heading: 0, built: 1 });
      e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      expect(e.hasCanoe).toBe(true);
      expect(e.canoes).toHaveLength(0);
      expect(e.travel(forest.x, forest.y, 0, false).carryingCanoe).toBe(true);
      expect(e.canoeOption(forest.x, forest.y)).toBe('set_down');
      e.startCanoe(forest.x, forest.y, forest.x + 0.2, forest.y, 1);
      expect(e.hasCanoe).toBe(false);
      expect(e.canoes[0]).toMatchObject({ x: forest.x + 0.2, heading: 1, built: 1 });

      const boat = create(10);
      boat.stats.canoes = 1;
      expect(boat.canoeOption(river.x, river.y)).toBe('paddling');
      expect(boat.travel(river.x, river.y, 0, false).usingCanoe).toBe(true);
      run(boat, river, 60);
      expect(boat.stats.wetPenalty).toBe(0);
      expect(boat.beach(river.x, river.y, 0)).toMatch(/bank/);
      expect(boat.hasCanoe).toBe(false);
      expect(boat.canoes).toHaveLength(1);

      const wader = create(10);
      run(wader, river, 60);
      expect(wader.stats.wetPenalty).toBeGreaterThan(0);
    });

    it('saves canoes on land and in hand', () => {
      const e = create(10);
      e.canoes.push({ x: 1, y: 2, heading: 0, built: 0.5 });
      e.stats.canoes = 1;
      const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
      expect(loaded.canoes).toEqual(e.canoes);
      expect(loaded.hasCanoe).toBe(true);
    });
  });
});
