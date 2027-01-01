// How a new game opens: the Commodore tells you what you're here to do, then
// you take your gear from his table, and each piece says how it's used. You're
// told if you leave the tent without it all. No DOM or Three.js.

import { CITY_NAME } from '../ruins';
import type { GearId } from './commodoresTent';

export interface Passage { title: string; lines: string[] }

const COMMODORE = 'The Commodore';

/** What he says, a page at a time (speech.ts). The words are the user's own: don't reword them without asking. */
export const PASSAGES: Passage[] = [
  [
    '“Ah, there you are. Come in, come in.”',
    '“The long-awaited day has arrived, wouldn’t you say? Time to take the first steps into this new continent we’ve journeyed to.”',
  ],
  [
    '“Transpelagia was almost forgotten, along with the secrets of the Aurantines who were once its masters. A shameful and tragic loss for the world, which at last we have the means to redress. And I’m just the man to do it!”',
    '“With your help, of course.”',
    '“The lamps are lit again, and His Majesty asks you to do your duty.”',
  ],
  [
    `“You’ll go ahead of us, scouting the interior. When you reach their great city of ${CITY_NAME}, we will not be far behind.”`,
    '“On your way, you are charged with surveying what ruins you may find, mapping your route to give advantage to the settlers we both know are on their way.”',
  ],
  [
    '“How to find the ruins of one dead city on an empty continent? Never fear, we’ve one scrap to go on. The scholars promise this page from a traveler’s journal is genuine, and that it will lead you at least as far as the first set of ruins. After that, you must look for what clues the Aurantines have left behind to lead you on your way.”',
  ],
  [
    '“We’ve seen the fires of scattered bands of natives. Primitive, debased descendants of Aurantine stragglers, living among the potsherds of their forebears. Still, you’ll want to establish good relations with them, and learn their languages. What an opportunity!”',
  ],
  [
    `“The rest of us will follow your trail, some days behind. I fear our expedition does not travel light. If God grants it, we’ll meet you next in ${CITY_NAME}, having earned great renown for ourselves, and even greater glory for His Majesty.”`,
  ],
  [
    '“You know, boy, if all goes well, I shouldn’t be surprised at a knighthood at least. Indeed, many have been raised to the peerage for less, I don’t mind telling you.”',
    '“Now, you’ll want to take a look at the equipment on this table before leaving. It should prove quite useful.”',
    '“May God speed you and light your path through the frontier. That is all.”',
  ],
].map(lines => ({ title: COMMODORE, lines }));

export const FAREWELL: Passage = { title: COMMODORE, lines: [
  '“That’s everything. Off you go, then. Good luck, and mind the guy ropes.”',
  '`W` `A` `S` `D` to walk, `Shift` to run. Follow the directions in your journal (`Q`).',
] };

/** What he says when you report to him at the City. A placeholder: the words will be the user's. */
export const WELCOME: Passage[] = [{ title: COMMODORE, lines: ['[Placeholder: the Commodore welcomes you to the City, gives you a medal, and tells you to take what’s on the table.]'] }];

/** What you're told once he's done talking. */
export const TAKE_THEM: Passage = { title: 'Your things', lines: ['Look at each thing on the table, and the pack on the floor, and click to take it, or press `Enter` to take them all.'] };

export class Briefing {
  /** He's done talking, and you're to take your things. */
  isTaking = false;
  readonly taken = new Set<GearId>();

  constructor(private readonly gear: readonly { id: GearId; keys: string[] }[]) {}

  get isDone(): boolean { return this.taken.size === this.gear.length; }

  /** What you're told if you leave the tent without it all. */
  get forgotten(): Passage {
    const left = this.gear.filter(g => !this.taken.has(g.id)).map(g => `the ${g.id}`);
    return { title: COMMODORE, lines: ['“Come back! You’ve forgotten something important.”', `Still in the tent: ${left.join(', ')}.`] };
  }

  take(id: GearId) { this.taken.add(id); }

  /** Whether a key does anything yet: what you use comes with the thing you use it with. */
  allows(code: string): boolean { return code === 'KeyK' || this.gear.some(g => g.keys.includes(code) && this.taken.has(g.id)); } // K frees the mouse
}
