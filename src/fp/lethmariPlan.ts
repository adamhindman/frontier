// How one Lethmari village is laid out, worked out from its seed, with nothing
// drawn. Every village is built out over a lake from something of the empire's
// at the water's edge: a street of planks on posts runs out to the chief's house
// at its end, the raft that brought their forebears lies alongside as market,
// kitchen and the keeping of the beads, and lanes run off to everyone's huts.
// The hunter's rack is ashore, and boats go round outside it all. What changes
// is the street's shape, what it starts from, what shades the raft's table, how
// many huts there are, which trades are followed, and whether more of the old
// bridge still stands. On a river there's no room to go far out, so the street
// goes only a little way out before it turns along the river, and the raft lies
// outside it, with the boats going up and down beyond. Walks are planks; paths
// ashore are trodden, as in brennoiPlan.ts. Metres, the shore towards +z.

import type { Variation } from './humbleHomes';
import { randomFrom } from './landmarks';
import { turn } from './solids';
import { Ways, ashore, far, landAt, towards, within, type At, type Lake, type Spot } from './villagePlan';
import { fromPath } from './village';

const LAYOUTS = ['straight', 'bent', 'forked'] as const, WAYS = ['bridge', 'quay', 'landing'] as const, COVERS = ['sail', 'thatch', 'cloths'] as const;
export type Trade = keyof typeof TRADES;
// How much room each takes, and whether it's ashore or out on the water.
export const TRADES = {
  glass: { w: 5.6, d: 5.6, ashore: false }, smoke: { w: 6.8, d: 6, ashore: false }, nets: { w: 5.6, d: 4.4, ashore: false },
  boats: { w: 10, d: 7, ashore: true }, reeds: { w: 7.4, d: 5.6, ashore: true },
} satisfies Record<string, { w: number; d: number; ashore: boolean }>;

// Something with a rectangle of its own: w across and d from back to front, about its spot.
export interface Box extends Spot { w: number; d: number }
// Planks on posts through points, w wide, leading off walk `parent` (-1 for the street), rising to `rise` at the end, or level.
export interface Walk { points: At[]; w: number; parent: number; rise?: number }
// Where something is reached from the walks: from `foot`, on walk `walk`, to `door`.
export interface Entry { walk: number; foot: At; door: At }
export interface Hut extends Box { entry: Entry; plan: Variation; sitter: boolean }
export interface Workplace extends Box { kind: Trade; entry: Entry | null } // null ashore
export interface LethmariPlan {
  layout: typeof LAYOUTS[number]; way: typeof WAYS[number]; cover: typeof COVERS[number];
  lake: Lake;
  gate: Spot;           // where the street comes ashore, facing out along the road
  landing: At;          // the water's edge under the street
  reach: number;        // from the land end of what the street starts from to the water
  planks: number;       // how far along the street from the gate the planks begin, where stone carries it first
  road: At[];           // the old road, from far off to the gate
  trodden: At[][];      // paths ashore, to the rack and any trades there
  walks: Walk[];        // the street, then the way up to the chief's door, then any fork and the lanes
  shore: Box;           // what the street starts from: the bridge's end, the quay, or the landing
  piers: Box[];         // what's left of the bridge under the street
  chief: Box & { entry: Entry };
  raft: Box & { gangways: Entry[] };
  huts: Hut[]; trades: Workplace[]; rack: Box;
  arch: Box | null;     // the bridge still standing, further out
  pieces: Box[];        // everything with a rectangle, walks too, and
  touching: [number, number][]; // which of them may touch
  paths: At[][];        // the first is the way in, along the road and the street to the chief's door
  rounds: At[][];       // where people going about go, from end to end
  ends: Spot[];         // lanes that end in open water, facing out
  circuit: At[];        // where boats go round, out and back
  learning: At[] | null; // open water among it all for a child learning to pole, if there's room,
  pools: At[][];        // and for ducks
  fishing: Spot;        // a boat out with a line
  trees: (At & { kind: 'willow' | 'oak' | 'birch'; size: number })[];
  beds: (At & { spread: number })[]; // reeds in the shallows
}

export const STREET = 1, SPINE = 2.6, LANE = 1.8, RAMP = { w: 2.2, long: 3.2, rise: 1.72 };
// Where a hut's and the chief's house's own origins are in their rectangles, and the doors.
export const HUT_AT = { x: -0.6, z: 0.1 }, CHIEF_AT = { x: -0.85, z: 0.1 };
const HUT = { w: 6.6, d: 5.9, front: 2.8, door: { x: -1.12, z: 2.3 } }, CHIEF = { w: 7.8, d: 8.6, front: 4.03, door: { x: -0.85, z: 2.7 } };
// The raft, its bow to +z, lying `off` from the street's middle with the street to its -x, and where you come aboard.
export const RAFT = { long: 25, half: 3.2, deck: 0.72, off: 6.3, gangways: [9.6, -5.45] };
// Room for it, its poles' ends and its sweep.
const RAFT_BOX = { w: 7.2, d: 31 }, PIER = { w: 8.4, d: 3.2 }, ARCH = { w: 8.4, d: 26 }, RACK = { w: 4.2, d: 3.6 };
const MARGIN = 0.6, ROW = 3.6; // metres between things, and boats from anything
export const RIVER = { width: 42, bank: 22 }; // metres: how wide a river is laid out for, and where its near bank is
const PAINTS = ['#d9694a', '#2f8a8c', '#d9a441', '#8f4a5c', '#4a6fa0'];
const REEDS = [['#b9a468', '#a9945c', '#c4b079', '#9a8652'], ['#a39a86', '#968d78', '#b0a792', '#877e6a'], ['#c4ac77', '#b59d66', '#d0ba86', '#a68f58']];

const step = (p: At, d: At, t: number): At => ({ x: p.x + d.x * t, z: p.z + d.z * t });
const heading = (a: number): At => ({ x: Math.sin(a), z: Math.cos(a) });
const angle = (d: At) => Math.atan2(d.x, d.z);

// The corners of a rectangle, and how far apart two are: less than 0 if they overlap.
function corners(s: Box): At[] {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const [dx, dz] = turn(u * s.w / 2, v * s.d / 2, s.facing); return { x: s.x + dx, z: s.z + dz }; });
}
export function gap(a: Box, b: Box): number {
  const ca = corners(a), cb = corners(b);
  let most = -Infinity;
  for (const f of [a.facing, a.facing + Math.PI / 2, b.facing, b.facing + Math.PI / 2]) {
    const ux = Math.sin(f), uz = Math.cos(f), pa = ca.map(p => p.x * ux + p.z * uz), pb = cb.map(p => p.x * ux + p.z * uz);
    most = Math.max(most, Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
  }
  return most;
}
// How far a point is from a rectangle, 0 inside it.
export function fromBox(s: Box, p: At): number {
  const [u, v] = turn(p.x - s.x, p.z - s.z, -s.facing);
  return Math.hypot(Math.max(0, Math.abs(u) - s.w / 2), Math.max(0, Math.abs(v) - s.d / 2));
}

// Along a walk's points: how far along the nearest point to p is, the point so far along, and those between two such.
function alongOf(points: At[], p: At): number {
  let best = Infinity, at = 0, gone = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], long = far(a, b), t = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (long * long)));
    const d = far(p, step(a, { x: (b.x - a.x) / long, z: (b.z - a.z) / long }, t * long));
    if (d < best) { best = d; at = gone + t * long; }
    gone += long;
  }
  return at;
}
function pointOf(points: At[], s: number): At {
  for (let i = 0; i + 1 < points.length; i++) {
    const long = far(points[i], points[i + 1]);
    if (s <= long || i + 2 === points.length) { const t = Math.min(1, Math.max(0, s / long)); return { x: points[i].x + (points[i + 1].x - points[i].x) * t, z: points[i].z + (points[i + 1].z - points[i].z) * t }; }
    s -= long;
  }
  return points[0];
}
export const lengthOf = (points: At[]) => points.slice(1).reduce((t, p, i) => t + far(p, points[i]), 0);
export function stretch(points: At[], s0: number, s1: number): At[] {
  const at: number[] = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + far(points[i - 1], points[i]));
  const between = points.filter((_, i) => at[i] > Math.min(s0, s1) && at[i] < Math.max(s0, s1));
  return [pointOf(points, s0), ...(s1 > s0 ? between : between.reverse()), pointOf(points, s1)];
}

// On a lake, or along a river's bank.
export function planLethmari(seed: string, river = false): LethmariPlan {
  const rand = randomFrom(`lethmari ${river ? 'river ' : ''}plan ${seed}`), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)];
  // What sort of village it is, settled first, so that the sorts harder to fit aren't rarer. Along a river, the street always turns.
  const sort: Sort = river
    ? { layout: pick(LAYOUTS.slice(1)), way: pick(WAYS), cover: pick(COVERS), count: 4 + Math.floor(rand() * 4), river }
    : { layout: pick(LAYOUTS), way: pick(WAYS), cover: pick(COVERS), count: 5 + Math.floor(rand() * 8), river };
  const snags: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    const plan = attempt(rand, sort);
    if (typeof plan !== 'string') return plan;
    snags[plan] = (snags[plan] ?? 0) + 1;
  }
  throw new Error(`No Lethmari village fits for seed ${seed}: ${JSON.stringify({ ...sort, snags })}`);
}

interface Sort extends Pick<LethmariPlan, 'layout' | 'way' | 'cover'> { count: number; river: boolean } // count is of huts

// One go at it, or what wouldn't fit.
function attempt(rand: () => number, { layout, way, cover, count, river }: Sort): LethmariPlan | string {
  const some = (a: number, b: number) => a + rand() * (b - a), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)], chance = (p: number) => rand() < p;
  const shuffled = <T>(from: readonly T[]) => from.map(v => [rand(), v] as const).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const box = (at: At, facing: number, { w, d }: { w: number; d: number }, mirror = chance(0.5)): Box => ({ x: at.x, z: at.z, facing, mirror, w, d, r: Math.hypot(w, d) / 2, walk: d / 2 });
  let pieces: Box[] = [], joins: [Box, Box][] = [];
  const clear = (s: Box, friends: Box[] = [], margin = MARGIN) => pieces.every(o => friends.includes(o) || gap(s, o) >= margin);
  const keep = <T extends Box>(s: T, friends: Box[] = []): T => { pieces.push(s); for (const f of friends) joins.push([f, s]); return s; };

  // The lake, and where the street meets its shore. On a river, the street
  // turns one way (`sign`, to -x if 1) along it, so it starts the other side of the middle.
  let lake: Lake;
  if (river) lake = { kind: 'river', ...RIVER };
  else { const rz = some(82, 100); lake = { z: 22 - rz, rx: some(110, 135), rz }; }
  const wet = (p: At, deep = 2.5) => ashore(lake, p.x, p.z) < -deep, dry = (p: At, high = 2) => ashore(lake, p.x, p.z) > high;
  const bisect = (f: (t: number) => number, target: number, hi: number) => { let lo = 0; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < target) lo = m; else hi = m; } return lo; };
  const g = river ? some(-0.12, 0.12) : some(-0.3, 0.3), out = heading(g), inn = heading(g + Math.PI), across = { x: Math.cos(g), z: -Math.sin(g) };
  const sign = river ? (chance(0.5) ? 1 : -1) : 0, start = { x: sign * (layout === 'forked' ? 16 : 24), z: 0 };
  const landing = step(start, out, bisect(t => ashore(lake, start.x + out.x * t, start.z + out.z * t), 0, 80));
  const gateAt = step(landing, out, bisect(t => { const p = step(landing, out, t); return landAt(lake, p.x, p.z); }, STREET - 0.04, 20));
  const gate: Spot = { ...gateAt, facing: g, mirror: false, r: 0, walk: 0 };

  // The street, out from the shore, straight or bent, perhaps forking, with the way up to the chief's door at its end.
  const walks: Walk[] = [], segments: Box[][] = [];
  const lay = (walk: Walk, friends: Box[] = []) => {
    const boxes = walk.points.slice(1).map((b, i) => {
      const a = walk.points[i], long = far(a, b), more = i + 2 < walk.points.length ? walk.w * 0.35 : 0, d = heading(towards(a, b));
      return box(step(a, d, (long + more) / 2), towards(a, b), { w: walk.w, d: long + more }, false);
    });
    if (!boxes.every(s => clear(s, friends))) return false;
    walks.push(walk); segments.push(boxes);
    boxes.forEach((s, i) => keep(s, [...friends, ...boxes.slice(0, i)]));
    return true;
  };
  const first = river ? some(12, 15) : (layout === 'straight' ? some(44, 54) : some(36, 44)) + Math.max(0, count - 8) * 1.5, bend = step(landing, inn, first);
  let end = bend, ahead = inn, arm: At[] | null = null;
  if (river) {
    ahead = heading(g + Math.PI + sign * some(1.4, 1.65)); end = step(bend, ahead, some(40, 48) + count);
    if (layout === 'forked') arm = [bend, step(bend, heading(g + Math.PI - sign * some(1.4, 1.65)), some(14, 20))];
  } else if (layout !== 'straight') {
    const turned = (chance(0.5) ? 1 : -1) * some(0.4, 0.75);
    ahead = heading(g + Math.PI + turned); end = step(bend, ahead, some(13, 22));
    if (layout === 'forked') arm = [bend, step(bend, heading(g + Math.PI - Math.sign(turned) * some(0.5, 0.85)), some(14, 24))];
  }
  lay({ points: layout === 'straight' ? [gateAt, bend] : [gateAt, bend, end], w: SPINE, parent: -1 });
  const top = step(end, ahead, RAMP.long);
  if (!lay({ points: [end, top], w: RAMP.w, parent: 0, rise: RAMP.rise }, segments[0])) return 'ramp';
  if (arm && !lay({ points: arm, w: LANE, parent: 0 }, segments[0])) return 'fork';
  const deep = (s: Box, depth = 2.5) => corners(s).every(c => wet(c, depth)) && wet(s, depth);

  // What the street comes ashore on, from a little behind where it meets the land.
  const reach = far(gateAt, landing) + 1;
  const shoreRoom = way === 'bridge' ? { w: 7.4, d: reach + 2.3 } : way === 'quay' ? { w: 19, d: reach + 4.5 } : { w: 9, d: reach + 1 };
  const shore = keep(box(step(gateAt, inn, shoreRoom.d / 2 - 1), g, shoreRoom, false), segments[0]);
  const planks = way === 'bridge' ? shoreRoom.d - 1 : way === 'quay' ? reach + 1.5 : 0;

  // The chief's house at the end of it all.
  const chief = box(step(top, ahead, CHIEF.front - 0.03), angle(ahead) + Math.PI, CHIEF);
  if (!deep(chief, 3) || !clear(chief, segments[1])) return 'chief';
  keep(chief, segments[1]);
  const chiefEntry: Entry = { walk: 1, foot: top, door: within(chief, CHIEF.door.x, CHIEF.door.z) };

  // What's left of the bridge under the street, if that's what it is.
  const piers: Box[] = [];
  if (way === 'bridge') for (let t = some(4, 8); t < first - 2; t += some(10.5, 12)) {
    const p = box(step(landing, inn, t), g, PIER, false);
    if (wet(p, 1) && clear(p, segments[0])) piers.push(keep(p, segments[0]));
  }

  // The raft alongside the street, in deep enough water.
  // On a river, it lies along the stretch that follows the bank, on the side out towards the middle.
  const leg = river ? { from: bend, d: ahead, f: angle(ahead), lo: RAFT.long / 2 + 3, hi: far(bend, end) - RAFT.long / 2 - 1.5 }
    : { from: landing, d: inn, f: g, lo: RAFT.long / 2 + 5, hi: first - RAFT.long / 2 - 1.5 };
  const aside = { x: Math.cos(leg.f), z: -Math.sin(leg.f) };
  const side = river ? (aside.x * inn.x + aside.z * inn.z > 0 ? 1 : -1) : chance(0.5) ? 1 : -1;
  let raft: (Box & { gangways: Entry[] }) | null = null;
  for (let i = 0; i < 30 && !raft; i++) {
    const s = box(step(step(leg.from, leg.d, some(leg.lo, leg.hi)), aside, side * RAFT.off), leg.f, RAFT_BOX, side < 0);
    if (deep(s, 3.5) && clear(s, [...segments[0], ...piers])) raft = keep(Object.assign(s, { gangways: RAFT.gangways.map(z => ({ walk: 0, foot: within(s, -RAFT.off, z), door: within(s, -RAFT.half + 1.6, z) })) }), [...segments[0], ...piers]);
  }
  if (!raft) return 'raft';

  // Lanes off the street and the fork, some turning, all of them over water.
  const lanes = 1 + Math.ceil(count / 3.2), from = arm ? [0, 0, 2] : [0];
  for (let tries = 0; tries < 60 && walks.length < 2 + (arm ? 1 : 0) + lanes; tries++) {
    const parent = pick(from), points = walks[parent].points, long = lengthOf(points);
    const s = some(parent === 0 ? planks + 6 : 3, long - (parent === 0 ? 3 : 2)), at = pointOf(points, s), d = heading(towards(pointOf(points, s - 0.5), pointOf(points, s + 0.5)));
    if (!wet(at, 3)) continue;
    if (walks.some((w, i) => w.parent === parent && i > 1 && far(w.points[0], at) < 9)) continue;
    const dir = angle(d) + (chance(0.5) ? 1 : -1) * (Math.PI / 2 + some(-0.3, 0.3)), lane = [at, step(at, heading(dir), river ? some(4, 7) : some(8, 12 + count * 0.6))];
    if (chance(0.45)) { const turned = [dir + some(1.1, 1.6), dir - some(1.1, 1.6)].sort((a, b) => Math.cos(a - angle(inn)) > Math.cos(b - angle(inn)) ? -1 : 1)[chance(0.75) ? 0 : 1]; lane.push(step(lane[1], heading(turned), river ? some(5, 10) : some(7, 16))); }
    if (lane.slice(1).every(p => wet(p, 3)) && wet(step(lane[0], heading(dir), 4), 3)) lay({ points: lane, w: LANE, parent }, segments[parent]);
  }

  // Things that front a walk: along either side of a stretch of it, or across the end of a lane.
  const ended = new Set<number>();
  const frontage = (room: { w: number; d: number; front: number }, goes = 80) => {
    const choices = walks.flatMap((w, i) => i === 1 ? [] : w.points.slice(1).map((b, k) => ({ walk: i, k, a: w.points[k], b })));
    for (let i = 0; i < goes; i++) {
      const { walk, k, a, b } = pick(choices), long = far(a, b), w = walks[walk].w, d = heading(towards(a, b)), last = walk > 1 && k + 2 === walks[walk].points.length;
      let s: Box;
      if (last && !ended.has(walk) && chance(0.25)) s = box(step(b, d, room.front - 0.2), angle(d) + Math.PI, room);
      else {
        const t = some(room.w / 2 + 0.5, long - (last ? room.w / 2 - 0.5 : room.w / 2 + 0.5)), foot = step(a, d, t), aside = chance(0.5) ? 1 : -1;
        if (walk === 0 && alongOf(walks[0].points, foot) < planks + room.w / 2) continue;
        const n = { x: d.z * aside, z: -d.x * aside };
        s = box(step(foot, n, w / 2 + room.front - 0.1), angle(n) + Math.PI, room);
      }
      if (!deep(s) || !clear(s, [segments[walk][k]])) continue;
      if (gap(s, segments[walk][k]) > 0.2) continue;
      if (last && fromBox(s, b) < 0.01) ended.add(walk);
      return { s, walk, k };
    }
    return null;
  };
  const enter = (s: Box, walk: number, door: { x: number; z: number }): Entry => {
    const at = within(s, door.x, door.z), along = alongOf(walks[walk].points, at);
    return { walk, foot: pointOf(walks[walk].points, along), door: at };
  };

  // Trades out on the water first, so the huts don't take all the room, then the huts.
  const wanted = Math.min(4, 2 + Math.floor(rand() * (count - 1) / 3)), kinds = shuffled(Object.keys(TRADES) as Trade[]).slice(0, wanted), trades: Workplace[] = [];
  for (const kind of kinds.filter(k => !TRADES[k].ashore)) {
    const room = TRADES[kind], found = frontage({ ...room, front: room.d / 2 - 0.15 });
    if (found) trades.push(keep(Object.assign(found.s, { kind, entry: enter(found.s, found.walk, { x: 0, z: room.d / 2 - 1 }) }), [segments[found.walk][found.k]]));
  }
  const huts: Hut[] = [];
  for (let i = 0; i < count; i++) {
    const found = frontage(HUT);
    if (!found) continue;
    const paint = shuffled(PAINTS).slice(0, 2) as [string, string];
    huts.push(keep(Object.assign(found.s, { entry: enter(found.s, found.walk, HUT.door), plan: { seed: String(Math.floor(rand() * 1e6)), paint, reed: pick(REEDS), steep: some(1.45, 2.2), net: chance(0.6), fish: chance(0.6) }, sitter: chance(0.4) }), [segments[found.walk][found.k]]));
  }
  if (huts.length < Math.max(4, count - 1)) return 'huts';

  // Lanes left with nothing on them are taken up again, but for one to fish from.
  const used = new Set([...huts.map(h => h.entry.walk), ...trades.flatMap(t => t.entry ? [t.entry.walk] : [])]);
  let spare = 1;
  const drop = new Set(walks.flatMap((w, i) => i < 2 || w === walks[0] || (arm && i === 2) || used.has(i) || spare-- > 0 ? [] : [i]));
  if (drop.size) {
    const renumber = new Map<number, number>(), gone = new Set(segments.filter((_, i) => drop.has(i)).flat());
    walks.forEach((_, i) => { if (!drop.has(i)) renumber.set(i, renumber.size); });
    for (const e of [...huts.map(h => h.entry), ...trades.flatMap(t => t.entry ? [t.entry] : [])]) e.walk = renumber.get(e.walk) ?? 0;
    const kept = [...ended].filter(i => !drop.has(i)).map(i => renumber.get(i) ?? 0);
    ended.clear(); kept.forEach(i => ended.add(i));
    for (const list of [walks, segments] as unknown[][]) { const left = list.filter((_, i) => !drop.has(i)); list.length = 0; list.push(...left); }
    pieces = pieces.filter(s => !gone.has(s)); joins = joins.filter(([a, b]) => !gone.has(a) && !gone.has(b));
  }

  // Ashore: the road in, the hunter's rack and any trades kept there, off the road and out of the wet.
  const road = [step(step(gateAt, out, 44), across, some(-12, 12)), step(step(gateAt, out, 22), across, some(-3, 3)), step(gateAt, out, 7), step(gateAt, out, 1.5)];
  const onLand = (room: { w: number; d: number }) => {
    for (let i = 0; i < 80; i++) {
      const at = step(step(landing, across, (chance(0.5) ? 1 : -1) * some(7, 28)), out, some(4, 18));
      const s = box(at, towards(at, gateAt) + some(-0.5, 0.5), room);
      if (corners(s).every(c => dry(c, 1.8)) && fromPath(s.x, s.z, road) > s.r + 2.5 && clear(s, [], 2.5) && Math.abs(s.x) + s.r < 54 && s.z + s.r < 54) return keep(s);
    }
    return null;
  };
  const rack = onLand(RACK);
  if (!rack) return 'rack';
  for (const kind of kinds.filter(k => TRADES[k].ashore)) { const s = onLand(TRADES[kind]); if (s) trades.push(Object.assign(s, { kind, entry: null })); }
  if (trades.length < 2) return 'trades';

  // More of the bridge standing out in the lake, past everything, if it was a bridge.
  let arch: Box | null = null;
  if (way === 'bridge' && !river && chance(0.6)) {
    const past = Math.max(...pieces.flatMap(corners).map(c => (c.x - landing.x) * inn.x + (c.z - landing.z) * inn.z));
    const s = box(step(landing, inn, past + 5 + ARCH.d / 2), g, ARCH, false);
    if (deep(s, 6) && clear(s, [], 3)) arch = keep(s);
  }

  // Ways along the planks: from anything on them, back to where its lane leaves its parent, and so on, and out again.
  const starts = walks.map(w => w.parent < 0 ? 0 : alongOf(walks[w.parent].points, w.points[0]));
  const route = (a: { walk: number; s: number }, b: { walk: number; s: number }): At[] => {
    const up = (w: number) => { const chain = [w]; while (walks[chain[chain.length - 1]].parent >= 0) chain.push(walks[chain[chain.length - 1]].parent); return chain; };
    const ca = up(a.walk), cb = up(b.walk), common = ca.find(w => cb.includes(w)) ?? 0;
    const climb = (from: { walk: number; s: number }, chain: number[]) => {
      const points: At[] = [];
      let s = from.s;
      for (const w of chain) { if (w === common) break; points.push(...stretch(walks[w].points, s, 0)); s = starts[w]; }
      return { points, s };
    };
    const there = climb(a, ca), back = climb(b, cb);
    return [...there.points, ...stretch(walks[common].points, there.s, back.s), ...back.points.reverse()].filter((p, i, all) => i === 0 || far(p, all[i - 1]) > 0.05);
  };
  const at = (e: Entry) => ({ walk: e.walk, s: alongOf(walks[e.walk].points, e.foot) });
  const entries = [chiefEntry, ...huts.map(h => h.entry), ...trades.flatMap(t => t.entry ? [t.entry] : []), ...raft.gangways];
  const inward = (e: Entry) => [...route({ walk: 0, s: 0 }, at(e)), e.door];
  const paths: At[][] = [[...road, ...inward(chiefEntry)], ...entries.slice(1).map(inward)];

  // Trodden ashore, from the street to the rack and the trades there.
  const landThings = [rack, ...trades.filter(t => !t.entry)];
  const ways = new Ways(landThings.map(s => ({ ...s, walk: s.r + 0.3 })), () => 1e3, rand() * 100, 0, p => dry(p, 2.2) && fromBox(shore, p) > 0.6);
  ways.tread(road);
  const trodden: At[][] = [];
  for (const s of landThings) {
    const path = ways.find(within(s, 0, s.r + 1), p => far(p, road[road.length - 1]) < 1.3 || fromPath(p.x, p.z, road.slice(1)) < 0.6);
    if (!path) return 'ashore';
    trodden.push(path); paths.push(path);
  }

  // Neighbours calling on each other, and at the raft, the trades and the chief's.
  const rounds: At[][] = [], doors = shuffled(huts), calls = shuffled(entries);
  for (let i = 0; i < 6 && rounds.length < 4; i++) {
    const home = doors[i % doors.length], to = calls.find(c => c !== home.entry && far(c.door, home.entry.door) > 14 && !rounds.some(r => far(r[r.length - 1], c.door) < 1));
    if (to) rounds.push([home.entry.door, ...route(at(home.entry), at(to)), to.door]);
  }
  if (rounds.length < 2) return 'rounds';
  const ends: Spot[] = walks.flatMap((w, i) => {
    if (i < 2 || ended.has(i) || w.parent < 0) return [];
    const b = w.points[w.points.length - 1], d = towards(w.points[w.points.length - 2], b);
    return [{ ...step(b, heading(d), -0.25), facing: d, mirror: false, r: 0, walk: 0 }];
  });

  // Boats go round outside it all, a little further out than anything, and back again further out still, as far as the water's deep.
  // On a river, up and down beyond it all.
  const afloat = pieces.filter(s => s !== shore && s !== rack && !landThings.includes(s as Workplace));
  const middle = { x: afloat.reduce((t, s) => t + s.x, 0) / afloat.length, z: afloat.reduce((t, s) => t + s.z, 0) / afloat.length };
  const N = 96, outmost = Array.from({ length: N }, (_, k) => { const u = heading(k / N * Math.PI * 2); return Math.max(...afloat.flatMap(corners).map(c => (c.x - middle.x) * u.x + (c.z - middle.z) * u.z)) + ROW; });
  const ring = (k: number, more: number) => step(middle, heading(k / N * Math.PI * 2), outmost[((k % N) + N) % N] + more);
  const facing = Math.round(angle(inn) / (Math.PI * 2) * N);
  let circuit: At[];
  const reaches = afloat.flatMap(corners), west = Math.min(...reaches.map(c => c.x)) - 8, east = Math.max(...reaches.map(c => c.x)) + 8, beyond = Math.min(...reaches.map(c => c.z)) - ROW;
  if (river) {
    const n = Math.ceil((east - west) / 4), line = (more: number) => Array.from({ length: n + 1 }, (_, i) => ({ x: west + (east - west) * i / n, z: beyond - more }));
    circuit = [...line(0), ...line(5).reverse()];
    if (!circuit.every(p => wet(p, 2.5))) return 'circuit';
  } else {
    const open = (k: number) => wet(ring(k, 0), 8) && wet(ring(k, 5), 8);
    let lo = facing, hi = facing;
    while (open(lo - 1) && facing - lo < N / 2) lo--;
    while (open(hi + 1) && hi - facing < N / 2) hi++;
    if (hi - lo < N * 0.4) return 'circuit';
    circuit = [...Array.from({ length: hi - lo + 1 }, (_, i) => ring(lo + i, 0)), ...Array.from({ length: hi - lo + 1 }, (_, i) => ring(hi - i, 5))];
  }

  // Open water among it all, for a child learning to pole if there's room enough, and for ducks.
  const taken: At[][] = [];
  const pool = (r: number, room: number) => {
    for (let i = 0; i < 100; i++) {
      const k = Math.floor(rand() * N), c = step(middle, heading(k / N * Math.PI * 2), some(0.2, 1) * (outmost[k] - ROW - r - 2));
      const loop = Array.from({ length: 6 }, (_, j) => step(c, heading(j / 6 * Math.PI * 2 + some(-0.2, 0.2)), r * some(0.85, 1.1)));
      if (loop.every(p => wet(p, 5) && afloat.every(s => fromBox(s, p) > room) && fromPath(p.x, p.z, circuit, true) > 5) && taken.every(o => far(o[0], loop[0]) > 10)) { taken.push(loop); return loop; }
    }
    return null;
  };
  const learning = pool(some(3.6, 4.6), 3), pools = [pool(some(2, 3.4), 1.6), pool(some(2, 3.4), 1.6)].filter(p => p !== null);
  let fishing: Spot | null = null;
  for (let i = 0; i < 40 && !fishing; i++) {
    const p = river ? { x: chance(0.5) ? east + some(4, 12) : west - some(4, 12), z: beyond - some(0, 4) } : ring(facing + Math.round((chance(0.5) ? 1 : -1) * some(4, 20)), 5 + some(9, 16));
    if (wet(p, river ? 3 : 9)) fishing = { ...p, facing: some(0, 6.28), mirror: false, r: 0, walk: 0 };
  }
  if (!fishing) return 'fishing';
  // If there's nowhere among the huts, the ducks keep out beyond the boats.
  if (!pools.length) { const c = step(fishing, heading(some(0, 6.28)), 8); pools.push(Array.from({ length: 6 }, (_, j) => step(c, heading(j / 6 * Math.PI * 2), 3))); }

  // Trees ashore, and reeds in the shallows, clear of the street and the road.
  const trees: LethmariPlan['trees'] = [];
  for (let i = 0; i < 120 && trees.length < 6; i++) {
    const p = step(step(landing, across, some(-36, 36)), out, some(5, 30)), near = ashore(lake, p.x, p.z) < 14;
    if (dry(p, 4) && fromPath(p.x, p.z, road) > 5 && trodden.every(t => fromPath(p.x, p.z, t) > 2.5) && fromBox(shore, p) > 4 && landThings.every(s => fromBox(s, p) > 3) && trees.every(t => far(t, p) > 7)) trees.push({ ...p, kind: near && chance(0.7) ? 'willow' : pick(['oak', 'birch', 'willow'] as const), size: some(1.1, 1.6) });
  }
  const beds: LethmariPlan['beds'] = [];
  for (let i = 0; i < 120 && beds.length < 6; i++) {
    const p = step(step(landing, across, some(-34, 34)), inn, some(-2, 4)), d = ashore(lake, p.x, p.z);
    if (d < -0.5 && d > -3 && fromPath(p.x, p.z, walks[0].points) > 6 && fromBox(shore, p) > 4 && beds.every(b => far(b, p) > 8)) beds.push({ ...p, spread: some(2.5, 5.5) });
  }

  return { layout, way, cover, lake, gate, landing, reach, planks, road, trodden, walks, shore, piers, chief: Object.assign(chief, { entry: chiefEntry }), raft, huts, trades, rack, arch, pieces, touching: joins.map(([a, b]): [number, number] => [pieces.indexOf(a), pieces.indexOf(b)]), paths, rounds, ends, circuit, learning, pools, fishing, trees, beds };
}
