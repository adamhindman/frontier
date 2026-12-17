// Being swept under by a river. How hard you're struggling builds up while
// you're out of your depth in swift water, sooner if you're tired, cold or it's
// storming, and eases off in calm water. At 1 you go under, and wash up
// downstream. No dice: what you see coming is what happens. Headless.

import { smoothstep, type Terrain } from './terrain';

export interface Swim {
  current: number;  // walking speeds
  lost: number;     // footingLost(): 0 standing firm to 1 out of your depth
  energy: number;   // 0 to 100
  warmth: number;   // 0 to 100
  storm: boolean;   // heavy rain or a thunderstorm
}

const SAFE = 0.65;        // walking speeds: a current you can swim in for ever, when fit
const SAFE_WEAK = 0.45;   // and when you're worn out or frozen. Level rivers, at 0.22, are always safe.
const BUILD = 0.39;       // per second, for each walking speed over that: about 7 s at walking speed, 2.5 s in the worst rapids
const EASE = 0.07, EASE_ASHORE = 0.3; // per second

// How fast your struggle changes, per second.
export function struggling({ current, lost, energy, warmth, storm }: Swim): number {
  const tired = 1 - smoothstep(5, 30, energy), cold = 1 - smoothstep(20, 45, warmth);
  const weak = tired + cold + (storm ? 0.4 : 0);
  const over = current - (SAFE + (SAFE_WEAK - SAFE) * Math.min(1, weak));
  if (lost > 0 && over > 0) return over * BUILD * (1 + weak) * lost;
  return -(EASE + (EASE_ASHORE - EASE) * (1 - lost));
}

const CARRIED = 50;    // tiles the river takes you, about 300 m
const STEP = 0.25;     // tiles
const FROM_WATER = 0.4; // tiles from the water's edge you're left
const SEARCH = 250;   // tiles to look for a bank
const GENTLE = 2.5;    // metres of rise in half a tile, about 40°: a bank you could lie on

// Where the river leaves you: the nearest dry, gentle, clear ground to where
// it has carried you from (x, y), in tiles. yaw faces back over the water.
export function washUp(terrain: Terrain, x: number, y: number, isClear: (x: number, y: number) => boolean): { x: number; y: number; yaw: number } | null {
  const path = [{ x, y }];
  for (let gone = 0; gone < CARRIED; gone += STEP) {
    const f = terrain.flow(x, y), k = Math.hypot(f.x, f.y);
    if (k < 0.05) break; // a lake or the sea
    const nx = x + f.x / k * STEP, ny = y + f.y / k * STEP;
    if (terrain.sample(nx, ny).wet <= 0) break;
    x = nx; y = ny;
    path.push({ x, y });
  }
  // From the end, or failing that from further back up; and in a gorge, on
  // whatever bank there is.
  for (const steepest of [GENTLE, Infinity]) for (let i = path.length - 1; i >= 0; i = i > 0 ? Math.max(0, i - 40) : -1) {
    const found = bankNear(terrain, path[i].x, path[i].y, steepest, isClear);
    if (found) return found;
  }
  return null;
}

function bankNear(terrain: Terrain, x: number, y: number, steepest: number, isClear: (x: number, y: number) => boolean) {
  const height = (a: number, b: number) => terrain.sample(a, b).height;
  // In rings, coarser the further out.
  for (let r = STEP; r < SEARCH; r += Math.max(STEP, r * 0.04)) {
    const n = Math.ceil(Math.PI * 2 * r / Math.max(0.6, r * 0.04));
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      if (terrain.sample(x + dx * r, y + dy * r).wet > 0) continue;
      // Back to the water's edge.
      let edge = r;
      while (edge > STEP && terrain.sample(x + dx * (edge - STEP), y + dy * (edge - STEP)).wet <= 0) edge -= STEP;
      const bx = x + dx * edge, by = y + dy * edge;
      const px = bx + dx * FROM_WATER, py = by + dy * FROM_WATER, h = height(px, py);
      if (terrain.sample(px, py).wet > 0 || !isClear(px, py)) continue;
      if ([[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([ox, oy]) => Math.abs(height(px + ox, py + oy) - h) > steepest)) continue;
      return { x: px, y: py, yaw: Math.atan2(dx, dy) };
    }
  }
  return null;
}
