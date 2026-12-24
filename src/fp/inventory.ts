// What's in your pack: a count of each thing. To add a thing, give it an entry
// in ITEMS, and STARTING_GEAR if you set out with it. Canoes and camps aren't
// in here: expedition.ts keeps those.

export const ITEMS = {
  rifle: { name: 'Flintlock rifle', note: 'Long in the barrel, true, and slow to load.' },
  cartridges: { name: 'Cartridges', note: 'Powder and ball, twisted up in paper. One to a shot.' },
  meat: { name: 'Meat', note: 'Raw, from what you’ve hunted.' },
  cooked: { name: 'Cooked meat', note: 'Steaks, done over a campfire.' },
  pelts: { name: 'Pelts', note: 'Skinned from what you’ve hunted, and rolled up. Sit down in camp to make something of them.' },
  grizzlyPelt: { name: 'Grizzly pelt', note: 'The whole hide of a grizzly, claws and all. Heavy, thick, and not easily come by.' },
  hat: { name: 'Fur hat', note: 'Flaps for your ears. Keeps a little of the cold off.', worn: true },
  boots: { name: 'Fur-lined boots', note: 'Warm feet, on cold ground.', worn: true },
  trousers: { name: 'Fur trousers', note: 'Heavy, and worth it when the wind blows.', worn: true },
  bedroll: { name: 'Fur bedroll', note: 'For sleeping through nights a fire can’t warm, or without a fire at all.' },
  coat: { name: 'Fur coat', note: 'Down to the knee, with a deep hood. The warmest thing you can wear.', worn: true },
} as const;
export type Item = keyof typeof ITEMS;
// Clothes: you wear one of each you have, and carry any others.
const isWorn = (item: Item) => 'worn' in ITEMS[item];

export type InventorySave = Partial<Record<Item, number>>;
export const STARTING_GEAR: InventorySave = { rifle: 1, cartridges: 30, cooked: 6 };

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

  // The clothes you have on: one of each kind you have, in the order of ITEMS.
  get worn(): { item: Item; name: string }[] {
    return (Object.keys(ITEMS) as Item[]).filter(i => isWorn(i) && this.has(i)).map(item => ({ item, name: ITEMS[item].name }));
  }

  // What you carry, in the order of ITEMS: everything you have some of, less what you're wearing.
  get contents(): { item: Item; name: string; count: number }[] {
    return (Object.keys(ITEMS) as Item[])
      .map(item => ({ item, name: ITEMS[item].name, count: this.count(item) - (isWorn(item) && this.has(item) ? 1 : 0) }))
      .filter(({ count }) => count > 0);
  }

  toSave(): InventorySave { return { ...this.counts }; }
}
