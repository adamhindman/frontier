// What else is left by the old roads: cairns on the rises they cross, now and
// then a niche cut for offerings, the footings of buildings that stood by
// them, most of all near where roads meet and outside towns, and way stations,
// walled yards where travellers put up: by most crossroads that have no ruin
// near, and now and then anywhere else. Worked out stretch by stretch from the
// road alone, the same every time, and never saved. None of it is named in
// directions, so none of it may look like a landmark (roadsideShapes.ts). No
// Three.js or DOM.

import { randomFrom } from './landmarks';
import { HALF_WIDTH, WASHED, spotAlong, type Crossroads, type Road, type Roads, type Spot } from './roads';
import type { Terrain } from './terrain';

export const STRETCH = 8;      // tiles of road in each stretch, at most one thing beside each

export type RoadsideKind = 'cairn' | 'niche' | 'footings' | 'station';
// Each kind's variants; how far its middle stands from the middle of the road,
// in tiles; how far it spreads about that, in tiles; and how far the ground
// under it may rise and fall, in metres.
export const ROADSIDE: Record<RoadsideKind, { variants: readonly string[]; off: number; r: number; level: number }> = {
  cairn:    { variants: ['upright', 'leaning', 'tumbled'], off: 1.1, r: 0.3, level: 1 },
  niche:    { variants: ['whole', 'broken'], off: 0.95, r: 0.3, level: 0.9 },
  footings: { variants: ['room', 'rooms', 'columns'], off: 1.9, r: 0.7, level: 1.5 },
  station:  { variants: ['yard', 'court', 'tumbled'], off: 2.05, r: 1.45, level: 2 },
};
export const LOOKS = 3;        // how many ways each variant is built, so neighbours differ

const CREST_CAIRN = 0.6;       // chance of a cairn where the road tops a rise
const CREST_RISE = 1.5;        // metres the road climbs to the top of a rise, from either side
const CREST_REACH = 12;        // tiles along the road either way, to judge a rise by
const CAIRN = 0.02;            // chances in any other stretch
const NICHE = 0.02;
const FOOTINGS = 0.01;
const STATION = 0.01;
const GATHERED = 0.25;        // chance of footings in a stretch near a crossroads or a town's gate
const GATHER_WITHIN = 30;      // tiles: how near
const AT_CROSSROADS = 0.85;    // chance of a way station by a crossroads with no ruin near
const RUIN_WITHIN = 30;        // tiles from a crossroads: a ruin this near takes the place of a station
const STATION_OUT = [6, 10];   // tiles along a road from a crossroads to the station by it
const STATIONS_APART = 40;     // tiles: none out on the road this near a crossroads, which has its own
const CLEAR_OF_ENDS = 6;       // tiles from a road's end, where a milestone may stand
const REACH = 4;               // tiles: the furthest Roads.at() looks from a road

export interface RoadsidePiece {
  id: string; kind: RoadsideKind; variant: string; look: number;
  x: number; y: number;        // tiles
  rot: number;                 // turned to face the road
}

// A station by a crossroads, and the stretch of road it's drawn with.
interface ByCrossroads { piece: RoadsidePiece; road: string; k: number }

const lengthOf = (road: Road) => road.along[road.along.length - 1];
export const stretchesOf = (road: Road) => Math.max(1, Math.round(lengthOf(road) / STRETCH));
const stretchAt = (road: Road, along: number) => Math.min(stretchesOf(road) - 1, Math.floor(along / lengthOf(road) * stretchesOf(road)));

export class Roadside {
  private pieces = new Map<string, RoadsidePiece | null>();
  private stations = new Map<string, ByCrossroads | null>(); // by crossroads

  // isClear says whether anything else (ruins, landmarks, villages) keeps a
  // spot r tiles about (x, y) free; hasRuin whether a ruin stands within
  // `within` tiles of one.
  constructor(
    private terrain: Terrain, private roads: Roads, private seed: string,
    private isClear: (x: number, y: number, r: number) => boolean = () => true,
    private hasRuin: (x: number, y: number, within: number) => boolean = () => false,
  ) {}

  // What stands beside the k-th stretch of a road, if anything.
  piece(road: Road, k: number): RoadsidePiece | null {
    const key = `${road.id}:${k}`;
    let piece = this.pieces.get(key);
    if (piece === undefined) this.pieces.set(key, piece = this.place(road, k));
    return piece;
  }

  // Whether anything beside a road stands within margin tiles of a spot, for
  // trees and the like to keep off.
  covers(x: number, y: number, margin = 0): boolean {
    for (const { road, along } of this.roads.at(x, y, Math.min(REACH, Math.max(...Object.values(ROADSIDE).map(k => k.off + k.r)) + margin))) {
      const n = stretchesOf(road), k = stretchAt(road, along);
      for (let i = Math.max(0, k - 1); i <= Math.min(n - 1, k + 1); i++) {
        const p = this.piece(road, i);
        if (p && Math.hypot(p.x - x, p.y - y) < ROADSIDE[p.kind].r + margin) return true;
      }
    }
    return false;
  }

  private place(road: Road, k: number): RoadsidePiece | null {
    const length = lengthOf(road), n = stretchesOf(road), from = length * k / n, to = length * (k + 1) / n, mid = (from + to) / 2;
    // The station by a crossroads at either end, if it stands in this stretch.
    for (const end of [road.from, road.to]) {
      if ((end === road.from ? mid : length - mid) > STATION_OUT[1] + STRETCH) continue;
      for (const c of this.roads.crossroads(end.x, end.y, 1)) {
        const s = this.byCrossroads(c);
        if (s?.road === road.id && s.k === k) return s.piece;
      }
    }

    const rand = randomFrom(`${this.seed}:${road.id}:roadside:${k}`);
    const roll = rand(), shift = rand(), side = rand() < 0.5 ? -1 : 1, which = rand(), look = Math.floor(rand() * LOOKS);
    const centre = spotAlong(road, mid), kept = this.roads.kept(road, mid);
    // Where the road's quite gone, or shares the ground with another, which has the say.
    if (kept < 0.05 || this.roads.isPavedBy(road, centre.x, centre.y)) return null;
    if (mid < CLEAR_OF_ENDS || length - mid < CLEAR_OF_ENDS) return null;

    // Whether the road tops a rise is worked out only if it would make a difference.
    const showing = 0.35 + 0.65 * kept;
    const station = STATION * showing, footings = (this.isGathered(road, mid) ? GATHERED : FOOTINGS) * showing, niche = NICHE * showing;
    const cairn = roll - station - footings - niche;
    let crest = false;
    const kind: RoadsideKind | null = roll < station ? 'station' : roll < station + footings ? 'footings' : roll < station + footings + niche ? 'niche'
      : cairn < CREST_CAIRN * showing && ((crest = this.isCrest(road, mid)) || cairn < CAIRN * showing) ? 'cairn' : null;
    if (!kind) return null;

    // On a rise, right at the top; otherwise anywhere along the stretch.
    const along = kind === 'cairn' && crest ? mid : from + (to - from) * (0.2 + 0.6 * shift);
    const piece = this.stand(road, along, side, kind, which, look, `roadside:${road.id}:${k}`);
    if (!piece) return null;
    // Out on the road, a station keeps away from crossroads, which have their
    // own; and nothing may stand on the ground of one of theirs.
    if (kind === 'station' && this.roads.crossroads(piece.x, piece.y, STATIONS_APART).length) return null;
    const { off, r } = ROADSIDE.station, theirs = STATION_OUT[1] + off + r + ROADSIDE[kind].r + 1;
    if (this.roads.crossroads(piece.x, piece.y, theirs).some(c => {
      const s = this.byCrossroads(c)?.piece;
      return s && Math.hypot(s.x - piece.x, s.y - piece.y) < r + ROADSIDE[kind].r + 0.3;
    })) return null;
    return piece;
  }

  // What stands `along` a road on one side, if the ground will take it.
  private stand(road: Road, along: number, side: number, kind: RoadsideKind, which: number, look: number, id: string): RoadsidePiece | null {
    const p = spotAlong(road, along), { off, r, level } = ROADSIDE[kind];
    const x = p.x - p.dy * side * off, y = p.y + p.dx * side * off;
    if (!this.suits(x, y, r, level) || this.roads.at(x, y, r + HALF_WIDTH + 0.15).length || !this.isClear(x, y, r)) return null;
    // Clear of the ends of every road about, crossroads and all, where milestones stand.
    if (this.roads.crossroads(x, y, CLEAR_OF_ENDS).length || this.roads.deadEnds(x, y, CLEAR_OF_ENDS).length) return null;
    return { id, kind, variant: this.variant(kind, this.roads.kept(road, along), which), look, x, y, rot: Math.atan2(p.x - x, p.y - y) };
  }

  // The way station by a crossroads, if it has one: most have, where no ruin
  // stands near.
  private byCrossroads(c: Crossroads): ByCrossroads | null {
    let s = this.stations.get(c.id);
    if (s === undefined) this.stations.set(c.id, s = this.stationBy(c));
    return s;
  }

  private stationBy(c: Crossroads): ByCrossroads | null {
    const rand = randomFrom(`${this.seed}:${c.id}:station`);
    if (rand() >= AT_CROSSROADS || this.hasRuin(c.x, c.y, RUIN_WITHIN)) return null;
    const which = rand(), look = Math.floor(rand() * LOOKS);
    // A little way out along any road that ends there, on either side, tried in an order of its own.
    const atStart = (road: Road) => Math.hypot(road.from.x - c.x, road.from.y - c.y) < 1;
    const tries = this.roads.near(c.x, c.y, 2).filter(road => atStart(road) || Math.hypot(road.to.x - c.x, road.to.y - c.y) < 1)
      .sort((a, b) => a.id < b.id ? -1 : 1)
      .flatMap(road => [-1, 1].map(side => ({ road, side, out: STATION_OUT[0] + rand() * (STATION_OUT[1] - STATION_OUT[0]), order: rand() })))
      .sort((a, b) => a.order - b.order);
    for (const { road, side, out } of tries) {
      const along = atStart(road) ? out : lengthOf(road) - out;
      if (along < 0 || along > lengthOf(road)) continue;
      const piece = this.stand(road, along, side, 'station', which, look, `roadside:station:${c.id}`);
      if (piece) return { piece, road: road.id, k: stretchAt(road, along) };
    }
    return null;
  }

  // More broken where less of the road is left.
  private variant(kind: RoadsideKind, kept: number, which: number): string {
    const worn = 1 - kept;
    switch (kind) {
      case 'cairn': return which < 0.55 * worn ? 'tumbled' : which < 0.55 * worn + 0.3 ? 'leaning' : 'upright';
      case 'niche': return which < 0.25 + 0.5 * worn ? 'broken' : 'whole';
      case 'footings': return ROADSIDE.footings.variants[Math.floor(which * ROADSIDE.footings.variants.length)];
      case 'station': {
        const tumbled = 0.15 + 0.5 * worn;
        return which < tumbled ? 'tumbled' : which < (1 + tumbled) / 2 ? 'yard' : 'court';
      }
    }
  }

  // Whether the road tops a rise here, climbing to it from both sides.
  private isCrest(road: Road, along: number): boolean {
    const length = lengthOf(road);
    if (along < CREST_REACH || length - along < CREST_REACH) return false;
    const h = (a: number) => { const p = spotAlong(road, a); return this.terrain.sample(p.x, p.y).height; };
    const top = h(along);
    return [-STRETCH * 0.6, STRETCH * 0.6].every(d => h(along + d) <= top)
      && [-CREST_REACH, CREST_REACH].every(d => top - h(along + d) >= CREST_RISE);
  }

  // Near a crossroads at either end of the road, or the gate of a town it leads from.
  private isGathered(road: Road, along: number): boolean {
    const length = lengthOf(road);
    if (road.id.startsWith('road_town_') && along < GATHER_WITHIN) return true;
    const ends: Spot[] = [...along < GATHER_WITHIN ? [road.from] : [], ...length - along < GATHER_WITHIN ? [road.to] : []];
    return ends.some(end => this.roads.crossroads(end.x, end.y, 1).length > 0);
  }

  // Dry, and level enough, all over.
  private suits(x: number, y: number, r: number, level: number): boolean {
    const spots = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dy]) => this.terrain.sample(x + dx, y + dy));
    const heights = spots.map(s => s.height);
    return spots.every(s => s.wet < WASHED) && Math.max(...heights) - Math.min(...heights) <= level;
  }
}
