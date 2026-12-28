// The headland a waterfall comes over, shaped to the hillside it stands on: a
// shelf that runs level out of the hill, with a brook in it, down to a
// cliff of broken, weathered rock, drawn back in a cove where the water falls. To either
// side it sinks into the slope. It's a table of heights, both drawn
// (waterfallShapes.ts) and walked on. The land itself is never changed, so the
// headland only ever adds to it. No Three.js here.
//
// Metres, in the waterfall's own frame: u to the right and v out towards the
// water, with heights from the water's surface.

import { randomFrom } from './landmarks';
import { turn } from './solids';
import { METRES_PER_TILE as M, drawnHeight, smoothstep, type TerrainSample } from './terrain';
import { FALLS, type Wonder } from './wonders';

type Land = { sample(x: number, y: number): TerrainSample };

const HALF = 54;                       // how far it reaches to either side
const BACK = 42, FADE = 18;            // how far behind the middle, and over how much of that it sinks into the hill
export const LANDS = FALLS.radius + FALLS.reach; // where the water lands, at least: it's deep enough from there on
const DEEP = -12;
const SET_BACK = [0, 0.4, 1, 2, 3.2, 4.6, 6.2, 8, 10, 12.3, 15, 18, 21.5, 25.5, 30, 35, 41, 48]; // rows on top, back from the edge
const TURF_FROM = 3;                   // of those, the first that's always turf
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// From 0 to 1, by chance, for each whole i and j.
const chance = (seed: number, i: number, j: number) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** The same, running smoothly from one to the next. */
export const smooth = (seed: number, x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), a = smoothstep(0, 1, x - i), b = smoothstep(0, 1, y - j);
  return lerp(lerp(chance(seed, i, j), chance(seed, i + 1, j), a), lerp(chance(seed, i, j + 1), chance(seed, i + 1, j + 1), a), b);
};
// The slab of broken rock at a spot: how far it stands out there, about -0.5 to 0.5 over its own tilt, and a number of its own.
const slab = (seed: number, x: number, y: number) => {
  let best = Infinity, out = 0, own = 0;
  for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
    const dx = x - i - chance(seed, i, j), dy = y - j - chance(seed + 1, i, j), far = dx * dx + dy * dy;
    if (far >= best) continue;
    best = far; own = chance(seed + 2, i, j);
    out = own - 0.5 + dx * (chance(seed + 3, i, j) - 0.5) * 1.3 + dy * (chance(seed + 4, i, j) - 0.5) * 1.1;
  }
  return { out, own };
};

export interface Headland {
  high: number;                        // of its cliff where the water comes over
  wide: number;                        // half the width of the water there
  us: number[];                        // its columns, left to right
  shade(u: number, y: number): number; // from 0 to 1, of the slab of rock at a spot on its face
  /** Each column's points from the back to under the water, all with as many: how far out, and how high. */
  rows: { v: number; y: number }[][];
  tops: number;                        // how many of the rows are on top of it
  brook: { from: number; at(v: number): number; level(v: number): number }; // where it rises, which way it winds, and its surface
  edge: number;                        // how far out the cliff's edge is where the water comes over
  ground(u: number, v: number): number; // the land, as drawn
  land: Land;                          // and in tiles, with where this stands in it
  at: { x: number; y: number; rot: number };
  /** Its height at a spot, and whether that's turf, or null where the land's higher or it doesn't reach. */
  top(u: number, v: number): { y: number; turf: boolean } | null;
}

export function headland(land: Land, w: Pick<Wonder, 'id' | 'x' | 'y' | 'rot' | 'variant'>): Headland {
  const rand = randomFrom(`${w.id}:headland`), between = (a: number, b: number) => a + rand() * (b - a);
  const drawn = drawnHeight(land), [fx, fz] = turn(0, LANDS, w.rot), sea = land.sample(w.x + fx / M, w.y + fz / M).waterLevel;
  const ground = (u: number, v: number) => { const [x, z] = turn(u, v, w.rot); return drawn(w.x + x / M, w.y + z / M) - sea; };
  const high = FALLS.heights[w.variant], wide = 2.5 + w.variant * 0.35, tiers = w.variant ? 1 : 0;
  const [p1, p2, p3] = [rand() * 6.3, rand() * 6.3, rand() * 6.3], bends = [between(0.1, 0.2), between(0.1, 0.2)];
  const edge = tiers ? LANDS - 6 : LANDS - 2.9;

  // The line of the cliff's edge: a cove at the middle, a shoulder to either side, then away back into the hill.
  const line = (u: number) => {
    const a = Math.abs(u), out = smoothstep(wide + 1, wide + 9, a);
    return edge + out * (5.2 + 1.3 * Math.sin(u * 0.19 + p1) + 0.6 * Math.sin(u * 0.47 + p2)) - Math.max(0, a - 13) ** 1.5 * bends[u < 0 ? 0 : 1];
  };

  // The brook rises where the shelf comes clear of the hill.
  const falls = [between(0.1, 0.45), between(0.1, 0.45)]; // the share of its height each shoulder has lost by its end
  const plain = (u: number, v: number) => high * (1 - falls[u < 0 ? 0 : 1] * smoothstep(7, 32, Math.abs(u))) + Math.max(0, edge - v) * 0.045 +0.35 * Math.sin(u * 0.21 + p3) * Math.sin(v * 0.17 + p1) * smoothstep(3, 9, Math.abs(u));
  let from = edge - 7;
  while (from > -BACK + FADE && plain(0, from) - ground(0, from) > 1.3) from -= 0.5;
  const winds = (v: number) => 2.2 * Math.sin((edge - v) * 0.2) * smoothstep(edge - 1, edge - 9, v);
  const level = (v: number) => high - 0.4 + Math.max(0, edge - v) * 0.045;
  const shelf = (u: number, v: number) => {
    const h = plain(u, v), off = Math.abs(u - winds(v)) / lerp(1.7, wide + 0.5, smoothstep(edge - 9, edge, v));
    // The brook's bed, with a little bank to it.
    const bed = h - 0.95 * smoothstep(1.25, 0.6, off) * smoothstep(from - 2.5, from, v) + 0.18 * smoothstep(0.9, 1.2, off) * smoothstep(2.2, 1.3, off);
    const g = ground(u, v), sunk = Math.max(smoothstep(HALF * 0.5, HALF - 1, Math.abs(u)), smoothstep(-BACK + FADE, -BACK, v));
    const y = lerp(bed, g - 4, sunk), K = 2.5, near = Math.max(K - Math.abs(y - g), 0) / K;
    return y > g - K ? Math.max(y, g) + near * near * K / 4 - 0.15 * smoothstep(0, -K, y - g) : y; // easing into the slope
  };

  // The face is weathered rock, not masonry, so nothing in it runs straight or right across: buttresses that spread
  // towards the foot, gullies that wander down between them, and slabs the rock has broken into, each on its own tilt.
  const seed = Math.floor(rand() * 1e9);
  const big = (u: number, y: number) => slab(seed, u / 8 + y * 0.04, y / 10), small = (u: number, y: number) => slab(seed + 7, u / 4.6 - y * 0.04, y / 5.5);
  const crag = (u: number, y: number) => {
    const wander = u + 3 * (smooth(seed + 1, u * 0.05, y * 0.13) - 0.5);
    const buttress = smooth(seed + 2, wander * 0.15, y * 0.03) - 0.5, gully = Math.max(0, 1 - Math.abs(smooth(seed + 3, wander * 0.11, y * 0.02) - 0.5) * 9);
    return buttress * 3.4 - gully * 1.9 + big(u, y).out * 2.8 + small(u, y).out * 0.9;
  };
  // Here and there some has come away and left a ledge, which tapers out at either end.
  const ledges = Array.from({ length: Math.round(high * 0.35) }, () => {
    const side = rand() < 0.5 ? -1 : 1;
    return { u: side * between(wide + 4, HALF * 0.75), y: between(0.12, 0.88) * high, half: between(5, 10), deep: between(1.2, 2.8), tilt: between(-0.16, 0.16) };
  }).sort((a, b) => b.y - a.y);
  const step = tiers ? high * (1 - [0, 0.4, 0.55][w.variant]) : -99; // where a two-tier one's water strikes, and is thrown out again

  const us: number[] = [], rows: { v: number; y: number }[][] = [], DOWN = Math.round((high + 3) / 2.7); // few enough that its planes are broad
  const column = (u: number) => {
    const a = Math.abs(u), inCove = smoothstep(wide + 3.5, wide + 1.2, a), brow = shelf(u, line(u));
    const fade = smoothstep(0.8, 3.5, brow - ground(u, line(u))), rough = lerp(1, 0.16, inCove) * fade; // smoother as the cliff runs out, or it would break through the hillside again below
    const own = crag(u, brow) * rough, start = line(u) + own;
    // Its brow is bitten into, and worn round, but not where the water comes over.
    // Where the cliff has all but run out, the turf slopes away under the hillside with it.
    const sinks = 1.3 * smoothstep(2, 0.8, shelf(u, start) - ground(u, start)) * (1 - inCove);
    const crest = shelf(u, start) - 0.9 * smooth(seed + 4, u * 0.45, 0) ** 2 * (1 - inCove) * fade - sinks;
    const pts = SET_BACK.map((t, i) => { const v = Math.max(line(u) + own * Math.max(0, 1 - t / 4) - t, -BACK - 1 - i * 0.01); return { v, y: i ? shelf(u, v) - sinks * smoothstep(7, 0, t) : crest }; }).reverse();
    const foot = Math.min(-3, crest - 2), ys = Array.from({ length: DOWN }, (_, k) => lerp(crest, foot, (k + 1 + (k < DOWN - 1 ? between(-0.3, 0.3) : 0)) / DOWN));
    // The ledges in this column, each with a row brought to its lip and another to its back.
    const here = ledges.map(l => ({ y: l.y + l.tilt * (u - l.u) + 0.5 * (smooth(seed + 5, u * 0.5, l.y) - 0.5), deep: l.deep * smoothstep(l.half, l.half * 0.45, Math.abs(u - l.u)) * (1 - inCove) }));
    if (tiers) here.push({ y: step + 0.4 * (smooth(seed + 6, u * 0.6, 0) - 0.5), deep: 3.1 * inCove });
    for (const l of here) if (l.deep > 0.3 && l.y < crest - 1) {
      const k = ys.reduce((best, y, i) => i < DOWN - 2 && Math.abs(y - l.y) < Math.abs(ys[best] - l.y) ? i : best, 0);
      ys[k] = l.y + 0.03; ys[k + 1] = l.y - 0.12;
    }
    let last = crest;
    for (const wanted of ys) {
      const y = Math.min(wanted, last - 0.02);
      const out = (crest - y) * lerp(0.13, 0.03, inCove) + fade * (here.reduce((sum, l) => sum + (y < l.y ? l.deep : 0), 0)
        + 1.6 * smoothstep(high * 0.3, -1, y) * smooth(seed + 8, u * 0.3, 0) * (1 - inCove)); // spreading where it's fallen at the foot
      pts.push({ v: line(u) + crag(u, y) * rough + out, y });
      last = y;
    }
    pts.push({ v: pts[pts.length - 1].v + 0.5, y: Math.min(DEEP, last - 1) });
    for (let i = 1; i < pts.length; i++) pts[i].v = Math.max(pts[i].v, pts[i - 1].v + 0.004); // always outwards
    us.push(u); rows.push(pts);
  };
  for (let u = -HALF; u < HALF; u += Math.abs(u) < wide + 2 ? between(0.9, 1.3) : between(2.1, 3.5)) column(u);
  column(HALF);
  const shade = (u: number, y: number) => big(u, y).own * 0.65 + small(u, y).own * 0.35;

  const tops = SET_BACK.length, many = rows[0].length;
  const top = (u: number, v: number) => {
    if (u <= us[0] || u >= us[us.length - 1]) return null;
    let lo = 0, hi = us.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (us[mid] <= u) lo = mid; else hi = mid; }
    const f = (u - us[lo]) / (us[hi] - us[lo]), a = rows[lo], b = rows[hi], out = (i: number) => lerp(a[i].v, b[i].v, f);
    if (v <= out(0) || v >= out(many - 1)) return null;
    let i = 0, k = many - 1;
    while (k - i > 1) { const mid = (i + k) >> 1; if (out(mid) <= v) i = mid; else k = mid; }
    const t = (v - out(i)) / (out(k) - out(i)), y = lerp(lerp(a[i].y, b[i].y, f), lerp(a[k].y, b[k].y, f), t);
    if (y < ground(u, v) + 0.02) return null;
    const inBrook = v > from - 2 && Math.abs(u - winds(v)) < lerp(1.7, wide + 0.5, smoothstep(edge - 9, edge, v)) + 0.1;
    return { y, turf: k < tops - TURF_FROM + 1 && !inBrook };
  };
  return { high, wide, us, shade, rows, tops, brook: { from, at: winds, level }, edge, ground, land, at: { x: w.x, y: w.y, rot: w.rot }, top };
}

/** Every waterfall's headland, worked out once. */
export class Headlands {
  private known = new Map<string, Headland>();
  constructor(private land: Land) {}
  of(w: Wonder): Headland {
    let h = this.known.get(w.id);
    if (!h) this.known.set(w.id, h = headland(this.land, w));
    return h;
  }
  /** What the headland of `w` is at a spot in tiles: how far it's raised the ground there, if it has, and whether that's turf. */
  raises(w: Wonder, x: number, y: number): { by: number; turf: boolean } | null {
    const dx = (x - w.x) * M, dz = (y - w.y) * M;
    if (Math.hypot(dx, dz) > HALF + 20) return null;
    const h = this.of(w), [u, v] = turn(dx, dz, -w.rot), top = h.top(u, v);
    return top && { by: top.y - h.ground(u, v), turf: top.turf };
  }
}
