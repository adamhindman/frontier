// Smoking racks: how long one takes to build, how much meat it holds and how
// long that takes to smoke, and how likely bears or wolves are to find it while
// you're away. expedition.ts builds them and times them, smokingRack.ts draws
// them, and herds.ts has those that come while you're there. Pure rules.

import type { Raider } from './herds';

export const RACK_WORK_DAYS = 2 / 24;
export const RACK_TREES = 2;        // within reach (treesNear), to cut poles from
export const RACK_TIMBER = 2;       // or the biome's timber, when trees can't be counted
export const RACK_HOLDS = 10;       // pieces of meat
export const SMOKE_DAYS = 8 / 24;   // a night's sleep
export const FIRE_GUARDS = 20;      // metres: bears and wolves only prowl round meat this near a burning campfire
export const TRACKS_LAST = 4;       // days their tracks show round a rack they raided

export interface Rack {
  x: number; y: number;      // tiles
  heading: number;           // radians, as the player's yaw: its long side lies across it
  built: number;             // share of the work done, 0 to 1
  hung: number[];            // the meat on it: the day you got each piece
  fish?: number;             // how many of those, the last ones, are fish
  days: number;              // smoked so far
  raided?: number;           // the day a bear or wolves last emptied it
  raider?: Raider;           // and which (a bear, if it doesn't say)
}

export type RackState = 'unfinished' | 'empty' | 'smoking' | 'done';
export const rackState = (r: Rack): RackState =>
  r.built < 1 ? 'unfinished' : !r.hung.length ? 'empty' : r.days < SMOKE_DAYS ? 'smoking' : 'done';

// How far off bears and wolves smell what's on it, metres. A full one is as strong as a carcass.
export const smeltFrom = (r: Rack) => r.hung.length ? 200 + 50 * r.hung.length : 0;

// The chance that a bear or pack living within smell of a rack finds it in so
// many days, while you're far off or asleep: about even overnight.
const FINDS = 2.2; // a day
export const raidChance = (days: number) => 1 - Math.exp(-FINDS * days);
