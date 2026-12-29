import { describe, it, expect } from 'vitest';
import { randomFrom } from './landmarks';
import { NATION_IDS } from './peoples';
import { Relations } from './relations';
import { greeting, titleOf } from './talk';
import { LEARNED_FROM_EACH, SOUNDS, difficulty, speak, word, wordFor } from './tongues';

describe('each tongue', () => {
  it('is made only of its own sounds, and sounds unlike the others', () => {
    const words = Object.fromEntries(NATION_IDS.map(n => {
      const rand = randomFrom(`words ${n}`);
      return [n, new Set(Array.from({ length: 400 }, () => word(n, rand)))];
    }));
    for (const n of NATION_IDS) {
      const { onsets, vowels, codas } = SOUNDS[n], letters = new Set([...onsets, ...vowels, ...codas].join(''));
      for (const w of words[n]) expect([...w].every(c => letters.has(c)), `${n}: ${w}`).toBe(true);
      for (const other of NATION_IDS) if (other !== n) {
        const shared = [...words[n]].filter(w => words[other].has(w)).length;
        expect(shared / words[n].size, `${n} and ${other}`).toBeLessThan(0.1);
      }
    }
  });

  it('has the same word for an English word every time, its own in each tongue', () => {
    for (const n of NATION_IDS) {
      expect(wordFor(n, 'fire')).toBe(wordFor(n, 'Fire'));
      for (const other of NATION_IDS) if (other !== n) expect(wordFor(n, 'stranger')).not.toBe(wordFor(other, 'stranger'));
    }
    expect(wordFor('hargan', 'fire')).not.toBe(wordFor('hargan', 'water'));
  });

  it('is all foreign to begin with, all English once learned, and keeps its shape', () => {
    const english = 'Come, sit with us, friend. Are you hungry?';
    const none = speak('lethmari', english, 0);
    expect(none).toMatch(/^_[A-Z][a-z]+_, _[a-z]+ [a-z]+ [a-z]+_, _[a-z]+_\. _[A-Z][a-z]+ [a-z]+ [a-z]+_\?$/);
    expect(none.replace(/_/g, '').split(' ')).toHaveLength(english.split(' ').length);
    expect(speak('lethmari', english, 1)).toBe(english);
  });

  it('is understood about as much as you know of it, in what people actually say', () => {
    const rand = randomFrom('how much'), kinds = [{}, { as: 'trader' as const }, { as: 'chief' as const }, { as: 'hunter' as const }, { child: true }];
    for (const fluency of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8]) {
      let known = 0, all = 0;
      for (let i = 0; i < 400; i++) {
        const said = greeting({ role: 'someone', nation: NATION_IDS[i % 4], woman: false, child: false, fluency, ...kinds[i % kinds.length] }, rand, [-0.8, -0.2, 0, 0.6][i % 4]).lines[0];
        const quote = said.match(/“(.*)”/)![1], words = quote.match(/[A-Za-z’']+/g)!.length, foreign = (quote.match(/_[^_]*_/g) ?? []).join(' ').match(/[A-Za-z’']+/g)?.length ?? 0;
        known += words - foreign; all += words;
      }
      expect(known / all, `at ${fluency}`).toBeGreaterThan(fluency - 0.05);
      expect(known / all, `at ${fluency}`).toBeLessThan(fluency + 0.05);
    }
  });

  it('is understood a word at a time as fluency grows, always the same words', () => {
    const english = 'You walk too loud. The game hears you a long way off.', known = (f: number) => speak('brennoi', english, f).replace(/_[^_]*_/g, '').match(/[A-Za-z]+/g) ?? [];
    let before: string[] = [];
    for (let f = 0; f <= 1; f += 0.05) {
      const now = known(f);
      for (const w of before) expect(now).toContain(w);
      expect(known(f)).toEqual(now);
      before = now;
    }
    for (const w of 'you the eat fire sleep river wolves beyond carved honour remember'.split(' ')) {
      expect(difficulty(w)).toBeGreaterThanOrEqual(0);
      expect(difficulty(w)).toBeLessThan(1);
      expect(difficulty(w.toUpperCase())).toBe(difficulty(w));
    }
  });
});

describe('a greeting', () => {
  it('says who it is, what they do, and what they say', () => {
    const rand = randomFrom('greeting');
    const said = greeting({ role: 'the trader', nation: 'hargan', woman: true, child: false, as: 'trader' }, rand);
    expect(said.title).toBe('A Hargan trader');
    expect(said.lines).toHaveLength(1);
    expect(said.lines[0]).toMatch(/^She .*“_[^”]+”$/);
    expect(said.lines[0]).not.toMatch(/\{/);
    const fluent = greeting({ role: 'the trader', nation: 'hargan', woman: true, child: false, as: 'trader', fluency: 1 }, rand);
    expect(fluent.lines[0]).not.toMatch(/_/);
  });

  it('is warm from those who like you, wary or hostile from those who don’t, and filled in for everyone', () => {
    const rand = randomFrom('tones'), all = (regard: number, child: boolean) => new Set(Array.from({ length: 60 }, () =>
      greeting({ role: 'someone', nation: 'brennoi', woman: false, child }, rand, regard).lines[0].replace(/“.*/, '')));
    const stranger = all(0, false), warm = all(0.6, false), wary = all(-0.2, false), hostile = all(-0.8, false);
    for (const set of [warm, wary, hostile]) for (const line of set) expect(stranger.has(line)).toBe(false);
    for (const line of wary) expect(hostile.has(line)).toBe(false);
    for (const regard of [0.6, -0.2, -0.8]) for (const child of [true, false]) for (const line of all(regard, child)) expect(line).toMatch(/^He [^{]*$/);
    expect([...hostile].some(l => /spits|back on you|way out/.test(l))).toBe(true);
  });

  it('names everyone sensibly', () => {
    expect(titleOf({ role: 'the lampkeeper', nation: 'aurenni', woman: false, child: false, as: 'keeper' })).toBe('An Aurenni lampkeeper');
    expect(titleOf({ role: 'someone going about', nation: 'brennoi', woman: true, child: false })).toBe('A Brennoi woman');
    expect(titleOf({ role: 'a child', nation: 'lethmari', woman: false, child: true })).toBe('A Lethmari boy');
    expect(titleOf({ role: 'the chief', nation: 'hargan', woman: false, child: false, as: 'chief' })).toBe('A Hargan chief');
    expect(titleOf({ role: 'the elder', nation: 'aurenni', woman: true, child: false, as: 'elder' })).toBe('An Aurenni elder');
  });
});

describe('relations', () => {
  it('start as strangers, and keep regard within bounds', () => {
    const r = new Relations();
    expect(r.regard('aurenni')).toBe(0);
    r.changeRegard('aurenni', 0.7); r.changeRegard('aurenni', 0.7);
    expect(r.regard('aurenni')).toBe(1);
    r.changeRegard('hargan', -3);
    expect(r.regard('hargan')).toBe(-1);
    expect(r.regard('brennoi')).toBe(0);
  });

  const from = { id: 'village:1,2', nation: 'brennoi', x: 10, y: 20 } as const, meat = { kind: 'meat', count: 8 } as const;
  const carry = { kind: 'carry', to: { id: 'homestead:3,4', nation: 'hargan', size: 'homestead', x: 200, y: 20 } } as const;

  it('give one errand from each chief and hunter, done once', () => {
    const r = new Relations(), errand = r.takeErrand(from, 'hunter', meat, 3)!;
    expect(errand).toMatchObject({ site: 'village:1,2', nation: 'brennoi', by: 'hunter', given: 3 });
    expect(r.takeErrand(from, 'hunter', meat, 4)).toBeNull();
    expect(r.takeErrand(from, 'chief', carry, 4)).not.toBeNull();
    expect(r.finishErrand(errand, 6)).toBe(true);
    expect(r.finishErrand(errand, 7)).toBe(false);
    expect(errand.done).toBe(6);
  });

  it('count a bundle delivered, or a chief’s errand done, as a gift there, but not a hunter’s', () => {
    const r = new Relations();
    r.finishErrand(r.takeErrand(from, 'hunter', meat, 3)!, 4);
    expect(r.hasServed('village:1,2')).toBe(false);
    const errand = r.takeErrand(from, 'chief', carry, 4)!;
    expect(r.bundleFor('homestead:3,4')).toBe(errand);
    expect(r.hasServed('homestead:3,4')).toBe(false);
    r.finishErrand(errand, 5);
    expect(r.bundleFor('homestead:3,4')).toBeUndefined();
    expect(r.hasServed('homestead:3,4')).toBe(true);
    expect(r.hasServed('village:1,2')).toBe(true);
  });

  it('let each person teach you a little of their tongue, once a day', () => {
    const r = new Relations();
    expect(r.hear('hargan', 'village:1,2 0', 3)).toBe(true);
    expect(r.hear('hargan', 'village:1,2 0', 3)).toBe(false);
    expect(r.hear('hargan', 'village:1,2 1', 3)).toBe(true);
    expect(r.fluency('hargan')).toBeCloseTo(2 * LEARNED_FROM_EACH);
    const back = new Relations(JSON.parse(JSON.stringify(r.toSave()))); // loading a game doesn't make them teach you again
    expect(back.hear('hargan', 'village:1,2 1', 3)).toBe(false);
    expect(back.hear('hargan', 'village:1,2 1', 4)).toBe(true);
    expect(back.fluency('hargan')).toBeCloseTo(3 * LEARNED_FROM_EACH);
  });

  it('come back from a save as they were, without sharing anything with it', () => {
    const r = new Relations();
    r.changeRegard('lethmari', 0.25); r.learn('lethmari', 0.3); r.takeErrand(from, 'chief', carry, 1); r.soldArtifact.add('village:0,0'); r.honouredBy.add('lethmari');
    const save = JSON.parse(JSON.stringify(r.toSave())), back = new Relations(save);
    expect(back.toSave()).toEqual(r.toSave());
    expect(back.soldArtifact.has('village:0,0')).toBe(true);
    expect(back.honouredBy.has('lethmari')).toBe(true);
    back.finishErrand(back.errand('village:1,2', 'chief')!, 2);
    expect(r.errand('village:1,2', 'chief')!.done).toBeUndefined();
    expect(new Relations(undefined).toSave()).toEqual({ regard: {}, fluency: {}, errands: [], gifts: {}, villages: [], soldArtifact: [], honouredBy: [], heard: { day: -1, who: [] } });
    expect(new Relations({ regard: {}, errands: [] }).fluency('hargan')).toBe(0); // saved before you could learn a tongue
    r.learn('lethmari', 2);
    expect(r.fluency('lethmari')).toBe(1);
  });
});
