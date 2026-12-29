// What stays with you of the peoples as you move on, and is saved: how each
// nation regards you, which follows you from village to village (reputation.ts
// says what wins and loses it); how much of each nation's tongue you know;
// the gifts chiefs have had from you and the errands you've been sent on
// (errands.ts), by village; which nations have honoured you with a gift; who
// you've heard speak today, as each teaches you only once a day; which villages'
// traders have sold you an artifact, as each has only one; and the villages
// you know of, for the map. Nothing else about a village is kept: you seldom
// go back, and what's on a trader's blanket is forgotten once it's out of
// sight. No DOM or Three.js.

import type { Errand, Giver, Task } from './errands';
import type { NationId } from './peoples';
import { LEARNED_FROM_EACH } from './tongues';

// A village you've picked out through the spyglass (`surveyed`, days traveled),
// and perhaps walked into since (`visited`). Where it is, in tiles: about where
// you judged it lay, till you've been there.
export interface KnownVillage { id: string; nation: NationId; x: number; y: number; surveyed?: number; visited?: number }

export interface RelationsSave {
  regard: Partial<Record<NationId, number>>;
  fluency?: Partial<Record<NationId, number>>;
  errands: Errand[];
  gifts?: Record<string, number>;
  villages?: KnownVillage[];
  soldArtifact?: string[];
  honouredBy?: NationId[];
  heard?: { day: number; who: string[] };
}

export class Relations {
  private readonly regards: Partial<Record<NationId, number>>;
  private readonly fluencies: Partial<Record<NationId, number>>;
  private readonly given: Record<string, number>;
  readonly errands: Errand[];
  readonly villages: KnownVillage[];
  /** The villages whose trader has sold you an artifact (artifacts.ts), by id. */
  readonly soldArtifact: Set<string>;
  /** The nations that have given you a gift for being Honoured by them (reputation.ts): once each. */
  readonly honouredBy: Set<NationId>;
  private heard: { day: number; who: Set<string> };

  constructor(save?: RelationsSave) {
    this.honouredBy = new Set(save?.honouredBy ?? []);
    this.heard = { day: save?.heard?.day ?? -1, who: new Set(save?.heard?.who ?? []) };
    this.soldArtifact = new Set(save?.soldArtifact ?? []);
    this.regards = { ...save?.regard };
    this.fluencies = { ...save?.fluency };
    this.given = { ...save?.gifts };
    this.errands = structuredClone(save?.errands ?? []);
    this.villages = save?.villages?.map(v => ({ ...v })) ?? [];
  }

  toSave(): RelationsSave {
    return {
      regard: { ...this.regards }, fluency: { ...this.fluencies }, errands: structuredClone(this.errands), gifts: { ...this.given }, villages: this.villages.map(v => ({ ...v })),
      soldArtifact: [...this.soldArtifact], honouredBy: [...this.honouredBy], heard: { day: this.heard.day, who: [...this.heard.who] },
    };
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

  // How much of their tongue you follow, from 0 to 1 (tongues.ts), learned from the people you hear.
  fluency(nation: NationId): number { return this.fluencies[nation] ?? 0; }
  learn(nation: NationId, by: number) { this.fluencies[nation] = Math.max(0, Math.min(1, this.fluency(nation) + by)); }
  // You hear someone speak (`who`, by their village and where they come in its people), which teaches you a
  // little, once a day (`day`, a whole number) for each of them. Whether it did.
  hear(nation: NationId, who: string, day: number): boolean {
    if (this.heard.day !== day) this.heard = { day, who: new Set() };
    if (this.heard.who.has(who)) return false;
    this.heard.who.add(who);
    this.meet(nation);
    this.learn(nation, LEARNED_FROM_EACH);
    return true;
  }

  // The errand a village's chief or hunter has sent you on: only ever one from each.
  errand(site: string, by: Giver): Errand | undefined { return this.errands.find(e => e.site === site && e.by === by); }
  takeErrand(from: { id: string; nation: NationId; x: number; y: number }, by: Giver, task: Task, day: number): Errand | null {
    if (this.errand(from.id, by)) return null;
    const errand: Errand = { site: from.id, nation: from.nation, x: from.x, y: from.y, by, task, given: day };
    this.errands.push(errand);
    return errand;
  }
  finishErrand(errand: Errand, day: number): boolean {
    if (errand.done !== undefined) return false;
    errand.done = day;
    return true;
  }
  // The bundle you've still to hand over at a village or homestead, if any (the oldest first).
  bundleFor(site: string): Errand | undefined { return this.errands.find(e => e.done === undefined && e.task.kind === 'carry' && e.task.to.id === site); }
  // Whether you've done its chief or elder a service, which is as good as a gift: brought them a bundle, or finished their errand.
  hasServed(site: string): boolean {
    return this.errands.some(e => e.done !== undefined && ((e.by === 'chief' && e.site === site) || (e.task.kind === 'carry' && e.task.to.id === site)));
  }
}
