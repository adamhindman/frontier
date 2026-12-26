// How the Commodore speaks: an old aristocrat, deep, plummy and pleased with
// himself. His words are turned into syllables, with their vowels, consonants
// and tune, for sound.ts (`orate`) to voice. It isn't quite speech, but follows
// what's on screen: he clips the small words, drawls the important ones, swoops
// down on them from above, and lets each sentence sink complacently to its end.
// No DOM or Web Audio.

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
/** The consonants that make a noise of their own. The rest (l, m, n, r, w) only soften the voice. */
export type Consonant = 's' | 'sh' | 'f' | 'h' | 't' | 'k' | 'p';

export interface Syllable { vowel: Vowel; onset: Consonant | null; coda: Consonant | null }

export interface Note extends Syllable {
  at: number;    // seconds from the start
  lasts: number;
  from: number;  // semitones above his lowest, where the voice starts, and where it slides to
  to: number;
  loud: number;  // 0 to 1
  drawled: boolean; // the vowel slides too: "o" to "oo", "i" from "ah"
}

const LIGHT = 0.125, STRESS = 0.23, GRAND = 0.33, END = 0.4; // seconds a clipped, a stressed, a savoured and a closing syllable last
const COMMA = 0.22, STOP = 0.55, LINE = 0.35; // seconds' silence after each; a line's end is on top of its full stop's

const NOISES: [RegExp, Consonant][] = [
  [/sh|ch|j/, 'sh'], [/th|ph|f|v/, 'f'], [/s|z|x|c$/, 's'], [/t|d/, 't'], [/k|c|g|q/, 'k'], [/p|b/, 'p'], [/h/, 'h'],
];
const noiseOf = (letters: string) => NOISES.find(([has]) => has.test(letters))?.[1] ?? null;

/** The syllables of a word, roughly, from its spelling. */
export function syllables(word: string): Syllable[] {
  const plain = word.toLowerCase().replace(/[^a-z]/g, '');
  const sounded = /[aeiouy].*[^aeiouyl]e$/.test(plain) ? plain.slice(0, -1) : plain; // a silent e
  const found = [...sounded.matchAll(/([^aeiouy]*(?:y(?=[aeiou]))?)([aeiou]+(?:y(?![aeiou]))?|y)/g)];
  if (!found.length) return [];
  const { index, 0: { length } } = found[found.length - 1], ending = sounded.slice(index + length);
  return found.map(([, before, v], i) => ({
    vowel: (v[0] === 'y' ? 'i' : v[0]) as Vowel,
    onset: i && /^i[ou]/.test(v) && /[tsc]$/.test(before) ? 'sh' : noiseOf(before), // "expedition"
    coda: i === found.length - 1 ? noiseOf(ending) : null,
  }));
}

// Which syllable of a word he leans on.
const leansOn = (word: string, count: number) => count < 3 ? 0 : count - (/(ion|ions|ic)\W*$/i.test(word) ? 2 : 3);

/** The syllables of whatever is in quotation marks: the rest is what you're told, not what he says. */
export function oration(lines: string[], random: () => number = Math.random): Note[] {
  const notes: Note[] = [];
  let t = 0;
  for (const line of lines) {
    const said = [...line.matchAll(/“([^”]*)”/g)].map(m => m[1]).join(' ');
    for (const [, clause, end] of said.matchAll(/([^,.;:!?]+)([,.;:!?]?)/g)) {
      const words = clause.split(/[\s—-]+/).map(text => ({ text, parts: syllables(text) })).filter(w => w.parts.length);
      const count = words.reduce((n, w) => n + w.parts.length, 0), more = /[,;:]/.test(end);
      if (!count) continue;
      let i = 0;
      for (const { text, parts } of words) {
        const grand = parts.length > 2, lean = leansOn(text, parts.length);
        parts.forEach((part, s) => {
          const last = i === count - 1, stressed = s === lean && (parts.length > 1 || text.length > 4 || random() < 0.2);
          const line = 4 * (1 - i / count) + random(); // what he sinks along through the clause
          let from = line, to = line - 0.5, lasts = LIGHT;
          if (stressed) { from = line + (grand ? 7 : 4); to = line + 1; lasts = grand ? GRAND : STRESS; }
          if (last) {
            [from, to] = end === '!' ? [11, 2] : end === '?' ? [3, 9] : more ? [2, 5] : [4, -1];
            lasts = more ? END * 0.75 : END;
          }
          lasts *= 0.9 + random() * 0.2;
          notes.push({ ...part, at: t, lasts, from, to, loud: stressed || (last && end === '!') ? 1 : last ? 0.8 : 0.6, drawled: stressed || last });
          t += lasts;
          i++;
        });
      }
      t += more ? COMMA : STOP;
    }
    t += LINE;
  }
  return notes;
}
