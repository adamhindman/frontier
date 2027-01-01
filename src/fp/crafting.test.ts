import { describe, it, expect } from 'vitest';
import { TENT_NIGHTS } from './campShelter';
import { insulation, PATCH_HOURS, PROJECT_IDS, PROJECTS, RAGGED, WEARS_OUT, Workshop } from './crafting';
import { Inventory, ITEMS } from './inventory';

const CLOTHES = ['hat', 'boots', 'trousers', 'coat'] as const;
const withPelts = (n: number) => { const pack = new Inventory({}); pack.add('pelts', n); return { pack, shop: new Workshop(pack) }; };

describe('projects', () => {
  it('take at least a day’s work, hats least of all, but for a splint, and each is something you can have', () => {
    for (const id of PROJECT_IDS) if (id !== 'splint') {
      expect(PROJECTS[id].hours).toBeGreaterThanOrEqual(8);
      expect(PROJECTS[id].hours).toBeGreaterThanOrEqual(PROJECTS.hat.hours);
      expect(ITEMS[id].name).toBeTruthy();
    }
  });

  it('warm you, and the bedroll only in bed', () => {
    const { pack } = withPelts(0), warm = (asleep = false) => insulation(i => pack.has(i), asleep);
    expect(warm()).toBe(0);
    pack.add('hat');
    const one = warm();
    expect(one).toBeGreaterThan(0);
    pack.add('bedroll');
    expect(warm()).toBe(one);
    expect(warm(true)).toBeGreaterThan(one + 20);
  });

  it('in bed, the bedroll you set out with is worth a little, and the fur one takes its place', () => {
    const plain = insulation(() => false, true);
    expect(plain).toBeGreaterThan(0);
    expect(plain).toBeLessThan(PROJECTS.bedroll.warms / 2);
    expect(insulation(i => i === 'bedroll', true)).toBe(PROJECTS.bedroll.warms);
    expect(insulation(() => false, true, 30)).toBeCloseTo(plain / 2);
    expect(insulation(i => i === 'tent', false)).toBe(0); // it isn't clothes
  });

  it('lose half their warmth once you’re soaked, and the bedroll too', () => {
    const warm = (item: string, asleep: boolean, wet: number) => insulation(i => i === item, asleep, wet);
    expect(warm('coat', false, 15)).toBeCloseTo(PROJECTS.coat.warms * 0.75);
    for (const wet of [30, 100]) expect(warm('coat', false, wet)).toBeCloseTo(PROJECTS.coat.warms / 2);
    expect(warm('bedroll', true, 30)).toBeCloseTo(PROJECTS.bedroll.warms / 2);
  });

  it('warm you less the more they’re worn, but never nothing', () => {
    const warm = (wear: number, wet = 0) => insulation(i => i === 'coat', false, wet, () => wear);
    expect(warm(0)).toBe(PROJECTS.coat.warms);
    expect(warm(0.5)).toBeCloseTo(PROJECTS.coat.warms * (1 - RAGGED / 2));
    expect(warm(1)).toBeCloseTo(PROJECTS.coat.warms * (1 - RAGGED));
    expect(warm(1, 30)).toBeCloseTo(PROJECTS.coat.warms * (1 - RAGGED) / 2);
    expect(warm(1, 30)).toBeGreaterThan(0);
  });

  it('are all cheaper to mend, even when worn out, than to make', () => {
    for (const id of CLOTHES) {
      expect(PROJECTS[id].patches).toBeLessThanOrEqual(PROJECTS[id].uses.count);
      expect(PROJECTS[id].patches * PATCH_HOURS).toBeLessThan(PROJECTS[id].hours);
    }
  });
});

describe('Workshop', () => {
  it('uses pelts evenly as the work goes on, the first at the start', () => {
    const { pack, shop } = withPelts(10), left: number[] = [];
    for (let h = 0; h < 30; h++) { shop.work('coat', 0.5); left.push(pack.count('pelts')); shop.work('coat', 0.5); }
    expect(left).toEqual(Array.from({ length: 30 }, (_, h) => 9 - Math.floor(h / 3)));
    expect(pack.count('coat')).toBe(1);
    expect(pack.count('pelts')).toBe(0);
  });

  it('comes out the same in small steps as in one, and only once, but for splints', () => {
    for (const id of PROJECT_IDS) {
      const { hours, uses } = PROJECTS[id], { pack, shop } = withPelts(uses.count * 2 + 1);
      let steps = 0;
      while (shop.work(id, 0.0137) !== 'done') if (++steps > 5000) throw new Error('never done');
      expect(steps * 0.0137).toBeCloseTo(hours, 1);
      expect([pack.count(id), pack.count('pelts')]).toEqual([1, uses.count + 1]);
      expect(shop.progress(id)).toEqual({ hours: 0, used: 0 });
      expect(shop.work(id, hours)).toBe('done');
      expect([pack.count(id), pack.count('pelts')]).toEqual(id === 'splint' ? [2, 1] : [1, uses.count + 1]);
      expect(!!shop.task(id)).toBe(id === 'splint');
    }
  });

  it('stops when you run out, with nothing lost, and goes on once you have more', () => {
    const { pack, shop } = withPelts(1);
    expect(shop.isShort('hat')).toBe(false);
    expect(shop.work('hat', 8)).toBe('short');
    expect(shop.progress('hat')).toEqual({ hours: 4, used: 1 });
    expect(shop.isShort('hat')).toBe(true);
    pack.add('pelts');
    expect(shop.isShort('hat')).toBe(false);
    expect(shop.work('hat', 4)).toBe('done');
    expect(pack.has('hat')).toBe(true);
  });

  it('can’t begin without a pelt', () => {
    const { shop } = withPelts(0);
    expect(shop.isShort('boots')).toBe(true);
    expect(shop.work('boots', 1)).toBe('short');
    expect(shop.toSave()).toEqual({ wear: {} });
  });

  it('keeps several things on the go, and saves them', () => {
    const { pack, shop } = withPelts(5);
    shop.work('hat', 1); shop.work('coat', 2);
    const loaded = new Workshop(pack, JSON.parse(JSON.stringify(shop.toSave())));
    expect(loaded.progress('hat')).toEqual({ hours: 1, used: 1 });
    expect(loaded.progress('coat')).toEqual({ hours: 2, used: 1 });
  });

  it('gives back every pelt from what you abandon, and leaves the rest alone', () => {
    const { pack, shop } = withPelts(8);
    shop.work('hat', 8); shop.work('boots', 1); shop.work('coat', 7);
    expect(pack.count('pelts')).toBe(2);
    shop.abandon('coat');
    expect(pack.count('pelts')).toBe(5);
    expect(shop.toSave()).toEqual({ boots: { hours: 1, used: 1 }, wear: {} });
    // The finished hat stays, and there's nothing more to get from any.
    shop.abandon('boots'); shop.abandon('boots'); shop.abandon('hat'); shop.abandon('coat');
    expect([pack.count('hat'), pack.count('pelts')]).toEqual([1, 6]);
  });

  it('turns an older save’s second set, made or begun, back into pelts', () => {
    const pack = new Inventory({ hat: 3, coat: 1, bedroll: 2, pelts: 1 });
    const shop = new Workshop(pack, { hat: { hours: 1, used: 1 }, coat: { hours: 7, used: 3 }, boots: { hours: 1, used: 1 } });
    expect((['hat', 'coat', 'bedroll', 'pelts'] as const).map(i => pack.count(i))).toEqual([1, 1, 1, 1 + 2 * 2 + 8 + 1 + 3]);
    expect(shop.toSave()).toEqual({ boots: { hours: 1, used: 1 }, wear: {} });
  });
});

describe('mending', () => {
  const dressed = (pelts: number) => { const pack = new Inventory({ hat: 1, boots: 1, trousers: 1, coat: 1, bedroll: 1, pelts }); return { pack, shop: new Workshop(pack) }; };

  it('isn’t wanted till a whole patch is, and never by the bedroll', () => {
    const { shop } = dressed(0);
    for (const id of CLOTHES) expect([shop.task(id), shop.condition(id)]).toEqual([null, 'Good']);
    shop.wearFor(WEARS_OUT / 5 - 0.01);
    expect(shop.task('coat')).toBeNull();
    shop.wearFor(0.02);
    expect(shop.task('coat')).toEqual({ mending: true, hours: PATCH_HOURS, count: 1 });
    expect([shop.condition('coat'), shop.condition('hat')]).toEqual(['Wearing thin', 'Good']);
    shop.wearFor(WEARS_OUT * 3);
    for (const id of CLOTHES) {
      expect([shop.wear(id), shop.condition(id)]).toEqual([1, 'Worn out']);
      expect(shop.task(id)!.count).toBe(PROJECTS[id].patches);
    }
    expect([shop.task('bedroll'), shop.condition('bedroll'), shop.wear('bedroll')]).toEqual([null, null, 0]);
  });

  it('is for the tent only by the nights you sleep in it, and it mends as clothes do', () => {
    const pack = new Inventory({ tent: 1, pelts: 10 }), shop = new Workshop(pack);
    shop.wearFor(WEARS_OUT);
    expect([shop.wear('tent'), shop.task('tent')]).toEqual([0, null]);
    const told = Array.from({ length: TENT_NIGHTS }, () => shop.wearTent(1)).flat();
    expect(told).toEqual(['tent']);
    expect(shop.wear('tent')).toBeCloseTo(1);
    shop.wearTent(1);
    expect(shop.task('tent')).toEqual({ mending: true, hours: PROJECTS.tent.patches * PATCH_HOURS, count: PROJECTS.tent.patches });
    expect(shop.work('tent', 100)).toBe('done');
    expect([shop.wear('tent'), pack.count('tent')]).toEqual([0, 1]);
    expect(new Workshop(new Inventory({})).wearTent(50)).toEqual([]);
  });

  it('tells you once as each becomes threadbare, and leaves alone what you haven’t got', () => {
    const shop = new Workshop(new Inventory({ hat: 1 }));
    expect(shop.wearFor(WEARS_OUT * 0.4)).toEqual([]);
    expect(shop.wearFor(WEARS_OUT * 0.2)).toEqual(['hat']);
    expect(shop.wearFor(WEARS_OUT)).toEqual([]);
    expect([shop.wear('coat'), shop.condition('coat')]).toEqual([0, null]);
  });

  it('takes a pelt and some hours a patch, and each does its good as it’s done', () => {
    const { pack, shop } = dressed(12);
    shop.wearFor(WEARS_OUT);
    let hours = 0;
    while (shop.work('coat', 0.0137) !== 'done') {
      hours += 0.0137;
      expect(shop.wear('coat')).toBeCloseTo(1 - Math.floor(hours / PATCH_HOURS + 1e-9) / 5);
    }
    expect(hours).toBeCloseTo(5 * PATCH_HOURS, 1);
    expect(shop.wear('coat')).toBeCloseTo(0);
    expect(shop.condition('coat')).toBe('Good');
    expect([pack.count('coat'), pack.count('pelts')]).toEqual([1, 7]);
  });

  it('stops when the pelts run out, keeping what’s done, and goes on from there in a loaded game', () => {
    const { pack, shop } = dressed(1);
    shop.wearFor(WEARS_OUT * 0.7);
    expect(shop.work('trousers', 100)).toBe('short');
    expect([shop.isShort('trousers'), shop.share('trousers')]).toEqual([true, 0.5]);
    expect(shop.wear('trousers')).toBeCloseTo(0.7 - 1 / 3);
    pack.add('pelts', 2);
    shop.work('trousers', 1);
    const loaded = new Workshop(pack, JSON.parse(JSON.stringify(shop.toSave())));
    expect(loaded.wear('trousers')).toBeCloseTo(0.7 - 1 / 3);
    expect(loaded.progress('trousers')).toEqual({ hours: PATCH_HOURS + 1, used: 2, patches: 2 });
    expect(loaded.work('trousers', PATCH_HOURS - 1)).toBe('done');
    expect(loaded.wear('trousers')).toBeCloseTo(0.7 - 2 / 3);
    expect(pack.count('pelts')).toBe(1);
  });

  it('gives you an evening’s work every few days, once you have a full set', () => {
    const { pack, shop } = dressed(100);
    let hours = 0, evenings = 0;
    for (let day = 0; day < 60; day++) {
      shop.wearFor(1);
      const wanting = CLOTHES.flatMap(id => shop.task(id) ?? []);
      if (wanting.length) evenings++;
      hours += wanting.reduce((sum, t) => sum + t.hours, 0);
      for (const id of CLOTHES) shop.work(id, 100);
      for (const id of CLOTHES) expect(shop.wear(id)).toBeLessThan(1 / PROJECTS[id].patches);
    }
    expect(hours / 60).toBeGreaterThan(0.3);
    expect(hours / 60).toBeLessThan(1);
    expect(evenings).toBeGreaterThan(7);
    expect(evenings).toBeLessThan(18);
    expect(100 - pack.count('pelts')).toBeLessThan(20); // over a year
  });

  it('goes on in a game saved when a patch took three hours, and each still does its good', () => {
    const pack = new Inventory({ trousers: 1, pelts: 0 });
    // Two patches wanted: the first sewn on, and the second, its pelt cut, half or nearly done.
    for (const hours of [4.5, 5.9]) {
      const shop = new Workshop(pack, { trousers: { hours, used: 2, patches: 2 }, wear: { trousers: 0.7 - 1 / 3 } });
      expect(shop.share('trousers')).toBeCloseTo(hours / 6);
      expect(shop.work('trousers', 100)).toBe('done');
      expect(shop.wear('trousers')).toBeCloseTo(0.7 - 2 / 3);
    }
  });
});
