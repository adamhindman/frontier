import { describe, expect, it } from 'vitest';
import type { Item } from './inventory';
import { Relations } from './relations';
import { ELDER_GIFT, GIFT_REGARD, GIFT_WORTH, MILES_PER_DAY, OFFENCE, SHUNNED, aloof, bedOffered, daysOff, fed, gift, giftRegard, isGuest, markup, missed, presented, shrinks, shunning, standing, struck, arrival, tellsTheWay, theWay } from './reputation';
import { MILES_PER_TILE } from '../playerStats';
import { randomFrom } from './landmarks';
import { MARKUP, WORTH, asking, payment } from './trade';

const pack = (counts: Partial<Record<Item, number>>) => (item: Item) => counts[item] ?? 0;
const rand = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const chief = { nation: 'hargan' as const, woman: true };

describe('what regard does to prices', () => {
  it('asks a friend less than a stranger, and an enemy twice what a friend pays', () => {
    expect(markup(0)).toBeCloseTo(MARKUP);
    expect(markup(1)).toBeCloseTo(3);
    expect(markup(-1)).toBeCloseTo(6);
  });

  it('only ever asks more the less you’re liked', () => {
    for (let r = -1; r < 1; r += 0.05) expect(markup(r + 0.05)).toBeLessThan(markup(r));
  });

  it('asks fewer pelts of a friend for the same coat', () => {
    const plenty = pack({ pelts: 60 }), count = (r: number) => payment('coat', 1, plenty, markup(r))![0].count;
    expect(count(1)).toBe(30);
    expect(count(0)).toBe(38);
    expect(count(SHUNNED + 0.01)).toBeGreaterThan(38);
    expect(asking('coat', 1, markup(-1))).toBeCloseTo(60);
  });
});

describe('a gift to a chief', () => {
  it('is pelts if you have them, worth what a gift should be', () => {
    expect(gift(pack({ pelts: 10, meat: 4 }))).toEqual([{ item: 'pelts', count: GIFT_WORTH }]);
  });

  it('is made up of other things if you’ve no pelts, but never cartridges or clothes', () => {
    const give = gift(pack({ meat: 3, cooked: 4, cartridges: 999 }))!;
    expect(gift(pack({ hat: 1, coat: 1, bedroll: 1 }))).toBeNull();
    expect(give.reduce((sum, p) => sum + WORTH[p.item]! * p.count, 0)).toBeGreaterThanOrEqual(GIFT_WORTH - 1e-9);
    expect(gift(pack({ meat: 1, cartridges: 999 }))).toBeNull();
  });

  it('is a piece of trade goods before anything else, which wins twice the regard', () => {
    expect(gift(pack({ pelts: 10, goods: 3 }))).toEqual([{ item: 'goods', count: 1 }]);
    expect(giftRegard(0, false, true)).toBe(GIFT_REGARD * 2);
    expect(giftRegard(1, true, true)).toBe(giftRegard(1, true) * 2);
    expect(presented(chief, [{ item: 'goods', count: 1 }], 0, false, rand).lines[0]).toMatch(/^You hold out a piece of your trade goods\. She takes it/);
  });

  it('wins less regard each time in the same village', () => {
    expect(giftRegard(0)).toBe(GIFT_REGARD);
    expect(giftRegard(1)).toBe(GIFT_REGARD / 2);
    expect(giftRegard(3)).toBeLessThan(giftRegard(2));
    expect(giftRegard(0, true)).toBe(GIFT_REGARD * ELDER_GIFT);
    expect(giftRegard(1, true)).toBe(giftRegard(0, true) / 2);
  });

  it('has an elder who likes you tell the way to their people’s nearest village, in days and by gesture', () => {
    const rand = randomFrom('the way'), day = MILES_PER_DAY / MILES_PER_TILE, elder = { nation: 'hargan' as const, woman: true };
    expect(tellsTheWay(true, 0.05)).toBe(true);
    expect(tellsTheWay(true, 0)).toBe(false);
    expect(tellsTheWay(false, 0.5)).toBe(false);
    expect([0.3, 0.8, 1.4, 2.6, 5.4, 5.6].map(d => daysOff(d * day))).toEqual([0.5, 1, 1, 3, 5, null]);
    // Two days north-west: the words, if you know the tongue, and the gestures, whether you do or not.
    const knowing = theWay({ ...elder, fluency: 1 }, { dx: -1.41 * day, dy: -1.41 * day }, rand).lines[0];
    expect(knowing).toMatch(/^She points northwest, holds up two fingers, then .*Hargan.*: “Two days northwest of here\. Many Hargan live there\.”$/);
    const lost = theWay(elder, { dx: 3 * day, dy: 0 }, rand).lines[0];
    expect(lost).toMatch(/^She points east, holds up three fingers, then .*Hargan.*: “_[^”]+_\.”$/);
    expect(theWay(elder, { dx: 0, dy: 0.4 * day }, rand).lines[0]).toMatch(/points south, holds up one finger, bent halfway down/);
    expect(theWay(elder, { dx: 0, dy: 5 * day }, rand).lines[0]).toMatch(/all five fingers/);
    expect(theWay(elder, { dx: 0, dy: -day, nation: 'brennoi' }, rand).lines[0]).toMatch(/^She points north, .*Brennoi/);
    expect(theWay(elder, { dx: 0.4 * day, dy: -day }, rand).lines[0]).toMatch(/^She points north-northeast, /);
    expect(theWay(elder, { dx: 9 * day, dy: 0 }, rand).lines[0]).toMatch(/shakes her head/);
    expect(theWay(elder, null, rand).lines[0]).toMatch(/shakes her head/);
  });

  it('makes you a guest there, unless their people distrust you', () => {
    expect(isGuest(false, 0.5)).toBe(false);
    expect(isGuest(true, 0)).toBe(true);
    expect(isGuest(true, -0.05)).toBe(true);
    expect(isGuest(true, -0.2)).toBe(false);
    for (let r = -1; r <= 1; r += 0.05) expect(isGuest(true, r)).toBe(!standing(r).means.includes('nobody will take you in'));
  });

  it('is remembered by village, and saved', () => {
    const r = new Relations();
    r.gave('v1'); r.gave('v1');
    const loaded = new Relations(JSON.parse(JSON.stringify(r.toSave())));
    expect(loaded.gifts('v1')).toBe(2);
    expect(loaded.gifts('v2')).toBe(0);
    expect(new Relations({ regard: {}, errands: [] }).gifts('v1')).toBe(0); // saved before there were gifts
  });
});

describe('standing', () => {
  it('is named from Hated to Honoured, a stranger to begin with', () => {
    expect(standing(-1).name).toBe('Hated');
    expect(standing(0).name).toBe('A stranger');
    expect(standing(1).name).toBe('Honoured');
    expect(standing(0.1).name).toBe('Welcome');
  });

  it('says traders won’t deal with you exactly when they won’t', () => {
    for (let r = -1; r <= 1; r += 0.01) expect(standing(r).means.includes('won’t deal')).toBe(r < SHUNNED);
  });

  it('one wounding leaves a stranger shunned, and a gift lifts a stranger to welcome', () => {
    expect(standing(OFFENCE.wounding).name).toBe('Shunned');
    expect(standing(GIFT_REGARD).name).toBe('Welcome');
  });

  it('is told on arrival: how you’re received, then where you stand', () => {
    const [received, stands] = arrival('Hargan', -0.2, rand);
    expect(received.length).toBeGreaterThan(10);
    expect(stands).toBe('Your standing with the Hargan: Distrusted. They’re wary of you, their traders ask more of you, and nobody will take you in.');
  });
});

describe('offences', () => {
  it('cost a little for a shot nearby, much for hitting someone, and a wounding leaves a stranger shunned', () => {
    expect(OFFENCE.gunfire).toBeGreaterThan(OFFENCE.nearMiss);
    expect(OFFENCE.nearMiss).toBeGreaterThan(OFFENCE.wounding);
    const r = new Relations();
    r.changeRegard('brennoi', OFFENCE.wounding);
    expect(r.regard('brennoi')).toBeLessThan(SHUNNED);
  });

  it('take a dozen shots near a village to undo one gift', () => {
    expect(GIFT_REGARD / -OFFENCE.gunfire).toBeGreaterThanOrEqual(10);
  });
});

describe('what people do', () => {
  it('a chief without a gift says nothing, and how to give one is told', () => {
    const { lines } = aloof(chief, rand);
    expect(lines[0]).toMatch(/^She .*“_[^”]+_[.?!]”$/);
    expect(lines[1]).toBe('G offers the chief a gift.');
    expect(aloof({ ...chief, fluency: 1 }, rand).lines[0]).toMatch(/gift/);
  });

  it('tells what you gave the chief', () => {
    expect(presented(chief, [{ item: 'pelts', count: 2 }], 0, false, rand).lines[0]).toMatch(/^You hold out two pelts\. She takes them, turns them over in her hands, and nods: “.+”$/);
    expect(presented(chief, [{ item: 'pelts', count: 1 }], 0, false, rand).lines[0]).toMatch(/^You hold out a pelt\. She takes it, turns it over/);
    expect(presented({ ...chief, woman: false }, [{ item: 'pelts', count: 2 }], 0, true, rand)).toEqual({ lines: ['You hold out two pelts. He has them taken from you without a word or a look.'] });
  });

  it('says who feeds you, offers a bed, shuns, cries out and shrinks', () => {
    expect(fed(chief, rand).lines[0]).toMatch(/^She /);
    expect(bedOffered(chief, rand).lines[1]).toBe('Click her again to stay the night.');
    expect(shunning({ ...chief, woman: false }, rand).lines[0]).toMatch(/^He spreads his hands over the goods/);
    expect(struck(chief)).toEqual(['She cries out and falls, clutching her side. Everywhere, people stop and stare at you.']);
    expect(missed(chief, rand).lines[0]).toMatch(/^The ball cracks past\. She ducks/);
    expect(shrinks({ ...chief, woman: false })).toEqual(['He clutches his wound and turns his face from you.']);
  });
});
