// Written directions from one place to another: steer for something you can see
// from far off, turn at something on the way, pass something that confirms it.
// Places the features each step needs, since the terrain alone rarely offers
// anything you could pick out. No Three.js or DOM.

import { BIOMES } from '../biomes';
import { bearingOf, type Tile } from '../ruins';
import {
  describe, distance, fits, kindOf, kindsWith, randomFrom, type KindId, type Landmark, type Reach,
} from './landmarks';
import { canSee } from './sight';
import { METRES_PER_TILE, type Terrain } from './terrain';

interface Spot { x: number; y: number }

export interface Route {
  beacon: Landmark;  // steered toward at first
  turn: Landmark;    // where the course changes
  confirm: Landmark; // passed near the end
  decoy: Landmark | null; // a lookalike near the turn
  landmarks: Landmark[];
  directions: string[];
  score: number; // out of MAX_SCORE; below it, some ideal had to give
}

const ATTEMPTS = 900;
const EYE = 1.7;
const RUINS_HEIGHT = 18;
const WALK_TILES_PER_HOUR = 8 * 0.75 * 25 / METRES_PER_TILE; // with a pack, before terrain; an hour is 25 s

export function sightline(terrain: Terrain, from: Spot, to: Spot, toHeight: number, fromHeight = EYE): boolean {
  const M = METRES_PER_TILE;
  const ground = (x: number, z: number) => { const s = terrain.sample(x / M, z / M); return s.wet > 0 ? s.waterLevel : s.height; };
  const at = (p: Spot, h: number) => ({ x: p.x * M, z: p.y * M, y: ground(p.x * M, p.y * M) + h });
  return canSee(at(from, fromHeight), at(to, toHeight), ground);
}

const bearing = (a: Spot, b: Spot) => bearingOf(b.x - a.x, b.y - a.y);
const facing = (from: Spot, at: Spot) => -bearing(from, at) * Math.PI / 180;
const turnBetween = (a: number, b: number) => Math.abs(((b - a + 540) % 360) - 180);
const along = (from: Spot, deg: number, dist: number): Spot => {
  const r = deg * Math.PI / 180;
  return { x: from.x + Math.sin(r) * dist, y: from.y - Math.cos(r) * dist };
};
const lerp = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

// What walking straight from a to b is like.
function survey(terrain: Terrain, a: Spot, b: Spot) {
  const length = distance(a, b), n = Math.max(2, Math.ceil(length / 2));
  let hours = 0, widest = 0, run = 0, rivers = 0, forest = 0, deep = false;
  const shore = { left: 0, right: 0 };
  const dir = bearing(a, b);
  for (let i = 0; i <= n; i++) {
    const p = lerp(a, b, i / n), s = terrain.sample(p.x, p.y), biome = terrain.biomeOf(s);
    hours += length / n / (WALK_TILES_PER_HOUR * BIOMES[biome].speedMultiplier);
    if (s.wet > 0) {
      run += length / n;
      deep ||= s.elev < 0.28;
    } else {
      if (run) rivers++;
      run = 0;
    }
    widest = Math.max(widest, run);
    if (biome === 'forest') forest++;
    if (i % 4 === 0) {
      const wetAt = (side: number) => [6, 12, 18].some(d => { const q = along(p, dir + side, d); return terrain.sample(q.x, q.y).wet > 0; });
      if (wetAt(-90)) shore.left++;
      if (wetAt(90)) shore.right++;
    }
  }
  const checks = Math.floor(n / 4) + 1;
  return {
    hours, widest, rivers, deep, forest: forest / (n + 1),
    shore: shore.left / checks > 0.75 ? 'left' : shore.right / checks > 0.75 ? 'right' : null,
  };
}
type Leg = ReturnType<typeof survey>;

const COMPASS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast',
  'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
// How many tiles off you'd end up by following the nearest compass point.
const drift = (from: Spot, to: Spot) => {
  const deg = bearing(from, to);
  return Math.abs(Math.sin((deg - Math.round(deg / 22.5) * 22.5) * Math.PI / 180)) * distance(from, to);
};
export const compassWord = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const hoursWalk = (h: number) => h < 0.75 ? 'half an hour’s walk' : h < 1.5 ? 'an hour’s walk' : `${COUNT[Math.round(h)] ?? Math.round(h)} hours’ walk`;

// Only mentions what's certain to be noticed on the way.
function scenery(leg: Leg): string {
  const parts: string[] = [];
  if (leg.rivers === 1 && leg.widest >= 2) parts.push('crossing the water on the way');
  else if (leg.rivers === 2) parts.push('crossing water twice');
  else if (leg.shore) parts.push(`keeping the water on your ${leg.shore}`);
  if (leg.forest > 0.5) parts.push('through the forest');
  return parts.length ? `, ${parts.join(', ')}` : '';
}

export const GOOD_SCORE = 9;
const GOOD_ENOUGH = 10.6; // stop looking
export const MAX_SCORE = 11; // 3 seeing the beacon, 4 confirming, 2 seeing the turn, 2 for shape;

// Null if the land between offers nowhere to put things.
export function planRoute(terrain: Terrain, seed: string, startTile: Tile, goalTile: Tile): Route | null {
  const rand = randomFrom(`${seed}:route:${goalTile.tileX},${goalTile.tileY}`);
  const start = { x: startTile.tileX, y: startTile.tileY }, goal = { x: goalTile.tileX, y: goalTile.tileY };
  const total = distance(start, goal), heading = bearing(start, goal);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  // from is where you'll come from: features face that way, so that a lean or a
  // split isn't hidden end-on.
  const make = (id: string, reach: Reach, p: Spot, from: Spot, strict: boolean): Landmark | null => {
    const kind = pick(kindsWith(reach));
    if (strict && !fits(terrain, kind, p.x, p.y)) return null;
    if (!strict && terrain.sample(p.x, p.y).wet > -0.3) return null;
    return { id, kind, variant: pick(Object.keys(kindOf(kind).variants)), x: p.x, y: p.y, rot: facing(from, p) };
  };
  const top = (l: Landmark) => kindOf(l.kind).height * 0.8;
  const sees = (from: Spot, to: Spot, l: Landmark, spots: number[]) =>
    spots.filter(t => sightline(terrain, lerp(from, to, t), l, top(l))).length / spots.length;
  // The best of several random proposals, or null if none were usable.
  const bestOf = <T>(tries: number, propose: () => T | null, rate: (t: T) => number): { it: T; rating: number } | null => {
    let found: { it: T; rating: number } | null = null;
    for (let i = 0; i < tries; i++) {
      const it = propose();
      if (it === null) continue;
      const rating = rate(it);
      if (!found || rating > found.rating) found = { it, rating };
    }
    return found;
  };

  let best: { beacon: Landmark; turn: Landmark; confirm: Landmark; legs: Leg[]; score: number } | null = null;
  for (let i = 0; i < ATTEMPTS * 2 && (i < ATTEMPTS || !best); i++) {
    const strict = i < ATTEMPTS; // failing that, put up with awkward ground
    const course = heading + pick([-1, 1]) * between(15, 50);
    const turn = make('route_turn', 'mid', along(start, course, total * between(0.4, 0.75)), start, strict);
    if (!turn) continue;
    const toTurn = survey(terrain, start, turn);
    if (strict && (toTurn.deep || toTurn.widest > 25)) continue;

    const beacon = bestOf(10, () => {
      const l = make('route_beacon', 'far', along(start, course + between(-1.5, 1.5), distance(start, turn) + between(25, 170)), start, strict);
      return l && distance(l, goal) > 45 ? l : null;
    }, l => 2 * sees(start, turn, l, [0]) + sees(start, turn, l, [0.25, 0.5, 0.75]));
    if (!beacon) continue;

    const confirm = bestOf(10, () => {
      const p = lerp(turn, goal, between(0.35, 0.75));
      const l = make('route_confirm', 'near', { x: p.x + between(-5, 5), y: p.y + between(-5, 5) }, turn, strict);
      return l && distance(l, goal) > 15 && distance(l, turn) > 20 ? l : null;
    }, l => 2 * sees(turn, l, l, [0.4, 0.7]) + 2 * (sightline(terrain, l, goal, RUINS_HEIGHT) ? 1 : 0));
    if (!confirm) continue;

    const legs = [toTurn, survey(terrain, turn, confirm.it), survey(terrain, confirm.it, goal)];
    const bend = turnBetween(bearing(start, turn), bearing(turn, goal));
    const score = beacon.rating + confirm.rating + 2 * sees(start, turn, turn, [0.75, 0.85])
      + (bend > 30 && bend < 90 ? 1 : 0)
      + (legs.every(l => l.widest < 12) ? 1 : 0)
      - (legs.some(l => l.deep) ? 4 : 0) - (legs.some(l => l.widest > 25) ? 3 : 0)
      // The small landmark is the easiest to miss: by veering off, or among trees.
      - drift(turn, confirm.it) / 8 - legs[1].forest * 2;
    if (!best || score > best.score) best = { beacon: beacon.it, turn, confirm: confirm.it, score, legs };
    if (best.score >= GOOD_ENOUGH) break;
  }
  if (!best) return null;

  // Something of the same kind as the turn, close enough to be mistaken for it
  // by anyone who didn't read carefully.
  const { beacon, turn, confirm, legs, score } = best;
  let decoy: Landmark | null = null;
  const others = Object.keys(kindOf(turn.kind).variants).filter(v => v !== turn.variant);
  for (let i = 0; i < 300 && !decoy; i++) {
    const p = along(turn, between(0, 360), between(35, 75));
    if ([start, goal, beacon, confirm].some(q => distance(p, q) < 30) || !fits(terrain, turn.kind, p.x, p.y)) continue;
    decoy = { id: 'route_decoy', kind: turn.kind, variant: pick(others), x: p.x, y: p.y, rot: facing(start, p) };
  }

  const noun = (l: Landmark) => kindOf(l.kind).noun;
  const toBeacon = compassWord(bearing(start, beacon));
  const directions = [
    sees(start, turn, beacon, [0])
      ? `From camp, look to the ${toBeacon} for ${describe(beacon)}. Walk toward it${scenery(legs[0])}.`
      : `From camp, walk ${toBeacon}${scenery(legs[0])}. The land hides it at first, but you’re making for ${describe(beacon)}.`,
    `After about ${hoursWalk(legs[0].hours)}, well short of the ${noun(beacon)}, you’ll come to ${describe(turn)}. If you reach the ${noun(beacon)}, you’ve gone too far.`,
    `From there turn ${compassWord(bearing(turn, confirm))}${scenery(legs[1])}. After ${hoursWalk(legs[1].hours)} look for ${describe(confirm)}.`,
    `The ruins are ${hoursWalk(legs[2].hours)} farther, to the ${compassWord(bearing(confirm, goal))}${scenery(legs[2])}.`,
  ];
  return { beacon, turn, confirm, decoy, score, directions, landmarks: [beacon, turn, confirm, ...(decoy ? [decoy] : [])] };
}
