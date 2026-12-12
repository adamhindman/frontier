import { describe, it, expect } from 'vitest';
import { createStats, MILES_PER_TILE } from '../playerStats';
import { COMPASS_DIRS } from '../worldQueries';
import { Journey } from './journey';
import { Landmarks, describe as describeLandmark, distance, kindOf, type Landmark } from './landmarks';
import { compassWord, sightline, type Route } from './route';
import { createTerrain, findStart, type Terrain } from './terrain';

interface World { seed: string; terrain: Terrain; journey: Journey; route: Route; landmarks: Landmarks; start: Spot; ruins: Spot }
interface Spot { x: number; y: number }

const worlds: World[] = Array.from({ length: 25 }, (_, i) => {
  const seed = i ? `world-${i}` : 'expedition-1';
  const terrain = createTerrain(seed), at = findStart(terrain);
  const tile = { tileX: Math.round(at.x), tileY: Math.round(at.y) };
  const journey = new Journey(terrain, createStats(), seed, tile), route = journey.route!;
  const ruins = journey.find('ruins_0')!;
  return {
    seed, terrain, journey, route, start: { x: tile.tileX, y: tile.tileY }, ruins: { x: ruins.tileX, y: ruins.tileY },
    landmarks: new Landmarks(terrain, seed, route.landmarks, journey.reserved, tile),
  };
});
const failing = (test: (w: World) => boolean) => worlds.filter(w => !test(w)).map(w => w.seed);

// Reads a compass word out of a sentence and walks that way.
const WORDS = COMPASS_DIRS.map((_, i) => compassWord(i * 22.5));
function headingIn(text: string): number {
  const word = text.match(/\b(?:north|south|east|west)[a-z-]*/)![0];
  return WORDS.indexOf(word) * 22.5 * Math.PI / 180;
}
const walk = (from: Spot, heading: number, tiles: number): Spot =>
  ({ x: from.x + Math.sin(heading) * tiles, y: from.y - Math.cos(heading) * tiles });

describe('directions to the first ruins', () => {
  it('exist for every world, and are the same each time', () => {
    expect(failing(w => w.journey.directions?.length === 4)).toEqual([]);
    const { seed, terrain, journey } = worlds[0];
    expect(new Journey(terrain, createStats(), seed, journey.start).directions).toEqual(journey.directions);
  });

  it('point at the beacon from camp, with the turn on the way to it', () => {
    expect(failing(({ route, start }) => {
      const aim = walk(start, headingIn(route.directions[0]), distance(start, route.beacon));
      const detour = distance(start, route.turn) + distance(route.turn, route.beacon) - distance(start, route.beacon);
      return distance(aim, route.beacon) < distance(start, route.beacon) * 0.21 && detour < 2;
    })).toEqual([]);
  });

  it('say so when the beacon is out of sight from camp', () => {
    expect(failing(({ terrain, route, start }) =>
      sightline(terrain, start, route.beacon, kindOf(route.beacon.kind).height * 0.8) !== route.directions[0].includes('hides it'))).toEqual([]);
  });

  it('bring you close to each landmark if you follow the compass as written', () => {
    expect(failing(({ route }) => {
      const at = walk(route.turn, headingIn(route.directions[2]), distance(route.turn, route.confirm));
      return distance(at, route.confirm) < 14; // 84 m
    })).toEqual([]);
  });

  it('give distances you can measure, to the nearest half mile', () => {
    const milesIn = (text: string) => {
      const [, whole, half] = text.match(/(\d*)(½?) miles?\b/)!;
      return Number(whole) + (half ? 0.5 : 0);
    };
    expect(failing(({ route: { directions, turn, confirm }, start, ruins }) =>
      ([[1, start, turn], [2, turn, confirm], [3, confirm, ruins]] as const)
        .every(([i, a, b]) => Math.abs(milesIn(directions[i]) - distance(a, b) * MILES_PER_TILE) <= 0.2501))).toEqual([]);
    expect(failing(w => !w.route.directions.join(' ').includes('hour'))).toEqual([]);
  });

  it('lead into sight of the ruins', () => {
    const blind = failing(({ terrain, route, ruins }) => sightline(terrain, route.confirm, ruins, 18));
    expect(blind.length).toBeLessThanOrEqual(2);
  });

  it('describe landmarks that are unlike anything else around', () => {
    expect(failing(({ landmarks, route, start }) => {
      const all = landmarks.near(start.x, start.y, 400);
      return [route.beacon, route.turn, route.confirm].every(l => all.filter(o => describeLandmark(o) === describeLandmark(l)).length === 1);
    })).toEqual([]);
  });
});

describe('Landmarks', () => {
  it('stand all over, not just along the route, on dry ground', () => {
    const { landmarks, terrain } = worlds[0];
    const far = landmarks.near(3000, -2000, 500);
    expect(far.length).toBeGreaterThan(15);
    expect(far.filter(l => terrain.sample(l.x, l.y).wet > 0)).toEqual([]);
  });

  it('are the same whichever way you come across them', () => {
    const { landmarks, terrain, seed, route, journey } = worlds[0];
    const again = new Landmarks(terrain, seed, route.landmarks, journey.reserved, journey.start);
    const ids = (l: Landmark[]) => l.map(o => `${o.id} ${describeLandmark(o)} ${o.x}`).sort();
    again.near(900, 300, 100);
    expect(ids(again.near(1000, 300, 300))).toEqual(ids(landmarks.near(1000, 300, 300)));
  });
});
