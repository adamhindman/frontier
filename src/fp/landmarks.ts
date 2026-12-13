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
  forest?: boolean;                  // tall enough to stand in a wood
  radius?: number;                   // tiles of ground it covers, if more than a couple
  maxSlope?: number;
  maxElev?: number;
  chance?: number;                   // how likely compared with other kinds; under 1 for the strangest
}

// Variants must differ in shape, not just colour: haze and dusk shift colours.
// Heights are checked against the models in landmarkShapes.test.ts.
export const LIBRARY = {
  // ── Far ──
  spire: { reach: 'far', height: 95, forest: true, maxElev: 0.78, variants: {
    split:   'a spire of rock, split down the middle',
    leaning: 'a leaning spire of rock',
    pierced: 'a spire of rock with a hole clean through it',
  } },
  giant_tree: { reach: 'far', height: 75, forest: true, maxElev: 0.62, variants: {
    dead: 'a giant dead tree, bare and white',
    flat: 'a giant tree with a flat crown',
    twin: 'a giant tree with two trunks',
  } },
  colossus: { reach: 'far', height: 55, heights: { legs: 27, kneeling: 42 }, forest: true, radius: 3, maxSlope: 0.2, variants: {
    headless: 'a colossal statue with no head',
    kneeling: 'a colossal statue on its knees',
    legs:     'a pair of colossal stone legs with nothing above them',
  } },
  bones: { reach: 'far', height: 27, heights: { skull: 34 }, forest: true, radius: 5, maxSlope: 0.15, chance: 0.4, variants: {
    ribs:  'the ribcage of some enormous beast',
    skull: 'an enormous horned skull',
  } },
  balanced_rock: { reach: 'far', height: 43, forest: true, maxElev: 0.76, variants: {
    stem:  'a huge boulder balanced on a thin stem of rock',
    stack: 'three huge boulders stacked one on another',
  } },
  table_rock: { reach: 'far', height: 56, heights: { tree: 74 }, forest: true, radius: 3, maxElev: 0.76, variants: {
    bare: 'a great table of rock with a flat top',
    tree: 'a great table of rock with a single tree on top',
  } },
  rent: { reach: 'far', height: 70, forest: true, radius: 3, maxSlope: 0.2, maxElev: 0.76, chance: 0.5, variants: {
    smoke: 'black smoke rising from a rent in the earth',
    steam: 'white steam rising from a rent in the earth',
  } },
  sea_stack: { reach: 'far', height: 42, heights: { arch: 32 }, water: true, variants: {
    pillar: 'a pillar of rock standing in the water',
    arch:   'an arch of rock standing in the water',
  } },

  // ── Mid ──
  tower: { reach: 'mid', height: 18, heights: { leaning: 21, twin: 23 }, variants: {
    leaning: 'a leaning tower',
    broken:  'a tower broken open down one side',
    twin:    'a pair of towers',
  } },
  dome: { reach: 'mid', height: 13, heights: { broken: 9.5 }, variants: {
    whole:  'a great stone dome',
    broken: 'a stone dome, cracked open like an eggshell',
  } },
  arch: { reach: 'mid', height: 16, heights: { triple: 11 }, variants: {
    single: 'a lone stone arch',
    triple: 'a row of three stone arches',
  } },
  hillside: { reach: 'mid', height: 1, radius: 9, variants: {
    red:    'a hillside covered in red',
    ring:   'a white ring on a hillside',
    stripe: 'a hillside striped with violet',
  } },
  buried_statue: { reach: 'mid', height: 12, variants: {
    head: 'a giant stone head, buried to the chin',
    hand: 'a giant stone hand reaching out of the ground',
  } },
  aqueduct: { reach: 'mid', height: 17, radius: 5, maxSlope: 0.14, variants: {
    stub: 'a stretch of aqueduct, broken off in mid-air at both ends',
    gap:  'an aqueduct with a single arch missing from the middle',
  } },
  ship: { reach: 'mid', height: 15, heights: { overturned: 8 }, radius: 3, maxSlope: 0.14, variants: {
    upright:    'a wooden ship, stranded far from any water',
    overturned: 'the overturned hull of a wooden ship',
  } },
  mushrooms: { reach: 'mid', height: 10, heights: { ring: 6 }, maxSlope: 0.2, chance: 0.5, variants: {
    ring:   'a ring of giant mushrooms',
    huddle: 'giant mushrooms huddled around one far taller than the rest',
  } },
  obelisk: { reach: 'mid', height: 22, heights: { snapped: 10, fallen: 3.4 }, variants: {
    whole:   'a tall obelisk',
    snapped: 'an obelisk snapped off halfway',
    fallen:  'a fallen obelisk, lying in pieces',
  } },
  crystal: { reach: 'mid', height: 10, heights: { shard: 15 }, chance: 0.4, variants: {
    spray: 'a spray of glowing crystals',
    shard: 'a single glowing crystal, taller than a house',
  } },
  door: { reach: 'mid', height: 11, variants: {
    open: 'an empty stone doorway with no building around it',
    shut: 'a great stone door, shut tight, with nothing behind it',
  } },
  drowned: { reach: 'mid', height: 13, heights: { dome: 11 }, water: true, variants: {
    tower: 'a stone tower, half sunk in the water',
    dome:  'the dome of a drowned building',
  } },
  lake_statue: { reach: 'mid', height: 19, heights: { arm: 25 }, water: true, variants: {
    waist: 'a statue standing waist-deep in the water',
    arm:   'a stone arm raised out of the water, holding a sword',
  } },
  dead_trees: { reach: 'mid', height: 25, forest: true, radius: 3, maxSlope: 0.25, maxElev: 0.66, variants: {
    ring:   'a ring of dead white trees',
    avenue: 'dead white trees in two straight rows',
  } },
  tree_tower: { reach: 'mid', height: 38, forest: true, maxElev: 0.66, variants: {
    top:   'a tower with a tree growing out of its top',
    split: 'a tower split in half by the tree growing through it',
  } },
  flame: { reach: 'mid', height: 17, heights: { bowl: 10 }, chance: 0.4, variants: {
    pillar: 'a tall pillar topped by a light that never goes out',
    bowl:   'a great stone bowl of blue fire',
  } },
  glowing_tree: { reach: 'mid', height: 14, chance: 0.4, maxElev: 0.62, variants: {
    round:   'a round golden tree that glows after dark',
    weeping: 'a pale weeping tree that glows after dark',
  } },

  // ── Near ──
  shrine: { reach: 'near', height: 4, heights: { peaked: 8 }, variants: {
    roofless: 'a small shrine with no roof',
    peaked:   'a small shrine with a tall peaked roof',
  } },
  stones: { reach: 'near', height: 5, heights: { ring: 4 }, variants: {
    row:  'three standing stones in a row',
    ring: 'a ring of standing stones',
  } },
  strange_tree: { reach: 'near', height: 11, variants: {
    blue:   'a round tree with blue leaves',
    coiled: 'a leafless tree twisted like a corkscrew',
  } },
  camp: { reach: 'near', height: 3.2, maxSlope: 0.1, variants: {
    tent: 'an abandoned camp with a torn tent',
    cart: 'an abandoned camp with an overturned cart',
  } },
  cairn: { reach: 'near', height: 5.5, heights: { pair: 3 }, variants: {
    flag: 'a cairn with a ragged flag',
    pair: 'two cairns side by side',
  } },
  carved_stone: { reach: 'near', height: 4, variants: {
    spiral: 'a standing stone carved with a spiral',
    eye:    'a standing stone carved with an eye',
  } },
  grave: { reach: 'near', height: 2.4, heights: { row: 1.6 }, maxSlope: 0.12, variants: {
    sword: 'a lone grave marked by a sword',
    row:   'a row of five graves',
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
}

type Look = Pick<Landmark, 'kind' | 'variant'>;
export const describe = (l: Look) => kindOf(l.kind).variants[l.variant];
export const heightOf = (l: Look) => kindOf(l.kind).heights?.[l.variant] ?? kindOf(l.kind).height;

// Radius in tiles kept free of trees, and of other features.
export const clearing = (kind: KindId) => kind === 'hillside' ? HILLSIDE_RADIUS
  : Math.max({ far: 5, mid: 6, near: 4 }[kindOf(kind).reach], (kindOf(kind).radius ?? 0) + 3);
export const HILLSIDE_RADIUS = 9; // tiles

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

// Whether the ground, or the water, suits a kind of feature.
export function fits(terrain: Terrain, kind: KindId, x: number, y: number): boolean {
  const s = terrain.sample(x, y);
  const { reach, water, forest, radius = 2, maxSlope = reach === 'far' ? 0.5 : 0.22, maxElev = 0.7 } = kindOf(kind);
  if (water) {
    // Off a shore, so it can be seen from dry land, in water shallow enough to stand in.
    const ring = (r: number) => Array.from({ length: 8 }, (_, i) => terrain.sample(x + Math.cos(i * Math.PI / 4) * r, y + Math.sin(i * Math.PI / 4) * r).wet);
    return s.wet > 0.5 && s.elev > 0.26 && ring(radius).every(w => w > 0.2) && [...ring(12), ...ring(30)].some(w => w < -0.1);
  }
  if (s.wet > -0.5 || s.elev < 0.425 || s.elev > maxElev) return false;
  // Anything lower than the treetops would be lost in a wood.
  if (!forest && terrain.biomeOf(s) === 'forest') return false;

  const r = kind === 'hillside' ? HILLSIDE_RADIUS * 0.6 : radius;
  const [e, w, n, so] = [[r, 0], [-r, 0], [0, -r], [0, r]].map(([dx, dy]) => terrain.sample(x + dx, y + dy));
  if ([e, w, n, so].some(p => p.wet > -0.1)) return false;
  const slope = Math.hypot(e.height - w.height, so.height - n.height) / (2 * r * METRES_PER_TILE);
  // A hillside has to face you to be seen; buildings need something like a floor.
  return kind === 'hillside' ? slope > 0.1 && slope < 0.6 : slope < maxSlope;
}

// Picks a feature to stand at a spot, or null to leave it empty. Where few kinds
// can stand, as in water and woods, it's left empty more often to avoid repeats.
export function choose(
  terrain: Terrain, rand: () => number, x: number, y: number, kinds: KindId[], isFree: (kind: KindId, variant: string) => boolean, luck = rand(),
): Look | null {
  const s = terrain.sample(x, y), inWater = s.wet > 0, inForest = !inWater && terrain.biomeOf(s) === 'forest';
  const able = kinds.filter(k => !!kindOf(k).water === inWater && (!inForest || kindOf(k).forest));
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

export class Landmarks {
  private cells = new Map<string, Landmark | null>();

  // placed are the features the directions rely on; avoid is ground to leave alone.
  constructor(private terrain: Terrain, private seed: string, readonly placed: Landmark[], private avoid: Tile[], private camp: Tile) {}

  // Every feature within radius tiles. Always the same for a world.
  near(x: number, y: number, radius: number): Landmark[] {
    const found = this.placed.filter(l => distance(l, { x, y }) <= radius);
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

  // Whether trees should be kept off this spot.
  clears(x: number, y: number): boolean {
    if (distance({ x, y }, { x: this.camp.tileX, y: this.camp.tileY }) < CAMP_CLEARING) return true;
    return this.near(x, y, HILLSIDE_RADIUS + 1).some(l => distance(l, { x, y }) < clearing(l.kind));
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
      const look = choose(this.terrain, rand, at.x, at.y, grid.kinds, (kind, variant) =>
        !this.placed.some(p => p.kind === kind && p.variant === variant && distance(at, p) < UNIQUE_RADIUS), luck);
      if (look && !this.placed.some(p => distance(at, p) < 25)) return { id, ...look, ...at, rot };
    }
    return null;
  }
}
