import { describe, expect, it } from 'vitest';
import { GOODS, Inventory, type Item } from './inventory';
import { MARKUP, WORTH, asking, offer, payment, priceTag, refusal, traded, type Part } from './trade';
import { WARES } from './villageProps';

const pack = (counts: Partial<Record<Item, number>>) => (item: Item) => counts[item] ?? 0;
const worth = (give: Part[]) => give.reduce((sum, { item, count }) => sum + WORTH[item]! * count, 0);
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

describe('what a trader asks', () => {
  it('is pelts, when you have enough, and no more than the price', () => {
    expect(payment('coat', 1, pack({ pelts: 50 }))).toEqual([{ item: 'pelts', count: 38 }]);
    expect(payment('cartridges', 10, pack({ pelts: 30 }))).toEqual([{ item: 'pelts', count: 4 }]);
  });

  it('makes up what pelts don’t cover with meat', () => {
    expect(payment('cartridges', 10, pack({ pelts: 30, meat: 5 }))).toEqual([{ item: 'pelts', count: 3 }, { item: 'meat', count: 3 }]);
    expect(payment('hat', 1, pack({ meat: 40 }))).toEqual([{ item: 'meat', count: 30 }]);
  });

  it('takes spare clothes, but never the thing you’re buying, nor cartridges', () => {
    const give = payment('coat', 1, pack({ boots: 4, trousers: 2, bedroll: 2, cartridges: 999 }))!;
    expect(give.some(p => p.item === 'cartridges')).toBe(false);
    expect(worth(give)).toBeGreaterThanOrEqual(asking('coat', 1));
    expect(payment('hat', 1, pack({ hat: 5 }))).toBeNull();
  });

  it('takes trade goods only for what you’re otherwise short, and nothing they make needless', () => {
    expect(payment('cartridges', 10, pack({ pelts: 30, goods: 12 }))).toEqual([{ item: 'pelts', count: 4 }]);
    expect(payment('hat', 1, pack({ goods: 12 }))).toEqual([{ item: 'goods', count: 3 }]);
    expect(payment('cartridges', 10, pack({ pelts: 3, goods: 12 }))).toEqual([{ item: 'pelts', count: 1 }, { item: 'goods', count: 1 }]);
    expect(payment('hat', 1, pack({ medal: 1, fishing: 1 }))).toBeNull();
  });

  it('names fish and trade goods', () => {
    expect(traded({ nation: 'hargan', woman: true }, 'the fur hat', 'hat', 1, [{ item: 'smokedFish', count: 3 }, { item: 'goods', count: 2 }])[0])
      .toBe('You hand over three smoked fish and two pieces of your trade goods. She nods, and you put the fur hat in your pack.');
  });

  it('always covers the price, never with more than you have, and never with much to spare', () => {
    const items: Item[] = ['pelts', 'meat', 'cooked', 'smoked', 'fish', 'cookedFish', 'smokedFish', 'hat', 'boots', 'trousers', 'bedroll', 'coat', 'goods'];
    for (let k = 0; k < 500; k++) {
      const counts = Object.fromEntries(items.map(i => [i, Math.floor(rand() * rand() * 30)])) as Record<Item, number>;
      const [item, count] = ([['cartridges', 10], ['smoked', 3], ['hat', 1], ['boots', 1], ['coat', 1]] as const)[Math.floor(rand() * 5)];
      const give = payment(item, count, pack(counts)), price = asking(item, count);
      const have = items.filter(i => i !== item).reduce((sum, i) => sum + WORTH[i]! * counts[i], 0);
      if (!give) { expect(have).toBeLessThan(price); continue; }
      for (const p of give) expect(p.count).toBeLessThanOrEqual(counts[p.item]);
      expect(worth(give)).toBeGreaterThanOrEqual(price - 1e-6);
      expect(worth(give) - price).toBeLessThan(Math.max(...give.map(p => WORTH[p.item]!)) + 1e-6);
    }
  });
});

it('trade goods are a stock that runs out for good, and an old save’s one bundle becomes all of it', () => {
  const old = new Inventory({ goods: 1 });
  expect(old.count('goods')).toBe(GOODS);
  old.take('goods', GOODS - 1);
  const later = new Inventory(old.toSave());
  expect(later.count('goods')).toBe(1);
  later.take('goods');
  const spent = new Inventory(JSON.parse(JSON.stringify(later.toSave())));
  expect(spent.has('goods')).toBe(false);
  expect(spent.hasHad('goods')).toBe(true);
  expect(new Inventory().hasHad('goods')).toBe(false);
});

describe('what the trader does', () => {
  it('lays a hand on it, points at what they want and holds up how many, and tells you how to take it', () => {
    const { lines } = offer({ nation: 'hargan', woman: true }, 'the fur coat', 'coat', [{ item: 'pelts', count: 12 }, { item: 'meat', count: 2 }], false, rand);
    expect(lines[0]).toMatch(/^She lays a hand on the fur coat, points at your pelts, and counts twelve on her fingers, then at your raw meat, and holds up two fingers: “[^”]+”$/);
    expect(lines[1]).toMatch(/^Fur coat: /); // you haven't one, so it's described
    expect(lines[lines.length - 1]).toMatch(/again/);
  });

  it('doesn’t describe what you already have, and points at a spare coat without fingers', () => {
    const { lines } = offer({ nation: 'aurenni', woman: false }, 'a bundle of ten cartridges', 'cartridges', [{ item: 'hat', count: 1 }], true, rand);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^He lays a hand on a bundle of ten cartridges, points at your spare fur hat: “/);
  });

  it('says, once it’s done, what went from your pack and what came into it', () => {
    expect(traded({ nation: 'hargan', woman: true }, 'a bundle of ten cartridges', 'cartridges', 10, [{ item: 'pelts', count: 1 }, { item: 'meat', count: 1 }])[0])
      .toBe('You hand over a pelt and a piece of raw meat. She nods, and you put a bundle of ten cartridges in your pack.');
    expect(traded({ nation: 'aurenni', woman: false }, 'a smoked haunch', 'smoked', 3, [{ item: 'pelts', count: 2 }])[0])
      .toBe('You hand over two pelts. He nods, and you put a smoked haunch (three pieces of smoked meat) in your pack.');
    expect(traded({ nation: 'brennoi', woman: false }, 'the fur coat', 'coat', 1, [{ item: 'pelts', count: 9 }, { item: 'cooked', count: 2 }, { item: 'hat', count: 1 }])[0])
      .toBe('You hand over nine pelts, two pieces of cooked meat and your spare fur hat. He nods, and you put the fur coat in your pack.');
  });

  it('labels each lot with what it is and what they’d take for it', () => {
    expect(priceTag('the fur hat', 'hat', 1, pack({ pelts: 30 }), MARKUP)).toBe('Fur hat\nCosts eight pelts');
    expect(priceTag('a bundle of ten cartridges', 'cartridges', 10, pack({ pelts: 30 }), MARKUP)).toBe('Bundle of ten cartridges\nCosts four pelts');
    expect(priceTag('a smoked haunch', 'smoked', 3, pack({ pelts: 30 }), MARKUP)).toBe('Smoked haunch (three pieces of smoked meat)\nCosts six pelts');
    expect(priceTag('the fur coat', 'coat', 1, pack({ pelts: 2 }), MARKUP)).toBe('Fur coat\nCosts thirty-eight pelts, or their worth: more than you have');
    expect(priceTag('the fur coat', 'coat', 1, pack({ pelts: 30 }), null)).toBe('Fur coat');
    expect(priceTag('the fishing line and hooks', 'fishing', 1, pack({ pelts: 30 }), MARKUP)).toBe('Fishing line and hooks\nCosts eight pelts');
  });

  it('puts a price on everything they lay out', () => {
    for (const { item } of WARES) expect(WORTH[item], item).toBeGreaterThan(0);
  });

  it('shakes their head when you’ve not enough', () => {
    expect(refusal({ nation: 'brennoi', woman: false }, 'the fur hat', rand).lines[0]).toMatch(/shakes his head/);
  });
});
