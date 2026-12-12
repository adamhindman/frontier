// Written directions from one place to another. A route is a chain of stages:
// steer for something you can see from far off, and turn either at it or at
// something you pass on the way. The last stretch passes a small landmark that
// confirms you're right. Places the features each step needs, since the terrain
// alone rarely offers anything you could pick out. No Three.js or DOM.
//
// The wording is deliberately loose (eight compass points, whole miles). That's
// enough to pick out something in plain view; where the next landmark is hidden or
// small, the planner keeps the course close to one of those eight points.

import { MILES_PER_TILE } from '../playerStats';
import { bearingOf, type Tile } from '../ruins';
import {
  describe, distance, fits, kindOf, kindsWith, randomFrom, type Landmark, type Reach,
} from './landmarks';
import { canSee } from './sight';
import { METRES_PER_TILE, type Terrain } from './terrain';

export interface Spot { x: number; y: number }

export interface Stage {
  from: Spot;
  beacon: Landmark;  // steered toward
  turn: Landmark;    // where the stage ends; the beacon itself on some stages
  seen: boolean;     // whether the beacon is in sight from the start of the stage
}

export interface Route {
  stages: Stage[];
  confirm: Landmark;    // passed on the last stretch
  landmarks: Landmark[]; // all of the above, plus lookalikes
  directions: string[]; // '{from}' stands for the name of the starting place
  score: number;        // 0 to 1: how well the weakest stage works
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
const DECENT_SCORE = 0.7;       // not worth starting over
const GOOD_ENOUGH = 0.93;       // stop looking
const RESTARTS = 3;
const BACKTRACKS = 10;          // times to undo a stage that led nowhere good, per attempt
const WEAK_STAGE = 0.65;
const TRIES = 600;              // proposals per stage, most of them quickly rejected
const USABLE = 45;              // of which to consider in full
const STAGE_TILES = 230;        // typical; a bit over 11 miles
const APPROACH_TILES = 90;      // last turn to the goal
const KEEP_OFF = 45;            // tiles between landmarks and unrelated ruins
const UNIQUE_TILES = 700;       // beyond sight of each other
const EYE = 1.7;
const GOAL_HEIGHT = 18;

export function sightline(terrain: Terrain, from: Spot, to: Spot, toHeight: number, fromHeight = EYE): boolean {
  const M = METRES_PER_TILE;
  const ground = (x: number, z: number) => { const s = terrain.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; };
  const at = (p: Spot, h: number) => ({ x: p.x * M, z: p.y * M, y: ground(p.x * M, p.y * M) + h });
  return canSee(at(from, fromHeight), at(to, toHeight), ground);
}

const bearing = (a: Spot, b: Spot) => bearingOf(b.x - a.x, b.y - a.y);
const turnBetween = (a: number, b: number) => Math.abs(((b - a + 540) % 360 + 360) % 360 - 180);
// Features face whoever arrives, so that a lean or a split isn't hidden end-on.
const facing = (from: Spot, at: Spot) => -bearing(from, at) * Math.PI / 180;
const along = (from: Spot, deg: number, dist: number): Spot => {
  const r = deg * Math.PI / 180;
  return { x: from.x + Math.sin(r) * dist, y: from.y - Math.cos(r) * dist };
};
const lerp = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const spotOf = (t: Tile): Spot => ({ x: t.tileX, y: t.tileY });

export const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const point = (deg: number) => Math.round((((deg % 360) + 360) % 360) / 45) % 8;
const compassWord = (deg: number) => COMPASS[point(deg)];
// How many tiles off you'd end up by following the nearest compass point.
const drift = (from: Spot, to: Spot) => {
  const deg = bearing(from, to);
  return Math.abs(Math.sin((deg - Math.round(deg / 45) * 45) * Math.PI / 180)) * distance(from, to);
};

// What walking straight from a to b is like.
function survey(terrain: Terrain, a: Spot, b: Spot) {
  const length = distance(a, b), n = Math.max(2, Math.ceil(length / 2));
  let widest = 0, run = 0, rivers = 0, forest = 0;
  const shore = { left: 0, right: 0 };
  const dir = bearing(a, b);
  for (let i = 0; i <= n; i++) {
    const p = lerp(a, b, i / n), s = terrain.sample(p.x, p.y);
    if (s.wet > 0) {
      run += length / n;
    } else {
      if (run) rivers++;
      run = 0;
    }
    widest = Math.max(widest, run);
    if (terrain.biomeOf(s) === 'forest') forest++;
    if (i % 6 === 0) {
      const wetAt = (side: number) => [6, 12, 18].some(d => { const q = along(p, dir + side, d); return terrain.sample(q.x, q.y).wet > 0; });
      if (wetAt(-90)) shore.left++;
      if (wetAt(90)) shore.right++;
    }
  }
  const checks = Math.floor(n / 6) + 1;
  return {
    widest, rivers, forest: forest / (n + 1),
    shore: shore.left / checks > 0.75 ? 'left' : shore.right / checks > 0.75 ? 'right' : null,
  };
}
type Leg = ReturnType<typeof survey>;

// 0 to 1: how far a spot stands above the land around it.
function prominence(terrain: Terrain, p: Spot): number {
  let around = 0;
  for (let i = 0; i < 8; i++) {
    const q = along(p, i * 45, 30), s = terrain.sample(q.x, q.y);
    around += (s.wet > 0 ? s.waterLevel : s.height) / 8;
  }
  return Math.max(0, Math.min(1, (terrain.sample(p.x, p.y).height - around) / 10));
}

// Only mentions what's certain to be noticed on the way.
function scenery(leg: Leg): string {
  const parts: string[] = [];
  if (leg.rivers && leg.widest >= 2) parts.push('across the water');
  else if (leg.shore) parts.push(`with the water on your ${leg.shore}`);
  if (leg.forest > 0.5) parts.push('through the forest');
  return parts.length ? `, ${parts.join(' and ')}` : '';
}

const miles = (a: Spot, b: Spot) => {
  const n = Math.max(1, Math.round(distance(a, b) * MILES_PER_TILE));
  return `about ${n} ${n === 1 ? 'mile' : 'miles'}`;
};

// Whether a site can be walked up to from the general direction of `from`, with
// open ground for a landmark in sight of it.
export function isApproachable(terrain: Terrain, siteTile: Tile, fromTile: Tile): boolean {
  const site = spotOf(siteTile), back = bearing(site, spotOf(fromTile));
  return [-45, -22, 0, 22, 45].filter(a => {
    const near = along(site, back + a, 35), s = terrain.sample(near.x, near.y);
    if (s.wet > -0.5 || s.elev < 0.43 || terrain.biomeOf(s) === 'forest' || !sightline(terrain, near, site, GOAL_HEIGHT)) return false;
    const turn = along(site, back + a, APPROACH_TILES), t = terrain.sample(turn.x, turn.y);
    return t.wet < -0.3 && terrain.biomeOf(t) !== 'forest';
  }).length >= 2;
}

// Null if the land between offers nowhere to put things.
export function planRoute(terrain: Terrain, seed: string, options: RouteOptions): Route | null {
  const rand = randomFrom(`${seed}:route:${options.goal.tileX},${options.goal.tileY}`);
  let best: Route | null = null;
  for (let i = 0; i < RESTARTS && (best?.score ?? 0) < DECENT_SCORE; i++) {
    const route = attempt(terrain, rand, options, true);
    if (route && (!best || route.score > best.score)) best = route;
  }
  // Failing that, put up with landmarks on awkward ground.
  for (let i = 0; i < RESTARTS && !best; i++) best = attempt(terrain, rand, options, false);
  return best;
}

function attempt(terrain: Terrain, rand: () => number, options: RouteOptions, strict: boolean): Route | null {
  const { id, goalName = 'The ruins', taken = [], avoid = [] } = options;
  const start = spotOf(options.start), goal = spotOf(options.goal);
  const landmarks: Landmark[] = [];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

  const isClear = (p: Spot, spacing: number) =>
    !avoid.some(t => distance(p, spotOf(t)) < KEEP_OFF) && ![...taken, ...landmarks].some(l => distance(p, l) < spacing);
  const isUnique = (kind: string, variant: string, p: Spot) =>
    ![...taken, ...landmarks].some(l => l.kind === kind && l.variant === variant && distance(l, p) < UNIQUE_TILES);
  const make = (name: string, reach: Reach, p: Spot, from: Spot): Landmark | null => {
    if (!isClear(p, 20)) return null;
    const free = kindsWith(reach).flatMap(kind => Object.keys(kindOf(kind).variants).map(variant => ({ kind, variant })))
      .filter(c => isUnique(c.kind, c.variant, p));
    if (!free.length) return null;
    const { kind, variant } = pick(free);
    if (strict ? !fits(terrain, kind, p.x, p.y) : terrain.sample(p.x, p.y).wet > -0.3) return null;
    return { id: `${id}_${name}`, kind, variant, x: p.x, y: p.y, rot: facing(from, p) };
  };
  const sees = (from: Spot, to: Spot, l: Landmark, spots: number[]) =>
    spots.filter(t => sightline(terrain, lerp(from, to, t), l, kindOf(l.kind).height * 0.8)).length / spots.length;
  // The best of several random proposals, or null if none were usable.
  const bestOf = <T>(tries: number, propose: () => T | null, rate: (t: T) => number, enough = Infinity, usable = Infinity): { it: T; rating: number } | null => {
    let found: { it: T; rating: number } | null = null;
    for (let i = 0; i < tries && usable > 0 && (found?.rating ?? -Infinity) < enough; i++) {
      const it = propose();
      if (it === null) continue;
      usable--;
      const rating = rate(it);
      if (!found || rating > found.rating) found = { it, rating };
    }
    return found;
  };

  const count = Math.max(1, Math.round((distance(start, goal) - APPROACH_TILES) / STAGE_TILES));
  const stages: (Stage & { leg: Leg; heading: number; rating: number })[] = [];
  let confirm: Landmark | null = null, backtracks = BACKTRACKS;

  while (stages.length < count) {
    const i = stages.length, previous = stages[i - 1];
    const at: Spot = previous?.turn ?? start, course = previous?.heading ?? null;
    const isLast = i === count - 1, toGoal = bearing(at, goal), remaining = distance(at, goal);
    const length = Math.max(70, (remaining - APPROACH_TILES) / (count - i));

    const found = bestOf(TRIES, () => {
      const heading = toGoal + between(-50, 50);
      const p = along(at, heading, length * between(0.8, 1.2));
      const left = distance(p, goal);
      if (isLast ? left < 50 || left > 190 : left < 130) return null;
      const isBeacon = count > 1 && rand() < 0.4; // some stages go all the way to the beacon
      const turn = make(`turn${i}`, isBeacon ? 'far' : 'mid', p, at);
      if (!turn) return null;
      const leg = survey(terrain, at, turn);

      const beacon = isBeacon ? { it: turn, rating: 2 * sees(at, turn, turn, [0]) + sees(at, turn, turn, [0.25, 0.5, 0.75]) }
        : bestOf(8, () => {
          const l = make(`beacon${i}`, 'far', along(at, heading + between(-1.5, 1.5), distance(at, p) + between(25, 170)), at);
          return l && distance(l, goal) > KEEP_OFF ? l : null;
        }, l => 2 * sees(at, turn, l, [0]) + sees(at, turn, l, [0.25, 0.5, 0.75]), 3);
      if (!beacon) return null;

      const last = !isLast ? null : bestOf(10, () => {
        const q = lerp(turn, goal, between(0.35, 0.7));
        const l = make('confirm', 'near', { x: q.x + between(-4, 4), y: q.y + between(-4, 4) }, turn);
        return l && distance(l, goal) > 18 && distance(l, turn) > 20 ? l : null;
      }, l => 2 * sees(turn, l, l, [0.4, 0.7]) + 2 * (sightline(terrain, l, goal, GOAL_HEIGHT) ? 1 : 0), 4);
      if (isLast && !last) return null;
      return { turn, beacon, leg, heading, last };
    }, ({ turn, beacon, leg, heading, last }) => {
      // Out of 7, or 12 for the last stage. Crossing water costs nothing.
      let points = beacon.rating + 2 * sees(at, turn, turn, [0.75, 0.85])
        + (course === null || turnBetween(course, heading) > 25 ? 1 : 0);
      if (sees(at, turn, beacon.it, [0]) < 1) points -= drift(at, beacon.it) / 25;
      if (!last) return (points + prominence(terrain, turn)) / 7; // so the next stage starts with a view
      const approach = survey(terrain, turn, goal);
      return (points + last.rating + Math.max(-2, 2 - drift(turn, last.it) / 5) - approach.forest * 1.5) / 12;
    }, GOOD_ENOUGH, USABLE);
    if ((found?.rating ?? -1) < WEAK_STAGE && backtracks-- > 0) {
      // Perhaps a different previous turn opens up something better.
      const undone = stages.pop();
      if (undone) for (const l of new Set([undone.turn, undone.beacon])) landmarks.splice(landmarks.indexOf(l), 1);
      continue;
    }
    if (!found) return null;

    const { turn, beacon, leg, heading, last } = found.it;
    stages.push({ from: at, beacon: beacon.it, turn, leg, heading, rating: found.rating, seen: sees(at, turn, beacon.it, [0]) === 1 });
    landmarks.push(turn);
    if (beacon.it !== turn) landmarks.push(beacon.it);
    if (last) landmarks.push(confirm = last.it);
  }
  if (!confirm) return null;

  // Near some turns, something of the same kind but a different shape, for
  // anyone who didn't read carefully.
  stages.forEach(({ from, turn, beacon }, i) => {
    if (turn === beacon || (count > 1 && rand() < 0.4)) return;
    const others = Object.keys(kindOf(turn.kind).variants).filter(v => isUnique(turn.kind, v, turn));
    if (!others.length) return;
    for (let k = 0; k < 200; k++) {
      const p = along(turn, between(0, 360), between(35, 75));
      if ([start, goal].some(q => distance(p, q) < 30) || !isClear(p, 30) || !fits(terrain, turn.kind, p.x, p.y)) continue;
      landmarks.push({ id: `${id}_decoy${i}`, kind: turn.kind, variant: pick(others), x: p.x, y: p.y, rot: facing(from, p) });
      return;
    }
  });

  return { stages, confirm, landmarks, score: Math.min(...stages.map(s => s.rating)), directions: write(terrain, stages, confirm, goal, goalName) };
}

function write(terrain: Terrain, stages: (Stage & { leg: Leg })[], confirm: Landmark, goal: Spot, goalName: string): string[] {
  const lines = stages.map(({ from, beacon, turn, leg, seen }, i) => {
    const where = i === 0 ? 'From {from}' : i % 2 ? 'From there' : 'Next';
    const way = compassWord(bearing(from, beacon)), isBeacon = beacon === turn;
    const steer = seen
      ? `${where}, look ${way} for ${describe(beacon)}. Walk ${isBeacon ? 'to' : 'toward'} it${scenery(leg)}.`
      : `${where}, head ${way}${scenery(leg)}. The land hides it at first, but you’re making for ${describe(beacon)}.`;
    const stop = miles(from, turn);
    return isBeacon ? steer : `${steer} ${stop[0].toUpperCase()}${stop.slice(1)} on, before you reach it, you’ll come to ${describe(turn)}.`;
  });
  const last = stages[stages.length - 1], way = compassWord(bearing(last.turn, confirm));
  const turning = way === compassWord(bearing(last.from, last.turn)) ? 'Keep on' : 'There, turn';
  const beyond = sightline(terrain, confirm, goal, GOAL_HEIGHT) ? 'not far beyond it' : `beyond it, to the ${compassWord(bearing(confirm, goal))}`;
  lines.push(`${turning} ${way}${scenery(survey(terrain, last.turn, confirm))}, and watch for ${describe(confirm)}. ${goalName} ${goalName.endsWith('s') ? 'are' : 'is'} ${beyond}.`);
  return lines;
}
