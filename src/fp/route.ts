// Written directions from one place to another: a chain of landmarks, each out of
// sight of the one before. The directions give only a rough heading and distance,
// so the player has to strike out, look around from high ground and find the next
// one. The planner makes sure that's fair: anyone going roughly the right way comes
// within sight of it. Places the landmarks too, since the terrain alone rarely
// offers anything you could pick out. No Three.js or DOM.

import { MILES_PER_TILE } from '../playerStats';
import { bearingOf, type Tile } from '../ruins';
import { FOREST_SIGHT, KINDS, choose, clearing, describe, distance, fits, heightOf, inTrees, kindOf, randomFrom, type KindId, type Landmark } from './landmarks';
import { canSee } from './sight';
import { passing, remarks, setting } from './country';
import { isNatural, lakeAt, peakNear, type NaturalStop } from './features';
import type { Roads } from './roads';
import { MILESTONES, bridges, milestones, roadIn, waysOn } from './roadStops';
import { METRES_PER_TILE, type Terrain } from './terrain';

export interface Spot { x: number; y: number }

// Something to find: a landmark, or the ruins at the end.
export interface Target extends Spot {
  height: number;  // metres
  range: number;   // tiles from which you'd pick it out, given a clear view
  wooded?: boolean; // in a wood and lower than the trees, so hidden beyond range whatever the land
}

export interface Stage { from: Spot; to: Target }

// Where a stage ends, short of the goal: a landmark, or something in the land itself.
export type Stop = Landmark | NaturalStop;

export interface Route {
  stages: Stage[];       // the last one ends at the goal
  stops: Stop[];         // one per stage but the last
  landmarks: Landmark[]; // features to place: the stops that are landmarks, then lookalikes
  directions: string[];  // one per stage; '{from}' stands for the name of the starting place, '{stop}' for the stage's stop and '{stop.prev}' the one before
  brief: string[];       // the same without what's said of the country on the way
  score: number;         // 0 to 1: how well the weakest stage works
}

export interface RouteOptions {
  id: string;            // prefix for landmark ids
  start: Tile;
  goal: Tile;
  goalName?: string;     // "The ruins" unless given
  taken?: Landmark[];    // features of other routes
  avoid?: Tile[];        // other places to keep clear of
  roads?: Roads;         // the old roads, to stop at and to keep landmarks off
  startTown?: string;    // the id of the town the route starts from, or ends at, if it's a town
  goalTown?: string;
}

export const GOOD_SCORE = 0.8;
const WEAK = 0.6;
const EFFORT = 600;             // candidates to assess at most for each stage of a leg; most legs need far fewer
const LEAST_EFFORT = 4000;      // but at least this many for a leg, about a second's work
const PASSES = [GOOD_SCORE, 0.7, WEAK, 0.4, 0.2, 0]; // how good each stage must be; settle for less if need be
const CANDIDATES = 70;          // landmarks to consider for each step
const STAGE_TILES = 230;        // typical; between 4 and 5 miles
const MAX_TILES = 330;          // longest stage, unless there's no other way
const LAST_TILES = 110;         // last landmark to the goal
const KEEP_OFF = 45;            // tiles between landmarks and ruins
const UNIQUE_TILES = 700;       // beyond sight of each other
const GAP = 0.35;               // share of a stage to walk, on average, before the next landmark comes into view
const EYE = 1.7;

export function sightline(terrain: Terrain, from: Spot, to: Spot, toHeight: number, fromHeight = EYE): boolean {
  const M = METRES_PER_TILE;
  const ground = (x: number, z: number) => { const s = terrain.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; };
  const at = (p: Spot, h: number) => ({ x: p.x * M, z: p.y * M, y: ground(p.x * M, p.y * M) + h });
  return canSee(at(from, fromHeight), at(to, toHeight), ground);
}

// The id of the landmark on a peak.
export const markerOf = (peak: { id: string }) => `${peak.id}_marker`;

const isByRoad = (stop: Stop) => isNatural(stop) ? stop.natural === 'bridge' : !!kindOf(stop.kind).road;

const bearing = (a: Spot, b: Spot) => bearingOf(b.x - a.x, b.y - a.y);
// Features face whoever arrives, so that a lean or a split isn't hidden end-on.
const facing = (from: Spot, at: Spot) => -bearing(from, at) * Math.PI / 180;
const along = (from: Spot, deg: number, dist: number): Spot => {
  const r = deg * Math.PI / 180;
  return { x: from.x + Math.sin(r) * dist, y: from.y - Math.cos(r) * dist };
};
const spotOf = (t: Tile): Spot => ({ x: t.tileX, y: t.tileY });

export const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const point = (deg: number) => Math.round((((deg % 360) + 360) % 360) / 45) % 8;
const compassWord = (deg: number) => COMPASS[point(deg)];

// How far off you'd notice one when sweeping the land with the spyglass.
const RANGE = { far: 260, mid: 130, near: 75 };
const targetOf = (terrain: Terrain, l: Stop): Target => isNatural(l)
  ? { x: l.x, y: l.y, height: l.height, range: RANGE[({ peak: 'far', lake: 'mid', bridge: 'near' } as const)[l.natural]] }
  : inTrees(terrain, l) ? { x: l.x, y: l.y, height: heightOf(l), range: FOREST_SIGHT, wooded: true }
  : { x: l.x, y: l.y, height: heightOf(l), range: RANGE[kindOf(l.kind).reach] };
const NATURAL_FIRST = 0.6;      // share of steps where the land's own features are tried before landmarks
const NATURAL_TRIES = 40;       // spots to climb from in search of peaks, per step
const LAKE_COMB = 8;            // tiles between looks for lake water
const ruinsAt = (t: Tile): Target => ({ ...spotOf(t), height: 18, range: 160 });

// Whether the land, or the trees, hide something from a spot and the ground around it.
export const isHidden = (terrain: Terrain, from: Spot, to: Target) => to.wooded && distance(from, to) > to.range + 8 ||
  [from, ...[0, 90, 180, 270].map(a => along(from, a, 8))].every(p => !sightline(terrain, p, to, to.height));

// Whether the land near a place, both on the way there and all round, has folds
// deep enough to hide things in. An overlook would give every landmark away.
export function hasCover(terrain: Terrain, siteTile: Tile, fromTile: Tile): boolean {
  const site = spotOf(siteTile), back = bearing(site, spotOf(fromTile));
  const hidden = (angles: number[], tiles: number) => angles.filter(a => {
    const p = along(site, back + a, tiles), s = terrain.sample(p.x, p.y);
    return s.wet < -0.5 && s.elev > 0.425 && s.elev < 0.7 && !sightline(terrain, p, site, 18);
  }).length;
  return hidden([-75, -50, -25, 0, 25, 50, 75], 110) >= 2 && hidden([90, 120, 150, 180, 210, 240, 270], 190) >= 3;
}

// How far along a stage (1 = the whole distance) each of several people would
// first see the target, setting out on the heading as written or a bit to either
// side and walking a little too far. Infinity for those who miss it.
export function firstSights(terrain: Terrain, { from, to }: Stage): number[] {
  const length = distance(from, to), heading = point(bearing(from, to)) * 45, STEP = 12;
  return [-16, -8, 0, 8, 16].map(off => {
    for (let d = STEP; d <= length * 1.25; d += STEP) {
      const p = along(from, heading + off, d);
      // Nobody sees far from inside a wood.
      const range = terrain.biomeOf(terrain.sample(p.x, p.y)) === 'forest' ? Math.min(FOREST_SIGHT, to.range) : to.range;
      if (distance(p, to) <= range && sightline(terrain, p, to, to.height * 0.7)) return d / length;
    }
    return Infinity;
  });
}

// 0 to 1. Most walkers should find the target, but not straight away.
function rate(terrain: Terrain, stage: Stage): number {
  const all = firstSights(terrain, stage), seen = all.filter(Number.isFinite);
  if (!seen.length) return 0;
  return seen.length / all.length * Math.min(1, seen.reduce((a, b) => a + b) / seen.length / GAP);
}

// Null if the land between offers nowhere to put things.
export function planRoute(terrain: Terrain, seed: string, options: RouteOptions): Route | null {
  const { id, goalName = 'The ruins', taken = [], avoid = [], roads } = options;
  const onRoad = (kind: KindId, p: Spot) => !!roads?.passes(p.x, p.y, clearing(kind) - 1);
  const rand = randomFrom(`${seed}:route:${options.goal.tileX},${options.goal.tileY}`);
  const start = spotOf(options.start), goal = ruinsAt(options.goal);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

  let landmarks: Landmark[] = [];
  const isClear = (p: Spot, spacing: number) =>
    ![start, goal, ...avoid.map(spotOf)].some(q => distance(p, q) < KEEP_OFF) && ![...taken, ...landmarks].some(l => distance(p, l) < spacing);
  const isUnique = (kind: string, variant: string, p: Spot, others: Stop[]) =>
    !others.some(l => !isNatural(l) && l.kind === kind && l.variant === variant && distance(l, p) < UNIQUE_TILES);
  // Two peaks or two lakes in one set of directions are fine if far enough apart.
  const isFresh = (stop: Stop, path: Stop[]) => isNatural(stop)
    ? !path.some(o => isNatural(o) && o.natural === stop.natural && distance(o, stop) < UNIQUE_TILES)
    : isUnique(stop.kind, stop.variant, stop, path);

  // Several possible landmarks for each step of the way...
  const total = distance(start, goal), course = bearing(start, goal);
  const count = Math.max(1, Math.round((total - LAST_TILES) / STAGE_TILES)), length = (total - LAST_TILES) / count;
  const spotFor = (i: number, spread: number) => i === count - 1 ? along(goal, course + 180 + between(-80, 80), LAST_TILES * between(0.6, 1.7))
    : along(along(start, course, length * (i + 1 + between(-0.25, 0.25) * Math.min(2, spread))), course + 90, length * between(-0.45, 0.45) * spread);
  const sample = (i: number, wanted: number) => {
    const options: Stop[] = [];
    for (let k = 0; k < 5000 && options.length < wanted; k++) {
      const p = spotFor(i, 1 + k / 1000); // look farther afield where dry land is scarce
      if (!isClear(p, 20)) continue;
      const rivals = taken.filter(l => distance(l, p) < UNIQUE_TILES); // the few that matter, as every variant is checked against them
      const look = choose(terrain, rand, p.x, p.y, KINDS, (kind, variant) => isUnique(kind, variant, p, rivals));
      // Nobody would come near enough to see one under the trees: those are for finding by chance.
      if (look && !onRoad(look.kind, p) && !inTrees(terrain, { ...look, ...p })) options.push({ id: `${id}_mark${i}`, ...look, x: p.x, y: p.y, rot: 0 });
    }
    return options;
  };
  // The country about each step.
  const groundFor = (i: number) => i === count - 1 ? { centre: along(goal, course + 180, LAST_TILES), reach: LAST_TILES }
    : { centre: along(start, course, length * (i + 1)), reach: length * 0.45 };
  // What the old roads offer there: milestones and bridges. Few, as roads are.
  const byRoad = (i: number): Stop[] => {
    if (!roads) return [];
    const { centre: { x, y }, reach } = groundFor(i);
    const stones = milestones(terrain, roads, x, y, reach * 1.2, `${id}_mark${i}`, at => {
      const free = MILESTONES.filter(v => isUnique('milestone', v, at, taken));
      return free[(i + Math.abs(Math.round(at.x))) % free.length];
    });
    return [...stones, ...bridges(terrain, roads, seed, x, y, reach * 1.2, `${id}_bridge${i}`)].filter(s => isClear(s, 20));
  };
  // Peaks and lakes the land offers around each step, each found once. Peaks
  // by climbing from spots about the step; lakes, being small and few, by
  // combing its ground for water.
  const natural = (i: number) => {
    const found: NaturalStop[] = [];
    const keep = (stop: NaturalStop | null) => { if (stop && isClear(stop, 20) && !found.some(f => distance(f, stop) < 15)) found.push(stop); };
    for (let k = 0; k < NATURAL_TRIES; k++) { const p = spotFor(i, 1); if (terrain.sample(p.x, p.y).wet <= 0) keep(peakNear(terrain, p.x, p.y, `${id}_peak${i}`)); }
    const { centre, reach } = groundFor(i);
    const tried: Spot[] = [];
    for (let a = -reach; a <= reach; a += LAKE_COMB) for (let b = -reach; b <= reach; b += LAKE_COMB) {
      const p = { x: centre.x + a, y: centre.y + b };
      if (terrain.sample(p.x, p.y).wet <= 0 || tried.some(t => distance(t, p) < 40)) continue;
      tried.push(p);
      keep(lakeAt(terrain, p.x, p.y, `${id}_lake${i}`));
    }
    return found;
  };
  const steps = Array.from({ length: count }, (_, i) => {
    const marks = sample(i, CANDIDATES), land = natural(i);
    return [...byRoad(i), ...rand() < NATURAL_FIRST ? [...land, ...marks] : [...marks, ...land]];
  });
  // The kinds of landmark the directions have used least are tried first, in an
  // order of each step's own, or they'd lean on whatever is easiest to see.
  const ranks = steps.map(() => new Map(KINDS.map(k => [k, rand()])));
  const isMark = (l: Stop): l is Landmark => !isNatural(l) && !isByRoad(l);
  const usesOf = (path: Stop[]) => {
    const uses = new Map<string, number>();
    for (const l of [...taken, ...path]) if (!isNatural(l)) uses.set(l.kind, (uses.get(l.kind) ?? 0) + 1);
    return uses;
  };
  const inTurn = (i: number, uses: Map<string, number>): Stop[] => {
    const order = (l: Landmark) => (uses.get(l.kind) ?? 0) + ranks[i].get(l.kind)!;
    const marks = steps[i].filter(isMark).sort((a, b) => order(a) - order(b));
    return steps[i].map(l => isMark(l) ? marks.shift()! : l);
  };

  // ...then a chain of them in which every stage is good.
  // Each stage's rating is worked out as far as needed to tell whether it reaches
  // `least`: the cheap tests first, the walkers only if those pass.
  interface Rating { cap: number; full?: number } // cap: the most it could be
  const ratings = new Map<Spot, Map<Spot, Rating>>();
  let effort = Math.max(LEAST_EFFORT, EFFORT * count);
  const rated = (from: Spot, to: Stop | null, least = 0): number => {
    const target = to ? targetOf(terrain, to) : goal, key = to ?? goal;
    let known = ratings.get(from);
    if (!known) ratings.set(from, known = new Map());
    let r = known.get(key);
    if (!r) {
      const tiles = distance(from, target);
      // A peak is meant to be made for from afar, so it needn't be hidden;
      // anything else should have to be searched for.
      const peak = !!to && isNatural(to) && to.natural === 'peak';
      const cap = tiles < 60 ? 0 : (tiles > MAX_TILES ? 0.5 : 1) * (peak || isHidden(terrain, from, target) ? 1 : 0.3);
      known.set(key, r = { cap });
    }
    if (r.full === undefined && r.cap >= least && r.cap > 0) {
      if (effort-- <= 0) return 0; // out of time: settle for what's been found
      const peak = !!to && isNatural(to) && to.natural === 'peak';
      r.full = r.cap * (peak ? firstSights(terrain, { from, to: target }).filter(Number.isFinite).length / 5 : rate(terrain, { from, to: target }));
    }
    return r.full ?? 0;
  };
  const chain = (from: Spot, path: Stop[], least: number, dead: Set<Spot>): Stop[] | null => {
    if (path.length === count) return rated(from, null, least) >= least ? path : null;
    for (const l of inTurn(path.length, usesOf(path))) {
      const enough = isByRoad(l) ? Math.min(least, WEAK) : least; // too few of these to be as choosy
      if (dead.has(l) || !isFresh(l, path) || rated(from, l, enough) < enough) continue;
      const whole = chain(l, [...path, l], least, dead);
      if (whole) return whole;
      dead.add(l);
    }
    return null;
  };
  let chosen: Stop[] = [];
  for (const least of PASSES) {
    chosen = chain(start, [], least, new Set()) ?? [];
    // On hard ground, look harder before settling for less.
    if (!chosen.length && least === WEAK && steps[0].length < CANDIDATES * 3) {
      steps.forEach((options, i) => options.push(...sample(i, CANDIDATES * 2)));
      chosen = chain(start, [], least, new Set()) ?? [];
    }
    if (chosen.length) break;
  }
  if (!chosen.length) return null;

  const froms: Spot[] = [start, ...chosen];
  const score = Math.min(...froms.map((from, i) => rated(from, chosen[i] ?? null)));
  landmarks = chosen.filter((l): l is Landmark => !isNatural(l));
  chosen.forEach((l, i) => { if (!isNatural(l)) l.rot = facing(froms[i], l); else if (l.crossing) roads?.bridges.add(l.crossing); });
  // What the Ancients raised on the peaks, facing whoever comes.
  chosen.forEach((l, i) => {
    if (isNatural(l) && l.marker) landmarks.push({ id: markerOf(l), kind: 'summit', variant: l.marker, x: l.x, y: l.y, rot: facing(froms[i], l) });
  });
  const stages = froms.map((from, i): Stage => ({ from, to: chosen[i] ? targetOf(terrain, chosen[i]) : goal }));
  const written = write(terrain, stages, chosen, goalName, options);

  // Near some landmarks, something of the same kind but a different shape, for
  // anyone who didn't read carefully.
  landmarks.slice().forEach((mark, i) => {
    if (kindOf(mark.kind).reach === 'far' || kindOf(mark.kind).road || rand() < 0.4) return;
    const others = Object.keys(kindOf(mark.kind).variants).filter(v => isUnique(mark.kind, v, mark, [...taken, ...landmarks]));
    if (!others.length) return;
    for (let k = 0; k < 200; k++) {
      const p = along(mark, between(0, 360), between(35, 75));
      if (!isClear(p, 30) || !fits(terrain, mark.kind, p.x, p.y) || onRoad(mark.kind, p)) continue;
      landmarks.push({ id: `${id}_decoy${i}`, kind: mark.kind, variant: pick(others), x: p.x, y: p.y, rot: facing(mark, p) });
      return;
    }
  });

  return { stages, stops: chosen, landmarks, directions: written.map(w => [w.text, ...w.about].join(' ')), brief: written.map(w => w.text), score };
}

// To the nearest two miles: enough to know when to start searching.
export const roughMiles = (a: Spot, b: Spot) => Math.max(2, Math.round(distance(a, b) * MILES_PER_TILE / 2) * 2);

// Each stage's heading, distance and landmark, then a word or two about the
// country on the way: its rivers, woods and hills. Where an old road sets off
// the right way from a town, milestone or bridge, it says to follow it.
function write(terrain: Terrain, stages: Stage[], stops: Stop[], goalName: string, { roads, startTown, goalTown }: RouteOptions): { text: string; about: string[] }[] {
  const gateRoad = startTown ? roads?.townRoad(startTown) : null, roadToGoal = goalTown ? roads?.townRoad(goalTown) : null;
  const follow = (from: Spot, way: string, i: number): string[] => {
    const prev = stops[i - 1], heading = COMPASS.indexOf(way);
    if (!roads) return [];
    if (i === 0) return gateRoad && roadIn(roads, gateRoad) === heading ? ['An old road from the gate goes that way at first.'] : [];
    return isByRoad(prev) && waysOn(roads, from).includes(heading) ? [`An old road goes that way from ${isNatural(prev) ? 'the bridge' : 'the milestone'} at first.`] : [];
  };
  return stages.map(({ from, to }, i) => {
    const way = compassWord(bearing(from, to)), miles = `${roughMiles(from, to)} miles`;
    const about = [...follow(from, way, i), ...remarks(passing(terrain, from, to))];
    if (i === stops.length) {
      const many = goalName === 'The ruins', verb = many ? 'are' : 'is', where = setting(terrain, to);
      const roadFrom = roads && roadToGoal ? roadIn(roads, roadToGoal) : null;
      if (roadFrom !== null) about.splice(0, about.length, `What’s left of an old road comes in to the gate from the ${COMPASS[roadFrom]}.`);
      return {
        text: `${goalName} ${verb} somewhere ${way} of ${i ? '{stop.prev}' : '{from}'}, ${miles} or so.`,
        about: [...about.slice(0, 1), ...where ? [`${many ? 'They stand' : 'It stands'} ${where}.`] : []],
      };
    }
    const what = isNatural(stops[i]) ? stops[i].words : describe(stops[i]);
    const text = i === 0 ? `From {from}, head ${way}. After ${miles} or so, start looking for {stop}, ${what}.`
      : i % 2 ? `From {stop.prev}, go ${way} until you find {stop}, ${what}. It’s maybe ${miles}.`
      : `Somewhere to the ${way} of {stop.prev}, ${miles} or so farther on, is {stop}, ${what}.`;
    return { text, about };
  });
}
