// What kind each of the ruins is, and how much ground it takes up: what the
// roads and the journey need to know without building it. No Three.js or DOM.

import { randomFrom } from './landmarks';

// The kinds of ruins, one chosen for each site by the world's seed. The
// capital is always the temple, grown huge. Add new ones at the end.
export const RUIN_KINDS = ['temple', 'town', 'fortress', 'tombs', 'villa', 'workshops'] as const;
export type RuinKind = typeof RUIN_KINDS[number];
const FIRST_KINDS = 3;
// Each kind is as likely as any other. One added later takes over its share of
// the sites and leaves the rest as they were, so games in progress keep most
// of their ruins.
export const ruinKind = (seed: string, id: string): RuinKind => {
  let kind: RuinKind = RUIN_KINDS[Math.floor(randomFrom(`${seed}:${id}:kind`)() * FIRST_KINDS)];
  RUIN_KINDS.forEach((added, i) => {
    if (i >= FIRST_KINDS && randomFrom(`${seed}:${id}:kind:${added}`)() < 1 / (i + 1)) kind = added;
  });
  return kind;
};

// The random numbers a site is laid out with, the same every time.
export const siteRandom = (seed: string, id: string) => randomFrom(`${seed}:${id}`);

// Which way a town's or fortress's gate faces, as a block's rot: 0 is +z,
// south. The first thing its layout rolls.
export const townFacing = (rand: () => number) => rand() * Math.PI * 2;

export const TOWN_WALL = 43;     // metres from the middle of a town to its wall, and the gate
export const FORT_WALL = 30;     // and of a fortress
export const TOMBS_GATE = 36;    // and to the gate at the end of the tombs' lane
export const VILLA_GATE = 34;    // and at the end of a villa's drive
export const WORKS_GATE = 32;    // and before the workshops' yard
// Kinds with a gate, which a road runs out from, and how far it is from the middle.
export const GATE: Partial<Record<RuinKind, number>> = { town: TOWN_WALL, fortress: FORT_WALL, tombs: TOMBS_GATE, villa: VILLA_GATE, workshops: WORKS_GATE };
export const GROUND = { temple: 11, town: 10, fortress: 9, tombs: 9, villa: 9, workshops: 9, capital: 25 }; // tiles from the middle that each covers
