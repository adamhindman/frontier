// What you can make, sitting down in camp: how long each thing takes, what it
// uses up and how you go about it. To add one, give it an entry in ITEMS
// (inventory.ts) and here. Each way of working (Method) has a view of its own
// in workView.ts and a sound in sound.ts. expedition.ts times the work.
// You only ever have one of each thing. Clothes wear out as the days go by, and
// are mended there too, a patch at a time. Headless.

import { WET_PENALTY_SOAKED } from '../playerStats';
import { TENT_NIGHTS } from './campShelter';
import type { Inventory, Item } from './inventory';

export type Method = 'sewing';

export interface Project {
  method: Method;
  hours: number;                          // of work
  uses: { item: Item; count: number };    // used up evenly as you go, the first as you start
  warms?: number;                         // °F warmer it makes the air feel, as new
  patches?: number;                       // clothes and the tent: what it takes to mend it once it's worn out
  inBed?: boolean;                        // only while you sleep in it, in camp
  isTent?: boolean;                       // wears only by the nights you sleep in it (wearTent)
  forInjury?: boolean;                    // only while you're injured (footing.ts), and put on as soon as it's made
}

export const PROJECTS = {
  splint:   { method: 'sewing', hours: 2,  uses: { item: 'pelts', count: 1 },  forInjury: true },
  hat:      { method: 'sewing', hours: 8,  uses: { item: 'pelts', count: 2 },  warms: 3,  patches: 2 },
  boots:    { method: 'sewing', hours: 12, uses: { item: 'pelts', count: 3 },  warms: 4,  patches: 2 },
  trousers: { method: 'sewing', hours: 16, uses: { item: 'pelts', count: 5 },  warms: 6,  patches: 3 },
  bedroll:  { method: 'sewing', hours: 24, uses: { item: 'pelts', count: 8 },  warms: 28, inBed: true },
  coat:     { method: 'sewing', hours: 30, uses: { item: 'pelts', count: 10 }, warms: 12, patches: 5 },
  tent:     { method: 'sewing', hours: 36, uses: { item: 'pelts', count: 12 }, patches: 4, isTent: true }, // what it does for you is in campShelter.ts
}as const satisfies Partial<Record<Item, Project>>;
export type ProjectId = keyof typeof PROJECTS;
export const PROJECT_IDS = Object.keys(PROJECTS) as ProjectId[];
const projectOf = (id: ProjectId): Project => PROJECTS[id];

const PLAIN_BEDROLL = 8;      // °F: the one you set out with, till you make the fur one
const SODDEN = 0.5;           // share of their warmth that clothes and bedrolls lose once you're soaked
export const WEARS_OUT = 40;  // days clothes take to wear out. A full set then wants a patch every three or four
export const PATCH_HOURS = 2; // to sew one on, which takes one of what the thing's made of
const PATCH_HOURS_ONCE = 3;   // and in older saves
const THREADBARE = 0.5;       // how worn a thing is when you're told so, from 0 to 1
export const RAGGED = 0.6;    // share of their warmth that clothes lose once they're worn out

// How much warmer what you have makes the air feel, in °F. `wet` is how wet you
// are (playerStats.ts): your clothes are as wet as that, and so is your bedroll
// once you're in it. `wear` is how worn each thing is, from 0 to 1.
export function insulation(has: (item: Item) => boolean, sleepingInCamp: boolean, wet = 0, wear: (id: ProjectId) => number = () => 0): number {
  const dry = 1 - SODDEN * Math.min(1, wet / WET_PENALTY_SOAKED);
  return PROJECT_IDS.reduce((sum, id) => {
    const { warms = 0, inBed } = projectOf(id);
    return sum + (has(id) && (!inBed || sleepingInCamp) ? warms * dry * (inBed ? 1 : 1 - RAGGED * wear(id)) : 0);
  }, sleepingInCamp && !has('bedroll') ? PLAIN_BEDROLL * dry : 0);
}

// Work begun: hours put in, and how much of what it's made of has gone into it.
// patches is how many are being sewn on, if it's something you have, being mended.
export interface Progress { hours: number; used: number; patches?: number }
type Wear = Partial<Record<ProjectId, number>>;
export type WorkshopSave = Partial<Record<ProjectId, Progress>> & { wear?: Wear }; // no wear in saves from before clothes wore out

// What there is to do to something: make it, or if you have it, mend it.
export interface Task { mending: boolean; hours: number; count: number } // hours of work in all, and how many pelts, say, it takes

// Everything you've begun, and how worn your clothes are. It travels with you.
export class Workshop {
  private begun: Partial<Record<ProjectId, Progress>> = {};
  private worn: Wear;

  constructor(private inventory: Inventory, save?: WorkshopSave) {
    this.worn = { ...save?.wear };
    for (const id of PROJECT_IDS) {
      if (save?.[id]) this.begun[id] = { ...save[id] };
      if (!this.isOwned(id)) continue;
      // Older saves may have more than one of a thing, or another begun: what went into those is back in your pack.
      const { uses } = projectOf(id), extra = inventory.count(id) - 1;
      if (extra > 0 && inventory.take(id, extra)) inventory.add(uses.item, extra * uses.count);
      const now = this.begun[id];
      if (!now?.patches) this.abandon(id);
      // More hours than its patches take now: begun when they took longer.
      else if (now.hours > now.used * PATCH_HOURS + 1e-6) now.hours *= PATCH_HOURS / PATCH_HOURS_ONCE;
    }
  }

  // Whether you have it, so can't make another. Splints are used up.
  private isOwned(id: ProjectId): boolean { return !projectOf(id).forInjury && this.inventory.has(id); }

  progress(id: ProjectId): Progress { return this.begun[id] ?? { hours: 0, used: 0 }; }

  // What there is to do to it, or null if you have it and it doesn't want mending.
  task(id: ProjectId): Task | null {
    const { hours, uses, patches = 0 } = projectOf(id);
    if (!this.isOwned(id)) return { mending: false, hours, count: uses.count };
    // Only whole patches, so no pelt goes on something hardly worn.
    const count = this.begun[id]?.patches ?? Math.floor(this.wear(id) * patches + 1e-9);
    return count ? { mending: true, hours: count * PATCH_HOURS, count } : null;
  }

  // How far along that is, from 0 to 1.
  share(id: ProjectId): number {
    const task = this.task(id);
    return task ? this.progress(id).hours / task.hours : 0;
  }

  // How worn it is, from 0 (new) to 1 (worn out).
  wear(id: ProjectId): number { return this.worn[id] ?? 0; }

  // The same in a word, for clothes or a tent you have, or null for anything else.
  condition(id: ProjectId): string | null {
    if (!projectOf(id).patches || !this.isOwned(id)) return null;
    const wear = this.wear(id);
    return wear >= 1 ? 'Worn out' : wear >= THREADBARE ? 'Threadbare' : this.task(id) ? 'Wearing thin' : 'Good';
  }

  // Your clothes wear, over so many days. Says which have become threadbare.
  wearFor(days: number): ProjectId[] {
    return PROJECT_IDS.filter(id => !projectOf(id).isTent && this.wearBy(id, days / WEARS_OUT));
  }

  // Your tent wears, over so many nights in it, and it says likewise.
  wearTent(nights: number): ProjectId[] { return this.wearBy('tent', nights / TENT_NIGHTS) ? ['tent'] : []; }

  // Whether that made it threadbare.
  private wearBy(id: ProjectId, share: number): boolean {
    if (!projectOf(id).patches || !this.isOwned(id)) return false;
    const before = this.wear(id), now = this.worn[id] = Math.min(1, before + share);
    return before < THREADBARE && now >= THREADBARE;
  }

  // Whether the work needs another pelt, say, that you haven't got.
  isShort(id: ProjectId): boolean {
    const { hours, used } = this.progress(id), task = this.task(id);
    return !!task && this.needed(task, hours) > used && !this.inventory.has(projectOf(id).uses.item);
  }

  // Puts in some hours. 'done': it's in your pack, or mended.
  // 'short': it's stopped for want of what it's made of.
  work(id: ProjectId, hours: number): 'done' | 'short' | null {
    const task = this.task(id);
    if (!task) return 'done';
    const { uses, patches = 1 } = projectOf(id), { hours: total, count, mending } = task, each = total / count;
    const now = this.begun[id] ??= { hours: 0, used: 0, ...mending && { patches: count } };
    const sewnOn = () => Math.floor(now.hours / each + 1e-9);
    let left = hours;
    while (left > 0) {
      if (this.needed(task, now.hours) > now.used) {
        if (!this.inventory.take(uses.item)) {
          if (!now.used) delete this.begun[id];
          return 'short';
        }
        now.used++;
      }
      // On until what's been used so far is worked up.
      const step = Math.min(left, now.used * each - now.hours), before = sewnOn();
      now.hours += step;
      left -= step;
      // Each patch does its share of good as it's finished.
      if (mending) this.worn[id] = Math.max(0, this.wear(id) - (sewnOn() - before) / patches);
      if (now.used === count && now.hours >= total - 1e-9) {
        delete this.begun[id];
        if (!mending) this.inventory.add(id);
        return 'done';
      }
    }
    return null;
  }

  // Gives up on making something: all that went into it is back in your pack,
  // and the hours are lost. What's finished isn't here to be given up, nor is
  // this for mending, where the patches are already on.
  abandon(id: ProjectId) {
    const { used } = this.progress(id);
    delete this.begun[id];
    if (used) this.inventory.add(projectOf(id).uses.item, used);
  }

  // How many should have gone into it for work to go on from here.
  private needed({ hours: total, count }: Task, hours: number): number {
    return Math.min(count, Math.floor(hours / total * count + 1e-9) + 1);
  }

  toSave(): WorkshopSave { return structuredClone({ ...this.begun, wear: this.worn }); }
}
