// The Water Striders (artifacts.ts): frames clamped under your boots that hold
// you up on any water short of rapids, while you run and for a few
// seconds at most. You must come running off dry land, stone or ice: once
// you've sunk, they're no use till you're ashore, where they gather themselves
// again. No DOM or Three.js.

import { paceOf, WHITE_WATER } from './current';
import { SEA_ELEV, type Terrain } from './terrain';

export const HOLDS = 4;      // seconds they hold you up from full: about 40 m
export const GATHERS = 10;   // seconds ashore to be full again
const LEAST = 0.25;          // how full they must be to take you at all
const SLACK = 0.4;           // seconds you may be slow for, such as while you get going from the bank

// Whether the water at a spot (in tiles) is calm enough for them: a lake's, the sea's, or a river's short of white water.
export function isCalm(waters: Pick<Terrain, 'sample' | 'flow'>, x: number, y: number, metresPerTile: number, verticalScale: number): boolean {
  const { lake, elev } = waters.sample(x, y);
  return lake > 0 || elev < SEA_ELEV || paceOf(waters.flow(x, y).fall, metresPerTile, verticalScale) <= WHITE_WATER;
}

export interface Stride {
  wet: boolean;     // over water, not on ice or stones
  calm: boolean;    // isCalm()
  running: boolean; // or trying to
  fast: boolean;    // and getting somewhere
}

export class Striders {
  charge = 1;        // 0 to 1
  isUp = false;      // on the water now
  private ashore = true; // you were on dry footing a moment ago
  private slow = 0;      // seconds since you were last fast

  // What has just happened: you've run out onto the water, or gone through it.
  update(dt: number, { wet, calm, running, fast }: Stride): 'up' | 'sunk' | null {
    if (!wet) {
      this.isUp = false;
      this.ashore = true;
      this.charge = Math.min(1, this.charge + dt / GATHERS);
      return null;
    }
    const wasAshore = this.ashore;
    this.ashore = false;
    if (!this.isUp) {
      if (!wasAshore || !running || !calm || this.charge < LEAST) return null;
      this.isUp = true;
      this.slow = 0;
      return 'up';
    }
    this.charge = Math.max(0, this.charge - dt / HOLDS);
    this.slow = running && fast ? 0 : this.slow + dt;
    if (this.slow < SLACK && calm && this.charge > 0) return null;
    this.isUp = false;
    return 'sunk';
  }

  // Something else has you: a canoe, a current, a climb.
  drop() { this.isUp = this.ashore = false; }
}
