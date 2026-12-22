// What stays with you of the peoples as you move on, and is saved: how each
// nation regards you, which follows you from village to village (reputation.ts
// says what wins and loses it); how much of each nation's tongue you know;
// and the gifts and errands chiefs have had from you, by village. Nothing else
// about a village is kept: you seldom go back, and what's on a trader's
// blanket or who you've spoken to is forgotten once it's out of sight. No DOM
// or Three.js.

import type { NationId } from './peoples';

// An errand from a village's chief, by the village's id (settlements.ts `Site`),
// with the days traveled when it was given and when it was done.
export interface Errand { site: string; nation: NationId; given: number; done?: number }

export interface RelationsSave {
  regard: Partial<Record<NationId, number>>;
  fluency?: Partial<Record<NationId, number>>;
  errands: Errand[];
  gifts?: Record<string, number>;
}

export class Relations {
  private readonly regards: Partial<Record<NationId, number>>;
  private readonly fluencies: Partial<Record<NationId, number>>;
  private readonly given: Record<string, number>;
  readonly errands: Errand[];

  constructor(save?: RelationsSave) {
    this.regards = { ...save?.regard };
    this.fluencies = { ...save?.fluency };
    this.given = { ...save?.gifts };
    this.errands = save?.errands?.map(e => ({ ...e })) ?? [];
  }

  toSave(): RelationsSave { return { regard: { ...this.regards }, fluency: { ...this.fluencies }, errands: this.errands.map(e => ({ ...e })), gifts: { ...this.given } }; }

  // Gifts you've given the chief of a village, by its id. Until you have, the chief won't speak to you.
  gifts(site: string): number { return this.given[site] ?? 0; }
  gave(site: string) { this.given[site] = this.gifts(site) + 1; }

  // From -1, hated, through 0, a stranger, to 1, one of their own.
  regard(nation: NationId): number { return this.regards[nation] ?? 0; }
  // Whether you've come among them yet.
  met(nation: NationId): boolean { return this.regards[nation] !== undefined; }
  meet(nation: NationId) { this.regards[nation] ??= 0; }
  changeRegard(nation: NationId, by: number) { this.regards[nation] = Math.max(-1, Math.min(1, this.regard(nation) + by)); }

  // How much of their tongue you follow, from 0 to 1 (tongues.ts), learned from each new person you hear.
  fluency(nation: NationId): number { return this.fluencies[nation] ?? 0; }
  learn(nation: NationId, by: number) { this.fluencies[nation] = Math.max(0, Math.min(1, this.fluency(nation) + by)); }

  errand(site: string): Errand | undefined { return this.errands.find(e => e.site === site); }
  // Only one from each village.
  takeErrand(site: string, nation: NationId, day: number): Errand | null {
    if (this.errand(site)) return null;
    const errand = { site, nation, given: day };
    this.errands.push(errand);
    return errand;
  }
  finishErrand(site: string, day: number): boolean {
    const errand = this.errand(site);
    if (!errand || errand.done !== undefined) return false;
    errand.done = day;
    return true;
  }
}
