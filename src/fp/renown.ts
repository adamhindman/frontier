// Renown: what your discoveries earn you. A find is sighted through the
// spyglass, for part of what it's worth, and discovered when you come up to it
// and touch it, for the rest, and named then. No DOM or Three.js.

export type FindKind = 'landmark' | 'wonder' | 'peak' | 'lake' | 'ruins' | 'capital';

export const WORTH: Record<FindKind, { sighted: number; discovered: number }> = {
  landmark: { sighted: 1, discovered: 3 },
  wonder:   { sighted: 2, discovered: 6 }, // the rare sights of wonders.ts
  peak:     { sighted: 1, discovered: 4 },
  lake:     { sighted: 1, discovered: 3 },
  ruins:    { sighted: 3, discovered: 10 },
  capital:  { sighted: 10, discovered: 50 },
};

export interface Find {
  id: string;
  kind: FindKind;
  what: string;        // how it looks: 'a half-submerged dome'
  x: number; y: number; // tiles: where it is once discovered, roughly where you judged it before
  name?: string;       // given when discovered
  sighted?: number;    // days traveled when first sighted
  discovered?: number; // and when discovered
  earned: number;      // renown so far
}

export type Sighting = Pick<Find, 'id' | 'kind' | 'what' | 'x' | 'y'>;

export interface RenownSave { finds: Find[] }

export class Renown {
  readonly finds: Find[];

  constructor(save?: RenownSave) {
    this.finds = save?.finds ?? [];
  }

  toSave(): RenownSave { return { finds: this.finds }; }

  get total(): number { return this.finds.reduce((sum, f) => sum + f.earned, 0); }

  find(id: string): Find | undefined { return this.finds.find(f => f.id === id); }
  isDiscovered(id: string): boolean { return this.find(id)?.discovered !== undefined; }

  // Sighted from afar: the renown it brings, 0 if seen before.
  sight(s: Sighting, day: number): number {
    if (this.find(s.id)) return 0;
    const earned = WORTH[s.kind].sighted;
    this.finds.push({ ...s, sighted: day, earned });
    return earned;
  }

  // Come up to and named: the renown it brings, the whole of it if it was never
  // sighted, 0 if discovered before.
  discover(s: Sighting & { name: string }, day: number): number {
    let f = this.find(s.id);
    if (f?.discovered !== undefined) return 0;
    if (!f) this.finds.push(f = { ...s, earned: 0 });
    const gained = WORTH[s.kind].discovered + (f.sighted === undefined ? WORTH[s.kind].sighted : 0);
    Object.assign(f, { what: s.what, x: s.x, y: s.y, name: s.name, discovered: day, earned: f.earned + gained });
    return gained;
  }
}

// How a gain reads after what earned it.
export const withRenown = (text: string, gained: number) => gained > 0 ? `${text} · +${gained} renown` : text;
