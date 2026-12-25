// Harvesting what you kill: how much meat and how many pelts each kind of
// animal gives, and how long it takes. Meat is meat and a pelt a pelt,
// whatever it came from; a bigger animal's skin counts as more of them.
// expedition.ts times the work, and remains.ts draws what's left. Some give
// something of their own too, kept apart (`also`): a grizzly's whole hide.

import { dayOfYear } from '../weather';
import type { Item } from './inventory';

export interface Harvest {
  meat: number; pelts: number;
  hours: number;   // of the day it takes
  seconds: number; // you spend watching it
  also?: Partial<Record<Item, number>>;
}

// By an animal's kind, not its herd's. A new animal needs an entry.
export const HARVEST: Record<string, Harvest> = {
  rabbit: { meat: 1,  pelts: 1, hours: 0.1,  seconds: 2 },
  wolf:   { meat: 3,  pelts: 2, hours: 0.75, seconds: 5 },
  alpha:  { meat: 4,  pelts: 3, hours: 0.9,  seconds: 6 },
  goat:   { meat: 4,  pelts: 2, hours: 0.75, seconds: 5 },
  sheep:  { meat: 4,  pelts: 2, hours: 0.75, seconds: 5 },
  doe:    { meat: 6,  pelts: 3, hours: 1,    seconds: 6 },
  stag:   { meat: 8,  pelts: 4, hours: 1.2,  seconds: 7 },
  horse:  { meat: 15, pelts: 5, hours: 2,    seconds: 9 },
  moose:  { meat: 20, pelts: 6, hours: 2.5,  seconds: 10 },
  bison:  { meat: 30, pelts: 8, hours: 3,    seconds: 12 },
  grizzly: { meat: 22, pelts: 4, hours: 2.5, seconds: 10, also: { grizzlyPelt: 1 } },
};

// Those whose coats come in thick for the winter, and are worth a pelt more
// from late in the fall till it's over.
const WINTER_COATS = new Set(['doe', 'stag', 'moose', 'bison', 'wolf', 'alpha']);
const COATS_FROM = 40; // days into the year
export const peltsOf = (kind: string, daysTraveled: number) =>
  HARVEST[kind].pelts + (WINTER_COATS.has(kind) && dayOfYear(daysTraveled) >= COATS_FROM ? 1 : 0);

// A dead animal, and the share of the work on it done, 0 to 1: if you break
// off, you take up where you left it.
export interface Carcass { kind: string; harvested: number }
