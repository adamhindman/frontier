// Each nation's tongue, and how much of it you follow. Everything said is
// written in English, and each English word has its own word in each tongue,
// made from that tongue's syllables by a hash, so it's the same every time and
// needs no word list. You understand a word once your fluency in the tongue
// (relations.ts) passes that word's difficulty in that line, also from a
// hash, so a line always sounds the same to you, and what you've once
// followed you always will. No DOM or Three.js.

import { randomFrom } from './landmarks';
import { NATIONS, type NationId } from './peoples';

// A syllable is an onset, a vowel and a coda; blanks make them likelier to be left out.
interface Sounds { onsets: string[]; vowels: string[]; codas: string[] }

export const SOUNDS: Record<NationId, Sounds> = {
  // Nearest the ancients' speech, as in the ruins' names.
  aurenni: { onsets: ['c', 'v', 's', 'm', 'r', 't', 'l', 'd', 'n', 'p', 'qu', 'st', ''], vowels: ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'e'], codas: ['', '', '', 's', 'n', 'r', 'm', 'x', 'l'] },
  // Clipped and hard, from the open country beyond the empire's cities.
  hargan: { onsets: ['t', 'g', 'k', 'br', 'dr', 'h', 'v', 'r', 'd', 'gr', 'tr', 'y', ''], vowels: ['a', 'o', 'u', 'e', 'y', 'aa'], codas: ['r', 'k', 'g', 'sk', 'rd', 'n', 'sh', 't', 'z', ''] },
  // Soft and running on, like the water.
  lethmari: { onsets: ['l', 'm', 'n', 's', 'p', 'w', 'th', 'r', 'y', '', ''], vowels: ['a', 'e', 'i', 'o', 'ay', 'ee', 'ou', 'a'], codas: ['', '', '', '', 'n', 'l', 'th', 'v', 'sh'] },
  // Thick with the soldiers' many tongues, worn down in the woods.
  brennoi: { onsets: ['b', 'br', 'g', 'gr', 'h', 'w', 't', 'd', 'st', 'f', 'k', ''], vowels: ['e', 'o', 'a', 'i', 'u', 'ea', 'oo'], codas: ['n', 'ck', 'll', 'rr', 'm', 't', 'nd', 'w', 'ld', ''] },
};

export function word(nation: NationId, rand: () => number, syllables = 1 + Math.floor(rand() * rand() * 3)): string {
  const { onsets, vowels, codas } = SOUNDS[nation], pick = (list: string[]) => list[Math.floor(rand() * list.length)];
  let w = '';
  for (let i = 0; i < syllables; i++) w += pick(onsets) + pick(vowels) + (i === syllables - 1 || rand() < 0.3 ? pick(codas) : '');
  return w;
}

// How much of a tongue each person you hear teaches you, once a day. A village has
// 22–35 people, a homestead 4–9, so a few days in a village makes you fluent.
export const LEARNED_FROM_EACH = 0.01;

// The tongue's word for an English one, always the same: as many syllables as the English has, up to three.
export function wordFor(nation: NationId, english: string): string {
  const lower = english.toLowerCase(), syllables = Math.min(3, Math.max(1, lower.match(/[aeiouy]+/g)?.length ?? 1));
  return word(nation, randomFrom(`${nation} ${lower}`), syllables);
}

// How hard a word is to follow in a line, from 0 to 1, spread evenly, so that
// with a fluency of 0.3 you follow about three words in ten. It's drawn for
// each word in each line, not for the word alone, or a few words heard in
// nearly every line ("you", "the") would decide too much. The same in every tongue.
export function difficulty(english: string, line = ''): number {
  return randomFrom(`understood ${english.toLowerCase()} in ${line}`)();
}

// Names are the same in every tongue, so you always catch them. Any new one said aloud needs adding.
const NAMES = new Set<string>([...Object.values(NATIONS).map(n => n.name), 'Aurantine', 'Aurantines', 'Ormandros', 'Nicaphon', 'Thrayle', 'Yosk', 'Teval', 'Maerona', 'Luvessa', 'Dorvan', 'Duthen', 'Wethern', 'Grull', 'Dreel', 'Gant', 'Stobb', 'Selmari']);

export const understood = (english: string, fluency: number, line = '') => NAMES.has(english) || difficulty(english, line) < fluency;

// What's said, as you hear it with `fluency` (0 to 1): the words you know in
// English, and runs of those you don't in the tongue, between underscores,
// which the notice sets in italics (hud.ts `announce`).
export function speak(nation: NationId, english: string, fluency: number): string {
  const parts = english.match(/[A-Za-z’']+|[^A-Za-z’']+/g) ?? [];
  let out = '', foreign = false;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!/[A-Za-z]/.test(part)) {
      // Spaces between two foreign words stay inside the italics; anything else ends them.
      const next = parts[i + 1];
      if (foreign && part === ' ' && next && !understood(next, fluency, english)) { out += part; continue; }
      if (foreign) { out += '_'; foreign = false; }
      out += part;
      continue;
    }
    if (understood(part, fluency, english)) {
      if (foreign) { out += '_'; foreign = false; }
      out += part;
      continue;
    }
    let w = wordFor(nation, part);
    if (/^[A-Z]/.test(part)) w = w[0].toUpperCase() + w.slice(1);
    out += (foreign ? '' : '_') + w;
    foreign = true;
  }
  return foreign ? out + '_' : out;
}

// One of `lines`, as you hear it.
export function saying(nation: NationId, lines: string[], fluency: number, rand: () => number): string {
  return speak(nation, lines[Math.floor(rand() * lines.length)], fluency);
}
