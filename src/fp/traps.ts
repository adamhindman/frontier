// Rabbit traps: a noose of cord on a sapling bent over it. You make one
// anywhere, carry a few, and set them where rabbits feed (rabbitsFeed in
// herds.ts). What becomes of one is decided at each dawn, never in your sight:
// expedition.ts sees to that, and to the bears and wolves, and trapModels.ts
// draws them. Pure rules.

import type { Raider } from './herds';

export const TRAP_WORK_DAYS = 1 / 24;
export const TRAPS_CARRIED = 3;    // at once
export const TRAPS_SET = 16;       // standing at once; sprung ones don't count
export const TRAPS_SEEN = 17;      // tiles, 100 m: awake this near one, you'd see it change
export const TRAPS_LEFT = 150;     // tiles, 3 miles: this far off, it's gone for good
export const TRAP_SMELT = 250;     // metres bears and wolves smell a trapped rabbit from
const CATCHES = 0.35, BREAKS = 0.15; // the chances each night; otherwise it still stands

// set: waiting. caught: sprung, with a dead rabbit in it. broken: sprung or
// snapped, with none. raided: torn up by whatever ate the rabbit.
export type TrapState = 'set' | 'caught' | 'broken' | 'raided';

export interface Trap {
  x: number; y: number;  // tiles
  heading: number;       // radians, as the player's yaw when it was set
  state: TrapState;
  due: boolean;          // a dawn has come that has yet to be reckoned with
  told?: boolean;        // you've been told what got at it
  raider?: Raider;       // what did (a bear, if it doesn't say)
}

// What a night does to a trap that's set. roll is from 0 to 1.
export const afterNight = (roll: number): TrapState => roll < CATCHES ? 'caught' : roll < CATCHES + BREAKS ? 'broken' : 'set';
