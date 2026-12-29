// Distinctive features to navigate by: what kinds there are and where they
// stand. Scattered over the whole world, so that meeting one doesn't mean
// you're on the right path; route.ts adds the ones the directions mention. No
// Three.js here. Models are in landmarkShapes.ts, keyed by the same ids.

import type { Tile } from '../ruins';
import { METRES_PER_TILE, type Terrain } from './terrain';

// How far off a feature can be recognised with the spyglass.
export type Reach = 'far' | 'mid' | 'near';

export interface LandmarkKind {
  reach: Reach;
  height: number;                    // metres, for lines of sight
  heights?: Record<string, number>;  // variants that differ
  variants: Record<string, string>;  // id → how directions describe it
  water?: boolean;                   // stands in water, never on land
  road?: boolean;                    // stands only where the directions need it, by an old road
  summit?: boolean;                  // stands only on a peak the directions use (features.ts), never scattered
  radius?: number;                   // tiles of ground it covers, if more than a couple
  maxSlope?: number;
  maxElev?: number;
  chance?: number;                   // how likely compared with other kinds; under 1 for the strangest
}

// Variants must differ in shape, not just colour: haze and dusk shift colours.
// Heights are checked against the models in landmarkShapes.test.ts.
export const LIBRARY = {
  // ── Far ──
  spire: { reach: 'far', height: 95, maxElev: 0.78, variants: {
    leaning: 'a leaning spire of rock',
  } },
  terraces: { reach: 'far', height: 30, radius: 5, maxSlope: 0.12, variants: {
    ruined: 'a stepped hill of ruined stone terraces',
  } },

  // ── Mid ──
  tower: { reach: 'mid', height: 18, variants: {
    broken: 'a tower broken open down one side',
  } },
  dome: { reach: 'mid', height: 13, heights: { broken: 9.5 }, variants: {
    whole:  'a great stone dome',
    broken: 'a stone dome, cracked open like an eggshell',
  } },
  arch: { reach: 'mid', height: 16, variants: {
    single: 'a lone stone arch',
  } },
  aqueduct: { reach: 'mid', height: 17, radius: 5, maxSlope: 0.14, variants: {
    gap: 'an aqueduct with a single arch missing from the middle',
  } },
  obelisk: { reach: 'mid', height: 22, heights: { snapped: 10, fallen: 3.4 }, variants: {
    whole:   'a tall obelisk',
    snapped: 'an obelisk snapped off halfway',
    fallen:  'a fallen obelisk, lying in pieces',
  } },
  door: { reach: 'mid', height: 11, variants: {
    open: 'an empty stone doorway with no building around it',
  } },
  drowned: { reach: 'mid', height: 13, heights: { dome: 11 }, water: true, variants: {
    tower: 'a stone tower, half sunk in the water',
    dome:  'the dome of a drowned building',
  } },
  tree_tower: { reach: 'mid', height: 38, maxElev: 0.66, variants: {
    split: 'a tower split in half by the tree growing through it',
  } },
  mound: { reach: 'mid', height: 11, radius: 3, maxSlope: 0.15, variants: {
    door:   'a grassy burial mound with a stone doorway',
    ringed: 'a burial mound ringed with standing stones',
  } },
  erratic: { reach: 'mid', height: 8, radius: 2, maxSlope: 0.18, variants: {
    red: 'a lone giant boulder of strange red rock',
  } },
  fallen_head: { reach: 'mid', height: 7.5, radius: 2, maxSlope: 0.18, variants: {
    side: 'a giant stone head lying on its side, half buried',
  } },
  feet: { reach: 'mid', height: 24, radius: 3, maxSlope: 0.14, variants: {
    standing: 'two giant stone feet, the statue long gone',
  } },
  sundial: { reach: 'mid', height: 12.5, radius: 3, maxSlope: 0.12, variants: {
    great: 'a great stone sundial',
  } },
  bronze_ring: { reach: 'mid', height: 11.5, radius: 2, maxSlope: 0.18, variants: {
    sunk: 'a great bronze ring, green with age, half sunk in the earth',
  } },
  stone_hand: { reach: 'mid', height: 10.5, radius: 2, maxSlope: 0.2, variants: {
    reaching: 'a giant stone hand reaching out of the ground',
  } },

  // ── Near ──
  shrine: { reach: 'near', height: 4, heights: { peaked: 8 }, variants: {
    roofless: 'a small shrine with no roof',
    peaked:   'a small shrine with a tall stepped roof',
  } },
  stones: { reach: 'near', height: 5, heights: { ring: 4 }, variants: {
    row:  'three standing stones in a row',
    ring: 'a ring of standing stones',
  } },
  carved_stone: { reach: 'near', height: 4, variants: {
    spiral:  'a standing stone carved with a spiral',
    eye:     'a standing stone carved with an eye',
    sun:     'a standing stone carved with a sun',
    moon:    'a standing stone carved with a crescent moon',
    serpent: 'a standing stone carved with a snake',
    hand:    'a standing stone carved with a hand',
  } },
  stele: { reach: 'near', height: 5.4, variants: {
    written: 'a tall stele covered in writing',
  } },
  holed_stone: { reach: 'near', height: 3.4, variants: {
    ring: 'a standing stone disc',
  } },
  toppled_statue: { reach: 'near', height: 4.6, radius: 3, maxSlope: 0.15, variants: {
    fallen: 'a toppled statue, broken in pieces',
  } },
  house: { reach: 'near', height: 5.6, heights: { round: 4.4 }, radius: 2, maxSlope: 0.15, variants: {
    roofless:  'a roofless stone house, its gables still standing',
    round:     'a round stone hut',
  } },
  well: { reach: 'near', height: 1.2, maxSlope: 0.15, variants: {
    old: 'an ancient stone well',
  } },
  dodecahedron: { reach: 'near', height: 5.2, variants: {
    plain: 'a huge stone dodecahedron',
  } },
  dolmen: { reach: 'near', height: 4, radius: 2, maxSlope: 0.18, variants: {
    raised: 'a great flat stone raised on three others',
  } },
  stone_bowl: { reach: 'near', height: 5.2, radius: 2, maxSlope: 0.15, variants: {
    cracked: 'a stone bowl as wide as a house',
  } },

  // ── On peaks: the Ancients marked the highest for miles around. Tall and
  // slender, to stand out against the sky from far below. The wording follows
  // "crowned with" in a peak's description.
  summit: { reach: 'far', height: 36, heights: { statue: 29, column: 29, obelisk: 30 }, summit: true, variants: {
    beacon:  'a tall beacon tower',
    statue:  'a great statue with one arm raised',
    column:  'a tall column with a figure on top',
    obelisk: 'a slender obelisk',
  } },

  // ── By the old roads ──
  milestone: { reach: 'mid', height: 9, heights: { pair: 7, snapped: 5 }, road: true, variants: {
    ball:    'a tall milestone topped with a stone ball',
    pair:    'two tall milestones side by side',
    snapped: 'a thick milestone with its top snapped off',
  } },
} as const satisfies Record<string, LandmarkKind>;

export type KindId = keyof typeof LIBRARY;
export const kindOf = (id: KindId): LandmarkKind => LIBRARY[id];
export const KINDS = Object.keys(LIBRARY) as KindId[];
export const kindsWith = (...reaches: Reach[]) => KINDS.filter(k => reaches.includes(kindOf(k).reach));

export interface Landmark {
  id: string;
  kind: KindId;
  variant: string;
  x: number; y: number; // tiles
  rot: number;
  place?: string;       // what it stands at, added to how it's described
}

type Look = Pick<Landmark, 'kind' | 'variant' | 'place'>;
export const describe = (l: Look) => kindOf(l.kind).variants[l.variant] + (l.place ? `, ${l.place}` : '');
export const heightOf = (l: Look) => kindOf(l.kind).heights?.[l.variant] ?? kindOf(l.kind).height;

// Radius in tiles kept free of trees, and of other features.
export const clearing = (kind: KindId) => Math.max({ far: 5, mid: 6, near: 4 }[kindOf(kind).reach], (kindOf(kind).radius ?? 0) + 3);
const MAX_CLEARING = 9;

export function randomFrom(text: string): () => number {
  let s = 2166136261;
  for (let i = 0; i < text.length; i++) s = Math.imul(s ^ text.charCodeAt(i), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// Trees are 6 to 11 m: anything lower than this, standing in a wood, is hidden
// by them from anyone further off than they can see through it.
export const CANOPY = 15;
export const FOREST_SIGHT = 20; // tiles
export const clearsTrees = (l: Look) => heightOf(l) > CANOPY;
export const inTrees = (terrain: Terrain, l: Look & { x: number; y: number }) =>
  !clearsTrees(l) && terrain.biomeOf(terrain.sample(l.x, l.y)) === 'forest';

// Whether the ground, or the water, suits a kind of feature.
export function fits(terrain: Terrain, kind: KindId, x: number, y: number): boolean {
  const s = terrain.sample(x, y);
  const { reach, water, radius = 2, maxSlope = reach === 'far' ? 0.5 : 0.22, maxElev = 0.7 } = kindOf(kind);
  if (water) {
    // Off a shore, so it can be seen from dry land, in water shallow enough to stand in.
    const ring = (r: number) => Array.from({ length: 8 }, (_, i) => terrain.sample(x + Math.cos(i * Math.PI / 4) * r, y + Math.sin(i * Math.PI / 4) * r).wet);
    return s.wet > 0.5 && s.elev > 0.26 && ring(radius).every(w => w > 0.2) && [...ring(12), ...ring(30)].some(w => w < -0.1);
  }
  if (s.wet > -0.5 || s.elev < 0.425 || s.elev > maxElev) return false;

  const r = radius;
  const [e, w, n, so] = [[r, 0], [-r, 0], [0, -r], [0, r]].map(([dx, dy]) => terrain.sample(x + dx, y + dy));
  if ([e, w, n, so].some(p => p.wet > -0.1)) return false;
  const slope = Math.hypot(e.height - w.height, so.height - n.height) / (2 * r * METRES_PER_TILE);
  // Buildings need something like a floor.
  return slope < maxSlope;
}

// Picks a feature to stand at a spot, or null to leave it empty. Where few kinds
// can stand, as in water, it's left empty more often to avoid repeats.
export function choose(
  terrain: Terrain, rand: () => number, x: number, y: number, kinds: KindId[], isFree: (kind: KindId, variant: string) => boolean, luck = rand(),
): Look | null {
  const inWater = terrain.sample(x, y).wet > 0;
  const able = kinds.filter(k => !kindOf(k).road && !kindOf(k).summit && !!kindOf(k).water === inWater);
  if (luck > able.length / 7) return null;
  const options = able.flatMap(kind => {
    const { variants, chance = 1 } = kindOf(kind), ids = Object.keys(variants);
    return ids.filter(v => isFree(kind, v)).map(variant => ({ kind, variant, weight: chance / ids.length }));
  });
  let roll = rand() * options.reduce((sum, o) => sum + o.weight, 0);
  const picked = options.find(o => (roll -= o.weight) <= 0);
  return picked && fits(terrain, picked.kind, x, y) ? { kind: picked.kind, variant: picked.variant } : null;
}

// The tallest are sparse, or the horizon would bristle with them.
const GRIDS = [
  { name: 'far',  size: 260, chance: 0.5,  kinds: kindsWith('far') },
  { name: 'near', size: 85,  chance: 0.6,  kinds: kindsWith('mid', 'near') },
];
const CAMP_CLEARING = 6;  // tiles; a tree beside camp could hide the first landmark
const KEEP_OFF = 45;      // tiles from ruins and camp
const UNIQUE_RADIUS = 750; // no second feature matching the directions this close

// Features scattered about the world, wherever the directions lead: where they
// stand depends on nothing but the land and the seed, so the roads can be laid
// round them before any directions are written.
export class Scatter {
  private cells = new Map<string, Landmark | null>();

  // avoid is ground to leave alone.
  constructor(private terrain: Terrain, private seed: string, private avoid: Tile[]) {}

  near(x: number, y: number, radius: number): Landmark[] {
    const found: Landmark[] = [];
    for (const grid of GRIDS) {
      for (let cy = Math.floor((y - radius) / grid.size); cy <= Math.floor((y + radius) / grid.size); cy++) {
        for (let cx = Math.floor((x - radius) / grid.size); cx <= Math.floor((x + radius) / grid.size); cx++) {
          const l = this.cell(grid, cx, cy);
          if (l && distance(l, { x, y }) <= radius) found.push(l);
        }
      }
    }
    return found;
  }

  private cell(grid: typeof GRIDS[number], cx: number, cy: number): Landmark | null {
    const id = `${grid.name}:${cx},${cy}`;
    let l = this.cells.get(id);
    if (l === undefined) this.cells.set(id, l = this.roll(grid, cx, cy, id));
    return l;
  }

  private roll(grid: typeof GRIDS[number], cx: number, cy: number, id: string): Landmark | null {
    const rand = randomFrom(`${this.seed}:${id}`);
    if (rand() > grid.chance) return null;
    const luck = rand();
    for (let i = 0; i < 12; i++) {
      const at = { x: (cx + rand()) * grid.size, y: (cy + rand()) * grid.size }, rot = rand() * Math.PI * 2;
      if (this.avoid.some(t => distance(at, { x: t.tileX, y: t.tileY }) < KEEP_OFF)) continue;
      const look = choose(this.terrain, rand, at.x, at.y, grid.kinds, () => true, luck);
      if (look) return { id, ...look, ...at, rot };
    }
    return null;
  }
}

// The share of landmarks that are there at all, of those the directions don't name:
// the scattered ones, and the lookalikes near some stops (route.ts). The rest are
// only left out of `near`, so thinning them moves no roads, stops or villages.
const KEPT = 0.3;

// Every feature there is: those the directions rely on, and the scattered ones
// that can't be mistaken for them.
export class Landmarks {
  private scatter: Scatter;
  private settled = new Map<string, Landmark | null>();
  private kept = new Map<string, boolean>();

  // placed are the features the directions rely on, or gives them all, or at least any within
  // r tiles of (x, y), if they aren't all known yet; avoid is ground to leave alone.
  constructor(
    private terrain: Terrain, private seed: string, private placed: Landmark[] | ((x: number, y: number, r: number) => readonly Landmark[]), avoid: Tile[], private camp: Tile,
  ) {
    this.scatter = new Scatter(terrain, seed, avoid);
  }

  private placedNear(x: number, y: number, r: number): readonly Landmark[] {
    return typeof this.placed === 'function' ? this.placed(x, y, r) : this.placed;
  }

  // Every feature within radius tiles. Always the same for a world.
  near(x: number, y: number, radius: number): Landmark[] {
    return this.spots(x, y, radius).filter(l => this.isKept(l.id));
  }

  private isKept(id: string): boolean {
    let kept = this.kept.get(id);
    if (kept === undefined) {
      const isStop = !id.includes('_decoy') && !GRIDS.some(g => id.startsWith(`${g.name}:`));
      this.kept.set(id, kept = isStop || randomFrom(`${this.seed}:${id}:kept`)() < KEPT);
    }
    return kept;
  }

  // The same, with those left out: for what's laid out round them.
  spots(x: number, y: number, radius: number): Landmark[] {
    const scattered = this.scatter.near(x, y, radius).map(l => this.settle(l)).filter(l => l !== null);
    return [...this.placedNear(x, y, radius).filter(l => distance(l, { x, y }) <= radius), ...scattered];
  }

  // Whether trees should be kept off this spot.
  clears(x: number, y: number): boolean {
    if (distance({ x, y }, { x: this.camp.tileX, y: this.camp.tileY }) < CAMP_CLEARING) return true;
    return this.near(x, y, MAX_CLEARING + 1).some(l => distance(l, { x, y }) < clearing(l.kind));
  }

  // A scattered feature as it stands beside the placed ones: gone if too close
  // to one, something else on the same spot if it matches one.
  private settle(l: Landmark): Landmark | null {
    let settled = this.settled.get(l.id);
    if (settled !== undefined) return settled;
    const placed = this.placedNear(l.x, l.y, UNIQUE_RADIUS);
    const isFree = (kind: KindId, variant: string) =>
      !placed.some(p => p.kind === kind && p.variant === variant && distance(l, p) < UNIQUE_RADIUS);
    if (placed.some(p => distance(l, p) < 25)) settled = null;
    else if (isFree(l.kind, l.variant)) settled = l;
    else {
      const rand = randomFrom(`${this.seed}:${l.id}:instead`), { kinds } = GRIDS.find(g => l.id.startsWith(`${g.name}:`))!;
      let look: Look | null = null;
      for (let i = 0; i < 6 && !look; i++) look = choose(this.terrain, rand, l.x, l.y, kinds, isFree, 0);
      settled = look && clearing(look.kind) <= clearing(l.kind) ? { ...l, ...look } : null; // no bigger, or it could stand on a road
    }
    this.settled.set(l.id, settled);
    return settled;
  }
}
