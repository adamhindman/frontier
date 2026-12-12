// Distinctive features to navigate by: what kinds there are and where they
// stand. Scattered over the whole world, so that meeting one doesn't mean
// you're on the right path; route.ts adds the ones the directions mention. No
// Three.js here. Models are in landmarkModels.ts, keyed by the same ids.

import type { Tile } from '../ruins';
import { METRES_PER_TILE, type Terrain } from './terrain';

// How far off a feature can be recognised, and so what it's good for:
// far = steer toward it, mid = turn at it, near = confirm you're right.
export type Reach = 'far' | 'mid' | 'near';

export interface LandmarkKind {
  reach: Reach;
  height: number;                    // metres, for lines of sight
  noun: string;                      // "the spire"
  variants: Record<string, string>;  // id → how directions describe it
}

// Variants must differ in shape, not just colour: haze and dusk shift colours.
export const LIBRARY = {
  spire: { reach: 'far', height: 95, noun: 'spire', variants: {
    split:   'a spire of rock, split down the middle',
    leaning: 'a leaning spire of rock',
    pierced: 'a spire of rock with a hole clean through it',
  } },
  giant_tree: { reach: 'far', height: 75, noun: 'giant tree', variants: {
    dead: 'a giant dead tree, bare and white',
    flat: 'a giant tree with a flat crown',
    twin: 'a giant tree with two trunks',
  } },
  tower: { reach: 'mid', height: 18, noun: 'tower', variants: {
    leaning: 'a leaning tower',
    broken:  'a tower broken open down one side',
    twin:    'a pair of towers',
  } },
  dome: { reach: 'mid', height: 11, noun: 'dome', variants: {
    whole:  'a great stone dome',
    broken: 'a stone dome, cracked open like an eggshell',
  } },
  arch: { reach: 'mid', height: 16, noun: 'arch', variants: {
    single: 'a lone stone arch',
    triple: 'a row of three stone arches',
  } },
  hillside: { reach: 'mid', height: 1, noun: 'hillside', variants: {
    red:    'a hillside covered in red',
    ring:   'a white ring on a hillside',
    stripe: 'a hillside striped with violet',
  } },
  shrine: { reach: 'near', height: 5, noun: 'shrine', variants: {
    roofless: 'a small shrine with no roof',
    peaked:   'a small shrine with a tall peaked roof',
  } },
  stones: { reach: 'near', height: 5, noun: 'standing stones', variants: {
    row:  'three standing stones in a row',
    ring: 'a ring of standing stones',
  } },
  strange_tree: { reach: 'near', height: 10, noun: 'tree', variants: {
    blue:   'a round tree with blue leaves',
    coiled: 'a leafless tree twisted like a corkscrew',
  } },
} as const satisfies Record<string, LandmarkKind>;

export type KindId = keyof typeof LIBRARY;
export const kindOf = (id: KindId): LandmarkKind => LIBRARY[id];
export const KINDS = Object.keys(LIBRARY) as KindId[];
export const kindsWith = (reach: Reach) => KINDS.filter(k => kindOf(k).reach === reach);

export interface Landmark {
  id: string;
  kind: KindId;
  variant: string;
  x: number; y: number; // tiles
  rot: number;
}

export const describe = (l: Pick<Landmark, 'kind' | 'variant'>) => kindOf(l.kind).variants[l.variant];

// Radius in tiles kept free of trees, and of other features.
export const clearing = (kind: KindId) => ({ far: 5, mid: 6, near: 4 })[kindOf(kind).reach] + (kind === 'hillside' ? HILLSIDE_RADIUS - 6 : 0);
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

// Whether the ground suits a kind of feature.
export function fits(terrain: Terrain, kind: KindId, x: number, y: number): boolean {
  const s = terrain.sample(x, y);
  const { reach } = kindOf(kind);
  const maxElev = kind === 'spire' ? 0.78 : kind === 'giant_tree' ? 0.62 : 0.7;
  if (s.wet > -0.5 || s.elev < 0.425 || s.elev > maxElev) return false;
  // Anything lower than the treetops would be lost in a wood.
  if (reach !== 'far' && terrain.biomeOf(s) === 'forest') return false;

  const r = kind === 'hillside' ? HILLSIDE_RADIUS * 0.6 : 2;
  const [e, w, n, so] = [[r, 0], [-r, 0], [0, -r], [0, r]].map(([dx, dy]) => terrain.sample(x + dx, y + dy));
  if ([e, w, n, so].some(p => p.wet > -0.1)) return false;
  const slope = Math.hypot(e.height - w.height, so.height - n.height) / (2 * r * METRES_PER_TILE);
  // A hillside has to face you to be seen; buildings need something like a floor.
  return kind === 'hillside' ? slope > 0.1 && slope < 0.6 : slope < (reach === 'far' ? 0.5 : 0.22);
}

// Beacons are sparse, or the horizon would bristle with them.
const GRIDS = [
  { name: 'far',  size: 260, chance: 0.5,  kinds: kindsWith('far') },
  { name: 'near', size: 85,  chance: 0.6,  kinds: [...kindsWith('mid'), ...kindsWith('near')] },
];
const CAMP_CLEARING = 6;  // tiles; a tree beside camp could hide the first landmark
const KEEP_OFF = 45;      // tiles from ruins and camp
const UNIQUE_RADIUS = 800; // no second feature matching the directions this close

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
    for (let i = 0; i < 12; i++) {
      const kind = grid.kinds[Math.floor(rand() * grid.kinds.length)];
      const variants = Object.keys(kindOf(kind).variants);
      const l: Landmark = {
        id, kind, variant: variants[Math.floor(rand() * variants.length)],
        x: (cx + rand()) * grid.size, y: (cy + rand()) * grid.size, rot: rand() * Math.PI * 2,
      };
      if (this.avoid.some(t => distance(l, { x: t.tileX, y: t.tileY }) < KEEP_OFF)) continue;
      if (this.placed.some(p => distance(l, p) < (p.kind === kind && p.variant === l.variant ? UNIQUE_RADIUS : 25))) continue;
      if (fits(this.terrain, kind, l.x, l.y)) return l;
    }
    return null;
  }
}
