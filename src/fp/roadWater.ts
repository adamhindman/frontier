// Where the old roads go over water, and what's left there. Mostly nothing.
// roadCrossings.ts builds what is. No Three.js or DOM.

import { randomFrom } from './landmarks';
import { WASHED, spotAlong, type Road, type Roads, type Spot } from './roads';
import type { Terrain } from './terrain';

export type CrossingKind = 'nothing' | 'stones' | 'causeway' | 'bridge';

// A road's way over water, from one dry bank to the other. suitsBridge: over a
// river wide enough to have had one.
export interface RoadCrossing { id: string; kind: CrossingKind; a: Spot; b: Spot; suitsBridge: boolean }

const STONES = 0.09, CAUSEWAY = 0.06, BRIDGE = 0.07; // how often each is left; otherwise nothing
const LOOK = 0.25;        // tiles between looks for water along a road
const WIDEST = 16;        // tiles from bank to bank: nothing was built over more

// Everywhere a road crosses water, and what's left there.
export function crossingsOn(terrain: Terrain, roads: Roads, road: Road, seed: string): RoadCrossing[] {
  const found: RoadCrossing[] = [], length = road.along[road.along.length - 1];
  let dry = 0, water = 0, still = 0; // the last dry ground, and looks at water since
  for (let s = 0; s <= length; s += LOOK) {
    const p = spotAlong(road, s), { wet, waterLevel, elev } = terrain.sample(p.x, p.y);
    if (wet > WASHED) {
      if (wet > 0) {
        water++;
        const f = terrain.flow(p.x, p.y);
        if (!f.x && !f.y) still++;
        if (waterLevel < 1 || elev < 0.28) water = -Infinity; // the sea, or a river mouth
      }
      continue;
    }
    if (water * LOOK >= 0.75 && s - dry <= WIDEST) {
      const a = spotAlong(road, dry), id = `${road.id}:water${Math.round(dry)}`;
      // Two roads sharing the ground share the crossing.
      if (!roads.isPavedBy(road, a.x, a.y)) {
        const r = randomFrom(`${seed}:${id}`)();
        let kind: CrossingKind = r < STONES ? 'stones' : r < STONES + CAUSEWAY ? 'causeway' : r < STONES + CAUSEWAY + BRIDGE ? 'bridge' : 'nothing';
        const suitsBridge = still <= water / 2 && water * LOOK >= 1.2; // not over lakes or brooks
        if (kind === 'bridge' && !suitsBridge) kind = 'causeway';
        if (roads.bridges.has(id)) kind = 'bridge';
        found.push({ id, kind, a: { x: a.x, y: a.y }, b: { x: p.x, y: p.y }, suitsBridge });
      }
    }
    dry = s; water = 0; still = 0;
  }
  return found;
}
