// Rare sights in the land itself: flower meadows, groves of giant trees, mesas,
// waterfalls and the like. Nothing on screen explains them, though the directions
// may use one as a stop (`WAYMARKS`, and features.ts). Each kind has a rule for
// the land it needs, and where two of any kind would be too near each other only
// one stands, so that you meet about one in every two stages at most
// (wonders.test.ts). They depend on nothing but the land, the seed, the routes
// and what `avoid` keeps them off, so they're never saved.
// No Three.js here: their shapes are in wonderShapes.ts and wonderModels.ts
// shows them. Tiles, Y south; heights in metres.

import type { Biome } from '../biomes';
import { randomFrom } from './landmarks';
import { turn } from './solids';
import { METRES_PER_TILE as M, smoothstep, type Terrain, type TerrainSample } from './terrain';

export type WonderKind = 'meadow' | 'giants' | 'mesas' | 'hoodoos' | 'arch' | 'tors' | 'columns' | 'stacks' | 'falls' | 'whale' | 'mammoths';

// One model of a wonder, on its own ground. shape and variant are wonderShapes.ts's.
export interface Piece { shape: ShapeId; variant: number; x: number; y: number; rot: number; size: number }
export type ShapeId = 'giant' | 'hollow' | 'log' | 'mesa' | 'butte' | 'hoodoo' | 'arch' | 'tor' | 'columns' | 'stack' | 'falls' | 'redstone' | 'boulder' | 'prism'
  | 'whaleskull' | 'whalechest' | 'whalefin' | 'whalejoint' | 'mammoth' | 'mammothskull' | 'tusk' | 'bone' | 'bonehut';

export interface Wonder{ id: string; kind: WonderKind; x: number; y: number; rot: number; variant: number }

interface Spot { x: number; y: number; rot?: number; variant?: number }
type LandView = Pick<Terrain, 'sample' | 'biomeOf'>;
interface Rule {
  words: string;   // how it looks, as a find
  radius: number;  // tiles of ground it takes up
  notice: number;  // tiles from which you'd notice it
  share: number;   // how often it's what stands where others could too
  height: number;  // metres
  tries?: number;  // how many of a cell's likeliest spots are looked at closely, if not TRIES
  suits(s: TerrainSample, biome: Biome): number;           // how well this ground suits it, 0 for not at all
  settle(land: LandView, x: number, y: number): Spot | null; // where exactly it stands, once it's looked at closely
}

const ring = (x: number, y: number, r: number, n = 8) =>
  Array.from({ length: n }, (_, i) => ({ x: x + Math.cos(i / n * Math.PI * 2) * r, y: y + Math.sin(i / n * Math.PI * 2) * r }));

// How far the ground within r tiles strays from level, in metres, or Infinity if any of it's wet.
function unevenness(land: LandView, x: number, y: number, r: number): number {
  let lo = Infinity, hi = -Infinity;
  for (const p of [{ x, y }, ...ring(x, y, r / 2), ...ring(x, y, r, 12)]) {
    const s = land.sample(p.x, p.y);
    if (s.wet > -0.15) return Infinity;
    lo = Math.min(lo, s.height); hi = Math.max(hi, s.height);
  }
  return hi - lo;
}
const shareOf = (land: LandView, x: number, y: number, r: number, is: (b: Biome) => boolean) => {
  const spots = [...ring(x, y, r / 2), ...ring(x, y, r, 12)];
  return spots.filter(p => is(land.biomeOf(land.sample(p.x, p.y)))).length / spots.length;
};
const level = (r: number, most: number) => (land: LandView, x: number, y: number): Spot | null => unevenness(land, x, y, r) <= most ? { x, y } : null;
const isUpland = (b: Biome) => b === 'hills' || b === 'plains' || b === 'desert';
const dryness = (s: TerrainSample, b: Biome, below: number) => isUpland(b) && s.moist < below && s.elev > 0.45 && s.elev < 0.65 ? 0.3 + (below - s.moist) * 5 : 0;

// The cliff a waterfall comes over: its radius, and how high each variant is. Its back is sunk in the hillside.
export const FALLS = { radius: 21, heights: [16, 20, 24], reach: 3.2 }; // reach: metres past the cliff's edge that the water lands

// The cliff of columns: how high each variant is, how far it comes out from its middle and goes back into the mountain, and half its width, in metres.
export const COLUMNS = { heights: [12, 15, 19], front: 12, back: 13, half: 19 };

// The sea behind the stacks, as you see them from the nearest shore: no land for `far` tiles, over an angle of
// `wide`, by which the haze has begun to hide what there is. That shore is within `shore` tiles, and rises `rise` metres.
export const OPEN_SEA = { far: 250, wide: Math.PI / 3, shore: 30, rise: 2.5 };

export const WONDERS: Record<WonderKind, Rule> = {
  meadow: {
    words: 'a meadow full of flowers', radius: 17, notice: 45, share: 1, height: 1,
    suits: (s, b) => b === 'plains' && s.moist > 0.4 && s.elev > 0.44 ? 0.4 + (s.moist - 0.4) * 4 : 0,
    settle: (land, x, y) => unevenness(land, x, y, 15) < 22 && shareOf(land, x, y, 14, b => b === 'plains') > 0.85 ? { x, y } : null,
  },
  giants: {
    words: 'a grove of giant trees', radius: 23, notice: 110, share: 1, height: 58,
    suits: (s, b) => b === 'forest' && s.moist > 0.65 && s.elev > 0.44 && s.elev < 0.6 ? 0.3 + (s.moist - 0.65) * 6 : 0,
    settle: (land, x, y) => unevenness(land, x, y, 20) < 32 && shareOf(land, x, y, 22, b => b === 'forest') > 0.9 ? { x, y } : null,
  },
  mesas: {
    words: 'a flat-topped mesa', radius: 30, notice: 220, share: 1.6, height: 32,
    suits: (s, b) => dryness(s, b, 0.34), settle: level(12, 13),
  },
  hoodoos: {
    words: 'a crowd of banded stone pillars', radius: 7, notice: 60, share: 0.8, height: 14,
    suits: (s, b) => dryness(s, b, 0.34), settle: level(7, 9),
  },
  arch: {
    words: 'a natural arch of red rock', radius: 6, notice: 80, share: 0.7, height: 19,
    suits: (s, b) => dryness(s, b, 0.36), settle: level(4, 5),
  },
  tors: {
    words: 'great weathered boulders, piled one on another', radius: 7, notice: 60, share: 0.7, height: 11,
    suits: (s, b) => b === 'hills' && s.moist > 0.36 ? 0.5 : 0,
    // On a rise, from the best ground close by.
    settle(land, x, y) {
      for (const step of [6, 3, 1]) for (let i = 0; i < 8; i++) {
        const best = ring(x, y, step).reduce((a, p) => land.sample(p.x, p.y).height > land.sample(a.x, a.y).height ? p : a, { x, y });
        if (best.x === x && best.y === y) break;
        ({ x, y } = best);
      }
      const top = land.sample(x, y);
      return land.biomeOf(top) === 'hills' && ring(x, y, 14).every(p => land.sample(p.x, p.y).height < top.height - 3) && unevenness(land, x, y, 4) < 9 ? { x, y } : null;
    },
  },
  columns: {
    words: 'a cliff of six-sided stone columns', radius: 5, notice: 80, share: 0.25, height: 16,
    suits: (s, b) => b === 'mountains' ? 0.7 : b === 'hills' && s.elev > 0.6 ? 0.5 : 0,
    // Let into the steepest slope close by, facing down it, no higher than the slope climbs behind it.
    settle(land, x, y) {
      let best: Spot | null = null, most = COLUMNS.heights[0];
      for (const p of [{ x, y }, ...ring(x, y, 4), ...ring(x, y, 9, 12)]) {
        const h = (dx: number, dy: number) => land.sample(p.x + dx, p.y + dy).height;
        const rot = Math.atan2(h(-2, 0) - h(2, 0), h(0, -2) - h(0, 2));
        const at = (right: number, out: number) => { const [dx, dy] = turn(right, out, rot); return land.sample(p.x + dx / M, p.y + dy / M); };
        const foot = at(0, COLUMNS.front), sides = [-0.7, 0, 0.7].map(k => k * COLUMNS.half);
        if (sides.some(k => at(k, COLUMNS.front).wet > -0.3 || Math.abs(at(k, COLUMNS.front).height - foot.height) > 5)) continue; // it would lean
        const rise = Math.min(...sides.map((k, i) => at(k, -COLUMNS.back).height + (i === 1 ? 0 : 4))) - foot.height - 1.5; // it's lower to either side
        if (rise < most || at(0, -COLUMNS.back - 30).height < foot.height + rise + 9) continue; // the mountain goes on up behind it
        most = rise;
        best = { ...p, rot, variant: COLUMNS.heights.filter(v => v <= rise).length - 1 };
      }
      return best;
    },
  },
  stacks: {
    words: 'pillars of rock standing in the sea', radius: 11, notice: 110, share: 3, height: 35, tries: 40,
    suits: (s, b) => b === 'shallow_water' && s.waterLevel < 0.5 && s.elev > 0.31 && s.elev < 0.365 ? 0.6 : 0,
    // Off a shore with some rise to it, looking out over open sea: many seas are small enough to see across. It faces the shore.
    settle(land, x, y) {
      const wet = (p: { x: number; y: number }) => land.sample(p.x, p.y).wet;
      if (!ring(x, y, 5).every(p => wet(p) > 0.1)) return null;
      let shore: { x: number; y: number } | undefined;
      for (let d = 6; d <= OPEN_SEA.shore && !shore; d += 2) shore = ring(x, y, d, 24).find(p => wet(p) < 0);
      if (!shore) return null;
      const out = Math.atan2(y - shore.y, x - shore.x);
      for (let d = 6; d <= OPEN_SEA.far; d += 6) for (const o of [0, -0.5, 0.5, -0.25, 0.25]) {
        if (wet({ x: x + Math.cos(out + o * OPEN_SEA.wide) * d, y: y + Math.sin(out + o * OPEN_SEA.wide) * d }) < 0) return null;
      }
      if (!ring(x, y, 18, 16).some(p => land.sample(p.x, p.y).height > OPEN_SEA.rise)) return null;
      return { x, y, rot: Math.atan2(shore.x - x, shore.y - y) };
    },
  },
  falls: {
    words: 'a waterfall', radius: 9, notice: 70, share: 1.6, height: 22,
    suits: s => s.wet > -1.5 && s.wet < 0.5 && s.elev > 0.42 && s.waterLevel > 0.5 ? 0.6 : 0,
    settle(land, x, y) {
      let best: Spot | null = null, most = FALLS.heights[0];
      for (let a = 0; a < 16; a++) {
        const dx = Math.cos(a * Math.PI / 8), dy = Math.sin(a * Math.PI / 8), at = (d: number) => land.sample(x + dx * d, y + dy * d);
        if (at(-9).height < at(0).waterLevel + 12) continue; // the hill's not that way
        let d = -3;
        while (d < 6 && at(d).wet < 0.2) d += 0.5;
        const water = at(d);
        if (water.wet < 0.2 || at(d + 1).wet < 0.2) continue;
        const back = (FALLS.radius * 1.9 + FALLS.reach) / M, side = FALLS.radius * 0.8 / M;
        const rise = Math.min(...[-side, 0, side].map(o => { const p = land.sample(x + dx * (d - back) - dy * o, y + dy * (d - back) + dx * o); return p.wet > -0.1 ? -1 : p.height; })) - water.waterLevel;
        if (rise < most) continue;
        most = rise;
        const mid = d - (FALLS.radius + FALLS.reach) / M;
        best = { x: x + dx * mid, y: y + dy * mid, rot: Math.atan2(dx, dy), variant: FALLS.heights.filter(h => h <= rise).length - 1 };
      }
      return best;
    },
  },
  whale: {
    words: 'the bones of something enormous', radius: 7, notice: 80, share: 1.6, height: 10, tries: 12,
    suits: (s, b) => dryness(s, b, 0.38),
    // Far from any sea, lying along the slope, so that its back is level, with the ribs a house would be in at the lower end.
    settle(land, x, y) {
      if (unevenness(land, x, y, 6) > 6 || [40, 80].some(r => ring(x, y, r, 16).some(p => land.sample(p.x, p.y).elev < 0.4))) return null;
      const h = (dx: number, dy: number) => land.sample(x + dx, y + dy).height;
      const along = Math.atan2(h(3, 0) - h(-3, 0), h(0, 3) - h(0, -3)) + Math.PI / 2;
      const spots = [along, along + Math.PI].map(rot => {
        const rises = [-3, 0, 3].flatMap(right => [-3.5, -7, -10.5].map(out => { const [dx, dz] = turn(right, out, rot); return h(dx / M, dz / M) - h(0, 0); }));
        return { x, y, rot, lo: Math.min(...rises), hi: Math.max(...rises) };
      });
      const best = spots.filter(s => s.hi < 0.28 && s.lo > -0.6).sort((a, b) => a.hi - b.hi)[0]; // under FLOOR in boneShapes.ts
      return best ? { x, y, rot: best.rot } : null;
    },
  },
  mammoths: {
    words: 'a field of enormous bones', radius: 9, notice: 60, share: 0.5, height: 5,
    suits: (s, b) => (b === 'plains' || b === 'hills') && s.moist > 0.36 && s.elev > 0.49 && s.elev < 0.66 ? 0.6 : 0,
    settle: level(8, 11),
  },
};
export const WONDER_KINDS = Object.keys(WONDERS) as WonderKind[];
export const isWonder = (id: string): id is WonderKind => id in WONDERS;
// Kinds thought of since: they draw their luck apart, so that adding one moves none of the rest.
const ADDED = new Set<WonderKind>(['whale', 'mammoths']);
/** The kinds the directions may use as stops: not what comes and goes with the season, what's too like ordinary boulders, or bones, which are never explained. */
export const WAYMARKS: ReadonlySet<WonderKind> = new Set<WonderKind>(['giants', 'mesas', 'hoodoos', 'arch', 'columns', 'stacks', 'falls']);
/** Whether somebody once made a house of its bones. */
export const isLivedIn = (w: Wonder) => (w.kind === 'whale' || w.kind === 'mammoths') && w.variant % 3 === 0;

const CELL = 125;      // tiles: at most one is thought of in each
const LOOKS = 10;      // spots looked at along each side of a cell
const TRIES = 3;       // the likeliest of them that each kind looks at closely
export const APART = 300; // tiles: of any two closer than this, only one stands
export const ALIKE = 700; // tiles: none of the same kind stands this close to one the directions use, to be mistaken for it

interface Candidate extends Wonder { luck: number }
const keyOf = (cx: number, cy: number) => `${cx},${cy}`;

export class Wonders {
  private candidates = new Map<string, Candidate | null>();
  private standing = new Map<string, Wonder | null>();
  private offered = new Map<string, Candidate[]>();

  // avoid(x, y, r): whether anything is in the way within r tiles of (x, y), such as ruins, roads and landmarks.
  // named(x, y, r): those the directions use, with any within r tiles of (x, y) among them. They always stand, and others give way.
  constructor(
    private land: LandView, private seed: string, private avoid: (x: number, y: number, r: number) => boolean = () => false,
    private named: (x: number, y: number, r: number) => readonly Wonder[] = () => [],
  ) {}

  // What could stand within radius tiles, for the directions to choose from, the luckiest first: whatever they do
  // choose will. One of every kind that suits a cell, not only the likeliest, or it would nearly always be columns,
  // but for those in `used`, which saves time.
  offers(x: number, y: number, radius: number, used: readonly WonderKind[] = []): Wonder[] {
    const found: Candidate[] = [], cell = (v: number) => Math.floor(v / CELL), wanted = new Set([...WAYMARKS].filter(k => !used.includes(k)));
    for (let cy = cell(y - radius); cy <= cell(y + radius); cy++) for (let cx = cell(x - radius); cx <= cell(x + radius); cx++) {
      const key = `${keyOf(cx, cy)}:${[...wanted]}`;
      let all = this.offered.get(key);
      if (!all) this.offered.set(key, all = [...this.think(cx, cy, wanted)]);
      found.push(...all.filter(w => Math.hypot(w.x - x, w.y - y) <= radius));
    }
    return found.sort((a, b) => b.luck - a.luck);
  }

  // Every wonder whose middle is within radius tiles. Working out new ground takes
  // a few milliseconds, so with `settle` false it goes only by what's been worked out.
  near(x: number, y: number, radius: number, settle = true): Wonder[] {
    const found: Wonder[] = [], cell = (v: number) => Math.floor(v / CELL);
    for (let cy = cell(y - radius); cy <= cell(y + radius); cy++) for (let cx = cell(x - radius); cx <= cell(x + radius); cx++) {
      const w = settle ? this.at(cx, cy) : this.standing.get(keyOf(cx, cy));
      if (w && Math.hypot(w.x - x, w.y - y) <= radius) found.push(w);
    }
    return found;
  }

  // The nearest of a kind that will do, for testing, or null if there's none for a very long way.
  nearest(x: number, y: number, kind: WonderKind, willDo: (w: Wonder) => boolean = () => true): Wonder | null {
    const pcx = Math.floor(x / CELL), pcy = Math.floor(y / CELL);
    for (let r = 0, best: Wonder | null = null; r < 60; r++) {
      for (let cy = pcy - r; cy <= pcy + r; cy++) for (let cx = pcx - r; cx <= pcx + r; cx++) {
        if (Math.max(Math.abs(cx - pcx), Math.abs(cy - pcy)) !== r || (this.namedIn(cx, cy) ?? this.candidate(cx, cy))?.kind !== kind) continue;
        const w = this.at(cx, cy);
        if (w && willDo(w) && (!best|| Math.hypot(w.x - x, w.y - y) < Math.hypot(best.x - x, best.y - y))) best = w;
      }
      if (best) return best;
    }
    return null;
  }

  private at(cx: number, cy: number): Wonder | null {
    const key = keyOf(cx, cy);
    let w = this.standing.get(key);
    if (w !== undefined) return w;
    const named = this.namedIn(cx, cy);
    if (named) { this.standing.set(key, named); return named; }
    const c = this.candidate(cx, cy), span = Math.ceil(APART / CELL);
    w = c && this.named(c.x, c.y, ALIKE).some(o => Math.hypot(o.x - c.x, o.y - c.y) < (o.kind === c.kind ? ALIKE : APART)) ? null : c;
    for (let dy = -span; w && dy <= span; dy++) for (let dx = -span; dx <= span; dx++) {
      const o = dx || dy ? this.candidate(cx + dx, cy + dy) : null;
      if (o && o.luck > c!.luck && Math.hypot(o.x - c!.x, o.y - c!.y) < APART) { w = null; break; }
    }
    this.standing.set(key, w);
    return w;
  }

  // The one the directions use in a cell, if they do.
  private namedIn(cx: number, cy: number): Wonder | undefined {
    return this.named((cx + 0.5) * CELL, (cy + 0.5) * CELL, CELL).find(w => Math.floor(w.x / CELL) === cx && Math.floor(w.y / CELL) === cy);
  }

  // What would stand in a cell if nothing near had a better claim.
  private candidate(cx: number, cy: number): Candidate | null {
    const key = keyOf(cx, cy);
    let c = this.candidates.get(key);
    if (c === undefined) {
      const [likeliest = null] = this.think(cx, cy); // no more is worked out than that
      this.candidates.set(key, c = likeliest);
    }
    return c;
  }

  // Each kind that could stand in a cell, likeliest first, of those wanted.
  private *think(cx: number, cy: number, wanted?: ReadonlySet<WonderKind>): Generator<Candidate, void> {
    const rand = randomFrom(`${this.seed}:wonder:${cx},${cy}`), able = new Map<WonderKind, { x: number; y: number; q: number }[]>();
    const claims = new Map(WONDER_KINDS.map(k => [k, ADDED.has(k) ? randomFrom(`${this.seed}:${k}:${cx},${cy}`)() : rand()] as const));
    for (let j = 0; j < LOOKS; j++) for (let i = 0; i < LOOKS; i++) {
      const x = (cx + (i + rand()) / LOOKS) * CELL, y = (cy + (j + rand()) / LOOKS) * CELL, whim = 0.5 + rand();
      const s = this.land.sample(x, y), biome = this.land.biomeOf(s);
      for (const kind of WONDER_KINDS) {
        const q = WONDERS[kind].suits(s, biome);
        if (q > 0) { if (!able.has(kind)) able.set(kind, []); able.get(kind)!.push({ x, y, q: q * whim }); }
      }
    }
    // Each kind takes its chance, the better for how well its best spot suits it and how often it's wanted.
    const kinds = [...able].map(([kind, spots]) => {
      spots.sort((a, b) => b.q - a.q);
      return { kind, spots, luck: claims.get(kind)! ** (1 / (WONDERS[kind].share * Math.min(1.5, spots[0].q))) };
    }).sort((a, b) => b.luck - a.luck);
    for (const { kind, spots, luck } of kinds) if (!wanted || wanted.has(kind)) for (const spot of spots.slice(0, WONDERS[kind].tries ?? TRIES)) {
      const at = WONDERS[kind].settle(this.land, spot.x, spot.y);
      if (!at || Math.floor(at.x / CELL) !== cx || Math.floor(at.y / CELL) !== cy) continue; // it would be looked for in another cell
      if (this.avoid(at.x, at.y, WONDERS[kind].radius)) continue;
      yield { id: `wonder:${kind}:${cx},${cy}`, kind, x: at.x, y: at.y, rot: at.rot ?? rand() * Math.PI * 2, variant: at.variant ?? Math.floor(rand() * 6), luck };
      break;
    }
  }
}

// ── What each is made of. ──

const GIANTS_APART = 4.7; // tiles
export const STACKS = { kinds: 6, arched: 4 }; // how many shapes of sea stack there are, and which has an arch
export function piecesOf(land: LandView, w: Wonder): Piece[] {
  const rand = randomFrom(`${w.id}:pieces:${w.variant}`), out: Piece[] = [], { radius } = WONDERS[w.kind];
  const put = (shape: ShapeId, x: number, y: number, variant = Math.floor(rand() * 3), rot = rand() * Math.PI * 2, size = 1) => { out.push({ shape, variant, x, y, rot, size }); };
  const about = (from: number, to: number) => { const a = rand() * Math.PI * 2, r = from + (to - from) * Math.sqrt(rand()); return { x: w.x + Math.cos(a) * r, y: w.y + Math.sin(a) * r }; };
  const isClear = (p: { x: number; y: number }, apart: number) => out.every(o => Math.hypot(o.x - p.x, o.y - p.y) > apart);
  const isFirm = (p: { x: number; y: number }, r: number, most: number) => unevenness(land, p.x, p.y, r) <= most;
  // A spot so many metres to its right and out before it.
  const at = (right: number, out: number): [number, number] => { const [x, y] = turn(right, out, w.rot); return [w.x + x / M, w.y + y / M]; };
  if (w.kind === 'giants') {
    put('hollow', w.x, w.y, 0);
    // Two that have fallen, each broken in two, along the slope.
    for (let i = 0; i < 2; i++) {
      const p = about(6, 13), rise = (dx: number, dy: number) => land.sample(p.x + dx, p.y + dy).height, along = Math.atan2(rise(2, 0) - rise(-2, 0), rise(0, 2) - rise(0, -2));
      const step = 1.65, ends = [{ x: p.x - Math.cos(along) * step, y: p.y + Math.sin(along) * step }, { x: p.x + Math.cos(along) * step, y: p.y - Math.sin(along) * step }];
      if (ends.every(e => isClear(e, 4) && isFirm(e, 1.2, 3))) { put('log', ends[0].x, ends[0].y, 0, along); put('log', ends[1].x, ends[1].y, 1, along + (rand() - 0.5) * 0.2); }
    }
    for (let i = 0; i < 900; i++) {
      const p = about(0, radius - 1);
      if (isClear(p, GIANTS_APART * (0.75 + rand() * 0.4)) && land.sample(p.x, p.y).wet < -0.2 && isFirm(p, 0.5, 4)) put('giant', p.x, p.y, undefined, undefined, 0.78 + rand() * 0.42);
    }
  } else if (w.kind === 'mesas') {
    put('mesa', w.x, w.y);
    for (let i = 0, buttes = 0; i < 30 && buttes < 1 + w.variant % 3; i++) {
      const p = about(16, radius - 3);
      if (isClear(p, 10) && isFirm(p, 5, 9)) { put('butte', p.x, p.y); buttes++; }
    }
  } else if (w.kind === 'hoodoos') {
    for (let i = 0; i < 200 && out.length < 18; i++) { const p = about(0, radius - 1.5); if (isClear(p, 1.15) && isFirm(p, 0.6, 3)) put('hoodoo', p.x, p.y, Math.floor(rand() * 4), undefined, 0.7 + rand() * 0.6); }
  } else if (w.kind === 'tors') {
    put('tor', w.x, w.y);
    for (let i = 0; i < 40 && out.length < 4; i++) { const p = about(3, radius - 1); if (isClear(p, 2.8) && isFirm(p, 1, 4)) put('tor', p.x, p.y, Math.floor(rand() * 4), undefined, 0.6 + rand() * 0.4); }
    for (let i = 0; i < 12; i++) { const p = about(1.6, radius); if (isFirm(p, 0.3, 2)) put('boulder', p.x, p.y, undefined, undefined, 0.4 + rand() * 0.8); }
  } else if (w.kind === 'stacks') {
    // Any of them in the middle, but only there the one with an arch, which needs more room.
    const main = Math.floor(rand() * STACKS.kinds), plain = Array.from({ length: STACKS.kinds }, (_, v) => v).filter(v => v !== STACKS.arched), from = main === STACKS.arched ? 6 : 3;
    put('stack', w.x, w.y, main);
    for (let i = 0; i < 60 && out.length < 3 + w.variant % 3; i++) { const p = about(from, radius - 1); if (isClear(p, 4) && land.sample(p.x, p.y).wet > 0.15) put('stack', p.x, p.y, plain[Math.floor(rand() * plain.length)], undefined, 0.55 + rand() * 0.45); }
  } else if (w.kind === 'arch') {
    put('arch', w.x, w.y, 0, w.rot);
    for (let i = 0; i < 9; i++) put('redstone', ...at((rand() - 0.5) * 28, (4 + rand() * 5) * (i % 2 ? 1 : -1)), undefined, undefined, 0.6 + rand() * 1.2);
  } else if (w.kind === 'columns') {
    put('columns', w.x, w.y, w.variant, w.rot);
    // Lengths fallen from it, lying across the slope before its steps.
    for (let i = 0; i < 12; i++) {
      const [x, y] = at((rand() - 0.5) * 28, COLUMNS.front + 1 + rand() * 8), h = (dx: number, dy: number) => land.sample(x + dx, y + dy).height;
      const across = Math.atan2(h(-0.3, 0) - h(0.3, 0), h(0, -0.3) - h(0, 0.3)); // level with the ground at both ends
      const rot = across + (rand() - 0.5) * 0.3, [ex, ey] = turn(0.25, 0, rot);
      if (Math.min(h(ex, ey), h(-ex, -ey)) > h(0, 0) - 0.3) put('prism', x, y, undefined, rot, 0.85 + rand() * 0.3);
    }
  } else if (w.kind === 'falls') put('falls', w.x, w.y, w.variant, w.rot);
  else if (w.kind === 'whale') {
    const side = rand() < 0.5 ? -1 : 1;
    put('whalechest', w.x, w.y, isLivedIn(w) ? 1 : 0, w.rot);
    put('whaleskull', ...at(side * -1.2, 19.5), 0, w.rot + side * -0.14);
    // A flipper swept back beside it, along the slope, on whichever side is flatter: first the arm, then the hand.
    const flat = [side, -side].map(s => { const [x, y] = at(s * 8.5, -2.5); return { s, rise: unevenness(land, x, y, 0.5) }; }).sort((a, b) => a.rise - b.rise)[0], fin = Math.PI - flat.s * 0.12;
    put('whalefin', ...at(flat.s * 8.5, 2), 0, w.rot + fin);
    if (flat.rise < 0.9) put('whalefin', ...at(flat.s * 8.5 + Math.sin(fin) * 4.9, 2 + Math.cos(fin) * 4.9), 1, w.rot + fin); // HAND in boneShapes.ts
    // The tail trails off round a bend, joint by joint.
    for (let i = 0, x = 0, z = -13.2, a = 0, size = 1; i < 13; i++) {
      put('whalejoint', ...at(x + (rand() - 0.5) * 0.7, z), i % 5 === 2 ? 2 : Math.floor(rand() * 2), w.rot + a + (rand() - 0.5) * 0.35, size);
      const step = 1.95 * size + 0.35;
      a += side * 0.085; x += Math.sin(a) * -step; z -= Math.cos(a) * step; size *= 0.915;
    }
  } else if (w.kind === 'mammoths') {
    put('mammoth', w.x, w.y, 0, w.rot, 1.15);
    if (isLivedIn(w)) { // on the most level spot of many
      const { p } = Array.from({ length: 60 }, () => { const p = about(3, radius - 2); return { p, rise: unevenness(land, p.x, p.y, 0.5) }; }).reduce((a, o) => o.rise < a.rise ? o : a);
      put('bonehut', p.x, p.y, 0, Math.atan2(w.x - p.x, w.y - p.y) + 0.7);
    }
    const strew = (shape: ShapeId, kinds: number, n: number, apart: number, most: number, size: () => number) => {
      for (let i = 0, k = 0; i < 80 && k < n; i++) { const p = about(1.6, radius - 0.8); if (isClear(p, apart) && isFirm(p, 0.4, most)) { put(shape, p.x, p.y, Math.floor(rand() * kinds), undefined, size()); k++; } }
    };
    strew('mammoth', 3, 6 + w.variant % 3, 2.1, 0.85,() => 0.75 + rand() * 0.35);
    strew('mammothskull', 2, 5, 1.4, 1.5, () => 0.75 + rand() * 0.35);
    strew('tusk', 2, 8, 0.9, 1.5, () => 0.8 + rand() * 0.5);
    strew('bone', 3, 26, 0.5, 2, () => 0.8 + rand() * 0.7);
  }
  return out;
}

// ── What they do to the ground. ──

export type Bloom = 'lupine' | 'paintbrush' | 'daisy' | 'buttercup' | 'poppy' | 'bluebell';
// The flowers that lead a meadow, with one among them, and the colour it all makes from afar.
export const MEADOWS: readonly { lead: Bloom; with: Bloom; tint: string }[] = [
  { lead: 'lupine', with: 'daisy', tint: '#6a4fd6' },
  { lead: 'poppy', with: 'daisy', tint: '#cf3a1e' },
  { lead: 'buttercup', with: 'lupine', tint: '#dcb51c' },
  { lead: 'paintbrush', with: 'lupine', tint: '#e0622a' },
  { lead: 'daisy', with: 'buttercup', tint: '#cfcbb4' },
  { lead: 'lupine', with: 'paintbrush', tint: '#8450c8' },
];

// How much a wonder has changed the ground at a spot, 1 in it to 0 outside, with a ragged edge.
export function sway(w: Wonder, x: number, y: number): number {
  const d = Math.hypot(x - w.x, y - w.y), { radius } = WONDERS[w.kind];
  if (d > radius) return 0;
  const a = Math.atan2(y - w.y, x - w.x) + w.rot, ragged = 0.84 + 0.09 * Math.sin(a * 3) + 0.06 * Math.sin(a * 5 + 1.7);
  return smoothstep(radius * ragged, radius * (ragged - 0.22), d);
}
