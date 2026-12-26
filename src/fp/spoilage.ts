// How long meat keeps. inventory.ts remembers the day you got each piece, and
// what's past its time is lost at dawn, all at once; until then it's still
// good. main.ts tells you in the morning. No DOM or Three.js.

import { DAWN } from '../survival';

// In days.
export const KEEPS = { meat: 2, cooked: 4, smoked: 30 } as const;
export type Perishable = keyof typeof KEEPS;
export const PERISHABLES = Object.keys(KEEPS) as Perishable[];
export const isPerishable = (item: string): item is Perishable => item in KEEPS;

export const isBad = (item: Perishable, got: number, today: number) => today - got >= KEEPS[item];

// How many dawns there have been by a time: when this goes up, one has come.
export const dawnsBy = (daysTraveled: number) => Math.floor(daysTraveled - DAWN);

const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const CALLED: Record<Perishable, string> = { meat: 'raw', cooked: 'cooked', smoked: 'smoked' };

// What to say of what was lost in the night: "Four pieces of raw meat and one of cooked went bad in the night."
export function lostLine(lost: Partial<Record<Perishable, number>>): string | null {
  const parts = PERISHABLES.filter(i => lost[i]).map((item, k) => {
    const n = lost[item]!, count = NUMBERS[n] ?? String(n);
    return k === 0 ? `${count} ${n === 1 ? 'piece' : 'pieces'} of ${CALLED[item]} meat` : `${count} of ${CALLED[item]}`;
  });
  if (!parts.length) return null;
  const all = parts.length < 2 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${all[0].toUpperCase()}${all.slice(1)} went bad in the night.`;
}
