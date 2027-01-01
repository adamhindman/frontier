// The nations who live on the continent now: descendants of the ancients, of
// the horsemen who fought them, and mostly of both. Who those horsemen were is
// disputed: invaders and bandits, to the Oranti above all; to the Hargan, a
// people the empire drove out to its edges, and its heirs. Neither is the
// plain truth. Names are still provisional. No nation has a complexion: any person in any
// of them can have any in SKINS, since the empire was wide and its people came
// from everywhere. You tell nations apart by their clothes and houses.

export interface Nation {
  name: string;
  land: string;
  descent: string;
  men: string[];
  women: string[];
  villages: string[];
}

export const NATIONS = {
  aurenni: { // what they were first called: saved games, URLs and the code know them by it, but nothing on screen may
    name: 'Oranti', land: 'hills', descent: 'mostly the ancients',
    men: ['Cassian', 'Maurin', 'Domnel'], women: ['Ioveta', 'Serenna', 'Calda'],
    villages: ['Aurovessa', 'Calidon Vey', 'Serrapont'],
  },
  hargan: {
    name: 'Hargan', land: 'open plains', descent: 'the horsemen who fought the empire (its invaders or its heirs, depending on who you ask), and citizens who joined them',
    men: ['Tolgar', 'Brusk', 'Ordrun'], women: ['Heska', 'Yrsel', 'Dagna'],
    villages: ['Hargath', 'Tol Varresh', 'Ordrumar'],
  },
  lethmari: {
    name: 'Lethmari', land: 'rivers, lakes and the coast', descent: 'the empire’s merchants and carriers, who settled on the water little by little as it failed',
    men: ['Maro', 'Pell', 'Istan'], women: ['Sanniv', 'Lirra', 'Omeya'],
    villages: ['Lethmar', 'Sannoway', 'Pellamere'],
  },
  brennoi: {
    name: 'Brennoi', land: 'deep forest', descent: 'deserters from both armies',
    men: ['Odrec', 'Hale', 'Garrow'], women: ['Wenna', 'Brisa', 'Tamsel'],
    villages: ['Brennick', 'Odderholt', 'Garrowmark'],
  },
} as const satisfies Record<string, Nation>;

export type NationId = keyof typeof NATIONS;
export const NATION_IDS = Object.keys(NATIONS) as NationId[];

// Who can be drawn: the nations, and the expedition from over the sea, who have
// no regard for you to win, no tongue to learn and no villages (expeditionCamp.ts).
export type PeopleId = NationId | 'meridian';
export type Post = 'commodore' | 'soldier' | 'worker' | 'explorer' | 'sailor'; // what a Meridian does, which is how they dress

export const SKINS = ['#f0cfb0', '#dfb48e', '#c6946a', '#a87349', '#80532f', '#573823'];
export const HAIRS = ['#1d1815', '#33241a', '#573820', '#8a5a2c', '#b98d4e', '#97928a'];

// Those you'd go to see, told by what they wear or carry. An elder heads a
// homestead, as a chief does a village.
export type Role = 'chief' | 'elder' | 'trader' | 'hunter' | 'keeper';
// Whether someone heads where they live, and takes gifts and bundles sent to them (errands.ts).
export const isHead = (role?: Role) => role === 'chief' || role === 'elder';

// What one person looks like. dye picks among their nation's colours, and style
// (0 to 1) among the ways it dresses its head and face, where it has more than
// one. A pole is for pushing a boat along, and a rod for fishing.
export interface Look { nation: PeopleId; post?: Post; woman: boolean; skin: string; hair: string; dye: number; style: number; height: number; breadth: number; role?: Role; child?: boolean; holds?: 'pole' | 'rod' | 'musket' }

export function lookFor(nation: PeopleId, woman: boolean, rand: () => number): Look {
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  return {
    nation, woman, skin: pick(SKINS), hair: pick(HAIRS), dye: Math.floor(rand() * 3),
    height: (woman ? 0.94 : 1) * (0.95 + rand() * 0.1), breadth: 0.94 + rand() * 0.16, style: rand(),
  };
}
