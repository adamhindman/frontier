import { describe, it, expect } from 'vitest';
import { getWeatherEffects, type WeatherEvent, type WeatherType } from '../weather';
import { atMouth, isUnder, LEAN_TO_DAYS, shelterOf, TENT_NIGHTS, WARMS, windIn, type ShelterKind, type Side } from './campShelter';
import { insulation, Workshop } from './crafting';
import { Expedition, type CampLayout } from './expedition';
import { Inventory, type Item } from './inventory';
import { createTerrain } from './terrain';

const terrain = createTerrain('expedition-1');
const event = (type: WeatherType, intensity: 1 | 2 | 3 = 1): WeatherEvent => ({ type, intensity, durationHours: 1, startDays: 0 });
const find = (ok: (s: ReturnType<typeof terrain.sample>, biome: string) => boolean) => {
  for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
    if (ok(s, terrain.biomeOf(s))) return { x, y };
  }
  throw new Error('no such place');
};
const plains = find((s, b) => b === 'plains' && s.wet < -3), forest = find((s, b) => b === 'forest' && s.wet < -3 && s.elev < 0.6), desert = find((_, b) => b === 'desert');
type At = typeof plains;

const FURS: Item[] = ['hat', 'boots', 'trousers', 'coat'];
const HOUR = 1 / 24, EARLY = 46, MIDWINTER = 52;
// The bed where you stand, heading north, with the fire 2.4 m to its right.
const layout = (at: At): CampLayout => ({ x: at.x, y: at.y, heading: 0, packX: at.x, packY: at.y + 0.3, packFacing: 0, seat: { x: at.x + 0.12, y: at.y, facing: 0, kind: 'log' } });
const fireBy = (at: At) => ({ x: at.x + 0.4, y: at.y });

function create(hour = 10, gear: Item[] = []) {
  const e = new Expedition(terrain, undefined);
  e.weatherOverride = event('clear');
  e.hour = hour;
  e.insulation = (asleep, wet) => insulation(i => gear.includes(i), asleep, wet);
  return e;
}
function run(e: Expedition, at: At, seconds: number, until = () => false) {
  const said: string[] = [];
  for (let t = 0; t < seconds && !until(); t += 0.05) said.push(...e.update(0.05, at.x, at.y, 0));
  return said;
}
const work = (e: Expedition, at: At) => run(e, at, 60, () => !e.action);
function camped(at: At, hour = 10, gear: Item[] = []) {
  const e = create(hour, gear);
  expect(e.startCamp(at.x, at.y, fireBy(at).x, fireBy(at).y, layout(at))).toBeNull();
  work(e, at);
  expect(e.camp?.made).toBe(true);
  return e;
}
// The camp's fire goes out by itself. (Dousing it packs up the camp.)
const burnOut = (e: Expedition, at: At) => { e.fires[0].burnDays = 0; e.update(0.001, at.x, at.y, 0); expect([e.fires.length, !!e.camp]).toEqual([0, true]); };
const well = (e: Expedition) => Object.assign(e.stats, { health: 100, energy: 100, warmth: 100, hunger: 0, wetPenalty: 0 });

describe('what a shelter does', () => {
  it('is a little warmth, 5 degrees for a lean-to and 10 for a tent, and to stop nearly all the wind', () => {
    expect(WARMS).toEqual({ leanTo: 5, tent: 10 });
    const blizzard = getWeatherEffects(event('blizzard', 3)).warmthDrainMult;
    for (const kind of ['leanTo', 'tent'] as const) {
      expect(shelterOf(kind)).toMatchObject({ warms: WARMS[kind], keepsOff: 1 });
      expect(windIn(blizzard, shelterOf(kind))).toBeLessThan(1.3);
      expect(windIn(1, shelterOf(kind))).toBe(1);
    }
    expect(windIn(blizzard, null)).toBe(blizzard);
  });

  it('fails as a tent wears out: it’s less warm, and leaks once it’s threadbare', () => {
    const worn = (wear: number) => shelterOf('tent', wear);
    expect(worn(0.45).keepsOff).toBe(1);
    expect(worn(0.45).warms).toBeLessThan(10);
    expect(worn(0.7).keepsOff).toBeLessThan(1);
    expect(worn(1).keepsOff).toBeCloseTo(0.6);
    expect(worn(1).warms).toBeCloseTo(5);
    expect(shelterOf('leanTo', 1)).toEqual(shelterOf('leanTo'));
  });

  it('covers the bed and its mouth, but not outside, whichever side is open', () => {
    for (const heading of [0, 1, 2.5, -2]) for (const open of [1, -1] as Side[]) {
      const bed = { x: 10, y: 20, heading }, mouth = atMouth(bed, open);
      expect(isUnder(bed, open, bed.x, bed.y)).toBe(true);
      expect(isUnder(bed, open, mouth.x, mouth.y)).toBe(true);
      const beyond = atMouth(bed, -open as Side);
      expect(isUnder(bed, open, beyond.x, beyond.y)).toBe(false);
      expect(isUnder(bed, open, bed.x - Math.sin(heading) * 0.3, bed.y - Math.cos(heading) * 0.3)).toBe(false);
    }
  });
});

describe('a lean-to', () => {
  it('takes a couple of hours in a forest, more where wood is scarcer, and can’t be built without any', () => {
    const inWoods = camped(forest), out = camped(plains);
    expect(inWoods.leanToDays(forest.x, forest.y)! * 24).toBeCloseTo(2, 0);
    expect(out.leanToDays(plains.x, plains.y)!).toBeGreaterThan(LEAN_TO_DAYS * 1.5);
    const from = inWoods.stats.daysTraveled;
    expect(inWoods.startLeanTo(forest.x, forest.y, layout(forest), 1)).toBeNull();
    expect(work(inWoods, forest)).toEqual([]);
    expect((inWoods.stats.daysTraveled - from) / HOUR).toBeCloseTo(inWoods.leanToDays(forest.x, forest.y)! * 24, 0);
    expect(inWoods.shelterAt(forest.x, forest.y)?.kind).toBe('leanTo');
    expect(inWoods.leanToRefusal(forest.x, forest.y)).toMatch(/already/);

    const dry = create();
    dry.startCamp(desert.x, desert.y, fireBy(desert).x, desert.y, layout(desert));
    work(dry, desert);
    expect(dry.leanToRefusal(desert.x, desert.y)).toMatch(/no wood/);
    expect(create().leanToRefusal(forest.x, forest.y)).toMatch(/Make camp first/);
  });

  it('keeps the work done when you stop, and can be built by firelight but not in the dark', () => {
    const e = camped(forest, 22);
    e.startLeanTo(forest.x, forest.y, layout(forest), 1);
    run(e, forest, 2);
    e.cancelAction();
    const { built } = e.unfinishedLeanTo(forest.x, forest.y)!;
    expect(built).toBeGreaterThan(0.1);
    expect(e.shelterAt(forest.x, forest.y)).toBeNull();
    e.startLeanTo(forest.x, forest.y, layout(forest), 1);
    expect(e.action!.progressDays / e.action!.durationDays).toBeCloseTo(built);
    burnOut(e, forest);
    expect(run(e, forest, 0.2).join()).toMatch(/too dark to keep working/);
    expect(e.unfinishedLeanTo(forest.x, forest.y)).not.toBeNull();
  });

  const built = () => {
    const e = camped(forest);
    e.startLeanTo(forest.x, forest.y, layout(forest), 1);
    work(e, forest);
    return e;
  };

  it('stays when you go, fire out or not, and is there when you come back, in a saved game too', () => {
    const e = built(), far = { x: forest.x + 30, y: forest.y };
    e.douse(e.fires[0]);
    run(e, far, 0.1);
    expect(e.camp).toBeNull();
    const again = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    again.weatherOverride = event('clear');
    expect(again.leanTos).toHaveLength(1);
    expect(again.shelterAt(forest.x, forest.y)?.kind).toBe('leanTo');
    // Your bed goes back in it, with no fire, and then you can light that.
    expect(again.campIn(forest.x, forest.y, again.leanTos[0].ring)).toBeNull();
    work(again, forest);
    expect(again.camp).toMatchObject({ x: forest.x, y: forest.y, made: true, fire: fireBy(forest) });
    expect([again.fires.length, again.bedOpens]).toEqual([0, 1]);
    expect(again.canRelight(forest.x, forest.y)).toBe(true);
    expect(again.relight(forest.x, forest.y)).toBeNull();
    // Given up half way, or lit, it's still there.
    again.cancelAction();
    expect(again.leanTos).toHaveLength(1);
    again.relight(forest.x, forest.y);
    work(again, forest);
    expect([again.fires.length, again.ashes.length, again.leanTos.length]).toEqual([1, 0, 1]);
  });

  it('is where the bed goes if you make camp there again, whatever was asked for', () => {
    const e = built();
    e.douse(e.fires[0]);
    e.packUp();
    expect(e.startCamp(forest.x, forest.y, fireBy(forest).x, forest.y, { ...layout(forest), x: forest.x + 0.6, heading: 1 })).toBeNull();
    work(e, forest);
    expect(e.camp).toMatchObject({ x: forest.x, y: forest.y, heading: 0 });
    expect(e.bedOpens).toBe(1);
  });

  it('goes for good only when its ring of stones does', () => {
    const e = built();
    e.douse(e.fires[0]);
    let others = 0;
    while (e.leanTos.length) {
      e.fires.push({ x: forest.x + 50 + others, y: forest.y, litDays: 0, burnDays: 1 });
      e.douse(e.fires[0]);
      if (++others > 20) throw new Error('never goes');
      expect(e.leanTos.length).toBe(e.ashes.some(a => a.x === fireBy(forest).x && a.y === forest.y) ? 1 : 0);
    }
    expect(others).toBe(5);
  });
});

describe('a tent', () => {
  it('is up in under an hour, day or night, with or without wood, and is packed up with your camp', () => {
    for (const at of [forest, desert]) {
      const e = create(23);
      e.startCamp(at.x, at.y, fireBy(at).x, at.y, layout(at));
      work(e, at);
      const from = e.stats.daysTraveled;
      expect(e.pitchTent(at.x, at.y, layout(at), 1)).toBeNull();
      expect(e.shelterAt(at.x, at.y)).toBeNull();
      expect(work(e, at)).toEqual([]);
      expect((e.stats.daysTraveled - from) / HOUR).toBeLessThan(1);
      expect(e.shelterAt(at.x, at.y)?.kind).toBe('tent');
      expect(e.leanToRefusal(at.x, at.y)).toMatch(/tent/);
      expect(e.tentRefusal(at.x, at.y)).toMatch(/already/);
      expect(new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave()))).shelterAt(at.x, at.y)?.kind).toBe('tent');
      e.packUp();
      expect(e.shelterAt(at.x, at.y)).toBeNull();
    }
  });

  it('comes down again if you stop half way', () => {
    const e = camped(forest);
    e.pitchTent(forest.x, forest.y, layout(forest), 1);
    run(e, forest, 1);
    e.cancelAction();
    expect(e.camp).toMatchObject({ made: true });
    expect(e.camp!.tent).toBeUndefined();
  });

  it('lasts weeks of nights', () => {
    const shop = new Workshop(new Inventory({ tent: 1 }));
    for (let n = 0; n < TENT_NIGHTS / 2 - 1; n++) shop.wearTent(1);
    expect(shelterOf('tent', shop.wear('tent')).keepsOff).toBe(1);
  });
});

describe('a night in one', () => {
  // From 8 PM, going to bed warm. What you were told, if you were woken, and how you are.
  const night = (kind: ShelterKind | null, day: number, weather: WeatherEvent, gear: Item[], fire: boolean, wet = 0) => {
    const e = create(20, gear);
    e.stats.daysTraveled += day;
    e.weatherOverride = weather;
    e.fires.push({ ...fireBy(plains), litDays: 0, burnDays: 1 });
    e.camp = { ...layout(plains), fire: fireBy(plains), made: true, ...(kind === 'tent' && { tent: { open: 1 as Side, built: 1 } }) };
    if (kind === 'leanTo') e.fires[0].leanTo = { ...layout(plains), open: 1, built: 1 };
    if (!fire) burnOut(e, plains);
    well(e);
    e.stats.wetPenalty = wet;
    expect(e.startRest(plains.x, plains.y)).toBeNull();
    const said = work(e, plains).join();
    return { said, hour: e.hour, warmth: e.stats.warmth, health: e.stats.health, wet: e.stats.wetPenalty };
  };
  const KINDS = ['leanTo', 'tent'] as const, SNOW = event('snow', 1), BLIZZARD = event('blizzard', 3);
  const sleptThrough = (n: ReturnType<typeof night>) => { expect(n.said).toBe(''); expect(n.hour).toBeCloseTo(6, 0); };

  it('keeps you dry in rain and snow, where in the open you’d be soaked', () => {
    for (const weather of [event('rain', 3), event('thunderstorm', 3), BLIZZARD]) {
      expect(night(null, 22, weather, [], false).wet).toBeGreaterThan(10);
      for (const kind of KINDS) expect(night(kind, 22, weather, [], false).wet).toBeLessThan(1);
    }
  });

  it('with your bedroll and furs, does without a fire in light snow as winter comes', () => {
    for (const kind of KINDS) sleptThrough(night(kind, 42, SNOW, FURS, false));
    expect(night(null, EARLY, SNOW, FURS, false).warmth).toBeLessThan(night('leanTo', EARLY, SNOW, FURS, false).warmth);
  });

  it('with that bedroll, a midwinter’s blizzard takes a fire too', () => {
    for (const kind of KINDS) {
      expect(night(kind, MIDWINTER, BLIZZARD, FURS, false).said).toMatch(/freezing/);
      const woke = night(kind, MIDWINTER, BLIZZARD, FURS, true);
      sleptThrough(woke);
      expect(woke.health).toBeGreaterThan(90);
    }
  });

  it('with the fur bedroll and furs, sees you through a midwinter’s blizzard with the fire out, but not without furs', () => {
    for (const kind of KINDS) {
      const woke = night(kind, MIDWINTER, BLIZZARD, [...FURS, 'bedroll'], false);
      sleptThrough(woke);
      expect(woke.health).toBeGreaterThan(70);
      expect(night(kind, MIDWINTER, BLIZZARD, ['bedroll'], false).said).toMatch(/freezing/);
    }
    expect(night(null, MIDWINTER, BLIZZARD, [...FURS, 'bedroll'], false).said).toMatch(/freezing/);
  });

  it('is warmer in a tent, and colder if you go to bed wet', () => {
    const gear: Item[] = [...FURS, 'bedroll'];
    expect(night('tent', MIDWINTER, SNOW, gear, false).warmth).toBeGreaterThan(night('leanTo', MIDWINTER, SNOW, gear, false).warmth);
    expect(night('tent', MIDWINTER, SNOW, gear, false, 30).warmth).toBeLessThan(night('tent', MIDWINTER, SNOW, gear, false).warmth);
  });
});

describe('sitting at work at its mouth', () => {
  it('keeps you dry, though you stood outside it when you sat down', () => {
    const wetAfterwards = (sheltered: boolean) => {
      const e = camped(forest), shop = new Workshop(new Inventory({ pelts: 20 })), you = { x: forest.x + 0.3, y: forest.y + 0.35 };
      if (sheltered) e.fires[0].leanTo = { ...layout(forest), open: 1, built: 1 };
      burnOut(e, forest);
      e.weatherOverride = event('rain', 3);
      expect(e.startCraft(you.x, you.y, 'coat', shop)).toBeNull();
      run(e, you, 5);
      return e.stats.wetPenalty;
    };
    expect(wetAfterwards(true)).toBe(0);
    expect(wetAfterwards(false)).toBeGreaterThan(5);
  });
});
