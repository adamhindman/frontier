// What you can make, sitting down in camp: how long each thing takes, what it
// uses up and how you go about it. To add one, give it an entry in ITEMS
// (inventory.ts) and here. Each way of working (Method) has a view of its own
// in workView.ts and a sound in sound.ts. expedition.ts times the work.
// Headless.

import type { Inventory, Item } from './inventory';

export type Method = 'sewing';

export interface Project {
  method: Method;
  hours: number;                          // of work
  uses: { item: Item; count: number };    // used up evenly as you go, the first as you start
  warms?: number;                         // °F warmer it makes the air feel. Having one is enough: more are no help
  inBed?: boolean;                        // only while you sleep in it, in camp
  forInjury?: boolean;                    // only while you're injured (footing.ts), and put on as soon as it's made
}

export const PROJECTS = {
  splint:   { method: 'sewing', hours: 2,  uses: { item: 'pelts', count: 1 },  forInjury: true },
  hat:      { method: 'sewing', hours: 8,  uses: { item: 'pelts', count: 2 },  warms: 3 },
  boots:    { method: 'sewing', hours: 12, uses: { item: 'pelts', count: 3 },  warms: 4 },
  trousers: { method: 'sewing', hours: 16, uses: { item: 'pelts', count: 5 },  warms: 6 },
  bedroll:  { method: 'sewing', hours: 24, uses: { item: 'pelts', count: 8 },  warms: 30, inBed: true },
  coat:     { method: 'sewing', hours: 30, uses: { item: 'pelts', count: 10 }, warms: 12 },
} as const satisfies Partial<Record<Item, Project>>;
export type ProjectId = keyof typeof PROJECTS;
export const PROJECT_IDS = Object.keys(PROJECTS) as ProjectId[];
const projectOf = (id: ProjectId): Project => PROJECTS[id];

// How much warmer what you have makes the air feel, in °F.
export function insulation(has: (item: Item) => boolean, sleepingInCamp: boolean): number {
  return PROJECT_IDS.reduce((sum, id) => {
    const { warms = 0, inBed } = projectOf(id);
    return sum + (has(id) && (!inBed || sleepingInCamp) ? warms : 0);
  }, 0);
}

// Work begun: hours put in, and how much of what it's made of has gone into it.
export interface Progress { hours: number; used: number }
export type WorkshopSave = Partial<Record<ProjectId, Progress>>;

// Everything you've begun. It travels with you.
export class Workshop {
  private begun: WorkshopSave;

  constructor(private inventory: Inventory, save?: WorkshopSave) {
    this.begun = {};
    for (const id of PROJECT_IDS) if (save?.[id]) this.begun[id] = { ...save[id] };
  }

  progress(id: ProjectId): Progress { return this.begun[id] ?? { hours: 0, used: 0 }; }

  // Whether the work needs another pelt, say, that you haven't got.
  isShort(id: ProjectId): boolean {
    const { hours, used } = this.progress(id);
    return this.needed(id, hours) > used && !this.inventory.has(projectOf(id).uses.item);
  }

  // Puts in some hours. 'done': it's in your pack, and you could begin another.
  // 'short': it's stopped for want of what it's made of.
  work(id: ProjectId, hours: number): 'done' | 'short' | null {
    const { hours: total, uses } = projectOf(id), each = total / uses.count;
    const now = this.begun[id] ??= { hours: 0, used: 0 };
    let left = hours;
    while (left > 0) {
      if (this.needed(id, now.hours) > now.used) {
        if (!this.inventory.take(uses.item)) {
          if (!now.used) delete this.begun[id];
          return 'short';
        }
        now.used++;
      }
      // On until what's been used so far is worked up.
      const step = Math.min(left, now.used * each - now.hours);
      now.hours += step;
      left -= step;
      if (now.used === uses.count && now.hours >= total - 1e-9) {
        delete this.begun[id];
        this.inventory.add(id);
        return 'done';
      }
    }
    return null;
  }

  // Gives up on something unfinished: all that went into it is back in your
  // pack, and the hours are lost. What's finished isn't here to be given up.
  abandon(id: ProjectId) {
    const { used } = this.progress(id);
    delete this.begun[id];
    if (used) this.inventory.add(projectOf(id).uses.item, used);
  }

  // How many should have gone into it for work to go on from here.
  private needed(id: ProjectId, hours: number): number {
    const { hours: total, uses } = projectOf(id);
    return Math.min(uses.count, Math.floor(hours / total * uses.count + 1e-9) + 1);
  }

  toSave(): WorkshopSave { return structuredClone(this.begun); }
}
