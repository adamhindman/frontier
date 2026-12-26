import { describe, it, expect } from 'vitest';
import { FAREWELL, PASSAGES } from './briefing';
import { randomFrom } from './landmarks';
import { oration, syllables } from './oration';

const say = (...lines: string[]) => oration(lines, randomFrom('oration'));

describe('the Commodore’s voice', () => {
  it('breaks words into syllables, with the consonants you would notice', () => {
    const vowels = (word: string) => syllables(word).map(s => s.vowel).join('');
    expect(['Majesty', 'time', 'the', 'you', 'way'].map(vowels)).toEqual(['aei', 'i', 'e', 'o', 'a']);
    expect(syllables('expedition').map(s => s.onset)).toEqual([null, 's', 't', 'sh']);
    expect(syllables('lamps')).toEqual([{ vowel: 'a', onset: null, coda: 's' }]);
    expect(syllables('—')).toEqual([]);
    expect(say('“His Majesty asks you.”')).toHaveLength(6);
  });

  it('says only what is in quotation marks', () => {
    expect(say('W A S D to walk, Shift to run.')).toEqual([]);
    expect(say(...FAREWELL.lines)).toEqual(say(FAREWELL.lines[0]));
  });

  it('sinks at a full stop, swoops at an exclamation and rises at a question', () => {
    const [stop, cry, ask] = ['.', '!', '?'].map(end => say(`“What an opportunity${end}”`).pop()!);
    expect(stop.to).toBeLessThan(stop.from);
    expect(cry.from).toBeGreaterThan(stop.from + 4);
    expect(ask.to).toBeGreaterThan(ask.from);
  });

  it('drawls the long words and clips the small ones', () => {
    const notes = say('“It is a magnificent undertaking.”');
    expect(Math.max(...notes.slice(3, 7).map(n => n.lasts))).toBeGreaterThan(notes[2].lasts * 2);
  });

  it('gets through each page of the briefing in order, in about the time it takes to read', () => {
    for (const { lines } of PASSAGES) {
      const notes = say(...lines), words = lines.join(' ').split(' ').length, last = notes[notes.length - 1];
      notes.slice(1).forEach((n, i) => expect(n.at).toBeGreaterThanOrEqual(notes[i].at + notes[i].lasts - 1e-9));
      const pace = words / (last.at + last.lasts); // words a second
      expect(pace).toBeGreaterThan(1.5);
      expect(pace).toBeLessThan(4);
    }
  });
});
