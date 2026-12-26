// Where the Royal Survey Expedition came ashore: level, dry ground near the sea,
// with water off it deep enough for ships. A new game starts here. No DOM or
// Three.js.

import type { Disc } from './roads';
import { SEA_ELEV, findStart, smoothstep, type Terrain, type TerrainSample } from './terrain';

const FLAT = 6, BLEND = 10; // tiles from the middle: level out to the first, as the land was beyond the second
export const CAMP_REACH = FLAT; // and nothing wild grows within
const SHORE = { near: 8.5, far: 17 }; // tiles from the middle to the water's edge
const DRAFT = 5;          // metres of water a ship wants under and about her
const OFFING = 75;        // tiles from the middle within which they must find it
const LOWEST = 1.1;       // metres above the sea the camp stands, at least
const BERTHS = [-17, 3, 22]; // tiles along the shore from the middle to each ship

const isSea = (s: TerrainSample) => s.wet > 0 && s.elev < SEA_ELEV;

/** Where a camp is pitched: its middle, in tiles, and how it's turned. The Commodore's tent opens to its -z. */
export interface Pitch { x: number; y: number; rot: number }
export interface Landing extends Pitch { // its -z is out to sea
  shore: number;          // tiles from its middle to the water's edge, that way
  ships: { x: number; y: number }[]; // tiles
}

// The camp as looked at from (x, y) with the sea the way (dx, dy) goes, or null if it won't do.
function landingAt(terrain: Terrain, x: number, y: number, dx: number, dy: number): Landing | null {
  let shore = 0;
  for (let d = SHORE.near; d <= SHORE.far; d += 0.5) if (isSea(terrain.sample(x + dx * d, y + dy * d))) { shore = d; break; }
  if (!shore) return null;
  const ships: Landing['ships'] = [];
  for (const along of BERTHS) {
    // Out from the shore to the first water deep enough all round, over nothing but water.
    const at = (d: number) => ({ x: x + dx * d - dy * along, y: y + dy * d + dx * along });
    let wet = 0;
    for (let d = shore; d <= OFFING; d += 2) {
      const p = at(d);
      if (!isSea(terrain.sample(p.x, p.y))) { if (wet > 4) break; wet = 0; continue; }
      wet += 2;
      if (wet < 14) continue;
      if ([[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].every(([ox, oy]) => { const s = terrain.sample(p.x + ox, p.y + oy); return isSea(s) && s.height < -DRAFT; })) { ships.push(p); break; }
    }
  }
  return ships.length === BERTHS.length ? { x, y, rot: Math.atan2(-dx, -dy), shore, ships } : null;
}

// Dry and nearly level all over, with no river or lake.
function isRoomy(terrain: Terrain, x: number, y: number): boolean {
  let low = Infinity, high = -Infinity;
  for (let r = 0; r <= FLAT + 1; r += (FLAT + 1) / 3) for (let a = 0; a < (r ? 12 : 1); a++) {
    const { wet, height } = terrain.sample(x + Math.cos(a * Math.PI / 6) * r, y + Math.sin(a * Math.PI / 6) * r);
    if (wet > -0.06) return false;
    low = Math.min(low, height); high = Math.max(high, height);
  }
  return high - low < 4;
}

/** The nearest good landing to the middle of the world, or null if there's none within reach. */
export function findLanding(terrain: Terrain): Landing | null {
  const middle = findStart(terrain);
  for (let r = 0; r < 1600; r += 5) {
    const spots = Math.max(1, Math.min(48, Math.round(r * 2 * Math.PI / 8)));
    for (let k = 0; k < spots; k++) {
      const a = k / spots * Math.PI * 2, x = middle.x + Math.cos(a) * r, y = middle.y + Math.sin(a) * r;
      const s = terrain.sample(x, y);
      if (s.wet > -0.06 || s.elev > 0.47 || !isRoomy(terrain, x, y)) continue;
      for (let i = 0; i < 16; i++) {
        const landing = landingAt(terrain, x, y, Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8));
        if (landing) return landing;
      }
    }
  }
  return null;
}

/** The ground under the camp, made level, and kept so once it's gone. */
export class CampGround {
  readonly level: number;
  readonly x: number;
  readonly y: number;
  constructor(land: Terrain, private readonly landing: Landing) {
    const { x, y } = landing;
    this.x = x; this.y = y;
    let sum = 0, n = 0;
    for (let r = 0; r <= FLAT; r += FLAT / 3) for (let a = 0; a < (r ? 12 : 1); a++, n++) sum += land.sample(x + Math.cos(a * Math.PI / 6) * r, y + Math.sin(a * Math.PI / 6) * r).height;
    this.level = Math.max(LOWEST, sum / n);
  }

  covers(x: number, y: number, margin = 0): boolean { return Math.hypot(x - this.x, y - this.y) < CAMP_REACH + margin; }

  /** Whether trees have been felled here: in the camp, and down to the sea, so the ships can be seen from it. */
  isFelled(x: number, y: number): boolean {
    const { rot, shore } = this.landing, dx = x - this.x, dy = y - this.y;
    const out = -dx * Math.sin(rot) - dy * Math.cos(rot), across = dx * Math.cos(rot) - dy * Math.sin(rot);
    return this.covers(x, y) || (out > 0 && out < shore + 12 && Math.abs(across) < CAMP_REACH + out * 0.9);
  }

  ease(x: number, y: number, s: TerrainSample) {
    const d = Math.hypot(x - this.x, y - this.y);
    if (d >= BLEND || s.wet > 0) return;
    // Never the water's edge, which must stay where it is.
    s.height += (this.level - s.height) * (1 - smoothstep(FLAT, BLEND, d)) * smoothstep(0, -0.06, s.wet);
  }

  /** How freely grass grows here while the camp stands: none in it, thickening at its edge. */
  growth(x: number, y: number): number { return smoothstep(CAMP_REACH - 1.8, CAMP_REACH + 0.4, Math.hypot(x - this.x, y - this.y)); }

  get disc(): Disc { return { x: this.x, y: this.y, r: CAMP_REACH + 1 }; }
}
