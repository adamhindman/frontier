import { describe, expect, it } from 'vitest';
import { Inventory } from './inventory';
import { dawnsBy, KEEPS, lostLine } from './spoilage';

function packOn(day: number, save = {}) {
  const now = { day }, pack = new Inventory(save, () => now.day);
  return { now, pack };
}

describe('meat going bad', () => {
  it('takes two days raw, four cooked and thirty smoked', () => {
    expect(KEEPS).toMatchObject({ meat: 2, cooked: 4, smoked: 30 });
    const { now, pack } = packOn(1);
    pack.add('meat', 5); pack.add('cooked', 4); pack.add('smoked', 3); pack.add('pelts', 2);
    const left = () => [pack.count('meat'), pack.count('cooked'), pack.count('smoked'), pack.count('pelts')];
    now.day = 2.9; expect(pack.spoil()).toEqual({}); expect(left()).toEqual([5, 4, 3, 2]);
    now.day = 3; expect(pack.spoil()).toEqual({ meat: 5 }); expect(left()).toEqual([0, 4, 3, 2]);
    now.day = 5; expect(pack.spoil()).toEqual({ cooked: 4 });
    now.day = 30.9; expect(pack.spoil()).toEqual({});
    now.day = 31; expect(pack.spoil()).toEqual({ smoked: 3 }); expect(left()).toEqual([0, 0, 0, 2]);
  });

  it('goes by when you got each piece, and you use the oldest first', () => {
    const { now, pack } = packOn(1);
    pack.add('meat', 2);
    now.day = 2;
    pack.add('meat', 3);
    expect(pack.takeOldest('meat', 1)).toEqual([1]);
    expect(pack.take('meat', 5)).toBe(false);
    now.day = 3;
    expect(pack.spoil()).toEqual({ meat: 1 });
    expect(pack.count('meat')).toBe(3);
    pack.putBack('meat', [1.5]); // off a rack or a fire, as old as it was
    expect(pack.takeOldest('meat', 2)).toEqual([1.5, 2]);
  });

  it('keeps its dates in a save, and is fresh in one from before there were any', () => {
    const { now, pack } = packOn(1);
    pack.add('meat', 2);
    now.day = 2.5;
    const loaded = new Inventory(JSON.parse(JSON.stringify(pack.toSave())), () => 3);
    expect(loaded.spoil()).toEqual({ meat: 2 });
    const old = packOn(20, { meat: 7, cooked: 1 });
    expect(old.pack.spoil()).toEqual({});
    old.now.day = 22;
    expect(old.pack.spoil()).toEqual({ meat: 7 });
  });

  it('is found out at dawn, once a day', () => {
    expect(dawnsBy(3.2)).toBe(dawnsBy(2.3));
    expect(dawnsBy(3.25)).toBe(dawnsBy(3.2) + 1);
  });

  it('is told in words', () => {
    expect(lostLine({})).toBeNull();
    expect(lostLine({ meat: 1 })).toBe('One piece of raw meat went bad in the night.');
    expect(lostLine({ meat: 4, cooked: 1 })).toBe('Four pieces of raw meat and one of cooked went bad in the night.');
    expect(lostLine({ meat: 28, cooked: 2, smoked: 3 })).toBe('28 pieces of raw meat, two of cooked and three of smoked went bad in the night.');
    expect(lostLine({ fish: 1 })).toBe('One raw fish went bad in the night.');
    expect(lostLine({ meat: 1, cookedFish: 2 })).toBe('One piece of raw meat and two cooked fish went bad in the night.');
    expect(lostLine({ berries: 1 })).toBe('One berry went bad in the night.');
    expect(lostLine({ cooked: 1, berries: 36 })).toBe('One piece of cooked meat and 36 berries went bad in the night.');
  });

  it('takes three days for berries', () => {
    const { now, pack } = packOn(20);
    pack.add('berries', 2);
    now.day = 22;
    pack.add('berries');
    expect(pack.spoil()).toEqual({});
    now.day = 23.2;
    expect(pack.spoil()).toEqual({ berries: 2 });
    expect(pack.count('berries')).toBe(1);
  });
});
