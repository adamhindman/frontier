// What kind each of the ruins is, and how much ground it takes up: what the
// roads and the journey need to know without building it. No Three.js or DOM.

import { randomFrom } from './landmarks';

// The kinds of ruins, one chosen for each site by the world's seed. The
// capital is always the temple, grown huge.
export const RUIN_KINDS = ['temple', 'town', 'fortress'] as const;
export type RuinKind = typeof RUIN_KINDS[number];
export const ruinKind = (seed: string, id: string): RuinKind => {
  const r = randomFrom(`${seed}:${id}:kind`)();
  return RUIN_KINDS[Math.floor(r * RUIN_KINDS.length)];
};

// The random numbers a site is laid out with, the same every time.
export const siteRandom = (seed: string, id: string) => randomFrom(`${seed}:${id}`);

// Which way a town's or fortress's gate faces, as a block's rot: 0 is +z,
// south. The first thing its layout rolls.
export const townFacing = (rand: () => number) => rand() * Math.PI * 2;

export const TOWN_WALL = 43;     // metres from the middle of a town to its wall, and the gate
export const FORT_WALL = 30;     // and of a fortress
// Kinds with a gate, which a road runs out from, and how far it is from the middle.
export const GATE: Partial<Record<RuinKind, number>> = { town: TOWN_WALL, fortress: FORT_WALL };
export const GROUND = { temple: 11, town: 10, fortress: 9, capital: 25 }; // tiles from the middle that each covers
