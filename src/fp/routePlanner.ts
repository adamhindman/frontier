// The web worker that plans a new game's routes while it starts (routesAhead.ts).

import { planAll, type World } from './routesAhead';

self.onmessage = (e: MessageEvent<World>) => self.postMessage(planAll(e.data));
