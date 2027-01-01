import { describe, it, expect } from 'vitest';
import { CRAFT_PACE, Expedition, SECONDS_PER_DAY, wadingPace } from './expedition';
import { BERRIES_AT } from './foliage';
import { Footing, harm } from './footing';
import { insulation, PATCH_HOURS, PROJECTS, WEARS_OUT, Workshop, type ProjectId } from './crafting';
import { HARVEST } from './harvest';
import { Inventory, type Item } from './inventory';
import { createTerrain } from './terrain';
import { SHELTERS } from './trees';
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

// Makes camp with the bed and pack a little way off.
const camp = (e: Expedition, at: { x: number; y: number }, fx = at.x + 0.4) =>
  e.startCamp(at.x, at.y, fx, at.y, { x: at.x + 0.4, y: at.y + 0.3, heading: 0, packX: at.x + 0.6, packY: at.y + 0.3, packFacing: 0 });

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
  it('lets you run at full speed on the Water Striders, over the sea and in swamps', () => {
    const sea = find((s, b) => b === 'shallow_water' && s.elev < 0.36), deep = find((_, b) => b === 'deep_water');
    const swamp = find(s => s.wet > 0.1 && s.elev > 0.43 && s.elev < 0.47 && s.moist > 0.73);
    const e = create(), full = e.travel(plains.x, plains.y, 0, true).speed;
    for (const at of [sea, deep, swamp]) {
      expect(e.travel(at.x, at.y, 0, true).running).toBe(false);
      e.dryFooting = e.skimming = () => true;
      expect(e.travel(at.x, at.y, 0, true)).toMatchObject({ running: true, speed: full });
      e.dryFooting = e.skimming = null;
    }
  });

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
    expect(camp(e, plains)).toBeNull();
    expect(e.isByFire(plains.x, plains.y)).toBe(false);
    expect(run(e, plains, 120, () => !e.action)).toEqual([]); // you can see it for yourself
    expect(e.isByFire(plains.x, plains.y)).toBe(true);
    run(e, plains, SECONDS_PER_DAY / 24 / 2);
    expect(e.stats.warmth).toBeGreaterThanOrEqual(81); // in half an hour
    e.fires[0].burnDays = 0;
    expect(run(e, plains, 0.1)).not.toContain('A campfire has burned out.');
    expect(e.fires).toHaveLength(0);
    expect(e.ashes).toMatchObject([fire]);
    expect(e.isInCamp(plains.x, plains.y)).toBe(true); // the bed is still there
    expect(e.campFireOut()).toBe(true); // so clicking it rolls it up
    e.packUp();
    expect(e.camp).toBeNull();
  });

  it('warms and dries you by a village’s fire as by your own', () => {
    const e = create(20);
    e.hearthNear = (x, y, reach) => Math.hypot(x - plains.x, y - plains.y) <= reach;
    e.stats.warmth = 30;
    e.stats.wetPenalty = 5;
    expect(e.isByFire(plains.x + 1, plains.y)).toBe(true);
    expect(e.isByFire(plains.x + 2, plains.y)).toBe(false);
    run(e, plains, SECONDS_PER_DAY / 24 / 2);
    expect(e.stats.warmth).toBeGreaterThanOrEqual(81);
    expect(e.stats.wetPenalty).toBe(0);
  });

  it('lights a camp’s fire again once it has burned out, leaving the bed and pack where they are', () => {
    const e = create();
    camp(e, plains);
    run(e, plains, 120, () => !e.action);
    expect(e.canRelight(plains.x, plains.y)).toBe(false); // still burning
    const made = e.camp, before = { ...made }, { x, y, turned, layout } = e.fires[0];
    e.fires[0].burnDays = 0;
    run(e, plains, 0.1);
    const ashes = [...e.ashes];
    expect(e.canRelight(plains.x, plains.y)).toBe(true);
    expect(e.canRelight(plains.x + 4, plains.y)).toBe(false); // out of camp, though it's still there
    expect(e.relight(plains.x, plains.y)).toBeNull();
    expect(e.isInCamp(plains.x, plains.y)).toBe(true); // all the while
    expect(e.ashes).toHaveLength(0);
    // Stop, and it's all as it was.
    e.cancelAction();
    expect(e.camp).toBe(made);
    expect(e.fires).toHaveLength(0);
    expect(e.ashes).toEqual(ashes);
    // See it through, and it burns in the same place.
    e.relight(plains.x, plains.y);
    expect(run(e, plains, 120, () => !e.action)).toEqual([]);
    expect(e.camp).toBe(made);
    expect(e.camp).toEqual(before);
    expect(e.fires).toMatchObject([{ x, y, turned, layout }]);
    expect(e.isByFire(plains.x, plains.y)).toBe(true);
    expect(e.campFireOut()).toBe(false);
    expect(e.canRelight(plains.x, plains.y)).toBe(false);
  });

  it('says a camp’s fire is out only once it is', () => {
    const e = create();
    camp(e, plains);
    expect(e.campFireOut()).toBe(false); // still being made
    run(e, plains, 120, () => !e.action);
    expect(e.campFireOut()).toBe(false);
  });

  it('packs up camp when its own fire is put out', () => {
    const e = create();
    camp(e, plains);
    expect(e.isInCamp(plains.x, plains.y)).toBe(false); // not made yet
    run(e, plains, 120, () => !e.action);
    const other = { x: plains.x - 0.5, y: plains.y, litDays: 0, burnDays: 1 };
    e.fires.push(other);
    e.douse(other);
    expect(e.isInCamp(plains.x, plains.y)).toBe(true);
    e.douse(e.fires[0]);
    expect(e.camp).toBeNull();
  });

  it('packs up camp when you walk away, and leaves the fire burning', () => {
    const e = create();
    camp(e, plains);
    run(e, plains, 120, () => !e.action);
    e.update(0.05, plains.x + 8, plains.y, 0.1);
    expect(e.camp).not.toBeNull();
    e.update(0.05, plains.x + 9, plains.y, 0.1);
    expect(e.camp).toBeNull();
    expect(e.fires).toHaveLength(1);
  });

  it('puts camp back by a fire still burning, without building another', () => {
    const e = create();
    camp(e, plains);
    run(e, plains, 120, () => !e.action);
    const fire = e.fires[0], made = e.camp, lit = fire.litDays!;
    expect(camp(e, plains)).toBe('Your camp is already made.');
    expect(e.camp).toBe(made);
    e.update(0.05, plains.x + 9, plains.y, 0.1);
    expect(e.camp).toBeNull();
    // From elsewhere by the fire, facing away from it.
    expect(e.startCamp(plains.x, plains.y, plains.x - 0.4, plains.y, fire.layout!)).toBeNull();
    expect(run(e, plains, 120, () => !e.action)).toEqual([]);
    expect(e.camp).toEqual(made);
    expect(e.fires).toEqual([fire]);
    expect(fire.litDays).toBeGreaterThan(lit); // it burned on
    // Putting the fire out while you're at it stops you.
    e.update(0.05, plains.x + 9, plains.y, 0.1);
    camp(e, plains);
    e.douse(fire);
    expect(e.action).toBeNull();
    expect(e.camp).toBeNull();
  });

  it('makes camp without a fire where there is nothing to burn', () => {
    const e = create();
    expect(e.hasFirewood(desert.x, desert.y)).toBe(false);
    expect(camp(e, desert)).toBeNull();
    expect(run(e, desert, 10).join()).toMatch(/nothing here to burn/);
    expect(e.isInCamp(desert.x, desert.y)).toBe(true);
    expect(e.fires).toHaveLength(0);
    expect(e.campFireOut()).toBe(false); // there's no fire to go out, so the bed is still for sleeping in
  });

  it('rests you better in your bedroll than on the ground', () => {
    const gain = (camped: boolean) => {
      const e = create();
      if (camped) { camp(e, plains); run(e, plains, 120, () => !e.action); }
      e.stats.energy = 10;
      e.startRest(plains.x, plains.y);
      run(e, plains, 60, () => !e.action);
      return e.stats.energy - 10;
    };
    expect(gain(true)).toBeGreaterThan(gain(false) * 1.5);
  });

  it('keeps your camp through a save, but not one half made', () => {
    const e = create(), reload = () => new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    camp(e, plains);
    expect(reload().camp).toBeNull();
    run(e, plains, 120, () => !e.action);
    expect(reload().camp).toEqual(e.camp);
  });

  it('can be put out, which leaves cold ashes until a fire is built on them again', () => {
    const e = create();
    camp(e, plains);
    expect(e.douse(e.fires[0])).toBe(false); // not lit yet
    run(e, plains, 120, () => !e.action);
    const fire = e.fires[0];
    expect(e.douse(fire)).toBe(true);
    expect(e.douse(fire)).toBe(false);
    expect(e.fires).toHaveLength(0);
    expect(e.isByFire(plains.x, plains.y)).toBe(false);
    expect(e.ashes).toEqual([{ x: fire.x, y: fire.y, turned: fire.turned }]);
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.ashes).toEqual(e.ashes);
    camp(loaded, plains);
    expect(loaded.ashes).toHaveLength(0);
  });

  it('builds a new fire where an old one burned, if it is near', () => {
    const e = create(), old = { x: plains.x + 0.4, y: plains.y }, layout = { x: plains.x - 0.3, y: plains.y, heading: 0, packX: plains.x - 0.3, packY: plains.y + 0.2, packFacing: 0 };
    e.ashes = [{ x: plains.x + 3, y: plains.y }, old];
    expect(e.ashesNear(plains.x + 0.75, plains.y + 0.2)).toBe(old);
    expect(e.ashesNear(plains.x + 1.2, plains.y)).toBeNull(); // too far off
    expect(e.startCamp(plains.x, plains.y, plains.x + 0.75, plains.y + 0.2, layout)).toBeNull();
    expect(e.fires.map(f => [f.x, f.y])).toEqual([[old.x, old.y]]);
    expect(e.camp?.fire).toEqual(old);
    expect(e.ashes).toHaveLength(1);
    // Stop before it's lit, and the old fire is as it was.
    e.cancelAction();
    expect(e.fires).toHaveLength(0);
    expect(e.ashes).toContainEqual(old);
    // Light it, and they're gone for good.
    e.startCamp(plains.x, plains.y, plains.x + 0.75, plains.y + 0.2, layout);
    run(e, plains, 120, () => !e.action);
    expect(e.fires).toHaveLength(1);
    expect(e.fires[0].litDays).not.toBeNull();
    expect(e.fires[0].on).toBeUndefined();
    expect(e.ashes).toEqual([{ x: plains.x + 3, y: plains.y }]);
  });

  it('builds a fire in about four seconds, given good wood and fair weather', () => {
    const e = create(10);
    camp(e, forest);
    let seconds = 0;
    while (e.action && seconds < 60) { e.update(0.05, forest.x, forest.y, 0); seconds += 0.05; }
    expect(seconds).toBeGreaterThan(3.5);
    expect(seconds).toBeLessThan(4.5);
  });

  it('abandons an unfinished fire when you walk off', () => {
    const e = create();
    camp(e, plains);
    e.update(0.05, plains.x + 1, plains.y, 1);
    expect(e.action).toBeNull();
    expect(e.camp).toBeNull();
    expect(e.fires).toHaveLength(0);
  });

  it('refuses camps in impossible places', () => {
    const e = create();
    expect(camp(e, peak)).toMatch(/treeline/);
    expect(camp(e, river)).toMatch(/water/);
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
    expect(wadingPace(0)).toBeLessThan(1);
    expect(wadingPace(5)).toBeCloseTo(1 / 3);
  });

  it('crosses a river at a third of walking pace, whatever the slope of its bed', () => {
    const e = create(), deep = find(s => s.wet > 0.5 && s.waterLevel - s.height > 1);
    const walk = e.travel(plains.x, plains.y, 0, false).speed;
    for (const rise of [-1, 0, 1]) expect(e.travel(deep.x, deep.y, rise, false).speed).toBeCloseTo(walk / 3);
  });

  it('chills you for hours after a swim, until a fire dries you', () => {
    const warmthAfter = (swim: boolean, fire = false) => {
      const e = create(10);
      if (swim) run(e, river, 10); else run(e, plains, 10);
      e.stats.warmth = 80;
      if (fire) e.fires.push({ ...plains, litDays: 0, burnDays: 1 });
      run(e, plains, SECONDS_PER_DAY * 3 / 24);
      return { warmth: e.stats.warmth, wet: e.stats.wetPenalty };
    };
    const dry = warmthAfter(false), wet = warmthAfter(true), dried = warmthAfter(true, true);
    expect(dry.warmth - wet.warmth).toBeGreaterThan(5);
    expect(wet.wet).toBeGreaterThan(5);
    expect(dried.wet).toBe(0);
  });

  it('loses you health when a river sweeps you under, but never below 25', () => {
    const healthAfter = (health: number) => { const e = create(); e.stats.health = health; e.sweepUnder(); return e.stats.health; };
    expect([100, 60, 40, 25, 10].map(healthAfter)).toEqual([75, 35, 25, 25, 10]);
    const e = create(10);
    e.stats.canoes = 0;
    e.sweepUnder();
    expect(e.stats.wetPenalty).toBe(30);
    expect(e.hour).toBeCloseTo(11.5);
  });

  describe('in the rain', () => {
    const HOUR = SECONDS_PER_DAY / 24;
    const out = (hours: number, { hour = 10, day = 0, type = 'rain' as WeatherType, intensity = 3 as 1 | 2 | 3, cover = 0, fire = false, wet = 0 } = {}) => {
      const e = create(hour);
      e.stats.daysTraveled += day;
      e.stats.wetPenalty = wet;
      e.weatherOverride = { ...event(type), intensity };
      e.rainCover = () => cover;
      if (fire) e.fires.push({ ...plains, litDays: 0, burnDays: 1 });
      run(e, plains, hours * HOUR);
      return e.stats;
    };

    it('soaks you even standing still, in an hour and a half of heavy rain, and less the lighter it is', () => {
      expect(out(1).wetPenalty).toBeCloseTo(20, 0);
      expect(out(1.5).wetPenalty).toBeCloseTo(30, 0);
      expect(out(6).wetPenalty).toBe(30);
      expect(out(6, { intensity: 2 }).wetPenalty).toBe(20);
      expect(out(6, { intensity: 1 }).wetPenalty).toBe(10);
      expect(out(1.5, { type: 'thunderstorm' }).wetPenalty).toBeCloseTo(30, 0);
    });

    it('wets you more slowly among trees, and not at all right under one or a roof, where you dry', () => {
      expect(out(1, { cover: 0.5 }).wetPenalty).toBeCloseTo(10, 0);
      expect(out(6, { cover: SHELTERS })).toMatchObject({ wetPenalty: 0 });
      expect(out(2, { cover: SHELTERS, wet: 30 }).wetPenalty).toBeLessThan(25);
      expect(out(6, { cover: 1 })).toMatchObject({ wetPenalty: 0 });
      expect(out(2, { cover: 1, wet: 30 }).wetPenalty).toBeLessThan(25);
      expect(out(2, { wet: 30 }).wetPenalty).toBe(30);
      expect(out(4, { cover: 1 }).warmth).toBeGreaterThan(out(4).warmth + 20);
    });

    it('can’t keep a fire from drying you, though it takes longer', () => {
      expect(out(1.9, { fire: true, wet: 30, type: 'clear' }).wetPenalty).toBeGreaterThan(0);
      expect(out(2.1, { fire: true, wet: 30, type: 'clear' }).wetPenalty).toBe(0);
      expect(out(2.1, { fire: true, wet: 30 }).wetPenalty).toBeGreaterThan(5);
      expect(out(3.1, { fire: true, wet: 30 })).toMatchObject({ wetPenalty: 0 });
      expect(out(3.1, { fire: true, wet: 30 }).warmth).toBeGreaterThan(80);
    });

    it('is a nuisance on a summer’s day, but on a fall night without a fire kills you by morning', () => {
      expect(out(4, { hour: 11, day: 22, wet: 30 }).health).toBe(100);
      expect(out(12, { hour: 18, day: 37 }).health).toBe(0);
      expect(out(12, { hour: 18, day: 37, fire: true }).health).toBe(100);
    });

    it('can’t kill you before dusk on your first day, even in a storm from the start', () => {
      expect(out(11, { hour: 9 }).health).toBeGreaterThan(0);
      expect(out(11, { hour: 9, type: 'thunderstorm' }).health).toBeGreaterThan(0);
    });

    it('soaks you as you sleep out in it', () => {
      const e = create(20);
      e.weatherOverride = { ...event('rain'), intensity: 3 };
      expect(e.startRest(plains.x, plains.y)).toBeNull();
      run(e, plains, 60, () => !e.action);
      expect(e.stats.wetPenalty).toBeGreaterThan(20);
    });

    it('loads a save from when it took two hours’ walking', () => {
      const old = JSON.parse(JSON.stringify(create().toSave()));
      Object.assign(old.stats, { wetPenalty: 10, wetHoursExposure: 1.5 });
      const { stats } = new Expedition(terrain, old);
      expect(stats.wetPenalty).toBe(10);
      expect(stats).not.toHaveProperty('wetHoursExposure');
    });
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

  describe('falling', () => {
    // A tumble so many metres down, with a thump every two.
    const tumble = (e: Expedition, drop: number) => {
      const f = new Footing(), seen: number[] = [];
      for (f.drop = 0; f.drop < drop; f.drop += 2) { f.paid += e.thump(f.owed, false); seen.push(e.stats.health); }
      f.drop = drop;
      f.paid += e.thump(f.owed, true);
      return seen;
    };

    it('takes your health a little at each thump, and as much in all as falling so far costs', () => {
      const e = create(), seen = tumble(e, 25);
      seen.forEach((health, i) => expect(health).toBeLessThan(i ? seen[i - 1] : 100));
      expect(e.stats.health).toBeCloseTo(100 - harm(25));
    });

    it('kills you if it’s far enough, but only once you’ve landed', () => {
      const huge = create(), weak = create();
      weak.stats.health = 30;
      for (const [e, drop] of [[huge, 70], [weak, 25]] as const) {
        expect(Math.min(...tumble(e, drop))).toBeGreaterThan(0);
        expect(e.dead).toBe(true);
      }
    });

    it('leaves you hurt when it knocks you out', () => {
      const e = create();
      expect(e.knockOut(true)).toMatchObject({ kind: 'wrist', splinted: false });
      expect(e.hour).toBeCloseTo(11);
      expect(create().knockOut(false).kind).toBe('ankle');
    });

    it('leaves an ankle you can’t run on, till it mends in two days, or is splinted', () => {
      const e = create(), pace = (run: boolean) => e.travel(plains.x, plains.y, 0, run), sound = pace(false).speed, dash = pace(true).speed;
      e.knockOut(false);
      expect(pace(true).running).toBe(false);
      expect(pace(false).speed).toBeLessThan(sound);
      e.injury!.splinted = true;
      expect(pace(true).running).toBe(true);
      expect(pace(true).speed).toBeLessThan(dash);
      const saved = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
      expect(saved.injury).toEqual(e.injury);
      const wellKept = () => { Object.assign(e.stats, { health: 100, energy: 100, warmth: 100, hunger: 0 }); return false; };
      run(e, plains, SECONDS_PER_DAY * 1.9, wellKept);
      expect(e.injury).not.toBeNull();
      run(e, plains, SECONDS_PER_DAY * 0.2, wellKept);
      expect(e.injury).toBeNull();
    });

    it('mends in half the time with the Mending Cuff', () => {
      const e = create();
      e.stats.artifacts.push('mending_cuff');
      e.knockOut(false);
      const wellKept = () => { Object.assign(e.stats, { health: 100, energy: 100, warmth: 100, hunger: 0 }); return false; };
      run(e, plains, SECONDS_PER_DAY * 0.9, wellKept);
      expect(e.injury).not.toBeNull();
      run(e, plains, SECONDS_PER_DAY * 0.2, wellKept);
      expect(e.injury).toBeNull();
    });

    it('turns the Night Boots of older saves into the Night Lenses', () => {
      const save = JSON.parse(JSON.stringify(create().toSave()));
      save.stats.artifacts = ['night_boots', 'worklight_lantern', 'night_lenses'];
      expect(new Expedition(terrain, save).stats.artifacts).toEqual(['night_lenses', 'worklight_lantern']);
    });

    it('sets off the Shrieking Coil once a day, if you have it', () => {
      const e = create();
      expect(e.soundCoil()).toBe(false);
      e.stats.artifacts.push('shrieking_coil');
      expect(e.soundCoil()).toBe(true);
      expect(e.soundCoil()).toBe(false);
      e.stats.daysTraveled += 1.01;
      expect(e.soundCoil()).toBe(true);
    });
  });

  describe('through the seasons', () => {
    const snow = find((s, b) => (b === 'mountains' || b === 'snow') && s.wet < -3 && s.elev > 0.72 && s.elev < 0.755);
    const WINTER = 52, CLOTHES = ['hat', 'boots', 'trousers', 'coat'] as const;
    // A night in camp by a fire, from 8 PM. Your warmth when you wake, and when that is.
    const night = (day: number, at: typeof plains, gear: readonly Item[], warmth = 100, wear: (id: ProjectId) => number = () => 0) => {
      const e = create(20);
      e.stats.daysTraveled += day;
      e.stats.warmth = warmth;
      e.insulation = asleep => insulation(i => gear.includes(i), asleep, 0, wear);
      e.fires.push({ x: at.x + 0.4, y: at.y, litDays: 0, burnDays: 1 });
      e.camp = { x: at.x, y: at.y, heading: 0, packX: at.x, packY: at.y, packFacing: 0, fire: null, made: true };
      expect(e.startRest(at.x, at.y)).toBeNull();
      const said = run(e, at, 60, () => !e.action);
      return { hour: e.hour, warmth: e.stats.warmth, health: e.stats.health, said: said.join() };
    };

    it('a fire sees you through spring, summer and fall nights on the plains', () => {
      for (const day of [1, 22, 37]) {
        const woke = night(day, plains, []);
        expect(woke.hour, `day ${day}`).toBeCloseTo(6, 0);
        expect(woke.warmth, `day ${day}`).toBeGreaterThan(60);
      }
    });

    it('a fire alone isn’t enough in winter, but is with a set of clothes or a bedroll', () => {
      const bare = night(WINTER, plains, []);
      expect(bare.said).toMatch(/fire isn’t enough/);
      expect(bare.hour < 5 || bare.hour > 20).toBe(true);
      for (const gear of [CLOTHES, ['bedroll'] as const]) {
        const woke = night(WINTER, plains, gear);
        expect(woke.said).toBe('');
        expect(woke.hour).toBeCloseTo(6, 0);
        expect(woke.warmth).toBeGreaterThan(50);
      }
    });

    it('clothes see you through a winter’s night as long as you mend them when they want it, but not worn out', () => {
      const nearlyDue = (id: ProjectId) => { const p = PROJECTS[id]; return 'patches' in p ? 0.99 / p.patches : 0; };
      // Going to bed a little cold, as you mostly do.
      const woke = night(WINTER, plains, CLOTHES, 80, nearlyDue);
      expect(woke.said).toBe('');
      expect(woke.hour).toBeCloseTo(6, 0);
      expect(night(WINTER, plains, CLOTHES, 80, () => 1).said).toMatch(/fire isn’t enough/);
    });

    it('snow country in winter wants both, when you come in from a cold day', () => {
      for (const gear of [CLOTHES, ['bedroll'] as const]) expect(night(WINTER, snow, gear, 60).said).toMatch(/fire isn’t enough/);
      const woke = night(WINTER, snow, [...CLOTHES, 'bedroll'], 60);
      expect(woke.said).toBe('');
      expect(woke.health).toBeGreaterThan(90);
    });

    it('clothes keep you going on a winter’s day', () => {
      const after = (gear: readonly Item[]) => {
        const e = create(8);
        e.stats.daysTraveled += WINTER;
        e.insulation = asleep => insulation(i => gear.includes(i), asleep);
        run(e, plains, SECONDS_PER_DAY / 3);
        return e.stats.warmth;
      };
      expect(after([])).toBeLessThan(50);
      expect(after(CLOTHES)).toBeGreaterThan(65);
    });

    describe('when it’s too late to save the game', () => {
      const freezing = (health: number) => {
        const e = create(10); // by day: soaked on a winter’s night, even a fire may not save you
        e.stats.daysTraveled += WINTER;
        e.insulation = asleep => insulation(i => (CLOTHES as readonly Item[]).includes(i), asleep);
        Object.assign(e.stats, { health, warmth: 0, wetPenalty: 30 });
        return e;
      };

      it('is once you’re nearly dead of cold, but not by a fire, nor only for being badly hurt', () => {
        const e = freezing(5), { stats } = e, before = { ...stats };
        expect(e.isPastSaving(plains.x, plains.y)).toBe(true);
        expect(stats).toEqual(before); // only looking ahead
        e.fires.push({ x: plains.x + 0.4, y: plains.y, litDays: 0, burnDays: 1 });
        expect(e.isPastSaving(plains.x, plains.y)).toBe(false);
        const hurt = create();
        hurt.stats.health = 5;
        expect(hurt.isPastSaving(plains.x, plains.y)).toBe(false);
      });

      it('leaves time, in the last game that can be saved, to light a fire and live', () => {
        const e = freezing(100);
        run(e, plains, SECONDS_PER_DAY, () => e.isPastSaving(plains.x, plains.y));
        expect(e.dead).toBe(false);
        run(e, plains, 20); // the save may be this old, or you may take this long to think of it
        expect(camp(e, plains)).toBeNull();
        run(e, plains, 120, () => !e.action);
        run(e, plains, SECONDS_PER_DAY / 24);
        expect(e.isByFire(plains.x, plains.y)).toBe(true);
        expect(e.dead).toBe(false);
        expect(e.isPastSaving(plains.x, plains.y)).toBe(false);
      });

      it('gives you a chance in a game that was saved too late', () => {
        const e = freezing(5);
        e.stats.wetPenalty = 100;
        e.reprieve();
        expect(e.isPastSaving(plains.x, plains.y)).toBe(false);
      });
    });
  });

  describe('making things', () => {
    const HOUR = SECONDS_PER_DAY / 24, WORK_HOUR = HOUR / CRAFT_PACE;
    const start = (hour = 10, pelts = 10) => {
      const e = create(hour), pack = new Inventory({ pelts }), shop = new Workshop(pack), stopped: string[] = [];
      e.onWorkStopped = (id, why) => stopped.push(`${id} ${why}`);
      return { e, pack, shop, stopped };
    };

    it('makes the clock go faster, work and all, and keeps what you’ve done when you stop', () => {
      const { e, pack, shop, stopped } = start();
      expect(e.startCraft(plains.x, plains.y, 'hat', shop)).toBeNull();
      run(e, plains, 3 * WORK_HOUR);
      expect(e.hour).toBeCloseTo(13, 1);
      expect(shop.progress('hat').hours).toBeCloseTo(3, 1);
      expect(e.action?.progressDays).toBeCloseTo(3 / 24, 2);
      e.cancelAction();
      expect(e.craft).toBeNull();
      run(e, plains, HOUR);
      expect(e.hour).toBeCloseTo(14, 1);
      expect(shop.progress('hat').hours).toBeCloseTo(3, 1);
      e.startCraft(plains.x, plains.y, 'hat', shop);
      run(e, plains, 5.1 * WORK_HOUR);
      expect(stopped).toEqual(['hat done']);
      expect([pack.count('hat'), pack.count('pelts'), e.action]).toEqual([1, 8, null]);
    });

    it('mends what you have, on the same clock, and not before it wants it', () => {
      const { e, pack, shop, stopped } = start();
      pack.add('hat');
      expect(e.startCraft(plains.x, plains.y, 'hat', shop)).toMatch(/doesn’t need mending/);
      shop.wearFor(WEARS_OUT / 2);
      expect(e.startCraft(plains.x, plains.y, 'hat', shop)).toBeNull();
      expect(e.action?.label).toBe('Mending your fur hat');
      run(e, plains, (PATCH_HOURS + 0.1) * WORK_HOUR);
      expect(stopped).toEqual(['hat done']);
      expect([pack.count('hat'), pack.count('pelts'), e.action]).toEqual([1, 9, null]);
      expect(shop.wear('hat')).toBeCloseTo(0);
    });

    it('stops when the pelts run out', () => {
      const { e, shop, stopped } = start(8, 1);
      e.startCraft(plains.x, plains.y, 'hat', shop);
      run(e, plains, 5 * WORK_HOUR);
      expect(stopped).toEqual(['hat short']);
      expect(e.startCraft(plains.x, plains.y, 'hat', shop)).toMatch(/pelts/);
    });

    it('needs daylight, firelight or a lit lantern', () => {
      const { e, shop } = start(22);
      expect(e.craftRefusal(plains.x, plains.y)).toBe('It’s too dark to work. Light a fire.');
      e.stats.worklightLantern = 1;
      expect(e.craftRefusal(plains.x, plains.y)).toBe('It’s too dark to work. Light a fire or your lantern.');
      e.stats.worklightOn = true;
      expect(e.craftRefusal(plains.x, plains.y)).toBeNull();
      e.stats.worklightOn = false;
      e.fires.push({ ...plains, litDays: 0, burnDays: 1 });
      expect(e.startCraft(plains.x, plains.y, 'hat', shop)).toBeNull();
      run(e, plains, 1);
      expect(e.craft).toBe('hat');
      e.douse(e.fires[0]);
      expect(run(e, plains, 0.1).join()).toMatch(/too dark to keep working/);
      expect(e.craft).toBeNull();
      expect(shop.progress('hat').hours).toBeGreaterThan(0);
    });
  });

  describe('canoes', () => {
    it('builds one in the woods over most of a day, which goes by in seconds', () => {
      const e = create(8);
      expect(e.canoeOption(forest.x, forest.y)).toBe('build');
      expect(e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0)).toBeNull();
      let seconds = 0;
      const messages = run(e, forest, SECONDS_PER_DAY, () => { seconds += 0.05; return !e.action; });
      expect(messages).toContain('The canoe is finished. Press B to carry it.');
      expect(e.hour).toBeCloseTo(16, 0);
      expect(seconds).toBeGreaterThan(8);
      expect(seconds).toBeLessThan(12);
      expect(e.canoes).toHaveLength(1);
      expect(e.canoeOption(forest.x, forest.y)).toBe('carry');
    });

    it('tires you, and stops when you are worn out or frozen', () => {
      const e = create(8);
      e.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      run(e, forest, 20, () => !e.action);
      expect(e.stats.energy).toBeGreaterThan(55);
      expect(e.stats.energy).toBeLessThan(65);

      const tired = create(8);
      tired.stats.energy = 20;
      tired.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      const said = run(tired, forest, 20, () => !tired.action);
      expect(said).toContain('Too tired to keep working. Rest first.');
      expect(tired.canoes[0].built).toBeGreaterThan(0.1);
      expect(tired.canoes[0].built).toBeLessThan(0.5);
      expect(tired.canoeRefusal(forest.x, forest.y)).toBe('Too tired to work. Rest first.');

      const cold = create(8);
      cold.startCanoe(forest.x, forest.y, forest.x, forest.y, 0);
      cold.stats.warmth = 15;
      expect(run(cold, forest, 1)).toContain('Too cold to keep working. Warm up by a fire first.');
      expect(cold.action).toBeNull();
      expect(cold.canoeRefusal(forest.x, forest.y)).toMatch(/Too cold/);
      cold.fires.push({ x: forest.x, y: forest.y, litDays: 0, burnDays: 1 });
      expect(cold.canoeRefusal(forest.x, forest.y)).toBeNull(); // by a fire, you can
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
      run(e, forest, 4);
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
      boat.beach(river.x, river.y, 0);
      expect(boat.hasCanoe).toBe(false);
      expect(boat.canoes).toHaveLength(1);
      // Stepping back in.
      boat.board(boat.canoes[0]);
      expect(boat.hasCanoe).toBe(true);
      expect(boat.canoes).toHaveLength(0);
      // Not one still being built.
      const half = { x: forest.x, y: forest.y, heading: 0, built: 0.5 }, builder = create(10);
      builder.canoes.push(half);
      builder.board(half);
      expect(builder.hasCanoe).toBe(false);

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

  describe('hunger', () => {
    it('is heard, put off by eating, and saved', () => {
      const e = create(10), heard: string[] = [];
      e.onStomach = n => heard.push(n);
      e.stats.hunger = 24;
      run(e, plains, 10);
      expect(heard).toEqual(['growl']);
      expect(e.eat()).toBeNull();
      expect(e.stats.hunger).toBeCloseTo(16.4, 1);
      expect(new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave()))).stats.hunger).toBe(e.stats.hunger);
    });

    it('refuses food you don’t need, or while your hands are busy', () => {
      const e = create(10);
      expect(e.eat()).toMatch(/not hungry/);
      e.stats.hunger = 30;
      e.startRest(plains.x, plains.y);
      expect(e.eat()).toMatch(/busy/);
      expect(e.stats.hunger).toBe(30);
    });

    it('is sated by mushrooms, which grow back days after they’re picked', () => {
      const e = create(10);
      expect(e.eatSnacks(50, 0.2)).toBe(0); // not hungry
      e.stats.hunger = 8;
      expect(e.eatSnacks(50, 0.2)).toBe(40);
      expect(e.stats.hunger).toBe(0);
      e.pick('3,-4');
      const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
      expect([loaded.isPicked('3,-4'), loaded.isPicked('3,-5')]).toEqual([true, false]);
      loaded.stats.daysTraveled += 11;
      expect(loaded.isPicked('3,-4')).toBe(false);
      expect(loaded.toSave().picked).toEqual({});
    });

    it('finds a berry bush it has picked bare till the next year', () => {
      const e = create(10), bush = `${BERRIES_AT}3,-4`;
      e.stats.daysTraveled = 60 + 21;
      e.pick(bush);
      expect([e.isPicked(bush), e.isPicked('3,-4')]).toEqual([true, false]);
      e.stats.daysTraveled = 60 + 39;
      expect(new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave()))).isPicked(bush)).toBe(true);
      e.stats.daysTraveled = 120 + 1;
      expect(e.isPicked(bush)).toBe(false);
      expect(e.toSave().picked).toEqual({});
    });

    it('starts full in a save from before there was hunger', () => {
      const save = JSON.parse(JSON.stringify(create().toSave()));
      delete save.stats.hunger;
      expect(new Expedition(terrain, save).stats.hunger).toBe(0);
    });
  });

  describe('harvesting', () => {
    const kill = (kind = 'doe') => ({ kind, harvested: 0 });
    const start = (hour = 10) => {
      const e = create(hour), done: unknown[] = [];
      e.onHarvested = c => done.push(c);
      return { e, done };
    };

    it('takes time and effort, longer for a bigger animal, by day or night', () => {
      const took = (kind: string, hour: number) => {
        const { e, done } = start(hour), carcass = kill(kind), before = e.stats.daysTraveled, energy = e.stats.energy;
        expect(e.startHarvest(plains.x, plains.y, carcass)).toBeNull();
        let seconds = 0;
        run(e, plains, 60, () => { seconds += 0.05; return done.length > 0; });
        expect(done).toEqual([carcass]);
        expect([carcass.harvested, e.action]).toEqual([1, null]);
        expect((e.stats.daysTraveled - before) * 24).toBeCloseTo(HARVEST[kind].hours, 1);
        expect(e.stats.energy).toBeLessThan(energy);
        return seconds;
      };
      expect(took('bison', 10)).toBeGreaterThan(took('rabbit', 10) * 3);
      expect(took('doe', 23)).toBeCloseTo(HARVEST.doe.seconds, 0);
    });

    it('is broken off by walking away, and taken up where you left it', () => {
      const { e, done } = start(), carcass = kill(), half = HARVEST.doe.seconds / 2;
      e.startHarvest(plains.x, plains.y, carcass);
      run(e, plains, half);
      run(e, { x: plains.x + 1, y: plains.y }, 0.1);
      expect(e.action).toBeNull();
      expect(carcass.harvested).toBeCloseTo(0.5, 1);
      run(e, plains, 20);
      expect(done).toEqual([]);
      e.startHarvest(plains.x, plains.y, carcass);
      run(e, plains, half + 0.5);
      expect(done).toEqual([carcass]);
    });

    it('is refused when you’re worn out or carrying a canoe', () => {
      const { e } = start();
      e.stats.energy = 5;
      expect(e.startHarvest(plains.x, plains.y, kill())).toMatch(/tired/);
      e.stats.energy = 80;
      e.stats.canoes = 1;
      expect(e.startHarvest(plains.x, plains.y, kill())).toMatch(/canoe/);
      expect(e.action).toBeNull();
    });
  });
});
