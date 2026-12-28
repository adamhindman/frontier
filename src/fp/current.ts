// How fast a river runs: by how steeply its water falls, as a share of your
// walking speed so it keeps pace with the Tuning panel. Level water runs at
// `base`; the steepest runs faster than you can paddle (a canoe makes 1.5
// walking speeds), to be carried round or run downstream.

import { smoothstep, type Terrain } from './terrain';

export const CURRENT = {
  base: 0.22,      // walking speeds, on the level
  perSlope: 90,    // more per metre of fall per metre
  most: 1.65,      // walking speeds at the steepest
};

export const WHITE_WATER = 0.8; // walking speeds, where it begins

// How fast a river runs in midstream, in walking speeds, where it falls this many metres in a tile (Terrain.flow).
export const paceOf = (fall: number, metresPerTile: number, verticalScale: number) =>
  Math.min(CURRENT.most, CURRENT.base + CURRENT.perSlope * fall * verticalScale / metresPerTile);

// How much of the current carries you along on foot, 0 to 1, by the water's
// depth in metres: you keep your footing to the knee, and lose it by the chest.
export const footingLost = (depth: number) => smoothstep(0.35, 1.2, depth);

// The current at (x, y) in tiles, in metres per second east and south, and
// how rough the water is with it (0 to 1, for foam and the sound of rapids).
export function currentAt(terrain: Terrain, x: number, y: number, walkSpeed: number, metresPerTile: number, verticalScale: number) {
  const f = terrain.flow(x, y);
  const strength = Math.hypot(f.x, f.y);
  if (!strength) return { x: 0, y: 0, speed: 0, rough: 0 };
  const walks = paceOf(f.fall, metresPerTile, verticalScale);
  const speed = walks * walkSpeed;
  return { x: f.x * speed, y: f.y * speed, speed: speed * strength, rough: strength * smoothstep(0.6, 1.3, walks) };
}
