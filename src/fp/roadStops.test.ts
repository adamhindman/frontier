import { describe, expect, it } from 'vitest';
import { createStats } from '../playerStats';
import { isNatural } from './features';
import { Journey, isCity } from './journey';
import { Landmarks, clearing, distance, type Landmark } from './landmarks';
import { crossingsOn } from './roadWater';
import { GATE, GROUND } from './ruinKinds';
import { COMPASS } from '../ruins';
import { goesThatWay, waysOn } from './roadStops';
import { METRES_PER_TILE, createTerrain, findStart } from './terrain';

// Worlds whose directions between them use every kind of road stop.
const worlds = ['expedition-1', 'world-4', 'world-6', 'world-8', 'world-14', 'world-20', 'world-24'].map(seed => {
  const terrain = createTerrain(seed), at = findStart(terrain);
  const journey = new Journey(terrain, createStats(), seed, { tileX: Math.round(at.x), tileY: Math.round(at.y) });
  const placed = journey.routes.flatMap(r => r?.landmarks ?? []);
  const sites = journey.goals.map(({ id, tile }) => ({ id, x: tile.tileX, y: tile.tileY }));
  const roads = [...new Set(journey.reserved.flatMap(t => journey.roads.near(t.tileX, t.tileY, 350)))];
  return { seed, terrain, journey, sites, roads, landmarks: new Landmarks(terrain, seed, placed, journey.reserved, journey.start) };
});
// Towns and fortresses: whatever has a gate.
const towns = worlds.flatMap(w => w.sites.filter(s => !isCity(s.id) && GATE[w.journey.kindOf(s.id)]).map(town => ({ ...w, town, road: w.journey.roads.townRoad(town.id) })));
const stops = worlds.flatMap(w => w.journey.routes.flatMap((r, leg) => r!.stops.map((stop, i) => ({ ...w, stop, text: r!.directions[i], next: r!.directions[i + 1], name: `${w.seed} leg ${leg} stop ${i}` }))));

describe('roads from towns', () => {
  it('lead out of nearly every gate', () => {
    expect(towns.length).toBeGreaterThan(8);
    expect(towns.filter(t => !t.road).length).toBeLessThanOrEqual(towns.length * 0.15);
  });

  it('go straight out through the gate, and stay clear of the town after that', () => {
    for (const { town, road, seed, journey } of towns) {
      if (!road) continue;
      const gate = GATE[journey.kindOf(town.id)]! / METRES_PER_TILE;
      expect(distance(road.points[0], town), seed).toBeLessThan(1);
      expect(distance(road.points[1], town), seed).toBeCloseTo(gate, 3);
      road.line.forEach((p, i) => { if (road.along[i] > gate + 5) expect(distance(p, town), `${seed} ${town.id}`).toBeGreaterThan(gate + 1.5); });
    }
  });

  it('are plain to see by the gate, and join another road or give out', () => {
    for (const { road, journey, terrain } of towns) {
      if (!road) continue;
      for (let s = 2; s < 14; s += 2) expect(journey.roads.kept(road, s)).toBeGreaterThan(0.5);
      const end = road.along[road.along.length - 1];
      if (road.to.dead) expect(journey.roads.kept(road, end)).toBe(0);
      else expect(journey.roads.at(road.to.x, road.to.y, 0.5).length).toBeGreaterThan(1);
      expect(terrain.sample(road.to.x, road.to.y).wet).toBeLessThan(0);
    }
  });
});

describe('roads', () => {
  it('go round ruins and landmarks', () => {
    const bad: string[] = [];
    for (const { seed, sites, roads, landmarks, journey } of worlds) for (const road of roads) {
      for (const s of sites) {
        if (road.id === `road_town_${s.id}`) continue;
        const r = isCity(s.id) ? GROUND.capital : GROUND[journey.kindOf(s.id)];
        if (road.line.some(p => distance(p, s) < r - 1)) bad.push(`${seed}: ${road.id} through ${s.id}`);
      }
      const about = new Map<string, Landmark>();
      for (const p of road.points) for (const l of landmarks.near(p.x, p.y, 12)) about.set(l.id, l);
      for (const l of about.values()) {
        const r = l.kind === 'milestone' ? 0.7 : clearing(l.kind) - 1.6;
        if (road.line.some(p => distance(p, l) < r)) bad.push(`${seed}: ${road.id} through ${l.id}, ${l.kind}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('stops on the roads', () => {
  const milestones = stops.flatMap(s => !isNatural(s.stop) && s.stop.kind === 'milestone' ? [{ ...s, stop: s.stop }] : []);
  const bridges = stops.flatMap(s => isNatural(s.stop) && s.stop.natural === 'bridge' ? [{ ...s, stop: s.stop }] : []);

  it('include crossroads, road ends and bridges', () => {
    expect(milestones.some(m => /old roads meet/.test(m.text))).toBe(true);
    expect(milestones.some(m => /gives out/.test(m.text))).toBe(true);
    expect(bridges.length).toBeGreaterThan(0);
  });

  it('are where the directions say: a crossroads, or the end of a road', () => {
    for (const { stop, text, journey, name } of milestones) {
      const meet = journey.roads.crossroads(stop.x, stop.y, 3), ends = journey.roads.deadEnds(stop.x, stop.y, 3);
      if (/gives out/.test(text)) expect(ends.length, name).toBe(1);
      else expect(text, name).toContain(`where ${['', '', '', 'three', 'four', 'five'][meet[0].arms.length]} old roads meet`);
    }
  });

  it('have a bridge over water where they speak of one', () => {
    for (const { stop, journey, terrain, seed, name } of bridges) {
      const there = journey.roads.near(stop.x, stop.y, 20).flatMap(r => crossingsOn(terrain, journey.roads, r, seed)).find(c => c.id === stop.crossing);
      expect(there?.kind, name).toBe('bridge');
      expect(distance(there!.a, stop), name).toBeLessThan(stop.reach);
    }
  });

  it('only say a road goes the right way when one does', () => {
    let said = 0;
    for (const { stop, next, journey, name } of stops) {
      if (!/An old road goes that way/.test(next)) continue;
      said++;
      const heading = COMPASS.indexOf(next.match(/\b(?:north|south|east|west)[a-z-]*/)![0]);
      expect(heading, name).toBeGreaterThanOrEqual(0);
      expect(waysOn(journey.roads, stop).some(w => goesThatWay(w, heading)), name).toBe(true);
    }
    expect(said).toBeGreaterThan(0);
  });
});
