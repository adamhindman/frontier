import { describe, it, expect } from 'vitest';
import { createStats, MILES_PER_TILE } from '../playerStats';
import { bearingOf } from '../ruins';
import { Journey } from './journey';
import { Landmarks, describe as describeLandmark, distance, kindOf, type Landmark } from './landmarks';
import { COMPASS, sightline, type Route, type Spot, type Stage } from './route';
import { createTerrain, findStart } from './terrain';

const worlds = Array.from({ length: 8 }, (_, i) => {
  const seed = i ? `world-${i}` : 'expedition-1';
  const terrain = createTerrain(seed), at = findStart(terrain);
  const start = { tileX: Math.round(at.x), tileY: Math.round(at.y) };
  const journey = new Journey(terrain, createStats(), seed, start);
  const placed = journey.routes.flatMap(r => r?.landmarks ?? []);
  return { seed, terrain, journey, start, placed, landmarks: new Landmarks(terrain, seed, placed, journey.reserved, start) };
});
type World = typeof worlds[number];
const legs = worlds.flatMap(world => world.journey.routes.map((route, i) => ({ world, name: `${world.seed} leg ${i}`, route: route! })));
const stages = legs.flatMap(({ world, name, route }) =>
  route.stages.map((stage, i) => ({ world, name: `${name} stage ${i}`, stage, text: route.directions[i] })));

const failingLegs = (test: (route: Route, world: World) => boolean) => legs.filter(l => !test(l.route, l.world)).map(l => l.name);
const failingStages = (test: (stage: Stage, text: string, world: World) => boolean) =>
  stages.filter(s => !test(s.stage, s.text, s.world)).map(s => s.name);

const bearing = (a: Spot, b: Spot) => bearingOf(b.x - a.x, b.y - a.y);
const headingIn = (text: string) => COMPASS.indexOf(text.match(/\b(?:north|south)?(?:east|west)\b|\b(?:north|south)\b/)![0]) * 45;
const walk = (from: Spot, deg: number, tiles: number): Spot =>
  ({ x: from.x + Math.sin(deg * Math.PI / 180) * tiles, y: from.y - Math.cos(deg * Math.PI / 180) * tiles });

describe('directions', () => {
  it('exist for every leg, with a line per stage and one for the last stretch', () => {
    expect(failingLegs(r => r?.directions.length === r?.stages.length + 1)).toEqual([]);
  });

  it('are the same each time', () => {
    const { terrain, seed, start, journey } = worlds[0];
    expect(new Journey(terrain, createStats(), seed, start).routes.map(r => r!.directions)).toEqual(journey.routes.map(r => r!.directions));
  });

  it('point at the landmark to steer for, with the turn on the way to it', () => {
    expect(failingStages(({ from, beacon, turn }, text) => {
      const off = Math.abs(((bearing(from, beacon) - headingIn(text) + 540) % 360) - 180);
      return off <= 22.5 && distance(from, turn) + distance(turn, beacon) - distance(from, beacon) < 3;
    })).toEqual([]);
  });

  it('say so when that landmark is out of sight', () => {
    expect(failingStages(({ from, beacon }, text, { terrain }) =>
      sightline(terrain, from, beacon, kindOf(beacon.kind).height * 0.8) !== text.includes('hides it'))).toEqual([]);
    expect(stages.filter(s => !s.stage.seen).length / stages.length).toBeLessThan(0.15);
  });

  it('bring you near the last landmark if you follow the compass as written', () => {
    const astray = failingLegs(({ stages, confirm, directions }) => {
      const { turn } = stages[stages.length - 1];
      return distance(walk(turn, headingIn(directions[directions.length - 1]), distance(turn, confirm)), confirm) < 14; // 84 m
    });
    expect(astray.length).toBeLessThanOrEqual(legs.length * 0.05);
  });

  it('stay loose: whole miles, eight compass points, no times', () => {
    expect(failingLegs(r => !/hour|½|\d\.\d|(north|south)-/.test(r.directions.join(' ')))).toEqual([]);
    expect(failingStages(({ from, turn }, text) => {
      const miles = text.match(/About (\d+) miles?/);
      return !miles || Math.abs(Number(miles[1]) - distance(from, turn) * MILES_PER_TILE) <= 0.501;
    })).toEqual([]);
  });

  it('describe landmarks unlike anything else in the area', () => {
    const isUnique = (l: Landmark, from: Spot, { landmarks }: World) =>
      landmarks.near(from.x, from.y, 300).filter(o => describeLandmark(o) === describeLandmark(l) && o.id !== l.id).length === 0;
    expect(failingStages(({ from, beacon, turn }, _, w) => isUnique(beacon, from, w) && isUnique(turn, from, w))).toEqual([]);
    expect(failingLegs((r, w) => isUnique(r.confirm, r.stages[r.stages.length - 1].turn, w))).toEqual([]);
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
    const { landmarks, terrain, seed, placed, journey, start } = worlds[0];
    const again = new Landmarks(terrain, seed, placed, journey.reserved, start);
    const ids = (l: Landmark[]) => l.map(o => `${o.id} ${describeLandmark(o)} ${o.x}`).sort();
    again.near(900, 300, 100);
    expect(ids(again.near(1000, 300, 300))).toEqual(ids(landmarks.near(1000, 300, 300)));
  });
});
