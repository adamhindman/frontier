// Stops for the directions that the old roads offer: a milestone by a
// crossroads or where a road gives out, and bridges. And whether a road goes
// the way the directions do. No Three.js or DOM.

import { COMPASS, bearingOf, pointOf } from '../ruins';
import type { NaturalStop } from './features';
import { distance, fits, kindOf, type Landmark } from './landmarks';
import { spotAlong, type Road, type Roads, type Spot } from './roads';
import { crossingsOn } from './roadWater';
import type { Terrain } from './terrain';

const BESIDE = 1.2;         // tiles from the middle of the road to a milestone by it
const BRIDGES_APART = 100;  // tiles: no other bridge this close, to be mistaken for it
const SHOWS = 0.25;         // how much must be left of a road, on average, to say it's there
const FOLLOW = 40;          // tiles along a road, to see which way it's going

const COUNT = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const lengthOf = (road: Road) => road.along[road.along.length - 1];

// How much is left of a road between two distances along it, on average.
function left(roads: Roads, road: Road, from: number, to: number): number {
  const a = Math.max(0, Math.min(from, to)), b = Math.min(lengthOf(road), Math.max(from, to)), N = 12;
  return Array.from({ length: N }, (_, i) => roads.kept(road, a + (b - a) * (i + 0.5) / N)).reduce((x, y) => x + y) / N;
}

// Milestones that could stand within radius tiles of a spot, of any variant
// isFree allows. Only in open country, where they'd be seen.
export function milestones(
  terrain: Terrain, roads: Roads, x: number, y: number, radius: number, id: string, pick: (at: Spot) => string | undefined,
): Landmark[] {
  const found: Landmark[] = [];
  // Beside the road, as far as can be from each way out.
  const stand = (at: Spot, arms: Spot[], place: string) => {
    const ways = arms.map(a => Math.atan2(a.y - at.y, a.x - at.x));
    const room = (a: number) => Math.min(...ways.map(w => Math.abs(((a - w + Math.PI * 3) % (Math.PI * 2)) - Math.PI)));
    const a = Array.from({ length: 32 }, (_, i) => i / 32 * Math.PI * 2).reduce((best, t) => room(t) > room(best) ? t : best);
    const spot = { x: at.x + Math.cos(a) * BESIDE, y: at.y + Math.sin(a) * BESIDE };
    const variant = fits(terrain, 'milestone', spot.x, spot.y) && !roads.passes(spot.x, spot.y, BESIDE * 0.7) ? pick(spot) : undefined;
    if (variant) found.push({ id, kind: 'milestone', variant, place, ...spot, rot: 0 });
  };
  for (const c of roads.crossroads(x, y, radius)) stand(c, c.arms, `where ${COUNT[c.arms.length]} old roads meet`);
  for (const { end, road } of roads.deadEnds(x, y, radius)) {
    const atStart = end === road.from, way = (d: number) => atStart ? d : lengthOf(road) - d;
    if (left(roads, road, way(8), way(40)) < SHOWS) continue;
    stand(end, [spotAlong(road, way(4))], 'where an old road gives out');
  }
  return found;
}

// Bridges within radius tiles of a spot, and crossings where one could have
// lasted: the planner has it stand if it chooses to send you there.
export function bridges(terrain: Terrain, roads: Roads, seed: string, x: number, y: number, radius: number, id: string): NaturalStop[] {
  const all = roads.near(x, y, radius + BRIDGES_APART).flatMap(r => crossingsOn(terrain, roads, r, seed))
    .map(({ a, b, ...c }) => ({ ...c, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, half: distance(a, b) / 2 }));
  return all.filter(c => (c.kind === 'bridge' || (c.kind === 'nothing' && c.suitsBridge)) && distance(c, { x, y }) <= radius
    && !all.some(o => o !== c && o.kind === 'bridge' && distance(o, c) < BRIDGES_APART))
    .map(c => ({
      id, natural: 'bridge', crossing: c.id, x: c.x, y: c.y, height: 3, reach: c.half + 4,
      words: 'the ruins of a stone bridge, where an old road crossed the water',
    }));
}

const point = (a: Spot, b: Spot) => pointOf(bearingOf(b.x - a.x, b.y - a.y));

// Whether a road's heading is near enough to the directions' to say it goes that
// way: within a point, as old roads wind too much to match one of sixteen exactly.
export const goesThatWay = (road: number, heading: number) => {
  const off = Math.abs(road - heading);
  return Math.min(off, COMPASS.length - off) <= 1;
};

// The headings, as indices into COMPASS, of the roads leading off from a spot
// by them, where there's enough left to follow.
export function waysOn(roads: Roads, at: Spot, within = 4): number[] {
  const ways = new Set<number>();
  for (const road of roads.near(at.x, at.y, within + 4)) {
    let best = 0, off = Infinity;
    road.line.forEach((p, i) => { const d = distance(p, at); if (d < off) { off = d; best = road.along[i]; } });
    if (off > within) continue;
    for (const sign of [-1, 1]) {
      const to = best + sign * FOLLOW;
      if (to < 0 || to > lengthOf(road) || left(roads, road, best, to) < SHOWS) continue;
      ways.add(point(at, spotAlong(road, to)));
    }
  }
  return [...ways];
}

// Which way a town's road comes in from, as an index into COMPASS, if enough shows.
export function roadIn(roads: Roads, road: Road): number | null {
  const to = Math.min(lengthOf(road), FOLLOW);
  return left(roads, road, 0, to) < SHOWS ? null : point(road.from, spotAlong(road, to));
}

export const MILESTONES = Object.keys(kindOf('milestone').variants);
