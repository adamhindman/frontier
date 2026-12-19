// What's in your pack: a count of each thing. To add a thing, give it an entry
// in ITEMS, and STARTING_GEAR if you set out with it. Canoes and camps aren't
// in here: expedition.ts keeps those.

export const ITEMS = {
  rifle: { name: 'Flintlock rifle', note: 'Long in the barrel, true, and slow to load.' },
  cartridges: { name: 'Cartridges', note: 'Powder and ball, twisted up in paper. One to a shot.' },
  meat: { name: 'Meat', note: 'Raw, from what you’ve hunted.' },
  cooked: { name: 'Cooked meat', note: 'Steaks, done over a campfire.' },
  pelts: { name: 'Pelts', note: 'Skinned from what you’ve hunted, and rolled up.' },
} as const;
export type Item = keyof typeof ITEMS;

export type InventorySave = Partial<Record<Item, number>>;
export const STARTING_GEAR: InventorySave = { rifle: 1, cartridges: 999 }; // plenty, for now

export class Inventory {
  private counts: InventorySave;

  // Without a save, or with one from before there was a pack, you have your starting gear.
  constructor(save?: InventorySave) { this.counts = { ...(save ?? STARTING_GEAR) }; }

  count(item: Item): number { return this.counts[item] ?? 0; }
  has(item: Item): boolean { return this.count(item) > 0; }

  add(item: Item, n = 1) { this.counts[item] = this.count(item) + n; }

  // Uses up n of something. If there aren't that many, none are used, and it's false.
  take(item: Item, n = 1): boolean {
    if (this.count(item) < n) return false;
    this.counts[item] = this.count(item) - n;
    return true;
  }

  // Everything you have some of, in the order of ITEMS.
  get contents(): { item: Item; name: string; note: string; count: number }[] {
    return (Object.keys(ITEMS) as Item[]).filter(i => this.has(i)).map(item => ({ item, ...ITEMS[item], count: this.count(item) }));
  }

  toSave(): InventorySave { return { ...this.counts }; }
}
