import { describe, it, expect } from 'vitest';
import { BURN_DAYS, COOK_DAYS, doneness, STEAKS } from './cooking';
import { Expedition, SECONDS_PER_DAY } from './expedition';
import { createTerrain } from './terrain';

const terrain = createTerrain('expedition-1');
const at = (() => {
  for (let r = 0; r < 3000; r += 5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = terrain.sample(x, y);
    if (terrain.biomeOf(s) === 'plains' && s.wet < -3) return { x, y };
  }
  throw new Error('no plains');
})();

// By a lit fire, with what comes off the stone when it's cleared.
function byFire() {
  const e = new Expedition(terrain), cleared: { raw: number; cooked: number }[] = []; // how much of each
  e.weatherOverride = { type: 'clear', intensity: 1, durationHours: 1, startDays: 0 };
  e.hour = 10;
  e.fires.push({ x: at.x + 0.3, y: at.y, litDays: 0, burnDays: 1 });
  e.onStoneCleared = ({ raw, cooked }) => cleared.push({ raw: raw.length, cooked });
  return { e, cleared, fire: e.fires[0] };
}
function wait(e: Expedition, seconds: number, dx = 0) {
  for (let t = 0; t < seconds; t += 0.05) e.update(0.05, at.x + dx, at.y, 0);
}

describe('cooking', () => {
  it('takes ten seconds, and burns after ten more', () => {
    expect(COOK_DAYS * SECONDS_PER_DAY).toBeCloseTo(10);
    expect((BURN_DAYS - COOK_DAYS) * SECONDS_PER_DAY).toBeCloseTo(10);
    const { e, fire } = byFire();
    expect(e.cook(fire)).toBeNull();
    const steak = fire.steaks![0];
    wait(e, 9.5);
    expect(e.takeSteak(fire, steak)).toBe('raw');
    expect(fire.steaks).toEqual([steak]); // left to cook
    wait(e, 1);
    expect(doneness(steak)).toBe('cooked');
    wait(e, 10);
    expect(e.takeSteak(fire, steak)).toBe('burnt');
    expect(e.takeSteak(fire, steak)).toBeNull(); // only once
    expect(fire.steaks).toHaveLength(0);
  });

  it('lays a steak where you want it, or the nearest place free', () => {
    const { e, fire } = byFire();
    for (const wanted of [2, 2, 2]) e.cook(fire, wanted);
    expect(fire.steaks!.map(s => s.place)).toEqual([2, 1, 0]);
  });

  it('has room for three, each in its own place', () => {
    const { e, fire } = byFire();
    for (let i = 0; i < STEAKS; i++) expect(e.cook(fire)).toBeNull();
    expect(e.cook(fire)).toMatch(/no more room/);
    wait(e, 11);
    expect(e.takeSteak(fire, fire.steaks![1])).toBe('cooked');
    expect(e.cook(fire)).toBeNull();
    expect(fire.steaks!.map(s => s.place).sort()).toEqual([0, 1, 2]);
    expect(fire.steaks!.map(doneness)).toEqual(['cooked', 'cooked', 'raw']);
  });

  it('needs a lit fire, and your hands free', () => {
    const { e, fire } = byFire();
    e.stats.canoes = 1;
    expect(e.cook(fire)).toMatch(/both hands/);
    e.stats.canoes = 0;
    e.startRest(at.x, at.y);
    expect(e.cook(fire)).toMatch(/busy/);
    e.cancelAction();
    fire.litDays = null;
    expect(e.cook(fire)).toMatch(/no fire/);
  });

  // One raw, one cooked and one burnt.
  function oneOfEach() {
    const made = byFire();
    for (const days of [0, COOK_DAYS * 1.2, BURN_DAYS * 1.2]) {
      made.e.cook(made.fire);
      made.fire.steaks![made.fire.steaks!.length - 1].days = days;
    }
    return made;
  }

  it('gives back all but the burnt when the fire is put out or burns out', () => {
    const doused = oneOfEach();
    doused.e.douse(doused.fire);
    expect(doused.cleared).toEqual([{ raw: 1, cooked: 1 }]);
    const spent = oneOfEach();
    spent.fire.burnDays = 0;
    wait(spent.e, 0.1);
    expect(spent.cleared).toEqual([{ raw: 1, cooked: 1 }]);
  });

  it('gives them back once, when you walk away or are swept off', () => {
    const { e, cleared, fire } = oneOfEach();
    wait(e, 0.1, -1.3);
    expect(cleared).toHaveLength(0);
    wait(e, 0.2, -1.5);
    expect(cleared).toEqual([{ raw: 1, cooked: 1 }]);
    expect(fire.steaks).toHaveLength(0);
    expect(e.fires).toContain(fire);
    const swept = oneOfEach();
    swept.e.sweepUnder();
    expect(swept.cleared).toEqual([{ raw: 1, cooked: 1 }]);
  });

  it('burns while you rest', () => {
    const { e, fire } = byFire();
    e.cook(fire);
    expect(e.startRest(at.x, at.y)).toBeNull();
    for (let i = 0; i < 4000 && e.action; i++) wait(e, 0.05);
    expect(doneness(fire.steaks![0])).toBe('burnt');
  });

  it('keeps what is cooking through a save', () => {
    const { e, fire } = byFire();
    e.cook(fire);
    wait(e, 5);
    const loaded = new Expedition(terrain, JSON.parse(JSON.stringify(e.toSave())));
    expect(loaded.fires[0].steaks).toEqual(fire.steaks);
  });
});

describe('the flat stone', () => {
  it('is on your side of a new fire, and stays put when it goes cold and is lit again', () => {
    const e = new Expedition(terrain), layout = { x: at.x + 0.4, y: at.y + 0.3, heading: 0, packX: at.x + 0.6, packY: at.y + 0.3, packFacing: 0 };
    e.weatherOverride = { type: 'clear', intensity: 1, durationHours: 1, startDays: 0 };
    expect(e.startCamp(at.x, at.y, at.x, at.y - 0.4, layout)).toBeNull();
    expect(e.fires[0].turned).toBeCloseTo(Math.PI / 2); // you're south of it
    while (e.action) wait(e, 0.05);
    e.douse(e.fires[0]);
    expect(e.ashes[0].turned).toBeCloseTo(Math.PI / 2);
    e.startCamp(at.x + 0.4, at.y - 0.4, at.x, at.y - 0.4, layout);
    expect(e.fires[0].turned).toBeCloseTo(Math.PI / 2);
  });
});
