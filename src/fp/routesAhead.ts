// Plans every route of a new game in a web worker (routePlanner.ts), so the game can start with only the first
// few. No Three.js; `planAll` is what runs there, and needs no DOM either.

import { createStats } from '../playerStats';
import type { Tile } from '../ruins';
import { Journey, type Planned } from './journey';
import type { Disc } from './roads';
import type { RuinKind } from './ruinKinds';
import { createTerrain } from './terrain';

/** What a new game's journey is made of: `Journey`'s constructor takes the same. */
export interface World { seed: string; start: Tile; kind?: RuinKind; camp?: Disc }

/** Every route in a new game's world, just as the game itself would plan them. */
export function planAll({ seed, start, kind, camp }: World): Planned {
  const journey = new Journey(createTerrain(seed), createStats(), seed, start, undefined, kind, camp);
  return { routes: journey.routes, bridges: [...journey.roads.bridges] };
}

type Planner = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;
const startWorker = (): Planner => new Worker(new URL('./routePlanner.ts', import.meta.url), { type: 'module' });

/**
 * Sets the worker going. What it's given back goes to the `journey` handed to the function this returns: apart,
 * so that it can start before there's a journey. If it fails, the journey plans the rest itself, there and then.
 */
export function planAhead(world: World, start = startWorker): (journey: Pick<Journey, 'adopt' | 'routes'>) => void {
  const planned = new Promise<Planned | null>(resolve => {
    try {
      const worker = start();
      const done = (result: Planned | null) => { worker.terminate(); resolve(result); };
      worker.onmessage = e => done(e.data);
      worker.onerror = e => { console.warn('Planning routes in the background failed:', e.message || 'the worker wouldn’t load'); done(null); };
      worker.onmessageerror = () => done(null);
      worker.postMessage(world);
    } catch (e) {
      console.warn('Planning routes in the background failed:', e);
      resolve(null);
    }
  });
  return journey => {
    void planned.then(result => {
      if (result) journey.adopt(result);
      void journey.routes; // whatever's still missing
    });
  };
}
