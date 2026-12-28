// What stays with you of the peoples as you move on, and is saved: how each
// nation regards you, which follows you from village to village (reputation.ts
// says what wins and loses it); how much of each nation's tongue you know;
// the gifts and errands chiefs have had from you, by village; which villages'
// traders have sold you an artifact, as each has only one; and the villages
// you know of, for the map. Nothing else about a village is kept: you seldom
// go back, and what's on a trader's blanket or who you've spoken to is
// forgotten once it's out of sight. No DOM or Three.js.

import type { NationId } from './peoples';

// A village you've picked out through the spyglass (`surveyed`, days traveled),
// and perhaps walked into since (`visited`). Where it is, in tiles: about where
// you judged it lay, till you've been there.
export interface KnownVillage { id: string; nation: NationId; x: number; y: number; surveyed?: number; visited?: number }

// An errand from a village's chief, by the village's id (settlements.ts `Site`),
// with the days traveled when it was given and when it was done.
export interface Errand { site: string; nation: NationId; given: number; done?: number }

export interface RelationsSave {
  regard: Partial<Record<NationId, number>>;
  fluency?: Partial<Record<NationId, number>>;
  errands: Errand[];
  gifts?: Record<string, number>;
  villages?: KnownVillage[];
  soldArtifact?: string[];
}

export class Relations {
  private readonly regards: Partial<Record<NationId, number>>;
  private readonly fluencies: Partial<Record<NationId, number>>;
  private readonly given: Record<string, number>;
  readonly errands: Errand[];
  readonly villages: KnownVillage[];
  /** The villages whose trader has sold you an artifact (artifacts.ts), by id. */
  readonly soldArtifact: Set<string>;

  constructor(save?: RelationsSave) {
    this.soldArtifact = new Set(save?.soldArtifact ?? []);
    this.regards = { ...save?.regard };
    this.fluencies = { ...save?.fluency };
    this.given = { ...save?.gifts };
    this.errands = save?.errands?.map(e => ({ ...e })) ?? [];
    this.villages = save?.villages?.map(v => ({ ...v })) ?? [];
  }

  toSave(): RelationsSave {
    return { regard: { ...this.regards }, fluency: { ...this.fluencies }, errands: this.errands.map(e => ({ ...e })), gifts: { ...this.given }, villages: this.villages.map(v => ({ ...v })), soldArtifact: [...this.soldArtifact] };
  }

  village(id: string): KnownVillage | undefined { return this.villages.find(v => v.id === id); }
  // Picked out from afar, about at (x, y): whether it's new to you.
  surveyVillage(id: string, nation: NationId, x: number, y: number, day: number): boolean {
    if (this.village(id)) return false;
    this.villages.push({ id, nation, x, y, surveyed: day });
    return true;
  }
  // Walked into, at (x, y): whether you hadn't been before. Where it is is known for sure now.
  visitVillage(id: string, nation: NationId, x: number, y: number, day: number): boolean {
    const known = this.village(id);
    if (known?.visited !== undefined) return false;
    if (known) Object.assign(known, { x, y, visited: day });
    else this.villages.push({ id, nation, x, y, visited: day });
    return true;
  }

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
