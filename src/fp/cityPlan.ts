// Where everything in the City is: the great ruin the first carvings lead to.
// There's only one, so its wonders are laid out by hand; the houses between them
// differ with each seed. What it all looks like is in cityWonders.ts and
// cityHouses.ts. No Three.js or DOM.
//
// Metres from its middle, local +z towards the south gate, which faces the way
// you come (`cityFacing`). Local -z is on into the continent.

import type { Tile } from '../ruins';
import { randomFrom } from './landmarks';
import { turn } from './solids';
import { METRES_PER_TILE, smoothstep, type Terrain, type TerrainSample } from './terrain';

export const WALL = 98;         // from the middle to the middle of each stretch of wall
export const SIDES = 16;        // stretches of wall, the first with the south gate in it
const FLAT = 118;               // how far out the ground is level
const BLEND = 45, BLEND_PER = 1.7, WIDEST = 128; // the slope beyond: at least so wide, wider for each metre it climbs, up to so wide
export const GROUNDS = 112;     // nothing wild stands within this
const MEADOW = 0.47;            // elevation (terrain.ts) high enough above the shore for grass

export interface Box { x: number; z: number; w: number; d: number }
export interface Circle { x: number; z: number; r: number }

// ── The wonders ───────────────────────────────────────────────────────────────

export const AVENUE = { half: 5.5, z0: 36, z1: 94 };
export const FORUM: Box = { x: 0, z: 16, w: 52, d: 40 };
export const COLOSSUS = { x: 0, z: 17 };
export const FOUNTAIN: Circle = { x: -17, z: 6, r: 4 };
export const PODIUM = { x: 0, z: -38, w: 46, d: 40, h: 2.4, stair: 8, long: 4.2 }; // the observatory's, its steps towards the forum
export const ROTUNDA = 16.5;    // the observatory's radius
export const DOORWAY = { x: -17, z: 61, w: 14, d: 12, facing: Math.PI / 2 }; // where the automaton is trapped, on the avenue
export const MAP_HALL = { x: -48, z: 18, w: 18, d: 22, facing: Math.PI / 2 }; // its door on the forum's side; w is along its front
export const GARDEN: Circle = { x: -49, z: -16, r: 13 };   // round the orrery
export const NICHES = { x: -47, z: -58, w: 32, d: 13 };   // the hall of the twelve, open to the street behind the observatory
export const ENGINE: Circle = { x: 62, z: -48, r: 18 };    // the coil, and the ground it burned
export const THEATRE: Circle = { x: 60, z: -2, r: 21 };     // open to the west
export const SHIP = { from: { x: 40, z: 40 }, to: { x: 82, z: 82 }, r: 7 }; // stern to bow, through the wall
export const AQUEDUCT = { z: -38, x0: -112, x1: -28, span: 8.4, h: 10 };
export const NORTH = { z: -WALL, r: 5.2, spring: 6.3 }; // the north gate: half its arch's width, and how high the arch springs
export const TRAM = { x: 8.6, z: 44 };
export const STAIR = 1;        // the stretch of wall you can climb, by the south gate

// ── Streets ───────────────────────────────────────────────────────────────────

// The first are widest and best kept.
export const STREETS: Box[] = [
  { x: 0, z: 65, w: 11, d: 60 },       // the avenue
  { x: -44, z: 45, w: 78, d: 5 },      // west from the forum's corner
  { x: 9, z: 76, w: 86, d: 5 },        // across, inside the gate
  { x: -34, z: 62, w: 5, d: 38 },
  { x: -66, z: -8, w: 5, d: 112 },     // the west side
  { x: -46, z: 1, w: 42, d: 5 },       // from the forum to the garden
  { x: 32, z: -26, w: 5, d: 92 },      // the east side
  { x: 47, z: 24, w: 36, d: 5 },
  { x: 0, z: -72, w: 132, d: 5 },      // behind the observatory
  { x: 0, z: -84, w: 26, d: 24 },      // the square before the north gate
  { x: 0, z: -9, w: 24, d: 10 },       // up to the observatory's steps
];

const inBox = (b: Box, x: number, z: number, margin = 0) => Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin;
const touching = (a: Box, b: Box, gap = 0) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + gap;
const reaches = (c: Circle, b: Box, gap = 0) =>
  Math.hypot(Math.max(0, Math.abs(c.x - b.x) - b.w / 2), Math.max(0, Math.abs(c.z - b.z) - b.d / 2)) < c.r + gap;
// How far (x, z) is from the line down the middle of the ship.
export function fromShip(x: number, z: number): number {
  const { from, to } = SHIP, dx = to.x - from.x, dz = to.z - from.z;
  const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - from.x - dx * t, z - from.z - dz * t);
}

// Ground kept for the wonders.
const KEPT: Box[] = [
  FORUM,
  { x: 0, z: -36, w: 50, d: 48 },      // the observatory and its steps
  { x: DOORWAY.x + 4, z: DOORWAY.z, w: DOORWAY.d + 10, d: DOORWAY.w + 2 }, // out to the avenue, so nothing hides it
  { x: MAP_HALL.x, z: MAP_HALL.z, w: MAP_HALL.d + 2, d: MAP_HALL.w + 2 },
  { x: -31, z: MAP_HALL.z, w: 12, d: 9 }, // and the way to its door from the forum
  { x: NICHES.x, z: NICHES.z - 1, w: NICHES.w + 2, d: NICHES.d + 4 },
  { x: -70, z: AQUEDUCT.z, w: 88, d: 5 },
  { x: 0, z: 93, w: 30, d: 14 },       // the south gate
  { x: 0, z: -88, w: 46, d: 26 },      // the north gate and what's piled before it
];
const ROUND: Circle[] = [GARDEN, ENGINE, THEATRE];

function isKept(b: Box, gap: number): boolean {
  if (KEPT.some(k => touching(k, b, gap)) || ROUND.some(c => reaches(c, b, gap))) return true;
  for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) if (fromShip(b.x + i * b.w / 2, b.z + k * b.d / 2) < SHIP.r + 1.5 + gap) return true;
  return false;
}

// ── Houses ────────────────────────────────────────────────────────────────────

export type LotKind = 'house' | 'shop' | 'baths' | 'bare';
// w is along its front, which faces `facing`. `fallen` is how much of it has come down, 0 to 1.
export interface Lot { x: number; z: number; w: number; d: number; facing: number; kind: LotKind; storeys: number; fallen: number; tree: boolean; laid: boolean }
export interface Planted { x: number; z: number; size: number; kind: number } // kind, 0 to 1, says which species

export interface CityPlan {
  seed: string;
  lots: Lot[];
  trees: Planted[];
  heaps: { x: number; z: number; r: number }[];
}

const MOST_LOTS = 80;
export function planCity(seed: string): CityPlan {
  const rand = randomFrom(`${seed}:city`), between = (a: number, b: number) => a + rand() * (b - a);
  const lots: Lot[] = [];
  const taken = (l: Pick<Lot, 'x' | 'z' | 'w' | 'd' | 'facing'>): Box => Math.abs(Math.sin(l.facing)) > 0.5 ? { x: l.x, z: l.z, w: l.d, d: l.w } : { x: l.x, z: l.z, w: l.w, d: l.d };
  const fits = (l: Pick<Lot, 'x' | 'z' | 'w' | 'd' | 'facing'>, gap: number) => {
    const box = taken(l);
    return ![-1, 1].some(i => [-1, 1].some(k => fromWall(box.x + i * box.w / 2, box.z + k * box.d / 2) > -4.5))
      && !isKept(box, 0.4) && !STREETS.some(o => touching(o, box, 0.3)) && !lots.some(o => touching(taken(o), box, gap));
  };
  const fill = (l: Pick<Lot, 'x' | 'z' | 'w' | 'd' | 'facing'>, shops: number) => {
    const roll = rand(), tall = rand();
    lots.push({
      ...l, kind: roll < 0.07 ? 'bare' : roll < shops ? 'shop' : 'house',
      storeys: tall < 0.3 ? 1 : tall < 0.75 ? 2 : 3, fallen: between(0.05, 0.9), tree: rand() < 0.4, laid: rand() < 0.22,
    });
  };
  // Along both sides of each street, fronting on it.
  for (const s of STREETS) for (const side of [-1, 1]) {
    const along = s.d > s.w, long = along ? s.d : s.w, half = (along ? s.w : s.d) / 2;
    for (let u = -long / 2 + 0.5; u < long / 2 - 7;) {
      const w = between(7.5, 12), d = between(7.5, 10.5), off = side * (half + d / 2 + 0.6);
      const at = along ? { x: s.x + off, z: s.z + u + w / 2 } : { x: s.x + u + w / 2, z: s.z + off };
      const facing = along ? -side * Math.PI / 2 : side > 0 ? Math.PI : 0;
      if (!fits({ ...at, w, d, facing }, 0.7)) { u += 0.8; continue; }
      fill({ ...at, w, d, facing }, s === STREETS[0] || s === STREETS[2] ? 0.75 : 0.35);
      u += w + between(0.8, 2.2);
    }
  }
  // Then up the alleys behind, wherever one fits, facing the middle.
  for (let i = 0; i < 6000 && lots.length < MOST_LOTS; i++) {
    const x = between(-WALL, WALL), z = between(-WALL, WALL), w = between(7.5, 11), d = between(7, 10);
    const facing = Math.abs(x) > Math.abs(z) ? -Math.sign(x) * Math.PI / 2 : z > 0 ? Math.PI : 0;
    if (fits({ x, z, w, d, facing }, 1.7)) fill({ x, z, w, d, facing }, 0.1);
  }
  // The largest that isn't on the avenue was a bath house.
  const largest = lots.filter(l => Math.abs(l.x) > 22).sort((a, b) => b.w * b.d - a.w * a.d)[0];
  if (largest) Object.assign(largest, { kind: 'baths', storeys: 1, fallen: 0.45, tree: false, laid: false });

  // What's come up since, wherever there's room, and here and there through a street.
  const trees: Planted[] = [], heaps: CityPlan['heaps'] = [];
  const isClear = (x: number, z: number, r: number) => {
    const b = { x, z, w: r * 2, d: r * 2 };
    return fromWall(x, z) < -4 && !isKept(b, 0) && !lots.some(l => touching(taken(l), b, 0));
  };
  // How wide a tree has room to grow at a spot before it's into a house or the city wall.
  const room = (x: number, z: number) => Math.min(-2 - fromWall(x, z), ...lots.map(taken).map(b => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2))));
  for (let i = 0; i < 4000 && trees.length < 64; i++) {
    const a = rand() * Math.PI * 2, r = WALL * Math.sqrt(rand()), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (!isClear(x, z, 1.2) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
    if (STREETS.some(s => inBox(s, x, z, 0.8)) && (rand() < 0.75 || Math.abs(x) < 4)) continue; // and never in the way down the avenue
    const most = room(x, z) / 2.9;
    if (most < 0.6) continue;
    trees.push({ x, z, size: Math.min(most, between(0.65, 1.4)), kind: rand() });
  }
  for (let i = 0; i < 300 && heaps.length < 34; i++) {
    const a = rand() * Math.PI * 2, r = WALL * Math.sqrt(rand()), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (isClear(x, z, 0.8) && !(Math.abs(x) < 4 && z > 0)) heaps.push({ x, z, r: between(1, 2.4) });
  }
  return { seed, lots, trees, heaps };
}

// ── The wall ──────────────────────────────────────────────────────────────────

const HALF_TURN = Math.PI / SIDES;
// The corner between stretch i and the next.
export const cornerOf = (i: number) => { const a = (2 * i + 1) * HALF_TURN, r = WALL / Math.cos(HALF_TURN); return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };
// How far (x, z) is outside the middle of the wall, metres: negative inside.
export function fromWall(x: number, z: number): number {
  const a = Math.atan2(x, z), i = Math.round(a / (2 * HALF_TURN)) * 2 * HALF_TURN;
  return x * Math.sin(i) + z * Math.cos(i) - WALL;
}

// ── The ground ────────────────────────────────────────────────────────────────

export const isPaved = (x: number, z: number) =>
  inBox(FORUM, x, z) || STREETS.some(s => inBox(s, x, z)) || (Math.abs(x) < 5 && Math.abs(z) > 90 && Math.abs(z) < GROUNDS);

// How freely things grow at a spot within the City, 0 to 1: thin between the
// paving stones, and not at all where the coil burned the ground.
export function growthAt(x: number, z: number): number {
  const burnt = Math.hypot(x - ENGINE.x, z - ENGINE.z) + 1.5 * Math.sin(x * 0.7) * Math.cos(z * 0.9);
  if (burnt < ENGINE.r) return smoothstep(ENGINE.r - 5, ENGINE.r, burnt) * 0.8;
  if (!isPaved(x, z)) return 0.95;
  return 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(x * 0.43 + 2 * Math.sin(z * 0.21))) * (0.5 + 0.5 * Math.cos(z * 0.37 - x * 0.11));
}

/** Which way the south gate faces, as a block's rot: towards where you come from. */
export const cityFacing = (city: Tile, from: Tile) => Math.atan2(from.tileX - city.tileX, from.tileY - city.tileY);

// The City's place in the world, in tiles, and the terrace it stands on.
export class CityGround {
  readonly level: number; // metres
  private readonly out: number;
  constructor(land: Pick<Terrain, 'sample'>, readonly x: number, readonly y: number) {
    const heights: number[] = [];
    let water = -Infinity;
    for (let r = 0; r <= FLAT + 60; r += 12) for (let k = 0, n = r ? Math.round(r / 5) + 4 : 1; k < n; k++) {
      const a = k / n * Math.PI * 2, s = land.sample(x + Math.cos(a) * r / METRES_PER_TILE, y + Math.sin(a) * r / METRES_PER_TILE);
      if (s.wet > -0.3) water = Math.max(water, s.waterLevel);
      if (r <= FLAT) heights.push(s.wet > 0 ? s.waterLevel : s.height);
    }
    heights.sort((p, q) => p - q);
    this.level = Math.max(heights[heights.length >> 1], water + 2.5);
    let most = 0;
    for (const r of [FLAT, FLAT + 40, FLAT + 80]) for (let k = 0; k < 40; k++) {
      const a = k / 40 * Math.PI * 2;
      most = Math.max(most, Math.abs(land.sample(x + Math.cos(a) * r / METRES_PER_TILE, y + Math.sin(a) * r / METRES_PER_TILE).height - this.level));
    }
    this.out = FLAT + Math.min(WIDEST, BLEND + BLEND_PER * most);
  }

  // Levels a sample of the land taken at (x, y), and dries it where it's raised out of the water.
  ease(x: number, y: number, s: TerrainSample): void {
    const d = Math.hypot(x - this.x, y - this.y) * METRES_PER_TILE;
    if (d >= this.out) return;
    const eased = 1 - smoothstep(FLAT, this.out, d);
    s.height += (this.level - s.height) * eased;
    const above = s.height - s.waterLevel;
    if (above <= 0) return;
    s.wet = Math.min(s.wet, -above / 2); s.lake = Math.min(s.lake, -above / 2);
    s.elev += (Math.max(s.elev, MEADOW) - s.elev) * eased; // grass, where it was a beach
  }

  // Whether a spot in tiles is within its grounds, or `margin` tiles of them.
  covers(x: number, y: number, margin = 0): boolean { return Math.hypot(x - this.x, y - this.y) < GROUNDS / METRES_PER_TILE + margin; }
}

// From the City's own frame, metres, to the world's, given its middle in metres.
export const outOf = (cx: number, cz: number, facing: number, x: number, z: number) => { const [ox, oz] = turn(x, z, facing); return [cx + ox, cz + oz] as const; };
// And back.
export const into = (cx: number, cz: number, facing: number, x: number, z: number) => turn(x - cx, z - cz, -facing);
