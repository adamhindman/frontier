// Where the expedition camps once it catches up with you at the City: outside
// the south gate, to one side, on the same level as the City itself. The camp
// is in expeditionCamp.ts. And how far from the City you may stray before
// you've reported to the Commodore. No DOM or Three.js.

import { outOf, type CityGround } from './cityPlan';
import type { Pitch } from './landing';
import { METRES_PER_TILE, smoothstep, type Terrain, type TerrainSample } from './terrain';

export const PITCH_REACH = 4.5; // tiles from its middle that the camp takes up, smaller than the first (landing.ts)
const OUT = 146;                // metres from the City's middle to the camp's
const GATE = 120;               // metres out from the City's middle, before its south gate: what the camp faces
// Degrees round from the south gate it may be, best first. The ship that broke through the wall lies at 45.
const ROUND = [-23, 23, -28, 28, -34, -40, -48, -56, -65, -75, -90];
const BLEND = 4, BLEND_PER = 1.7; // metres its slopes run out, at least, and for each metre they climb
const MEADOW = 0.47;            // elevation (terrain.ts) high enough above a shore for grass

/** Tiles from the City's middle you may go before you've reported: about 200 m past its walls. */
export const TETHER = 50;

/** The spot there that needs least levelling, clear of whatever `isTaken` says is there. In tiles. */
export function findPitch(land: Pick<Terrain, 'sample'>, city: CityGround, turn: number, isTaken: (x: number, y: number, r: number) => boolean): Pitch {
  const m = METRES_PER_TILE, at = (x: number, z: number) => outOf(city.x * m, city.y * m, turn, x, z), [gx, gz] = at(0, GATE);
  let best: Pitch | null = null, least = Infinity;
  ROUND.forEach((degrees, i) => {
    const a = degrees * Math.PI / 180, [wx, wz] = at(Math.sin(a) * OUT, Math.cos(a) * OUT), x = wx / m, y = wz / m;
    let cost = i * 0.4 + (isTaken(x, y, PITCH_REACH + 1) ? 100 : 0) + steepest(land, city, x, y);
    for (const [, , s] of about(land, city, x, y, PITCH_REACH)) if (s.wet > -0.1) cost += 2;
    if (cost < least) { least = cost; best = { x, y, rot: Math.atan2(wx - gx, wz - gz) }; } // its -z towards the gate
  });
  return best!;
}

// The land in rings round a spot, as the City's own ground has it.
function about(land: Pick<Terrain, 'sample'>, city: CityGround, x: number, y: number, reach: number): [number, number, TerrainSample][] {
  return [0, 0.35, 0.7, 1].flatMap(r => Array.from({ length: r ? 16 : 1 }, (_, i): [number, number, TerrainSample] => {
    const a = i * Math.PI / 8, px = x + Math.cos(a) * r * reach, py = y + Math.sin(a) * r * reach, s = land.sample(px, py);
    city.ease(px, py, s);
    return [px, py, s];
  }));
}
const steepest = (land: Pick<Terrain, 'sample'>, city: CityGround, x: number, y: number) =>
  Math.max(...about(land, city, x, y, PITCH_REACH + 1).map(([, , s]) => Math.abs((s.wet > 0 ? s.waterLevel : s.height) - city.level)));

/** The ground under it: level with the City's, and so from the start of the game, long before there's a camp there. */
export class PitchGround {
  readonly level: number;
  readonly x: number;
  readonly y: number;
  private readonly out: number;
  constructor(land: Pick<Terrain, 'sample'>, city: CityGround, pitch: Pitch) {
    this.x = pitch.x; this.y = pitch.y;
    this.level = city.level;
    this.out = PITCH_REACH + (BLEND + BLEND_PER * steepest(land, city, pitch.x, pitch.y)) / METRES_PER_TILE;
  }

  covers(x: number, y: number, margin = 0): boolean { return Math.hypot(x - this.x, y - this.y) < PITCH_REACH + margin; }

  /** Levels a sample of the land, after the City's ground has, and dries it where it's raised out of the water. */
  ease(x: number, y: number, s: TerrainSample): void {
    const d = Math.hypot(x - this.x, y - this.y);
    if (d >= this.out) return;
    const eased = 1 - smoothstep(PITCH_REACH, this.out, d);
    s.height += (this.level - s.height) * eased;
    const above = s.height - s.waterLevel;
    if (above <= 0) return;
    s.wet = Math.min(s.wet, -above / 2); s.lake = Math.min(s.lake, -above / 2);
    s.elev += (Math.max(s.elev, MEADOW) - s.elev) * eased;
  }

  /** How freely grass grows here once the camp stands. */
  growth(x: number, y: number): number { return smoothstep(PITCH_REACH - 1.8, PITCH_REACH + 0.4, Math.hypot(x - this.x, y - this.y)); }

  /** The nearest spot clear of the camp, for what you'd left where it now stands. */
  aside(x: number, y: number): { x: number; y: number } {
    const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy) || 1, far = PITCH_REACH + 0.8;
    return d >= far ? { x, y } : { x: this.x + (Math.hypot(dx, dy) ? dx / d : 1) * far, y: this.y + dy / d * far };
  }
}
