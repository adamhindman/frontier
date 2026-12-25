// The words of the inscriptions among the ruins, in a tongue nobody can read, to be
// written in the ancients' letters (cityInscriptions.ts). No Three.js or DOM.

import { lineWidth } from './cityInscriptions';
import { randomFrom } from './landmarks';

const ROWS = 4;
const STARTS = ['v', 'th', 's', 'm', 'd', 'k', 'n', 'l', 'r', 'p', 'sh', 'om', 'ar', 'el', ''], VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e'], ENDS = ['', '', 'n', 'r', 'l', 'th', 's'];

// A row of words, about so many letters long.
function row(rand: () => number, long: number): string {
  const pick = (from: string[]) => from[Math.floor(rand() * from.length)];
  let text = '';
  while (text.length < long - 2) {
    let word = '';
    for (let n = 1 + Math.floor(rand() * 2.6); n > 0; n--) word += pick(STARTS) + pick(VOWELS) + pick(ENDS);
    if (rand() < 0.12) word = String(1 + Math.floor(rand() * 9)); // a number: they counted out the way
    text += (text ? ' ' : '') + word;
  }
  return text;
}

/** The lines written in a space w by h, each with how tall its letters are. Each seed gives its own, the same every time. */
export function writing(seed: string, w: number, h: number): [text: string, high: number][] {
  const rand = randomFrom(seed);
  return Array.from({ length: ROWS }, (_, r) => {
    const line = row(rand, r === ROWS - 1 ? 8 : 12);
    return [line, Math.min(h / ROWS * 0.7, w / lineWidth(line, 1)) * (0.9 + rand() * 0.1)];
  });
}
