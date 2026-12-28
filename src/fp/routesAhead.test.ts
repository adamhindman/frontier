import { describe, expect, it, vi } from 'vitest';
import { createStats } from '../playerStats';
import { Journey } from './journey';
import { CampGround, findLanding } from './landing';
import { Landmarks } from './landmarks';
import { planAhead, planAll, type World } from './routesAhead';
import { createTerrain } from './terrain';

const seed = 'expedition-1', land = createTerrain(seed), at = findLanding(land)!;
const world: World = { seed, start: { tileX: Math.round(at.x), tileY: Math.round(at.y) }, camp: new CampGround(land, at).disc };
const create = () => new Journey(land, createStats(), seed, world.start, undefined, undefined, world.camp);
const FIRST_LEGS = 2;

// Everything about the routes that the rest of the world goes by.
function fingerprint(journey: Journey) {
  const landmarks = new Landmarks(land, seed, (x, y, r) => journey.landmarksNear(x, y, r), journey.reserved, journey.start);
  const about = [journey.reserved[0], journey.reserved[1], journey.reserved[4]].map(t => landmarks.spots(t.tileX, t.tileY, 600));
  const { routes } = journey;
  return { about, routes, names: routes.flatMap(r => r!.stops).map(s => journey.stopName(s)), bridges: [...journey.roads.bridges].sort(), directions: journey.directions };
}
const whole = create(), expected = fingerprint(whole);

// A worker that does as it's told once `answer` is called.
function fakeWorker() {
  const worker = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null, onmessageerror: null } as unknown as Worker;
  return { worker, answer: () => worker.onmessage!({ data: structuredClone(planAll(structuredClone(world))) } as MessageEvent) };
}
const settled = () => new Promise(done => setTimeout(done));

describe('planning the routes in the background', () => {
  it('starts with the first legs, and comes to the same world once the rest arrive', async () => {
    const { worker, answer } = fakeWorker(), give = planAhead(world, () => worker);
    const journey = create(), whenPlanned = vi.fn();
    journey.planLegs(FIRST_LEGS);
    journey.whenPlanned(whenPlanned);
    give(journey);
    // All that's asked for about the camp, and in the journal, before then.
    const landmarks = new Landmarks(land, seed, (x, y, r) => journey.landmarksNear(x, y, r), journey.reserved, journey.start);
    expect(landmarks.spots(at.x, at.y, 600)).toEqual(expected.about[0]);
    expect(journey.directions).toEqual(expected.directions);
    expect(journey.knownStops).toEqual(whole.knownStops);
    expect(journey.sites).toEqual(whole.sites);
    expect(journey.ahead).toEqual(whole.ahead);
    expect(journey.nextWaypoint).toEqual(whole.nextWaypoint);
    await settled();
    expect(journey.routesSoFar).toHaveLength(FIRST_LEGS);
    expect(whenPlanned).not.toHaveBeenCalled();

    answer();
    await settled();
    expect(journey.isPlanned).toBe(true);
    expect(whenPlanned).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalled();
    expect(fingerprint(journey)).toEqual(expected);
  });

  it('plans what’s asked about before then on the spot, and only once', async () => {
    const { worker, answer } = fakeWorker(), journey = create(), whenPlanned = vi.fn();
    journey.planLegs(FIRST_LEGS);
    journey.whenPlanned(whenPlanned);
    planAhead(world, () => worker)(journey);
    const far = whole.routes[3]!.stops[0];
    expect(journey.routesNear(far.x, far.y, 5)[3]).toEqual(whole.routes[3]);
    const kept = [...journey.routesSoFar];
    expect(kept.length).toBeLessThan(journey.goals.length);
    answer();
    await settled();
    kept.forEach((route, i) => expect(journey.routes[i]).toBe(route));
    expect(whenPlanned).toHaveBeenCalledTimes(1);
    expect(fingerprint(journey)).toEqual(expected);
  });

  it.each([
    ['can’t be started', () => { throw new Error('no workers here'); }],
    ['fails', () => { const { worker } = fakeWorker(); worker.postMessage = () => worker.onerror!({ message: 'it broke' } as ErrorEvent); return worker; }],
  ])('plans the rest itself if the worker %s', async (_, start) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const journey = create();
    journey.planLegs(FIRST_LEGS);
    planAhead(world, start)(journey);
    await settled();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    expect(journey.isPlanned).toBe(true);
    expect(fingerprint(journey)).toEqual(expected);
  });
});
