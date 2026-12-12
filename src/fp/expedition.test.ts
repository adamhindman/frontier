import { describe, it, expect } from 'vitest';
import { Expedition, SECONDS_PER_DAY } from './expedition';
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
    expect(run(e, plains, 0.1)).toContain('A campfire has burned out.');
    expect(e.fires).toHaveLength(0);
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

  it('replenishes water by foraging, and soaks you in a river', () => {
    const e = create();
    e.stats.water = 1;
    e.startForage(river.x, river.y);
    run(e, river, 60);
    expect(e.stats.water).toBeGreaterThan(2);
    expect(e.stats.wetPenalty).toBeGreaterThan(0);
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
    e.stats.food = 7;
    e.fires.push({ ...plains, litDays: 0.1, burnDays: 1 }, { ...plains, litDays: null, burnDays: 1 });
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.stats.food).toBe(7);
    expect(loaded.fires).toHaveLength(1);
    expect(loaded.weatherSeed).toBe(e.weatherSeed);
  });
});
