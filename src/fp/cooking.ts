// Cooking on the flat stone beside a campfire: how long a steak takes, and
// when it burns. Steaks belong to their fire; expedition.ts ages them, and
// campfires.ts draws them.

// On the game's clock, so resting by the fire cooks them, and then burns them.
// 24 minutes of the day: 10 real seconds at expedition.ts's SECONDS_PER_DAY.
export const COOK_DAYS = 0.4 / 24;
export const BURN_DAYS = COOK_DAYS * 2; // from when it was laid on the stone

export const STEAKS = 3;           // the stone has room for
export const STONE_LEFT = 10 / 6;  // tiles, 10 m: further from a fire than this, you've taken what's cooking with you

export interface Steak {
  place: number; // on the stone: 0 up to STEAKS
  days: number;  // since it was laid there
  got?: number;  // the day you got the meat (spoilage.ts); absent in saves from before it went bad
  fish?: true;   // it's a fish, not a steak
}
export type Doneness = 'raw' | 'cooked' | 'burnt';

export function doneness(steak: Steak): Doneness {
  return steak.days < COOK_DAYS ? 'raw' : steak.days < BURN_DAYS ? 'cooked' : 'burnt';
}

// The empty place on the stone nearest the one wanted, or null if it's full.
export function freePlace(steaks: Steak[], wanted = 0): number | null {
  let found: number | null = null;
  for (let i = 0; i < STEAKS; i++) {
    if (!steaks.some(s => s.place === i) && (found === null || Math.abs(i - wanted) < Math.abs(found - wanted))) found = i;
  }
  return found;
}
