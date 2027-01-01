// What's in your pack: a count of each thing. To add a thing, give it an entry
// in ITEMS, and STARTING_GEAR if you set out with it. Canoes and camps aren't
// in here: expedition.ts keeps those. Meat and berries go bad (spoilage.ts), so the pack
// also remembers the day you got each piece, and gives up the oldest first.

import { isBad, isPerishable, PERISHABLES, type Perishable } from './spoilage';

export const ITEMS = {
  rifle: { name: 'Flintlock rifle', note: 'Long in the barrel, true, and slow to load.' },
  cartridges: { name: 'Cartridges', note: 'Powder and ball, twisted up in paper. One to a shot.' },
  meat: { name: 'Raw meat', note: 'From what you’ve hunted. It keeps a couple of days.' },
  cooked: { name: 'Cooked meat', note: 'Steaks, done over a campfire. They keep a few days.' },
  smoked: { name: 'Smoked meat', note: 'Dark, tough and good to eat as it is. It keeps for weeks.' },
  caps: { name: 'Brown mushrooms', note: 'Picked in the woods, and good to eat as they are. It takes a lot of them to make a meal.' },
  berries: { name: 'Berries', note: 'Blackberries, picked off the bush. It takes a lot of them to make a meal, and they keep a few days.' },
  pelts: { name: 'Pelts', note: 'Skinned from what you’ve hunted, and rolled up. Sit down in camp to make something of them.' },
  grizzlyPelt: { name: 'Grizzly pelt', note: 'The whole hide of a grizzly, claws and all. Heavy, thick, and not easily come by.' },
  trap: { name: 'Rabbit trap', note: 'A noose of cord and a springy sapling. Set it near a warren, and come back in the morning.' },
  splint: { name: 'Splint', note: 'Straight sticks bound tight in a strip of hide. It halves the trouble a bad ankle or wrist gives you.' },
  hat: { name: 'Fur hat', note: 'Flaps for your ears. Keeps a little of the cold off.', worn: true },
  boots: { name: 'Fur-lined boots', note: 'Warm feet, on cold ground.', worn: true },
  trousers: { name: 'Fur trousers', note: 'Heavy, and worth it when the wind blows.', worn: true },
  bedroll: { name: 'Fur bedroll', note: 'For sleeping through nights a fire can’t warm, or without a fire at all. It’s not as warm wet.' },
  tent: { name: 'Hide tent', note: 'Pitch it over your bed in camp. It keeps you dry, and out of the wind.' },
  coat: { name: 'Fur coat', note: 'Down to the knee, with a deep hood. The warmest thing you can wear.', worn: true },
  // The line is from traders (trade.ts), and fish are caught with it (fishing.ts).
  fishing: { name: 'Fishing line and hooks', note: 'Waxed line on a wooden winder, and a few steel hooks stuck in a cork.' },
  fish: { name: 'Raw fish', note: 'Trout. Half a meal each, once they’re cooked or smoked, and they won’t keep more than a day.' },
  cookedFish: { name: 'Cooked fish', note: 'Done over a campfire. They keep a couple of days.' },
  smokedFish: { name: 'Smoked fish', note: 'Brown, oily and good to eat as they are. They keep for weeks.' },
  // From the Commodore, once you've reported at the City. The medal is only a keepsake.
  medal: { name: 'Medal', note: 'Gilt, on a crimson ribbon. The Commodore pinned it on you himself.' },
  goods: { name: 'Trade goods', note: 'Beads, mirrors and cloth, for the people of the country. Traders take them, and chiefs and elders prize them.' },
  // From a chief, to take to somebody (errands.ts). Your journal says to whom.
  bundle: { name: 'Bundle', note: 'Wrapped in hide and tied with cord, to be handed over as it is. Your journal says who it’s for.' },
  // The ancients' (artifacts.ts): found in ruins, or bought from traders. Which you own is kept in the stats, too.
  // Their notes leave out the keys, which the pack's Artifacts tab shows beside them.
  worklight_lantern: { name: 'Worklight Lantern', note: 'Dark red glass that lights itself, to survey and work by at night.' },
  night_lenses: { name: 'Night Lenses', note: 'They show you what’s warm, in the dark.' },
  mending_cuff: { name: 'Mending Cuff', note: 'It closes round a hurt ankle or wrist by itself, which mends in half the time.' },
  shrieking_coil: { name: 'Shrieking Coil', note: 'You hear only a hum, but every animal near you runs from it. It works once a day.' },
  balance_wheel: { name: 'Balance Wheel', note: 'It keeps you upright on steep ground, and whirs higher as your footing goes.' },
  landmark_gem: { name: 'Landmark Gem', note: 'The light in it moves towards the nearest landmark that would earn you renown.' },
  water_striders: { name: 'Water Striders', note: 'Clamped under your boots. They hold you up on any water but rapids for a few seconds, if you run.' },
  hunters_veil: { name: 'Hunter’s Veil', note: 'Animals must be twice as near to see you, as long as you move slowly.' },
} as const;
export type Item = keyof typeof ITEMS;
// Clothes: you wear what you have, and never have more than one of each.
export const isWorn = (item: Item) => 'worn' in ITEMS[item];

type Counts = Partial<Record<Item, number>>;
type Dates = Partial<Record<Perishable, number[]>>; // the day you got each piece, oldest first
// got is absent in saves from before meat went bad, and pieces in those from when trade goods were one bundle that did nothing.
export type InventorySave = Counts & { got?: Dates; pieces?: true };
export const GOODS = 12; // pieces of trade goods the Commodore gives you, and all there are
export const STARTING_GEAR: InventorySave = { rifle: 1, cartridges: 30, cooked: 6 };

export class Inventory {
  private counts: Counts;
  private got: Dates = {};

  // Without a save, or with one from before there was a pack, you have your
  // starting gear. today is the time in days; meat without a date is fresh.
  constructor(save?: InventorySave, private today: () => number = () => 0) {
    const { got, pieces, ...counts } = save ?? STARTING_GEAR;
    this.counts = counts;
    if (counts.goods && !pieces) this.counts.goods = GOODS;
    for (const item of PERISHABLES) {
      const n = this.count(item), dates = (got?.[item] ?? []).slice(0, n);
      if (n) this.got[item] = [...dates, ...Array<number>(n - dates.length).fill(today())].sort((a, b) => a - b);
    }
  }

  count(item: Item): number { return this.counts[item] ?? 0; }
  has(item: Item): boolean { return this.count(item) > 0; }
  // Whether you've ever had one, even if you've none left.
  hasHad(item: Item): boolean { return this.counts[item] !== undefined; }

  add(item: Item, n = 1) {
    if (isPerishable(item)) this.putBack(item, Array<number>(n).fill(this.today()));
    else this.counts[item] = this.count(item) + n;
  }

  // Meat that's as old as it is, with the day you got each piece.
  putBack(item: Perishable, got: number[]) {
    this.got[item] = [...this.got[item] ?? [], ...got].sort((a, b) => a - b);
    this.counts[item] = this.got[item]!.length;
  }

  // Uses up n of something. If there aren't that many, none are used, and it's false.
  take(item: Item, n = 1): boolean {
    if (this.count(item) < n) return false;
    if (isPerishable(item)) this.takeOldest(item, n);
    else this.counts[item] = this.count(item) - n;
    return true;
  }

  // Takes out up to n pieces of meat, the oldest, and says the day you got each.
  takeOldest(item: Perishable, n: number): number[] {
    const all = this.got[item] ?? [], taken = all.slice(0, n);
    this.got[item] = all.slice(n);
    this.counts[item] = this.got[item]!.length;
    return taken;
  }

  // Throws out the meat that has gone bad, and says how much of each kind.
  spoil(): Partial<Record<Perishable, number>> {
    const lost: Partial<Record<Perishable, number>> = {}, today = this.today();
    for (const item of PERISHABLES) {
      const n = (this.got[item] ?? []).filter(got => isBad(item, got, today)).length;
      if (n) { this.takeOldest(item, n); lost[item] = n; }
    }
    return lost;
  }

  // The clothes you have on, in the order of ITEMS.
  get worn(): { item: Item; name: string }[] {
    return (Object.keys(ITEMS) as Item[]).filter(i => isWorn(i) && this.has(i)).map(item => ({ item, name: ITEMS[item].name }));
  }

  // What you carry, in the order of ITEMS: everything you have some of, but for what you're wearing.
  get contents(): { item: Item; name: string; count: number }[] {
    return (Object.keys(ITEMS) as Item[]).filter(i => !isWorn(i) && this.has(i)).map(item => ({ item, name: ITEMS[item].name, count: this.count(item) }));
  }

  toSave(): InventorySave { return { ...this.counts, got: structuredClone(this.got), pieces: true }; }
}
