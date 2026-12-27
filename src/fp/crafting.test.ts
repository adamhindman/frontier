import { describe, it, expect } from 'vitest';
import { insulation, PROJECT_IDS, PROJECTS, Workshop } from './crafting';
import { Inventory, ITEMS } from './inventory';

const withPelts = (n: number) => { const pack = new Inventory({}); pack.add('pelts', n); return { pack, shop: new Workshop(pack) }; };

describe('projects', () => {
  it('take at least a day’s work, hats least of all, but for a splint, and each is something you can have', () => {
    for (const id of PROJECT_IDS) if (id !== 'splint') {
      expect(PROJECTS[id].hours).toBeGreaterThanOrEqual(8);
      expect(PROJECTS[id].hours).toBeGreaterThanOrEqual(PROJECTS.hat.hours);
      expect(ITEMS[id].name).toBeTruthy();
    }
  });

  it('warm you once however many you have, and the bedroll only in bed', () => {
    const { pack } = withPelts(0), warm = (asleep = false) => insulation(i => pack.has(i), asleep);
    expect(warm()).toBe(0);
    pack.add('hat');
    const one = warm();
    expect(one).toBeGreaterThan(0);
    pack.add('hat');
    expect(warm()).toBe(one);
    pack.add('bedroll');
    expect(warm()).toBe(one);
    expect(warm(true)).toBeGreaterThan(one + 20);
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

  it('comes out the same in small steps as in one, and can be made again', () => {
    for (const id of PROJECT_IDS) {
      const { hours, uses } = PROJECTS[id], { pack, shop } = withPelts(uses.count * 2 + 1);
      let steps = 0;
      while (shop.work(id, 0.0137) !== 'done') if (++steps > 5000) throw new Error('never done');
      expect(steps * 0.0137).toBeCloseTo(hours, 1);
      expect([pack.count(id), pack.count('pelts')]).toEqual([1, uses.count + 1]);
      expect(shop.progress(id)).toEqual({ hours: 0, used: 0 });
      expect(shop.work(id, hours)).toBe('done');
      expect([pack.count(id), pack.count('pelts')]).toEqual([2, 1]);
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
    expect(shop.toSave()).toEqual({});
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
    shop.work('hat', 8); shop.work('hat', 1); shop.work('coat', 7);
    expect(pack.count('pelts')).toBe(2);
    shop.abandon('coat');
    expect(pack.count('pelts')).toBe(5);
    expect(shop.toSave()).toEqual({ hat: { hours: 1, used: 1 } });
    // The finished hat stays, and there's nothing more to get from either.
    shop.abandon('hat'); shop.abandon('hat'); shop.abandon('coat');
    expect([pack.count('hat'), pack.count('pelts')]).toEqual([1, 6]);
  });
});
