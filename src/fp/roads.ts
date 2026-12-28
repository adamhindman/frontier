// The old roads: where they run. A network of ends (crossroads, road's ends)
// joined to their neighbours along the easiest ground, the same on every
// visit, worked out only near where you are. Rare: an old-country field puts
// roads in some districts and none in the wide country between. No Three.js
// or DOM.

import { createNoise2D } from 'simplex-noise';
import { randomFrom } from './landmarks';
import { METRES_PER_TILE, smoothstep, type Terrain, type TerrainSample } from './terrain';

export interface Spot { x: number; y: number }

// Where roads meet or end. dead: whether the road gives out there, where it
// isn't for the network to say: at a town's gate, or where a road from one ends.
export interface RoadEnd extends Spot { id: string; dead?: boolean }

// A ruined town a road leads from: facing is the way its gate looks, as a
// block's rot (0 is south), gate how far that is from the middle, in tiles, and
// ground how far out the ruins reach, which its road leaves before it may turn.
export interface Town extends Spot { id: string; facing: number; gate: number; ground: number }

// Ground a road goes round: a ruin, or a landmark.
export interface Disc extends Spot { r: number }

// What's there before the roads: the towns they serve, and what's in the way
// within r tiles of a spot.
export interface Surroundings { towns?: Town[]; obstacles?: (x: number, y: number, r: number) => Disc[] }

// Where three roads or more meet: the way out along each, as a spot ARM tiles off.
export interface Crossroads extends Spot { id: string; arms: Spot[] }

// A road between two ends: its line as planned, a point every few tiles, from
// `from` to `to`; and `line`, the same curve with a point about every tile,
// with how far along the road, in tiles, each of those is.
export interface Road { id: string; from: RoadEnd; to: RoadEnd; points: Spot[]; line: Spot[]; along: number[] }

export const HALF_WIDTH = 0.36;  // tiles, from the middle of a road to its edge: 4.3 m across

export const REGION = 120;       // tiles, two or three miles: at most one end in each
const MARGIN = 20;               // tiles kept clear of a region's edges
const DISTRICT = 1 / 2400;       // the old-country field's frequency, per tile
const END_CHANCE = 0.85;         // of an end in a region deep in old country
const LINK_CHANCE = 0.55;        // of a road to a neighbour alongside
const DIAGONAL_CHANCE = 0.3;     // and to one at a corner
const GRID = 4;                  // tiles, the grid roads are planned on
const WINDOW = 50;               // tiles beyond the ends a road may stray
const STEEP = 0.08;              // the grade that doubles the cost of going
const CLIFF = 0.3;               // a grade no road takes if it can help it
const FORD = 30;                 // tiles' worth of going, the cost of crossing a river
const STILL_WATER = 60;          // times the cost of going through a lake or the sea
const NARROWS = 12;              // tiles: the most open water a road crosses
const PITCH = 0.2;               // a steep pitch on a road
const MOST_PITCHES = 0.04;       // share of a road that may be steep pitches
const SCRAMBLE = 0.4;            // a grade no road has anywhere
// Towns stand on hills, so the roads down from them may be steeper.
const HILL = { pitches: 0.25, scramble: 0.5 };
const WEAR = 30;                 // tiles, about how long a well or badly kept stretch is
const FADE = 18;                 // tiles over which a road that leads nowhere gives out
export const WASHED = -0.05;     // terrain wetness past which floods have carried the stones off
const INDEX_CELL = 8;           // tiles: the grid for finding the road at a spot
const LINKS = [[1, 0], [0, 1], [1, 1], [-1, 1]]; // each pair of neighbouring regions once
const JOIN_WITHIN = 200;         // tiles: a town's road joins the network if it comes this near
const CLEAR_OF_GATE = 3.8;       // tiles straight out from a gate before a road may turn
const STUB = [50, 110];          // tiles: how far a town's road runs if there's nothing for it to join
const WELL_KEPT = 45;            // tiles from a gate over which the road goes from good to ordinary
const ARM = 8;                   // tiles out from a crossroads, where its roads should have parted
const BLOCKED = 30;              // times the cost of going over ground that's in the way

const isSea = (s: TerrainSample) => s.elev < 0.28;

export class Roads {
  // Crossings, by id, where a bridge stands because the directions speak of it.
  readonly bridges = new Set<string>();
  private ends = new Map<string, RoadEnd | null>();
  private roads = new Map<string, Road | null>();
  private district: (x: number, y: number) => number;
  private wear: (x: number, y: number) => number;
  private index = new Map<string, { road: Road; i: number }[]>(); // pieces of line by the cells they're near
  private settled = new Set<string>(); // regions whose every road is planned
  private meetings = new Map<string, { dead: boolean; crossroads: Crossroads | null }>(); // by road end
  private joins = new Map<string, { road: Road; along: number }>(); // where each town's road joins another, by town
  private towns: Road[] | null = null;
  private plans = 0;                 // roads planned so far, the slow part
  private obstacles: (x: number, y: number, r: number) => Disc[];

  constructor(private terrain: Terrain, private seed: string, private around: Surroundings = {}) {
    this.obstacles = around.obstacles ?? (() => []);
    this.wear = createNoise2D(randomFrom(`${seed}:road-wear`));
    const noise = createNoise2D(randomFrom(`${seed}:old-country`));
    this.district = (x, y) => (noise(x * DISTRICT, y * DISTRICT) + 0.5 * noise(x * DISTRICT * 2.3 + 17, y * DISTRICT * 2.3)) / 1.5;
  }

  // Every road with some of its line within radius tiles of (x, y).
  near(x: number, y: number, radius: number): Road[] {
    return [...this.network(x, y, radius), ...this.townRoads.filter(r => r.points.some(p => Math.hypot(p.x - x, p.y - y) <= radius))];
  }

  // The same, leaving out the roads from towns.
  private network(x: number, y: number, radius: number): Road[] {
    const found: Road[] = [];
    const r = Math.ceil(radius / REGION) + 1, rx0 = Math.floor(x / REGION), ry0 = Math.floor(y / REGION);
    for (let ry = ry0 - r; ry <= ry0 + r; ry++) for (let rx = rx0 - r; rx <= rx0 + r; rx++) {
      for (const [dx, dy] of LINKS) {
        const road = this.road(rx, ry, rx + dx, ry + dy);
        if (road && road.points.some(p => Math.hypot(p.x - x, p.y - y) <= radius)) found.push(road);
      }
    }
    return found;
  }

  // Plans at most one road not yet worked out within radius tiles, so it can
  // be called every frame to keep ahead of you. True once there are none left.
  prepare(x: number, y: number, radius: number): boolean {
    const r = Math.ceil(radius / REGION) + 1, rx0 = Math.floor(x / REGION), ry0 = Math.floor(y / REGION), before = this.plans;
    for (let ry = ry0 - r; ry <= ry0 + r; ry++) for (let rx = rx0 - r; rx <= rx0 + r; rx++) for (const [dx, dy] of LINKS) {
      this.road(rx, ry, rx + dx, ry + dy);
      if (this.plans > before) return false;
    }
    return true;
  }

  // The roads passing within `reach` tiles (4 at most) of a spot: how far along
  // each it is, and how far off the middle. Often more than one, where roads
  // meet or share the easy ground.
  at(x: number, y: number, reach: number): { road: Road; along: number; off: number }[] {
    // A road strays at most 30 tiles outside the two regions it joins.
    const rx = Math.floor(x / REGION), ry = Math.floor(y / REGION), key = `${rx},${ry}`;
    if (!this.settled.has(key)) {
      void this.townRoads;
      for (let j = ry - 2; j <= ry + 2; j++) for (let i = rx - 2; i <= rx + 2; i++) for (const [dx, dy] of LINKS) this.road(i, j, i + dx, j + dy);
      this.settled.add(key);
    }
    const found = new Map<Road, { road: Road; along: number; off: number }>();
    for (const { road, i } of this.index.get(`${Math.floor(x / INDEX_CELL)},${Math.floor(y / INDEX_CELL)}`) ?? []) {
      const a = road.line[i], b = road.line[i + 1], dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
      const off = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (off <= reach && off < (found.get(road)?.off ?? Infinity)) found.set(road, { road, off, along: road.along[i] + (road.along[i + 1] - road.along[i]) * t });
    }
    return [...found.values()];
  }

  // Whether another road already paves this spot of `road`. Where two share
  // the ground, the first by id does.
  isPavedBy(road: Road, x: number, y: number): boolean {
    return this.at(x, y, HALF_WIDTH).some(on => on.road.id < road.id);
  }

  // How much of a road is left so far along it: 0 nothing, 1 nearly every
  // stone. Mostly little, with good stretches here and there, above all by
  // town gates and crossroads, and nothing where it gives out at an end no
  // other road leads from.
  kept(road: Road, along: number): number {
    const row = randomFrom(`${this.seed}:${road.id}:wear`)() * 1000, length = road.along[road.along.length - 1];
    const n = this.wear(along / WEAR, row) * 0.75 + this.wear(along / WEAR * 3.7, row + 50) * 0.25;
    // Long stretches of traces, a worn bed and a few kerb stones, between the good and the gone.
    // Kept just above where trees are kept off (`clears`), so they stay open.
    let kept = 0.18 * smoothstep(-0.7, -0.45, n) + 0.82 * smoothstep(-0.15, 0.4, n);
    const atLeast = (least: number, off: number, good: number, gone: number) => { kept = Math.max(kept, least * (1 - smoothstep(good, gone, off))); };
    if (this.towns?.includes(road)) atLeast(0.75, along, 12, WELL_KEPT);
    for (const end of [along < ARM * 3 ? road.from : null, length - along < ARM * 3 ? road.to : null]) {
      const off = end === road.from ? along : length - along;
      if (end && end.dead === undefined && this.meeting(end).crossroads) atLeast(0.5, off, ARM, ARM * 3);
      if (end?.id.startsWith('join_')) atLeast(0.5, off, ARM, ARM * 3);
    }
    for (const join of this.joins.values()) if (join.road === road) atLeast(0.5, Math.abs(along - join.along), ARM, ARM * 3);
    if (along < FADE && this.isDeadEnd(road.from)) kept *= smoothstep(0, FADE, along);
    if (length - along < FADE && this.isDeadEnd(road.to)) kept *= smoothstep(0, FADE, length - along);
    return kept;
  }

  // Where three roads or more meet within radius tiles, each with its own way out.
  crossroads(x: number, y: number, radius: number): Crossroads[] {
    const found = new Map<string, Crossroads>();
    const keep = (c: Crossroads | null) => { if (c && Math.hypot(c.x - x, c.y - y) <= radius) found.set(c.id, c); };
    for (const road of this.near(x, y, radius)) for (const end of [road.from, road.to]) if (end.dead === undefined) keep(this.meeting(end).crossroads);
    for (const road of this.townRoads) {
      const join = this.joins.get(road.id);
      if (!join) continue;
      const arms = [spotAlong(join.road, join.along - ARM), spotAlong(join.road, join.along + ARM), spotAlong(road, road.along[road.along.length - 1] - ARM)];
      if (parted(arms).length === 3) keep({ id: road.to.id, x: road.to.x, y: road.to.y, arms });
    }
    return [...found.values()];
  }

  // Where a road gives out, within radius tiles, and that road.
  deadEnds(x: number, y: number, radius: number): { end: RoadEnd; road: Road }[] {
    return this.near(x, y, radius).flatMap(road => [road.from, road.to].filter(end => Math.hypot(end.x - x, end.y - y) <= radius && this.isDeadEnd(end)).map(end => ({ end, road })));
  }

  // Whether a road runs within r tiles of a spot.
  passes(x: number, y: number, r: number): boolean {
    return this.near(x, y, r + GRID * 2).some(road => road.line.some(p => Math.hypot(p.x - x, p.y - y) < r));
  }

  // Plans at most one of the roads passes() would need. True once there are none left.
  preparePasses(x: number, y: number, r: number): boolean { return this.prepare(x, y, r + GRID * 2); }

  // The road from a town's gate, if it has one.
  townRoad(id: string): Road | null { return this.townRoads.find(r => r.id === `road_town_${id}`) ?? null; }

  // How much is left of the road underfoot, 0 if you're not on one.
  underfoot(x: number, y: number): number {
    const on = this.at(x, y, HALF_WIDTH);
    return on.length && this.terrain.sample(x, y).wet < WASHED ? Math.max(...on.map(o => this.kept(o.road, o.along))) : 0;
  }

  // Whether trees should be kept off: the road and a little each side, where
  // enough of it is left. Where it's nearly gone the woods have taken it back.
  clears(x: number, y: number): boolean {
    return this.at(x, y, HALF_WIDTH + 0.2).some(on => this.kept(on.road, on.along) > 0.15);
  }

  // How much can grow at a spot, 0 to 1: less on a road the more of it is left,
  // though grass always finds its way up between the stones here and there.
  growth(x: number, y: number): number {
    const on = this.at(x, y, HALF_WIDTH);
    return on.length ? 1 - Math.min(0.88, 1.6 * Math.max(...on.map(o => this.kept(o.road, o.along)))) : 1;
  }

  private isDeadEnd(end: RoadEnd): boolean { return end.dead ?? this.meeting(end).dead; }

  // What comes together at an end of the network.
  private meeting(end: RoadEnd) {
    let meeting = this.meetings.get(end.id);
    if (!meeting) {
      const rx = Math.floor(end.x / REGION), ry = Math.floor(end.y / REGION);
      const roads = LINKS.flatMap(([dx, dy]) => [this.road(rx, ry, rx + dx, ry + dy), this.road(rx - dx, ry - dy, rx, ry)]).filter(r => r !== null);
      const arms = parted(roads.map(r => spotAlong(r, r.from.id === end.id ? ARM : r.along[r.along.length - 1] - ARM)));
      this.meetings.set(end.id, meeting = { dead: roads.length < 2, crossroads: arms.length > 2 ? { id: end.id, x: end.x, y: end.y, arms } : null });
    }
    return meeting;
  }

  // The roads from towns' gates, all planned together the first time any road
  // is asked for, so it makes no difference what was looked at first.
  private get townRoads(): Road[] {
    if (!this.towns) {
      this.towns = [];
      const towns: Road[] = [];
      for (const town of this.around.towns ?? []) { const road = this.fromGate(town); if (road) towns.push(road); }
      this.towns.push(...towns);
    }
    return this.towns;
  }

  // A road from the middle of a town out of its gate, to the nearest other road
  // or, with none about, off into the country until it gives out.
  private fromGate(town: Town): Road | null {
    const out = (d: number) => ({ x: town.x + Math.sin(town.facing) * d, y: town.y + Math.cos(town.facing) * d });
    const id = `road_town_${town.id}`, start = out(Math.max(town.gate + CLEAR_OF_GATE, town.ground + 0.95)), from = { id: `gate_${town.id}`, ...out(0.4), dead: false };
    const build = (to: RoadEnd): Road | null => {
      const way = plan(this.terrain, start, to, this.obstacles, HILL);
      if (!way) return null;
      const points = [{ x: from.x, y: from.y }, out(town.gate), ...way], road = { id, from, to, points, ...curve(points) };
      this.addToIndex(road);
      return road;
    };
    // The nearest spot on each road near enough, clear of its ends and of water.
    const joins = this.network(start.x, start.y, JOIN_WITHIN).map(road => {
      const length = road.along[road.along.length - 1];
      let best = { road, along: 0, x: 0, y: 0, d: Infinity };
      road.line.forEach((p, i) => {
        const d = Math.hypot(p.x - start.x, p.y - start.y), along = road.along[i];
        if (d < best.d && along > FADE * 1.5 && length - along > FADE * 1.5 && this.terrain.sample(p.x, p.y).wet < -0.2) best = { road, along, x: p.x, y: p.y, d };
      });
      return best;
    }).filter(j => j.d <= JOIN_WITHIN && j.d > ARM * 2).sort((a, b) => a.d - b.d);
    for (const { road, along, x, y } of joins.slice(0, 4)) {
      const built = build({ id: `join_${town.id}`, x, y, dead: false });
      if (built) { this.joins.set(id, { road, along }); return built; }
    }
    const rand = randomFrom(`${this.seed}:${id}`);
    const TRIES = 60; // farther round, and not so far, the longer nothing will do
    for (let i = 0; i < TRIES; i++) {
      const a = town.facing + (rand() - 0.5) * (1 + i / 8), d = (STUB[0] + rand() * (STUB[1] - STUB[0])) * (1 - i / TRIES / 2);
      const x = start.x + Math.sin(a) * d, y = start.y + Math.cos(a) * d;
      const built = this.isGoodGround(x, y) && build({ id: `stub_${town.id}`, x, y, dead: true });
      if (built) return built;
    }
    return null;
  }

  // How much a region is old country: 0 none, 1 thick with roads.
  oldCountry(x: number, y: number): number { return smoothstep(0.05, 0.45, this.district(x, y)); }

  // The end in a region, if it has one.
  end(rx: number, ry: number): RoadEnd | null {
    const id = `road_end_${rx}_${ry}`;
    let end = this.ends.get(id);
    if (end !== undefined) return end;
    end = null;
    const rand = randomFrom(`${this.seed}:${id}`);
    const cx = (rx + 0.5) * REGION, cy = (ry + 0.5) * REGION;
    if (rand() < END_CHANCE * this.oldCountry(cx, cy)) {
      for (let i = 0; i < 12 && !end; i++) {
        const x = rx * REGION + MARGIN + rand() * (REGION - 2 * MARGIN), y = ry * REGION + MARGIN + rand() * (REGION - 2 * MARGIN);
        if (this.isGoodGround(x, y)) end = { id, x: Math.round(x), y: Math.round(y) };
      }
    }
    this.ends.set(id, end);
    return end;
  }

  // Dry, not too steep, below the mountains.
  private isGoodGround(x: number, y: number): boolean {
    const t = this.terrain, s = t.sample(x, y);
    if (s.wet > -0.02 || isSea(s) || this.obstacles(x, y, GRID).length) return false;
    const grade = Math.max(...[[3, 0], [0, 3], [-3, 0], [0, -3]].map(([dx, dy]) =>
      Math.abs(t.sample(x + dx, y + dy).height - s.height) / (3 * METRES_PER_TILE)));
    return grade < STEEP * 1.5 && s.elev < 0.7;
  }

  private road(ax: number, ay: number, bx: number, by: number): Road | null {
    const id = `road_${ax}_${ay}_${bx}_${by}`;
    let road = this.roads.get(id);
    if (road !== undefined) return road;
    road = null;
    const from = this.end(ax, ay), to = from && this.end(bx, by);
    const chance = ax !== bx && ay !== by ? DIAGONAL_CHANCE : LINK_CHANCE;
    if (from && to && randomFrom(`${this.seed}:${id}`)() < chance) {
      this.plans++;
      const points = plan(this.terrain, from, to, this.obstacles);
      if (points) this.addToIndex(road = { id, from, to, points, ...curve(points) });
    }
    this.roads.set(id, road);
    return road;
  }

  private addToIndex(road: Road) {
    const REACH = 4; // tiles either side, the most at() looks: as far as anything beside a road reaches (roadside.ts)
    for (let i = 0; i + 1 < road.line.length; i++) {
      const a = road.line[i], b = road.line[i + 1], cell = (v: number) => Math.floor(v / INDEX_CELL);
      for (let cy = cell(Math.min(a.y, b.y) - REACH); cy <= cell(Math.max(a.y, b.y) + REACH); cy++) {
        for (let cx = cell(Math.min(a.x, b.x) - REACH); cx <= cell(Math.max(a.x, b.x) + REACH); cx++) {
          const key = `${cx},${cy}`, pieces = this.index.get(key);
          if (pieces) pieces.push({ road, i }); else this.index.set(key, [{ road, i }]);
        }
      }
    }
  }
}

// Of spots out along several roads, those not on top of one already counted.
const parted = (arms: Spot[]) => arms.filter((a, i) => !arms.slice(0, i).some(b => Math.hypot(a.x - b.x, a.y - b.y) < ARM / 2));

// A smooth curve through points (Catmull-Rom), a point about every tile, and
// how far along each is.
function curve(points: Spot[]): { line: Spot[]; along: number[] } {
  const line: Spot[] = [points[0]];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.y - b.y)));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const through = (p: number, q: number, r: number, s: number) =>
        q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
      line.push({ x: through(a.x, b.x, c.x, d.x), y: through(a.y, b.y, c.y, d.y) });
    }
  }
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  return { line, along };
}

// The spot so far along a road, and the way it runs there (a unit vector).
export function spotAlong(road: Road, along: number): Spot & { dx: number; dy: number } {
  const { line, along: marks } = road;
  let lo = 0, hi = marks.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (marks[mid] <= along) lo = mid; else hi = mid - 1; }
  const t = Math.max(0, Math.min(1, (along - marks[lo]) / (marks[lo + 1] - marks[lo] || 1)));
  // The way eases from one piece of line to the next, so nothing kinks.
  const way = (i: number) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return [(q.x - p.x) / len, (q.y - p.y) / len];
  };
  const [ax, ay] = way(lo), [bx, by] = way(lo + 1);
  const dx = ax + (bx - ax) * t, dy = ay + (by - ay) * t, len = Math.hypot(dx, dy) || 1;
  return { x: line[lo].x + (line[lo + 1].x - line[lo].x) * t, y: line[lo].y + (line[lo + 1].y - line[lo].y) * t, dx: dx / len, dy: dy / len };
}

// The easiest way from a to b on a grid: least effort, counting slopes,
// rivers and still water. Smoothed so it doesn't zigzag. Null if there's no
// way short of swimming the sea, or of going over something in the way.
export function plan(terrain: Terrain, a: Spot, b: Spot, obstacles: (x: number, y: number, r: number) => Disc[] = () => [],
  steepest = { pitches: MOST_PITCHES, scramble: SCRAMBLE }): Spot[] | null {
  const x0 = Math.min(a.x, b.x) - WINDOW, y0 = Math.min(a.y, b.y) - WINDOW;
  const w = Math.ceil((Math.max(a.x, b.x) + WINDOW - x0) / GRID) + 1, h = Math.ceil((Math.max(a.y, b.y) + WINDOW - y0) / GRID) + 1;
  const n = w * h, at = (i: number) => ({ x: x0 + (i % w) * GRID, y: y0 + Math.floor(i / w) * GRID });
  // What each cell is: its height, and whether it's river, still water or land.
  // Looked at only as the search comes to it, as it never comes to over half of
  // them, and looking at the land is nearly all the work.
  const UNSEEN = 3;
  const height = new Float32Array(n), water = new Uint8Array(n).fill(UNSEEN); // 0 land, 1 river, 2 lake or sea
  const look = (i: number) => {
    const { x, y } = at(i), s = terrain.sample(x, y);
    height[i] = s.height;
    water[i] = 0;
    if (s.wet > 0 || isSea(s)) {
      const f = terrain.flow(x, y);
      water[i] = f.x || f.y ? 1 : 2;
    }
  };
  // Ground that's in the way, with room for the line to be smoothed.
  const discs = obstacles((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(w, h) * GRID / 2), blocked = new Uint8Array(n);
  for (const { x, y, r } of discs) {
    const reach = r + GRID * 0.6;
    for (let iy = Math.max(0, Math.ceil((y - reach - y0) / GRID)); iy < h && y0 + iy * GRID <= y + reach; iy++) {
      for (let ix = Math.max(0, Math.ceil((x - reach - x0) / GRID)); ix < w && x0 + ix * GRID <= x + reach; ix++) {
        if (Math.hypot(x0 + ix * GRID - x, y0 + iy * GRID - y) < reach) blocked[iy * w + ix] = 1;
      }
    }
  }
  const cell = (p: Spot) => Math.round((p.y - y0) / GRID) * w + Math.round((p.x - x0) / GRID);
  const start = cell(a), goal = cell(b), gx = goal % w, gy = Math.floor(goal / w);
  const cost = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1);
  const heap = new Heap();
  cost[start] = 0;
  look(start);
  heap.push(start, 0);
  while (heap.size) {
    const i = heap.pop();
    if (i === goal) break;
    const ix = i % w, iy = Math.floor(i / w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const jx = ix + dx, jy = iy + dy;
      if (jx < 0 || jy < 0 || jx >= w || jy >= h) continue;
      const j = jy * w + jx, d = Math.hypot(dx, dy) * GRID;
      if (water[j] === UNSEEN) look(j);
      const grade = Math.abs(height[j] - height[i]) / (d * METRES_PER_TILE);
      let step = d * (1 + (grade / STEEP) ** 2);
      if (grade > CLIFF) step *= 20;
      if (blocked[j]) step *= BLOCKED;
      if (water[j] === 2) step *= STILL_WATER;
      else if (water[j] === 1) step += water[i] === 1 ? d * 2 : FORD; // into a river, and on through it
      const c = cost[i] + step;
      if (c < cost[j]) {
        cost[j] = c;
        came[j] = i;
        heap.push(j, c + Math.hypot(jx - gx, jy - gy) * GRID);
      }
    }
  }
  if (!Number.isFinite(cost[goal]) || cost[goal] > Math.hypot(b.x - a.x, b.y - a.y) * STILL_WATER) return null;
  const cells: number[] = [];
  for (let i = goal; i !== -1; i = came[i]) cells.push(i);
  // No road across open water wider than a narrow neck of a lake, nor any
  // longer stretch of water at all, where a river broadens into a lake.
  let still = 0, wet = 0;
  for (const i of cells) {
    still = water[i] === 2 ? still + 1 : 0;
    wet = water[i] ? wet + 1 : 0;
    if (still * GRID > NARROWS || wet * GRID > NARROWS * 1.7) return null;
  }
  const line = cells.reverse().map(at);
  line[0] = { x: a.x, y: a.y };
  line[line.length - 1] = { x: b.x, y: b.y };
  const road = smooth(line);
  if (road.some(p => discs.some(d => Math.hypot(p.x - d.x, p.y - d.y) < d.r))) return null;
  // Nobody built a road where every way is a scramble.
  let pitches = 0;
  for (let k = 1; k < road.length; k++) {
    const p = road[k - 1], q = road[k];
    const grade = Math.abs(terrain.sample(q.x, q.y).height - terrain.sample(p.x, p.y).height) / (Math.hypot(q.x - p.x, q.y - p.y) * METRES_PER_TILE);
    if (grade > steepest.scramble) return null;
    if (grade > PITCH) pitches++;
  }
  return pitches > road.length * steepest.pitches ? null : road;
}

// Eases the corners of a grid path: each point drawn towards its neighbours,
// a few times over, the ends left where they are.
function smooth(line: Spot[]): Spot[] {
  let pts = line;
  for (let pass = 0; pass < 4; pass++) {
    pts = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p
      : { x: (pts[i - 1].x + 2 * p.x + pts[i + 1].x) / 4, y: (pts[i - 1].y + 2 * p.y + pts[i + 1].y) / 4 });
  }
  return pts;
}

// A binary heap of indices by priority, least first.
class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() { return this.items.length; }
  push(item: number, key: number) {
    const { items, keys } = this;
    let i = items.length;
    items.push(item); keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      items[i] = items[p]; keys[i] = keys[p];
      i = p;
    }
    items[i] = item; keys[i] = key;
  }
  pop(): number {
    const { items, keys } = this;
    const top = items[0], item = items.pop()!, key = keys.pop()!;
    if (items.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= items.length) break;
        if (c + 1 < items.length && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        items[i] = items[c]; keys[i] = keys[c];
        i = c;
      }
      items[i] = item; keys[i] = key;
    }
    return top;
  }
}
