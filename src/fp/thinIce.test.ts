import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { iceLook, iceUniforms, measureIce } from './environment';
import { Expedition } from './expedition';
import { freezes } from './snowfall';
import { createTerrain } from './terrain';
import { flawedAt, FULL, HOLDS, Ice, isOpen, needs, soundIce, thinnessAt, type Creak, type Load } from './thinIce';

const terrain = createTerrain('expedition-1');
const WINTER = 45, SPRING = 60;
const lakes: { x: number; y: number; thin: number; depth: number; byRiver: boolean }[] = [];
for (let x = -900; x < 900; x += 6) for (let y = -900; y < 900; y += 6) {
  const s = terrain.sample(x, y);
  if (!freezes(terrain, s)) continue;
  const byRiver = [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([dx, dy]) => { const n = terrain.sample(x + dx, y + dy); return n.wet > 0 && n.lake < 0; });
  lakes.push({ x, y, thin: thinnessAt(s, x, y), depth: s.waterLevel - s.height, byRiver });
}
const share = (of: typeof lakes, is: (l: (typeof lakes)[number]) => boolean) => of.filter(is).length / of.length;

// What you hear, and after how many seconds, going at it for up to `seconds`.
const go = (load: Partial<Load> & { thick: number }, seconds = 60, ice = new Ice()) => {
  const heard: [Creak, number][] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const creak = ice.update(0.05, { crouched: false, running: false, canoe: false, ...load });
    if (creak) heard.push([creak, t]);
    if (creak === 'through') break;
  }
  return heard;
};

describe('how thick ice is', () => {
  it('thickens over the first days after a lake freezes, and thins as winter ends', () => {
    const froze = WINTER + 2;
    expect(soundIce(froze, froze)).toBeGreaterThan(HOLDS.crouched);
    expect(soundIce(froze, froze)).toBeLessThan(HOLDS.walking);
    expect(soundIce(froze + 2, froze)).toBeGreaterThan(HOLDS.running);
    expect(soundIce(froze + 5, froze)).toBe(FULL);
    expect(soundIce(WINTER + 7)).toBe(FULL); // a save from before it was known when they froze
    let last = Infinity;
    for (let day = SPRING - 4; day < SPRING + 3; day += 0.25) {
      const now = soundIce(day, froze);
      expect(now).toBeLessThanOrEqual(last);
      last = now;
    }
    expect(soundIce(SPRING - 0.1, froze)).toBeLessThan(HOLDS.walking);
    expect(soundIce(SPRING + 3, froze)).toBeLessThan(HOLDS.crouched / 2);
  });

  it('is thinner in some places than others, and beside rivers, but not by the shore', () => {
    const deep = lakes.filter(l => l.depth > 1 && !l.byRiver), river = lakes.filter(l => l.depth > 1 && l.byRiver);
    expect(deep.length).toBeGreaterThan(100);
    expect(river.length).toBeGreaterThan(3);
    const patchy = share(deep, l => l.thin > 0.35);
    expect(patchy).toBeGreaterThan(0.05);
    expect(patchy).toBeLessThan(0.4);
    const mean = (of: typeof lakes) => of.reduce((sum, l) => sum + l.thin, 0) / of.length;
    expect(mean(river)).toBeGreaterThan(mean(deep) + 0.15);
    for (const l of lakes) if (l.depth < 0.3) expect(l.thin).toBeLessThan(0);
  });

  it('holds you walking over most of a lake in the depth of winter, but not at its ends', () => {
    const holds = (sound: number) => share(lakes, l => sound * (1 - l.thin) >= HOLDS.walking);
    expect(holds(FULL)).toBeGreaterThan(0.8);
    expect(holds(FULL)).toBeLessThan(1);
    expect(holds(soundIce(WINTER, WINTER))).toBeLessThan(0.5);
  });
});

describe('thin ice', () => {
  it('never gives where it’s thick enough for how you’re going', () => {
    for (const load of [{ crouched: true }, {}, { running: true }, { canoe: true }]) {
      expect(go({ thick: needs({ crouched: false, running: false, canoe: false, ...load }), ...load })).toEqual([]);
    }
  });

  it('groans, cracks and splits before you go through, with time to turn back', () => {
    const heard = go({ thick: 4 });
    expect(heard.map(([creak]) => creak)).toEqual(['groan', 'crack', 'split', 'through']);
    expect(heard[3][1] - heard[0][1]).toBeGreaterThan(2);
    expect(heard[3][1]).toBeLessThan(8);
    expect(go({ thick: 4, crouched: true })).toEqual([]);
    expect(go({ thick: 4, running: true })[3][1]).toBeLessThan(heard[3][1]);
  });

  it('gives sooner than a weak spot in ice that looks sound', () => {
    const dark = go({ thick: 5 }), sound = go({ thick: FULL, flawed: 5 });
    expect(sound.map(([creak]) => creak)).toEqual(['groan', 'crack', 'split', 'through']);
    expect(sound[3][1]).toBeGreaterThan(dark[3][1] * 1.4);
    expect(sound[3][1]).toBeLessThan(8);
  });

  it('eases once you’re off it, and warns you again if you go back', () => {
    const ice = new Ice();
    expect(go({ thick: 4 }, 1.5, ice).map(([creak]) => creak)).toEqual(['groan', 'crack']);
    for (let t = 0; t < 10; t += 0.05) expect(ice.update(0.05, null)).toBeNull();
    expect(ice.strain).toBe(0);
    expect(go({ thick: 4 }, 1.5, ice).map(([creak]) => creak)).toEqual(['groan', 'crack']);
  });

  it('breaks off under you as you climb out, but not for ever', () => {
    const ice = new Ice(), tries: boolean[] = [];
    while (!tries.includes(true)) tries.push(ice.haul(1));
    expect(tries).toEqual([false, false, false, true]);
    expect(ice.haul(6)).toBe(true);
  });
});

describe('weak spots in ice that looks sound', () => {
  // Walking straight on over sound ice, whatever you hear: how many metres to each.
  const every = (creak: Creak) => {
    let metres = 0, heard = 0;
    for (let line = 0; line < 200; line++) {
      const ice = new Ice();
      for (let d = 0; d < 1000; d += 0.3) {
        metres += 0.3;
        if (ice.update(0.05, { thick: FULL, flawed: flawedAt(d / 6, line * 31, line, 0), crouched: false, running: false, canoe: false }) === creak) heard++;
      }
    }
    return metres / heard;
  };

  it('are met about once in crossing a lake, but seldom drop you if you go straight on', () => {
    expect(every('groan')).toBeGreaterThan(90);
    expect(every('groan')).toBeLessThan(250);
    expect(every('through')).toBeGreaterThan(700);
    expect(every('through')).toBeLessThan(2500);
  });

  it('may be anywhere, on some day or other, but hold you crouched, and never lie by the shore', () => {
    for (let i = 0; i < 50; i++) {
      const days = Array.from({ length: 300 }, (_, day) => flawedAt(i * 13.7, i * 5.3, day, 0));
      expect(Math.min(...days)).toBeLessThan(HOLDS.walking);
      expect(Math.min(...days)).toBeGreaterThan(HOLDS.crouched);
      expect(days.filter(cm => cm >= HOLDS.running).length).toBeGreaterThan(200);
      expect(flawedAt(i * 13.7, i * 5.3, i, -1.5)).toBeGreaterThan(HOLDS.running);
    }
  });
});

describe('a hole in the ice', () => {
  const at = lakes.find(l => l.depth > 2)!;
  const frozen = () => {
    const e = new Expedition(terrain);
    e.stats.daysTraveled = WINTER + 5.4;
    e.snow.lying = true;
    return e;
  };

  it('is open water that soaks and freezes you, till it freezes over', () => {
    const e = frozen();
    expect(e.isIce(at.x, at.y)).toBe(true);
    e.breakIce(at.x, at.y, 0.25);
    expect(e.isIce(at.x, at.y)).toBe(false);
    expect(e.ground(at.x, at.y).wet).toBeGreaterThan(0);
    expect(e.isIce(at.x + 0.3, at.y)).toBe(true);
    for (let t = 0; t < 3; t += 0.05) e.update(0.05, at.x, at.y, 0);
    expect(e.stats.wetPenalty).toBe(100);
    expect(e.stats.warmth).toBe(0);
    e.stats.daysTraveled += 1;
    expect(e.isIce(at.x, at.y)).toBe(true);
  });

  it('is as cold in the first days of spring, before you’ve slept', () => {
    const e = frozen();
    e.stats.daysTraveled = SPRING + 1.4;
    e.breakIce(at.x, at.y, 0.25);
    for (let t = 0; t < 3; t += 0.05) e.update(0.05, at.x, at.y, 0);
    expect(e.stats.wetPenalty).toBe(100);
  });

  it('is saved, unless it has frozen over', () => {
    const e = frozen();
    e.breakIce(at.x, at.y, 0.25);
    const again = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(again.inHole(at.x, at.y)).toBe(true);
    e.stats.daysTraveled += 1;
    expect(e.toSave().holes).toEqual([]);
    expect(isOpen(e.holes[0], e.stats.daysTraveled)).toBe(false);
  });

  it('won’t let you shoulder a canoe out of it', () => {
    const e = frozen();
    e.canoes.push({ x: at.x + 0.2, y: at.y, heading: 0, built: 1 });
    expect(e.canoeRefusal(at.x, at.y)).toBeNull();
    e.breakIce(at.x, at.y, 0.25);
    expect(e.canoeRefusal(at.x, at.y)).toMatch(/water/);
  });

  it('is drawn finely, however far out', () => {
    const far = new THREE.Vector2(70_123.4567, 215_321.7654);
    iceLook.marks = [{ x: far.x + 3.2109, z: far.y - 4.5678, hole: 1.5, cracks: 3 }];
    measureIce(far.x, far.y);
    const [mark, none] = iceUniforms.uMarks.value;
    expect(mark.x).toBeCloseTo(3.2109, 4);
    expect(mark.y).toBeCloseTo(-4.5678, 4);
    expect([none.z, none.w]).toEqual([0, 0]);
    iceLook.marks = [];
  });
});
