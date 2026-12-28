import { describe, it, expect } from 'vitest';
import { CANOE_SAFE, Footing, harm, hindrance, OUT_COLD_FROM, surfaceOf, tooSteepForCanoe, tumbleChance, type Going, type Mishap } from './footing';
import { createTerrain } from './terrain';

const STEP = 1 / 60, WALK = 6;
const slope = (degrees: number) => Math.tan(degrees * Math.PI / 180);

// An even hillside falling to the east, `length` metres along the flat, then level ground.
function descend(degrees: number, how: Partial<Going> & { speed?: number; heading?: number; length?: number; seconds?: number; luck?: number } = {}) {
  const { speed = WALK, heading = 0, length = Infinity, seconds = 60, luck = 0.99, ...rest } = how;
  let slid = 0;
  const f = new Footing(() => luck),heard: Mishap[] = [], own = { x: Math.cos(heading) * speed, y: Math.sin(heading) * speed };
  let x = 0, height = 0, t = 0, went = Infinity;
  for (; t < seconds && !heard.includes('landed') && !heard.includes('stopped'); t += STEP) {
    const steep = x < length ? slope(degrees) : 0, v = f.isOff ? f.v : own;
    const now = f.update(STEP, own, {
      downhill: { x: 1, y: 0 }, steep, height, surface: surfaceOf('grass', false), safe: false, wet: false, walk: WALK,
      running: false, careful: false, unsteady: 0, braced: false, digging: false, ...rest,
    });
    if (now.includes('skid')) went = t;
    heard.push(...now);
    x += v.x * STEP; height -= v.x * STEP * steep;
    if (f.isOff) slid += Math.hypot(v.x, v.y) * STEP;
  }
  return { f, heard, went, x, slid };
}
const run = { running: true, speed: 10 }, creep = { careful: true, speed: 1.8 };

describe('carrying a canoe', () => {
  it('is stopped by a steep hillside, but not by deep water off a low bank', () => {
    const bank = { height: 11, waterLevel: 10, wet: -0.3 };
    expect(tooSteepForCanoe(bank, { height: 6, waterLevel: 10, wet: 0.7 }, 3)).toBe(false);
    expect(tooSteepForCanoe(bank, { height: 6, waterLevel: 5, wet: -0.3 }, 3)).toBe(true);
    expect(tooSteepForCanoe({ ...bank, height: 14 }, { height: 6, waterLevel: 10, wet: 0.7 }, 3)).toBe(true); // a high one
  });

  it('can be done into the water from nearly any real bank', () => {
    const terrain = createTerrain('canoe'), PROBE = 0.5;
    let banks = 0, stopped = 0, byItsBed = 0;
    for (let x = 0; x < 1500; x += 7) for (let y = 0; y < 1500; y += 7) {
      const here = terrain.sample(x, y);
      if (here.wet > 0 || here.wet < -0.4 || here.elev < 0.42) continue;
      for (let a = 0; a < 8; a++) {
        const ahead = terrain.sample(x + Math.cos(a * Math.PI / 4) * PROBE, y + Math.sin(a * Math.PI / 4) * PROBE);
        if (ahead.wet <= 0) continue;
        banks++;
        if (tooSteepForCanoe(here, ahead, PROBE * 6)) stopped++;
        if (here.height - ahead.height > CANOE_SAFE * PROBE * 6) byItsBed++;
      }
    }
    expect(banks).toBeGreaterThan(100);
    expect(byItsBed).toBeGreaterThan(0); // as it was once judged
    expect(stopped / banks).toBeLessThan(0.01);
  });
});

describe('keeping your feet', () => {
  it('is certain below 40° even running, and 60° with care', () => {
    expect(descend(39, run).heard).toEqual([]);
    expect(descend(39).heard).toEqual([]);
    expect(descend(42).heard).toContain('skid');
    expect(descend(59, creep).heard).toEqual([]);
  });

  it('is surer with the Balance Wheel: safe to 48°, and slower to go over that, with fewer tumbles', () => {
    const balanced = true;
    expect(descend(47, { ...run, balanced }).heard).toEqual([]);
    expect(descend(47, run).heard).toContain('skid');
    expect(descend(47, { balanced, seconds: 1 }).f.whir).toBeGreaterThan(0); // you hear it at work
    expect(descend(20, { balanced, seconds: 1 }).f.whir).toBe(0);
    expect(descend(47, { seconds: 1 }).f.whir).toBe(0);
    expect(descend(55, { balanced }).went).toBeGreaterThan(descend(55).went * 2);
    const luck = tumbleChance(slope(55), 1) * 0.75; // enough for a tumble without it
    expect(descend(55, { luck, length: 40 }).heard).toContain('tumble');
    expect(descend(55, { luck, length: 40, balanced }).heard).not.toContain('tumble');
  });

  it('goes the sooner the faster you go and the steeper it is, with warning first', () => {
    const running = descend(45, run),walking = descend(58), careful = descend(65, creep);
    expect(running.heard.slice(0, 3)).toEqual(['pebbles', 'scrape', 'skid']);
    expect(running.went).toBeGreaterThan(1);
    expect(running.went).toBeLessThan(descend(45).went);
    expect(descend(60, run).went).toBeLessThan(running.went);
    expect(walking.went).toBeLessThan(6);
    expect(careful.went).toBeGreaterThan(walking.went);
  });

  it('lets you zigzag down, or up, what you couldn’t walk straight down', () => {
    expect(descend(60, { heading: slope(55) }).heard).toEqual([]);
    expect(descend(65, { heading: Math.PI }).heard).toEqual([]);
  });

  it('comes back when you stop', () => {
    const f = new Footing(), g: Going = {
      downhill: { x: 1, y: 0 }, steep: slope(65), height: 0, surface: surfaceOf('grass', false), safe: false, wet: false, walk: WALK,
      running: false, careful: true, unsteady: 0, braced: false, digging: false,
    };
    while (f.slip < 0.7) f.update(STEP, { x: 1.8, y: 0 }, g);
    for (let t = 0; t < 1.5; t += STEP) f.update(STEP, { x: 0, y: 0 }, g);
    expect(f.slip).toBe(0);
  });

  it('is worse on snow or in the rain, and better among trees', () => {
    const { went } = descend(58);
    expect(descend(58, { surface: surfaceOf('snow', false) }).went).toBeLessThan(went);
    expect(descend(58, { surface: surfaceOf('grass', true) }).went).toBeLessThan(went);
    expect(descend(58, { braced: true }).went).toBeGreaterThan(went);
  });
});

describe('losing them', () => {
  it('can be saved by digging in at once', () => {
    expect(descend(55, { ...run, digging: true, seconds: 3 }).heard).toContain('saved');
  });

  it('slides you a few feet, or tumbles you to where the slope eases, by luck', () => {
    const walk = { speed: 4 }; // about what it is on ground so steep
    for (const degrees of [44, 52, 60, 70]) for (const ground of ['grass', 'rock', 'snow', 'sand'] as const) for (const how of [walk, run]) {
      const there = { ...how, surface: surfaceOf(ground, false), length: 100 }, lucky = descend(degrees, { ...there, luck: 0.99 }), not = descend(degrees, { ...there, luck: 0 });
      expect(lucky.heard.slice(-2), `${degrees}° ${ground}`).toEqual(['slide', 'stopped']);
      expect(lucky.slid).toBeLessThan(how === run ? 6 : 2.5); // metres, once off your feet
      expect(not.heard.slice(-2), `${degrees}° ${ground}`).toEqual(['tumble', 'landed']);
      expect(not.x).toBeGreaterThan(100);
      expect(not.f.headlong).toBe(how === run);
    }
  });

  it('is likelier to be a tumble the steeper it is and the faster you go, and never sure either way', () => {
    const walking = tumbleChance(slope(52), 0.8), steeper = tumbleChance(slope(65), 0.8), running = tumbleChance(slope(52), 1.6);
    expect(walking).toBeGreaterThan(0.3);
    expect(steeper).toBeGreaterThan(walking + 0.2);
    expect(running).toBeGreaterThan(walking + 0.2);
    expect(tumbleChance(slope(75), 3)).toBeLessThan(1);
    expect(tumbleChance(slope(52), 0.8, true)).toBeLessThan(walking);
  });

  it('is stopped by water, and turned to a tumble by a tree', () => {
    const f = new Footing();
    f.state = 'slide';
    expect(f.struck(3, 0)).toEqual([]);
    expect(f.struck(8, 0)).toEqual(['tumble']);
    expect(f.blow).toBe(8);
  });
});

describe('a tumble', () => {
  it('costs a little when short, knocks you out when long, and kills when huge', () => {
    expect(harm(3)).toBeLessThan(15);
    expect(harm(10)).toBeLessThan(OUT_COLD_FROM);
    expect(harm(25)).toBeCloseTo(40);
    expect(harm(59)).toBeLessThan(100);
    expect(harm(60)).toBeGreaterThanOrEqual(100);
    expect(harm(120)).toBeGreaterThan(harm(60));
    expect(harm(5, 12)).toBeGreaterThan(harm(5));
  });

  // Rolling down 55° without end, hitting the ground twice a second, with so many clicks each time: how many hits till you've caught hold.
  const hits = (clicks: number, random: () => number) => {
    const f = new Footing(random), g: Going = {
      downhill: { x: 1, y: 0 }, steep: slope(55), height: 0, surface: surfaceOf('grass', false), safe: false, wet: false, walk: WALK,
      running: false, careful: false, unsteady: 0, braced: false, digging: false,
    };
    f.state = 'slide';
    f.struck(8, 0);
    for (let n = 1; n <= 40; n++) {
      for (let i = 0; i < clicks; i++) f.grab();
      f.hitGround();
      for (let t = 0; t < 0.5; t += STEP) if (f.update(STEP, f.v, g).includes('landed')) return n;
    }
    return Infinity;
  };

  it('can be stopped by clicking, by a modest chance each time you hit the ground, and never otherwise', () => {
    expect(hits(0, () => 0)).toBe(Infinity);
    expect(hits(100, () => 0.2)).toBe(Infinity); // however fast you click
    expect(hits(1, () => 0.1)).toBe(Infinity);
    expect(hits(3, () => 0.1)).toBeLessThanOrEqual(2);
  });

  it('leaves an injury that hinders you half as much in a splint', () => {
    expect(hindrance(null, 'ankle')).toBe(0);
    expect(hindrance({ kind: 'wrist', left: 1, splinted: false }, 'ankle')).toBe(0);
    expect(hindrance({ kind: 'ankle', left: 1, splinted: false }, 'ankle')).toBe(1);
    expect(hindrance({ kind: 'ankle', left: 1, splinted: true }, 'ankle')).toBe(0.5);
  });
});
