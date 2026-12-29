import { describe, expect, it } from 'vitest';
import { afterSteak, FISH_HOURS, STEAK_HOURS } from '../hunger';
import { Expedition, SECONDS_PER_DAY } from './expedition';
import { adrift, biteRate, Cast, FISH_PACE, FLIGHT, holdsFish, landingSpot, LINE_LONG, RISE, UNDER, type CastEvent } from './fishing';
import { Inventory } from './inventory';
import { rackState, SMOKE_DAYS, type Rack } from './smoking';
import { createTerrain, METRES_PER_TILE } from './terrain';

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const fair = { weather: 'clear', winter: false, rising: false } as const;
const DT = 0.05, HOURS = DT * FISH_PACE * 24 / SECONDS_PER_DAY;

// Runs a cast till something of a kind happens, and says how many seconds that took.
function until(cast: Cast, wanted: CastEvent, rate = 1) {
  for (let t = DT; t < 600; t += DT) if (cast.update(DT, HOURS, rate) === wanted) return t;
  throw new Error(`never ${wanted}`);
}

describe('a cast', () => {
  it('flies, waits, twitches and goes under, and then a click lands the fish', () => {
    for (let seed = 1; seed < 40; seed++) {
      const cast = new Cast(random(seed));
      expect(until(cast, 'landed')).toBeCloseTo(FLIGHT, 0);
      until(cast, 'twitch');
      expect(cast.state).toBe('nibbling');
      until(cast, 'under');
      expect(cast.strike()).toBe('caught');
    }
  });

  it('is lost by clicking too early or too late, and the line stays out for another', () => {
    const cast = new Cast(random(3));
    until(cast, 'twitch');
    expect(cast.strike()).toBe('early');
    expect(cast.state).toBe('waiting');
    until(cast, 'under');
    expect(until(cast, 'gone')).toBeCloseTo(UNDER, 0);
    expect(cast.state).toBe('waiting');
    until(cast, 'under');
    expect(cast.strike()).toBe('caught');
  });

  it('is pulled in by clicking with nothing there', () => {
    const cast = new Cast(random(5));
    until(cast, 'landed');
    expect(cast.strike()).toBe('pulled');
  });

  it('is slow at midday, and much quicker at dusk', () => {
    const wait = (hour: number) => {
      let total = 0;
      for (let seed = 1; seed <= 200; seed++) total += until(new Cast(random(seed * 977)), 'under', biteRate({ hour, ...fair }));
      return total / 200;
    };
    const noon = wait(13), dusk = wait(19.5);
    expect(noon).toBeGreaterThan(12);
    expect(noon).toBeLessThan(25);
    expect(dusk).toBeLessThan(noon * 0.65);
  });
});

it('bites come sooner where fish rise, and later in storms and winter', () => {
  const at = { hour: 12, ...fair }, rate = biteRate(at);
  expect(biteRate({ ...at, rising: true })).toBeCloseTo(rate * RISE.sooner);
  expect(biteRate({ ...at, weather: 'thunderstorm' })).toBeLessThan(rate);
  expect(biteRate({ ...at, winter: true })).toBeLessThan(rate);
  expect(biteRate({ ...at, hour: 1 })).toBeLessThan(rate);
});

it('fish are in fresh water of some depth, never the sea or white water', () => {
  const water = { wet: 1, elev: 0.5, height: 9, waterLevel: 10 }, waters = (s: object, fall = 0) =>
    ({ sample: () => ({ ...water, ...s }), flow: () => ({ fall }) }) as unknown as Parameters<typeof holdsFish>[0];
  const holds = (s: object, fall?: number) => holdsFish(waters(s, fall), 0, 0, METRES_PER_TILE, 1);
  expect(holds({})).toBe(true);
  expect(holds({ wet: -1 })).toBe(false);
  expect(holds({ elev: 0.2 })).toBe(false);
  expect(holds({ height: 9.9 })).toBe(false);
  expect(holds({}, 0.1)).toBe(false);
});

describe('a cork cast from a canoe', () => {
  const you = { x: 100, z: 50 }, still = { x: 0, y: 0 }, off = (p: { x: number; z: number }) => Math.hypot(p.x - you.x, p.z - you.z);

  it('stays put in still water, and goes with a current', () => {
    for (const heading of [0, 0.7, 2.5, -1.9]) {
      const at = adrift({ x: 108, z: 44 }, still, 0.1, you, heading);
      expect(at.x).toBeCloseTo(108);
      expect(at.z).toBeCloseTo(44);
    }
    const at = adrift({ x: 108, z: 44 }, { x: 0.5, y: -1 }, 0.1, you, 0.7);
    expect(at.x).toBeCloseTo(108.05);
    expect(at.z).toBeCloseTo(43.9);
  });

  it('comes along once the line’s taut', () => {
    const at = adrift({ x: 130, z: 50 }, still, 0.1, you, 0);
    expect(off(at)).toBeCloseTo(LINE_LONG);
    expect(at.z).toBeCloseTo(50);
  });

  it('is pushed aside by the hull, on the side it’s on', () => {
    // Heading north, so the bow's towards -z.
    expect(adrift({ x: 100.1, z: 48 }, still, 0.1, you, 0)).toEqual({ x: 100.6, z: 48 });
    expect(adrift({ x: 99.9, z: 48 }, still, 0.1, you, 0)).toEqual({ x: 99.4, z: 48 });
    expect(adrift({ x: 100.1, z: 44 }, still, 0.1, you, 0).x).toBeCloseTo(100.1); // well ahead of it
    // And west.
    expect(adrift({ x: 98, z: 50.1 }, still, 0.1, you, Math.PI / 2).z).toBeCloseTo(50.6);
  });
});

describe('a fish you land', () => {
  const you = { x: 100, z: 50 };

  it('comes down in front of you if it’s dry there', () => {
    const spot = landingSpot(you, 0, -1, () => 3, [])!;
    expect(spot.x).toBeCloseTo(100);
    expect(spot.z).toBeLessThan(49);
    expect(spot.top).toBe(3);
  });

  it('never in the water, even with your toes in it', () => {
    const spot = landingSpot(you, 0, -1, (_, z) => z > 50.5 ? 1 : null, [])!;
    expect(spot.z).toBeGreaterThan(50.5);
    expect(Math.hypot(spot.x - 100, spot.z - 50)).toBeLessThan(3.1); // still in reach
    expect(landingSpot(you, 0, -1, () => null, [])).toBeNull();
  });

  it('and clear of the others', () => {
    const lying: { x: number; z: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const spot = landingSpot(you, 0, -1, () => 0, lying)!;
      for (const l of lying) expect(Math.hypot(l.x - spot.x, l.z - spot.z)).toBeGreaterThan(0.39);
      lying.push(spot);
    }
  });
});

describe('on an expedition', () => {
  const terrain = createTerrain('expedition-1');
  const dry = (() => {
    for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
      const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
      if (terrain.biomeOf(s) === 'forest' && s.wet < -3 && s.elev < 0.6) return { x, y };
    }
    throw new Error('no forest');
  })();
  const create = () => {
    const e = new Expedition(terrain);
    e.weatherOverride = { type: 'clear', intensity: 1, durationHours: 1, startDays: 0 };
    return e;
  };

  it('the day goes by faster while your line’s out, and walking off pulls it in', () => {
    const e = create(), began = e.stats.daysTraveled;
    expect(e.startFishing(dry.x, dry.y)).toBeNull();
    expect(e.startFishing(dry.x, dry.y)).toMatch(/busy/);
    for (let t = 0; t < 10; t += DT) e.update(DT, dry.x, dry.y, 0);
    expect(e.isFishing).toBe(true);
    expect((e.stats.daysTraveled - began) * SECONDS_PER_DAY).toBeCloseTo(10 * FISH_PACE, 0);
    e.update(DT, dry.x + 1, dry.y, 1);
    expect(e.isFishing).toBe(false);
  });

  it('you can fish from a canoe on the water, however deep, and go on as you drift, but not while carrying it', () => {
    const e = create(), lake = (() => {
      for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
        const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
        if (s.wet > 0 && s.waterLevel - s.height > 1) return { x, y };
      }
      throw new Error('no deep water');
    })();
    expect(e.startFishing(lake.x, lake.y)).toMatch(/too deep/);
    e.stats.canoes = 1;
    expect(e.startFishing(dry.x, dry.y)).toMatch(/both hands/);
    expect(e.startFishing(lake.x, lake.y)).toBeNull();
    e.carried(1, 0);
    e.update(DT, lake.x + 1, lake.y, 0);
    expect(e.isFishing).toBe(true);
  });

  it('a fish is worth half a steak', () => {
    const e = create();
    e.stats.hunger = 20;
    expect(e.eat(FISH_HOURS)).toBeNull();
    expect(e.stats.hunger).toBe(20 - STEAK_HOURS / 2);
    expect(afterSteak(500, FISH_HOURS)).toBeLessThan(48);
  });

  it('fish and meat smoke on one rack, and come down as what they were', () => {
    const e = create(), rack: Rack = { ...dry, heading: 0, built: 1, hung: [], days: 0 };
    e.racks.push(rack);
    expect(e.hang(rack, [1, 2, 3, 4, 5, 6, 7, 8], [9, 9.5, 10])).toBeNull();
    expect(rack.hung).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 9.5, 10]);
    expect(e.takeDown(rack)).toEqual({ smoked: 0, raw: [1, 2, 3, 4, 5, 6, 7], fish: { smoked: 0, raw: [9, 9.5, 10] } });
    e.hang(rack, [1], [2, 3]);
    rack.days = SMOKE_DAYS;
    expect(rackState(rack)).toBe('done');
    expect(e.takeDown(rack)).toEqual({ smoked: 1, raw: [], fish: { smoked: 2, raw: [] } });
    e.hang(rack, [1]);
    expect(rack.fish).toBeUndefined();
  });

  it('a landed fish is saved where it lies, and picked up only once', () => {
    const e = create();
    e.landed.push({ ...dry, heading: 1, got: 3 });
    const again = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave()))), [fish] = again.landed;
    expect(fish).toEqual({ ...dry, heading: 1, got: 3 });
    expect(again.takeLanded(fish)).toBe(true);
    expect(again.takeLanded(fish)).toBe(false);
    expect(again.landed).toEqual([]);
  });

  it('fish left on the stone come back as fish', () => {
    const e = create(), fire = { ...dry, litDays: 0, burnDays: 1 };
    e.fires.push(fire);
    e.cook(e.fires[0], 0, 5, true);
    e.cook(e.fires[0], 1, 6);
    let left: unknown;
    e.onStoneCleared = l => { left = l; };
    e.douse(e.fires[0]);
    expect(left).toEqual({ raw: [6], cooked: 0, fish: { raw: [5], cooked: 0 } });
  });
});

it('raw fish keeps only a day', () => {
  const now = { day: 0 }, pack = new Inventory({}, () => now.day);
  pack.add('fish', 2);
  pack.add('meat');
  now.day = 1.1;
  expect(pack.spoil()).toEqual({ fish: 2 });
  expect(pack.has('meat')).toBe(true);
});
