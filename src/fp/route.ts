// Written directions from one place to another: a chain of landmarks, each out of
// sight of the one before. The directions give only a rough heading and distance,
// so the player has to strike out, look around from high ground and find the next
// one. The planner makes sure that's fair: anyone going roughly the right way comes
// within sight of it. Places the landmarks too, since the terrain alone rarely
// offers anything you could pick out. No Three.js or DOM.

import { MILES_PER_TILE } from '../playerStats';
import { bearingOf, type Tile } from '../ruins';
import { KINDS, choose, describe, distance, fits, heightOf, kindOf, randomFrom, type Landmark } from './landmarks';
import { canSee } from './sight';
import { passing, remarks, setting } from './country';
import { METRES_PER_TILE, type Terrain } from './terrain';

export interface Spot { x: number; y: number }

// Something to find: a landmark, or the ruins at the end.
export interface Target extends Spot {
  height: number;  // metres
  range: number;   // tiles from which you'd pick it out, given a clear view
}

export interface Stage { from: Spot; to: Target }

export interface Route {
  stages: Stage[];       // the last one ends at the goal
  landmarks: Landmark[]; // one per stage but the last, then lookalikes
  directions: string[];  // one per stage; '{from}' stands for the name of the starting place
  score: number;         // 0 to 1: how well the weakest stage works
}

export interface RouteOptions {
  id: string;            // prefix for landmark ids
  start: Tile;
  goal: Tile;
  goalName?: string;     // "The ruins" unless given
  taken?: Landmark[];    // features of other routes
  avoid?: Tile[];        // other places to keep clear of
}

export const GOOD_SCORE = 0.8;
const WEAK = 0.6;
const EFFORT = 4000;            // stages to assess at most per leg, about a second's work
const PASSES = [GOOD_SCORE, 0.7, WEAK, 0.4, 0.2, 0]; // how good each stage must be; settle for less if need be
const CANDIDATES = 70;          // landmarks to consider for each step
const STAGE_TILES = 230;        // typical; a bit over 11 miles
const MAX_TILES = 330;          // longest stage, unless there's no other way
const LAST_TILES = 110;         // last landmark to the goal
const KEEP_OFF = 45;            // tiles between landmarks and ruins
const UNIQUE_TILES = 700;       // beyond sight of each other
const GAP = 0.35;               // share of a stage to walk, on average, before the next landmark comes into view
const EYE = 1.7;
const FOREST_SIGHT = 20;        // tiles

export function sightline(terrain: Terrain, from: Spot, to: Spot, toHeight: number, fromHeight = EYE): boolean {
  const M = METRES_PER_TILE;
  const ground = (x: number, z: number) => { const s = terrain.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; };
  const at = (p: Spot, h: number) => ({ x: p.x * M, z: p.y * M, y: ground(p.x * M, p.y * M) + h });
  return canSee(at(from, fromHeight), at(to, toHeight), ground);
}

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
const targetOf = (l: Landmark): Target => ({ x: l.x, y: l.y, height: heightOf(l), range: RANGE[kindOf(l.kind).reach] });
const ruinsAt = (t: Tile): Target => ({ ...spotOf(t), height: 18, range: 160 });

// Whether the land hides something from a spot and the ground around it.
export const isHidden = (terrain: Terrain, from: Spot, to: Target) =>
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
  const { id, goalName = 'The ruins', taken = [], avoid = [] } = options;
  const rand = randomFrom(`${seed}:route:${options.goal.tileX},${options.goal.tileY}`);
  const start = spotOf(options.start), goal = ruinsAt(options.goal);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

  let landmarks: Landmark[] = [];
  const isClear = (p: Spot, spacing: number) =>
    ![start, goal, ...avoid.map(spotOf)].some(q => distance(p, q) < KEEP_OFF) && ![...taken, ...landmarks].some(l => distance(p, l) < spacing);
  const isUnique = (kind: string, variant: string, p: Spot, others: Landmark[]) =>
    !others.some(l => l.kind === kind && l.variant === variant && distance(l, p) < UNIQUE_TILES);

  // Several possible landmarks for each step of the way...
  const total = distance(start, goal), course = bearing(start, goal);
  const count = Math.max(1, Math.round((total - LAST_TILES) / STAGE_TILES)), length = (total - LAST_TILES) / count;
  const sample = (i: number, wanted: number) => {
    const options: Landmark[] = [];
    for (let k = 0; k < 5000 && options.length < wanted; k++) {
      const spread = 1 + k / 1000; // look farther afield where dry land is scarce
      const p = i === count - 1 ? along(goal, course + 180 + between(-80, 80), LAST_TILES * between(0.6, 1.7))
        : along(along(start, course, length * (i + 1 + between(-0.25, 0.25) * Math.min(2, spread))), course + 90, length * between(-0.45, 0.45) * spread);
      const look = isClear(p, 20) && choose(terrain, rand, p.x, p.y, KINDS, (kind, variant) => isUnique(kind, variant, p, taken));
      if (look) options.push({ id: `${id}_mark${i}`, ...look, x: p.x, y: p.y, rot: 0 });
    }
    return options;
  };
  const steps = Array.from({ length: count }, (_, i) => sample(i, CANDIDATES));

  // ...then a chain of them in which every stage is good.
  // Each stage's rating is worked out as far as needed to tell whether it reaches
  // `least`: the cheap tests first, the walkers only if those pass.
  interface Rating { cap: number; full?: number } // cap: the most it could be
  const ratings = new Map<Spot, Map<Spot, Rating>>();
  let effort = EFFORT;
  const rated = (from: Spot, to: Landmark | null, least = 0): number => {
    const target = to ? targetOf(to) : goal, key = to ?? goal;
    let known = ratings.get(from);
    if (!known) ratings.set(from, known = new Map());
    let r = known.get(key);
    if (!r) {
      const tiles = distance(from, target);
      const cap = tiles < 60 ? 0 : (tiles > MAX_TILES ? 0.5 : 1) * (isHidden(terrain, from, target) ? 1 : 0.3);
      known.set(key, r = { cap });
    }
    if (r.full === undefined && r.cap >= least && r.cap > 0) {
      if (effort-- <= 0) return 0; // out of time: settle for what's been found
      r.full = r.cap * rate(terrain, { from, to: target });
    }
    return r.full ?? 0;
  };
  const chain = (from: Spot, path: Landmark[], least: number, dead: Set<Spot>): Landmark[] | null => {
    if (path.length === count) return rated(from, null, least) >= least ? path : null;
    for (const l of steps[path.length]) {
      if (dead.has(l) || !isUnique(l.kind, l.variant, l, path) || rated(from, l, least) < least) continue;
      const whole = chain(l, [...path, l], least, dead);
      if (whole) return whole;
      dead.add(l);
    }
    return null;
  };
  for (const least of PASSES) {
    landmarks = chain(start, [], least, new Set()) ?? [];
    // On hard ground, look harder before settling for less.
    if (!landmarks.length && least === WEAK && steps[0].length < CANDIDATES * 3) {
      steps.forEach((options, i) => options.push(...sample(i, CANDIDATES * 2)));
      landmarks = chain(start, [], least, new Set()) ?? [];
    }
    if (landmarks.length) break;
  }
  if (!landmarks.length) return null;

  const stops: Spot[] = [start, ...landmarks];
  const score = Math.min(...stops.map((from, i) => rated(from, landmarks[i] ?? null)));
  landmarks.forEach((l, i) => { l.rot = facing(stops[i], l); });
  const stages = stops.map((from, i): Stage => ({ from, to: landmarks[i] ? targetOf(landmarks[i]) : goal }));
  const directions = write(terrain, stages, landmarks, goalName);

  // Near some landmarks, something of the same kind but a different shape, for
  // anyone who didn't read carefully.
  landmarks.slice().forEach((mark, i) => {
    if (kindOf(mark.kind).reach === 'far' || rand() < 0.4) return;
    const others = Object.keys(kindOf(mark.kind).variants).filter(v => isUnique(mark.kind, v, mark, [...taken, ...landmarks]));
    if (!others.length) return;
    for (let k = 0; k < 200; k++) {
      const p = along(mark, between(0, 360), between(35, 75));
      if (!isClear(p, 30) || !fits(terrain, mark.kind, p.x, p.y)) continue;
      landmarks.push({ id: `${id}_decoy${i}`, kind: mark.kind, variant: pick(others), x: p.x, y: p.y, rot: facing(mark, p) });
      return;
    }
  });

  return { stages, landmarks, directions, score };
}

// To the nearest five miles: enough to know when to start searching.
export const roughMiles = (a: Spot, b: Spot) => Math.max(5, Math.round(distance(a, b) * MILES_PER_TILE / 5) * 5);

// Each stage's heading, distance and landmark, then a word or two about the
// country on the way: its rivers, woods and hills.
function write(terrain: Terrain, stages: Stage[], landmarks: Landmark[], goalName: string): string[] {
  return stages.map(({ from, to }, i) => {
    const way = compassWord(bearing(from, to)), miles = `${roughMiles(from, to)} miles`;
    const about = remarks(passing(terrain, from, to));
    if (i === landmarks.length) {
      const verb = goalName.endsWith('s') ? 'are' : 'is', where = setting(terrain, to);
      return [`${goalName} ${verb} somewhere ${way} of there, ${miles} or so.`, ...about.slice(0, 1),
        ...where ? [`${goalName.endsWith('s') ? 'They' : 'It'} ${verb.replace('is', 'stands').replace('are', 'stand')} ${where}.`] : []].join(' ');
    }
    const what = describe(landmarks[i]);
    const text = i === 0 ? `From {from}, head ${way}. After ${miles} or so, start looking for ${what}.`
      : i % 2 ? `From there, go ${way} until you find ${what}. It’s maybe ${miles}.`
      : `Somewhere to the ${way}, ${miles} or so farther on, is ${what}.`;
    return [text, ...about].join(' ');
  });
}
