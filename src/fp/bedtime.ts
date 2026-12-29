// When the people of a village or homestead turn in and get up (no Three.js).
// Each has their own hours: children first, then most of the grown, a few
// stragglers about midnight, and the chief or elder at 11, late enough for
// anyone who comes to see them. One or two in a village sit up all night.

export interface Hours { bed: number; rise: number } // hours of the day; bed may be past 24

export function hoursFor(who: { child?: boolean; isHead?: boolean }, rand: () => number): Hours {
  const rise = who.isHead ? 5.5 + rand() * 0.5 : 5 + rand() * 2.5;
  if (who.isHead) return { bed: 23 + rand() * 0.3, rise };
  if (who.child) return { bed: 19.5 + rand(), rise: 6 + rand() * 1.5 };
  return { bed: rand() < 0.15 ? 23.3 + rand() : 21 + rand() * 2, rise };
}

// Those who ride or go out in boats, who are gone and back while you can't see.
export const OUTINGS: Hours = { bed: 21, rise: 5.4 };

export function isAbed({ bed, rise }: Hours, hour: number): boolean {
  const h = ((hour % 24) + 24) % 24, late = h < 12 ? h + 24 : h; // from noon to noon
  return late >= bed && late < rise + 24;
}

// Whether the hour has leapt, as when time is skipped, rather than passed.
export const leapt = (from: number, to: number) => Math.abs(((to - from + 36) % 24) - 12) > 0.4;

// Who sits up, as places in the list: whoever keeps watch or minds the lamp, bell
// or horn, and one at the fire. Nobody in a homestead, which has no chief.
export function wakeful(people: { role: string; as?: string; child?: boolean }[]): Set<number> {
  if (!people.some(p => p.as === 'chief')) return new Set();
  const first = (is: (p: { role: string; as?: string; child?: boolean }) => boolean) => people.findIndex(p => !p.child && is(p));
  const watch = first(p => p.role === 'the watch');
  return new Set([watch < 0 ? first(p => p.as === 'keeper') : watch, first(p => p.role === 'someone at the fire')].filter(i => i >= 0));
}
