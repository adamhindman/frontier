import { afterEach, describe, expect, it, vi } from 'vitest';
import { Expedition } from './expedition';
import { rabbitsFeed, warrenIn, WARREN_CELL } from './herds';
import { createTerrain, METRES_PER_TILE } from './terrain';
import { afterNight, TRAPS_LEFT, TRAPS_SEEN, TRAPS_SET, type Trap, type TrapState } from './traps';

const terrain = createTerrain('expedition-1');
const spot = (() => {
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
  e.rabbitsFeed = () => true;
  return e;
}
function run(e: Expedition, seconds: number, until = () => false, away = 0) {
  const messages: string[] = [];
  for (let t = 0; t < seconds && !until(); t += 0.05) messages.push(...e.update(0.05, spot.x + away, spot.y, 0));
  return messages;
}
const lay = (e: Expedition, state: TrapState = 'set', x = 0) => {
  const trap: Trap = { x: spot.x + x, y: spot.y, heading: 0, state, due: false };
  e.traps.push(trap);
  return trap;
};
// Sleeps from 9 PM until morning beside the traps, the dice always falling as given.
function sleep(e: Expedition, roll: number) {
  vi.spyOn(Math, 'random').mockReturnValue(roll);
  e.hour = 21;
  Object.assign(e.stats, { health: 100, warmth: 100, hunger: 0 }); // or you'd be too cold to sleep through a second night on the ground
  expect(e.startRest(spot.x, spot.y)).toBeNull();
  run(e, 600, () => !e.action);
  run(e, 0.5);
}

afterEach(() => vi.restoreAllMocks());

describe('making rabbit traps', () => {
  it('takes an hour, in seconds, and puts one in your pack', () => {
    const e = create();
    let made = 0;
    e.onTrapMade = () => made++;
    expect(e.startTrap(spot.x, spot.y, 0)).toBeNull();
    const messages = run(e, 60, () => !e.action);
    expect(made).toBe(1);
    expect(messages.join()).toMatch(/Press B/);
    expect(e.hour).toBeCloseTo(10, 0);
    expect(e.trapBegun).toBe(0);
  });

  it('can be broken off and gone on with, in a save too', () => {
    const e = create();
    e.startTrap(spot.x, spot.y, 0);
    run(e, 1.5);
    e.cancelAction();
    expect(e.trapBegun).toBeGreaterThan(0.3);
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.trapBegun).toBe(e.trapBegun);
  });

  it('needs light, and no more than two in your pack', () => {
    expect(create(23).trapRefusal(spot.x, spot.y, 0)).toMatch(/too dark/);
    expect(create().trapRefusal(spot.x, spot.y, 2)).toBeNull();
    expect(create().trapRefusal(spot.x, spot.y, 3)).toMatch(/already carrying 3 traps/);
  });
});

describe('setting them', () => {
  it('is only for where rabbits feed, up to sixteen, not counting those sprung', () => {
    const e = create();
    for (let i = 0; i < TRAPS_SET; i++) expect(e.setTrap(spot.x + i, spot.y, 0)).toBeNull();
    expect(e.setTrap(spot.x, spot.y, 0)).toMatch(/16 traps/);
    e.traps[0].state = 'broken';
    expect(e.setRefusal(spot.x, spot.y)).toBeNull();
    e.rabbitsFeed = () => false;
    expect(e.setRefusal(spot.x, spot.y)).toMatch(/No rabbits/);
  });

  it('can be undone while they’re unsprung, if you’ve room for another and your hands are free', () => {
    const e = create(), set = lay(e), broken = lay(e, 'broken', 1);
    expect(e.takeUpTrap(set, 3)).toMatch(/already carrying 3 traps/);
    e.startTrap(spot.x, spot.y, 0);
    expect(e.takeUpTrap(set, 0)).toMatch(/busy/);
    e.cancelAction();
    expect(e.traps).toEqual([set, broken]);
    expect(e.takeUpTrap(set, 2)).toBeNull();
    expect(e.traps).toEqual([broken]);
  });

  it('rabbits feed within 30 m of a burrow, and nowhere if the warren isn’t there', () => {
    let plan = null;
    for (let i = 0; i < 4000 && !plan; i++) plan = warrenIn(terrain, 'traps', i % 60, Math.floor(i / 60));
    expect(plan).not.toBeNull();
    const { x, y } = plan!, feeds = (dx: number, gone?: () => boolean) => rabbitsFeed(terrain, 'traps', x + dx / METRES_PER_TILE, y, METRES_PER_TILE, gone);
    expect(feeds(0)).toBe(true);
    expect(feeds(25)).toBe(true);
    expect(feeds(0, () => true)).toBe(false);
    // Checked against every burrow about, some way out.
    const far = { x: x + 45 / METRES_PER_TILE, y };
    let nearest = Infinity;
    for (let cy = -2; cy <= 2; cy++) for (let cx = -2; cx <= 2; cx++) {
      const p = warrenIn(terrain, 'traps', Math.floor(far.x / WARREN_CELL) + cx, Math.floor(far.y / WARREN_CELL) + cy);
      for (const h of p?.holes ?? []) nearest = Math.min(nearest, Math.hypot((p!.x - far.x) * METRES_PER_TILE + h.dx, (p!.y - far.y) * METRES_PER_TILE + h.dy));
    }
    expect(feeds(45)).toBe(nearest <= 30);
  });
});

describe('a night with traps set', () => {
  it('catches about a third, breaks fewer, and leaves the rest', () => {
    const count = { set: 0, caught: 0, broken: 0, raided: 0 };
    for (let i = 0; i < 100; i++) count[afterNight(i / 100)]++;
    expect(count).toEqual({ set: 50, caught: 35, broken: 15, raided: 0 });
  });

  it('leaves each as the dice fall, seen when you wake', () => {
    for (const [roll, state] of [[0.1, 'caught'], [0.4, 'broken'], [0.9, 'set']] as const) {
      const e = create(), trap = lay(e);
      sleep(e, roll);
      expect(trap.state).toBe(state);
    }
  });

  it('clears those already sprung the next night, and those still set can catch again', () => {
    const e = create(), old = lay(e, 'broken'), rabbit = lay(e, 'caught', 1), set = lay(e, 'set', 2);
    sleep(e, 0.9);
    expect(e.traps).toEqual([set]);
    expect([old.state, rabbit.state]).toEqual(['broken', 'caught']);
    sleep(e, 0.1);
    expect(set.state).toBe('caught');
  });

  it('changes nothing while you’re awake beside them, till you leave', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const e = create(5.8), trap = lay(e);
    run(e, 20);
    expect(e.hour).toBeGreaterThan(6);
    expect(trap).toMatchObject({ state: 'set', due: true });
    run(e, 0.2, undefined, TRAPS_SEEN + 1);
    expect(trap).toMatchObject({ state: 'caught', due: false });
  });

  it('is forgotten once you’re miles off', () => {
    const e = create();
    lay(e);
    run(e, 0.2, undefined, TRAPS_LEFT - 2);
    expect(e.traps).toHaveLength(1);
    run(e, 0.2, undefined, TRAPS_LEFT + 2);
    expect(e.traps).toHaveLength(0);
  });

  it('is kept in a save', () => {
    const e = create();
    lay(e, 'caught');
    expect(new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave()))).traps).toEqual(e.traps);
  });
});

describe('bears and traps', () => {
  const after = (change: (e: Expedition) => void, lives = true) => {
    const e = create(), trap = lay(e);
    e.raidersAbout = who => who === 'bear' && lives;
    change(e);
    sleep(e, 0.1);
    return trap.state;
  };
  it('get at a rabbit in the night only where one lives, with no fire by it, and never in winter', () => {
    expect(after(() => {})).toBe('raided');
    expect(after(() => {}, false)).toBe('caught');
    expect(after(e => e.fires.push({ x: spot.x + 1, y: spot.y, litDays: 0, burnDays: 2 }))).toBe('caught');
    expect(after(e => { e.stats.daysTraveled = 50; })).toBe('caught');
  });

  it('take only a rabbit that’s there', () => {
    const e = create(), set = lay(e), caught = lay(e, 'caught');
    e.raidTrap(set, 'bear');
    e.raidTrap(caught, 'wolves');
    expect([set.state, caught.state, caught.raider]).toEqual(['set', 'raided', 'wolves']);
  });
});
