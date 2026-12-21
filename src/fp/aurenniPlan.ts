// How one Aurenni village is laid out, worked out from its seed, with nothing
// drawn. Every village is camped in the paved middle of some ancient town: a
// common fire and a long table, the chief's house up on the platform an old
// temple stood on, houses in the corners of what's left, a lamp kept burning in
// a piece of the old work, a trader, a hunter, and the old road in. What changes
// is whether they live round a square, along a street or where two streets
// cross, how many houses there are, what's left at the way in, what the lamp is
// kept in, which trades are followed, which ruins stand about and how much of
// the colonnades still stands. Paths are trodden last, as in brennoiPlan.ts.
// Metres, the way in from about +z.

import type { Variation } from './humbleHomes';
import type { KindId } from './landmarks';
import { randomFrom } from './landmarks';
import { turn } from './solids';
import { fromPath } from './village';
import { Ways, far, front, towards, within, type At, type Spot } from './villagePlan';

const LAYOUTS = ['square', 'street', 'crossing'] as const, WAYS = ['arch', 'gate', 'tombs'] as const, HOLDERS = ['shrine', 'column', 'niche'] as const;
export type Trade = keyof typeof TRADES;
export const TRADES = {
  vines: { r: 5.4, walk: 4.8 }, press: { r: 4.2, walk: 3.6 }, mill: { r: 4, walk: 3.4 }, goats: { r: 6.2, walk: 5.6 },
  garden: { r: 4.4, walk: 3.8 }, mason: { r: 4.4, walk: 3.8 }, loom: { r: 3.6, walk: 3.1 },
} satisfies Record<string, { r: number; walk: number }>;
// What else of the ancients' stands about: the landmark it is, where the middle
// of it is in the model, and how far it reaches from a line `long` either side of that, along its x.
export type Ruin = keyof typeof RUINS;
export const RUINS = {
  tower: { kind: 'tower', variant: 'broken', mid: [0, 3], long: 0, r: 9 },
  dome: { kind: 'dome', variant: 'broken', mid: [0, -2.2], long: 0, r: 13 },
  house: { kind: 'house', variant: 'roofless', mid: [0.2, 1.2], long: 0, r: 7 },
  hut: { kind: 'house', variant: 'round', mid: [0.2, 0.5], long: 0, r: 5.2 },
  obelisk: { kind: 'obelisk', variant: 'fallen', mid: [9.3, 0], long: 10, r: 3.6 },
  aqueduct: { kind: 'aqueduct', variant: 'gap', mid: [0, 0.5], long: 24, r: 4.6 },
  door: { kind: 'door', variant: 'open', mid: [0.5, 1.3], long: 3.5, r: 4.2 },
} satisfies Record<string, { kind: KindId; variant: string; mid: [number, number]; long: number; r: number }>;

export interface House extends Spot { plan: Variation; sitter: boolean }
// The platform an old temple stood on: w across, d from front to back, h high, steps out of its front `long` and `half` either side of the middle.
export interface Podium extends Spot { w: number; d: number; h: number; half: number; long: number }
export interface Column extends At { h: number; whole: boolean }
export interface Slab extends At { w: number; d: number; facing: number } // a paved rectangle
export interface AurenniPlan {
  layout: typeof LAYOUTS[number]; way: typeof WAYS[number]; holder: typeof HOLDERS[number];
  podium: Podium; chief: Spot;   // the chief's house stands on the podium
  fire: Spot; table: Spot; lamp: Spot; blanket: Spot; rack: Spot;
  houses: House[]; trades: (Spot & { kind: Trade })[];
  columns: (Column & Spot)[]; lintels: [number, number][]; // which columns still carry a stone across
  paving: Slab[];
  gate: Spot; posts: Spot[];  // the middle of the way in, facing out, and what stands either side
  tombs: Spot[];              // along the road outside, for the way in lined with them
  milestone: Spot | null;
  paths: At[][];              // the first is the way in from outside
  rounds: At[][];             // where people going about go, from end to end
  edge: (angle: number) => number; // how far out anyone goes, at an angle from +z
  ruins: (Spot & { kind: Ruin })[]; trees: (At & { size: number; oak: boolean })[];
}

export const FIRE_RING = 3.6;   // where the paths end, clear of the seats
export const CHIEF_AT = 3.7;    // how far the house stands from the back of the podium
export const GATE_HALF = { arch: 5.5, gate: 3.6, tombs: 3.8 };
const POST_ROOM = { arch: { r: 2.2, walk: 1.9 }, gate: { r: 1.8, walk: 1.5 }, tombs: { r: 1.6, walk: 1.3 } };
const HOLDER_ROOM = { shrine: { r: 4.6, walk: 4.3 }, column: { r: 2.4, walk: 1.9 }, niche: { r: 3.8, walk: 3.3 } };
const HOUSE = { r: 6.8, walk: 6.1 }, FIRE = { r: 4.4, walk: 3.2 }, TABLE = { r: 4.8, walk: 4.2 }, CHIEF = { r: 6.5, walk: 6 };
const COLUMN = { r: 1.1, walk: 1.0 }, TOMB = { r: 1.6, walk: 1.3 };
const WIDEST = 50, RIM = 2.6; // metres: how far anything may be from the middle, and the edge from anything
export const WHOLE = 5; // how tall a column still whole stands, to the top of its shaft
const CLOTHS = ['#d8c9a8', '#a3302a', '#b98a54', '#4d6b62', '#8e7a58', '#6f7f5a'];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// A point in a rectangle's own frame, and how far outside the rectangle it is (less than 0 inside).
const local = (r: At & { facing: number }, p: At) => { const [x, z] = turn(p.x - r.x, p.z - r.z, -r.facing); return { x, z }; };
export const outside = (r: At & { facing: number; w: number; d: number }, p: At) => {
  const q = local(r, p), dx = Math.abs(q.x) - r.w / 2, dz = Math.abs(q.z) - r.d / 2;
  return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
};
export const paved = (p: Pick<AurenniPlan, 'paving'>, at: At) => p.paving.some(s => outside(s, at) < 0);

// How high the ground is: up on the podium, on its steps or on the level.
export function groundOf({ podium: p }: Pick<AurenniPlan, 'podium'>, x: number, z: number): number {
  const q = local(p, { x, z });
  if (Math.abs(q.x) <= p.w / 2 && Math.abs(q.z) <= p.d / 2) return p.h;
  if (Math.abs(q.x) <= p.half && q.z > p.d / 2 && q.z < p.d / 2 + p.long) return p.h * (p.d / 2 + p.long - q.z) / p.long;
  return 0;
}
// Where you come to the foot of the podium's steps.
export const stepsFoot = (p: Podium) => within(p, 0, p.d / 2 + p.long + 1.3);
// How far a point is outside the podium, with its steps and the walls either side of them (less than 0 on it).
export const fromPodium = (p: Podium, at: At) => {
  const steps = { ...within(p, 0, p.d / 2 + (p.long + 0.2) / 2), facing: p.facing, w: (p.half + 0.9) * 2, d: p.long + 0.2 };
  return Math.min(outside(p, at), outside(steps, at));
};

// Where a ruin's model goes, given where its middle is.
export const ruinAt = (r: Spot & { kind: Ruin }) => within(r, -RUINS[r.kind].mid[0], -RUINS[r.kind].mid[1]);
const ruinLine = (r: Spot & { kind: Ruin }): At[] => [-1, 1].map(s => within(r, s * Math.max(0.01, RUINS[r.kind].long), 0)); // never quite a point, which fromPath can't measure from
export const fromRuin = (r: Spot & { kind: Ruin }, p: At) => fromPath(p.x, p.z, ruinLine(r)) - RUINS[r.kind].r;

export const everything = (p: Pick<AurenniPlan, 'fire' | 'table' | 'lamp' | 'blanket' | 'rack' | 'houses' | 'trades' | 'columns' | 'posts'>): Spot[] =>
  [p.fire, p.table, p.lamp, p.blanket, p.rack, ...p.houses, ...p.trades, ...p.columns, ...p.posts];

export function planAurenni(seed: string): AurenniPlan {
  const rand = randomFrom(`aurenni plan ${seed}`), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)];
  // What sort of village it is, settled first, so that the sorts harder to fit aren't rarer.
  const sort: Sort = { layout: pick(LAYOUTS), way: pick(WAYS), holder: pick(HOLDERS), count: 4 + Math.floor(rand() * 5) };
  const snags: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    const plan = attempt(rand, sort);
    if (typeof plan !== 'string') return plan;
    snags[plan] = (snags[plan] ?? 0) + 1;
  }
  throw new Error(`No Aurenni village fits for seed ${seed}: ${JSON.stringify({ ...sort, snags })}`);
}

interface Sort extends Pick<AurenniPlan, 'layout' | 'way' | 'holder'> { count: number } // count is of houses
// A stretch of paving's edge that houses can face, and which way is out from it.
interface Front { a: At; b: At; out: At }

// One go at it, or what wouldn't fit.
function attempt(rand: () => number, { layout, way, holder, count }: Sort): AurenniPlan | string {
  const some = (a: number, b: number) => a + rand() * (b - a), chance = (p: number) => rand() < p, pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)];
  const shuffled = <T>(from: readonly T[]) => from.map(v => [rand(), v] as const).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const spot = (at: At, facing: number, { r, walk }: { r: number; walk: number }): Spot => ({ ...at, facing, mirror: chance(0.5), r, walk });

  // The paving they live round, and the edges of it houses can face.
  const hw = some(2.6, 3.3), pz = some(5.5, 7);
  let paving: Slab[], fronts: Front[], head: number, mouth: number;
  const slab = (x0: number, z0: number, x1: number, z1: number): Slab => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, facing: 0 });
  const along = (x0: number, z0: number, x1: number, z1: number, ox: number, oz: number): Front => ({ a: { x: x0, z: z0 }, b: { x: x1, z: z1 }, out: { x: ox, z: oz } });
  if (layout === 'square') {
    const q = 5.5 + count + some(0, 1.5);
    head = -q; mouth = q + some(4, 7);
    paving = [slab(-q, -q, q, q), slab(-hw, q, hw, mouth)];
    fronts = [along(-q, -q - 4, -q, q + 2, -1, 0), along(q, -q - 4, q, q + 2, 1, 0), along(-q, q, -hw - 2, q, 0, 1), along(hw + 2, q, q, q, 0, 1), along(-q, -q, q, -q, 0, -1)];
  } else {
    const n = Math.ceil(count / 2), back = -pz - some(3, 9);
    head = back; mouth = pz + n * some(9, 11.5) * (layout === 'crossing' ? 0.8 : 1) + some(2, 5);
    paving = [slab(-pz, -pz, pz, pz), slab(-hw, back, hw, mouth)];
    fronts = [1, -1].flatMap(s => [along(s * hw, pz, s * hw, mouth - 3, s, 0), along(s * hw, back, s * hw, -pz, s, 0), along(s * pz, -pz, s * pz, pz, s, 0)]);
    if (layout === 'crossing') {
      const reach = pz + some(12, 18);
      paving.push(slab(-reach, -hw, reach, hw));
      fronts.push(...[1, -1].flatMap(s => [along(pz, s * hw, reach - 2, s * hw, 0, s), along(-reach + 2, s * hw, -pz, s * hw, 0, s)]));
    }
  }
  const lengths = fronts.map(f => far(f.a, f.b)), total = lengths.reduce((t, l) => t + l, 0);
  const onFront = () => { let u = rand() * total, i = 0; while (u > lengths[i] && i < fronts.length - 1) u -= lengths[i++]; const f = fronts[i], t = u / lengths[i]; return { f, at: { x: f.a.x + (f.b.x - f.a.x) * t, z: f.a.z + (f.b.z - f.a.z) * t } }; };

  // The podium at the head of it, its steps coming down to the paving.
  const ph = some(0.9, 1.7), steps = Math.ceil(ph / 0.2), long = steps * 0.34, pd = some(12.5, 15);
  const podium: Podium = { x: some(-0.8, 0.8), z: head - some(0, 1.5) - long - pd / 2, facing: some(-0.05, 0.05), mirror: false, r: 0, walk: 0, w: some(13, 16.5), d: pd, h: ph, half: some(2.2, 3), long };
  const chief = { ...spot(within(podium, some(-0.6, 0.6), -pd / 2 + CHIEF_AT), podium.facing, CHIEF), mirror: false };

  const placed: Spot[] = [];
  const fits = (s: Spot) => placed.every(o => far(s, o) >= s.r + o.r) && fromPodium(podium, s) >= s.r;
  const keep = <T extends Spot>(s: T): T => { placed.push(s); return s; };
  const find = (propose: () => Spot, good: (s: Spot) => boolean = () => true, goes = 120) => {
    for (let i = 0; i < goes; i++) { const s = propose(); if (fits(s) && good(s)) return keep(s); }
    return null;
  };
  const offWay = (s: Spot) => fromPath(s.x, s.z, [{ x: 0, z: 0 }, { x: 0, z: 300 }]) > s.r + 1.5;

  const fire = keep({ x: 0, z: 0, facing: some(0, 6.28), mirror: false, ...FIRE });

  // The long table by the fire, and what's left at the way in.
  const table = find(() => { const a = some(0, 6.28), out = some(6.5, 9.5), at = { x: Math.sin(a) * out, z: Math.cos(a) * out }; return spot(at, a + Math.PI / 2 + some(-0.3, 0.3), TABLE); }, s => offWay(s) || paved({ paving }, s));
  if (!table) return 'table';
  const gate: Spot = { x: 0, z: mouth, facing: 0, mirror: chance(0.5), r: 0, walk: 0 };
  const posts = [1, -1].map(s => ({ ...spot({ x: s * GATE_HALF[way], z: mouth }, 0, POST_ROOM[way]), mirror: s < 0 }));
  if (!posts.every(fits)) return 'gate';
  posts.forEach(keep);

  // Houses in the corners of what's left, facing the paving.
  const houses: House[] = [];
  for (let i = 0; i < count * 6 && houses.length < count; i++) {
    const s = find(() => { const { f, at } = onFront(), out = some(6.6, 7.6), p = { x: at.x + f.out.x * out, z: at.z + f.out.z * out }; return spot(p, Math.atan2(-f.out.x, -f.out.z) + some(-0.12, 0.12), HOUSE); }, offWay, 8);
    if (s) houses.push(Object.assign(s, {
      plan: { seed: String(Math.floor(rand() * 1e6)), tallest: some(3.6, 6.6), column: chance(0.55), face: chance(0.5), garden: chance(0.6), tiles: chance(0.3) ? 0 : some(0.05, 0.6), cloth: [pick(CLOTHS), pick(CLOTHS), pick(CLOTHS)] },
      sitter: chance(0.45),
    }));
  }
  if (houses.length < Math.max(4, count - 1)) return 'houses';

  // The lamp somewhere along the paving's edge.
  const lamp = find(() => { const { f, at } = onFront(), out = some(-0.5, 2) + HOLDER_ROOM[holder].r; const p = { x: at.x + f.out.x * out, z: at.z + f.out.z * out }; return spot(p, towards(p, fire) + some(-0.3, 0.3), HOLDER_ROOM[holder]); }, offWay, 300);
  if (!lamp) return 'lamp';

  // The trader just inside the way in.
  const inside = { x: 0, z: mouth - 4 };
  const blanket = find(() => { const at = { x: (chance(0.5) ? 1 : -1) * some(3.6, 5.5), z: some(Math.max(FIRE_RING + 4, mouth - 14), mouth + 2) }; return spot(at, towards(at, { x: 0, z: mouth + 10 }) + some(-0.3, 0.3), { r: 3, walk: 2.4 }); },
    s => far(s, inside) > 3.5, 300);
  if (!blanket) return 'blanket';

  // The trades and the hunter, wherever there's room near the houses and off the paving.
  const homes = houses, trades: AurenniPlan['trades'] = [];
  const middle = { x: homes.reduce((t, h) => t + h.x, 0) / homes.length, z: homes.reduce((t, h) => t + h.z, 0) / homes.length };
  const beside = (s: Spot) => Math.min(...homes.map(h => far(s, h) - s.r - h.r), fromPodium(podium, s) - s.r);
  const anywhere = (room: { r: number; walk: number }, reach = 42) => () => {
    const a = some(0, 6.28), out = Math.sqrt(rand()) * reach, at = { x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out };
    return spot(at, towards(at, fire) + some(-0.4, 0.4), room);
  };
  const offPaving = (s: Spot) => paving.every(p => outside(p, s) > s.walk * 0.6);
  const wanted = Math.min(5, 2 + Math.floor(rand() * (count - 1) / 1.6));
  for (const kind of shuffled(Object.keys(TRADES) as Trade[])) {
    if (trades.length >= wanted) break;
    const s = find(anywhere(TRADES[kind]), s => { const gap = beside(s); return offWay(s) && offPaving(s) && gap < 8; });
    if (s) trades.push(Object.assign(s, { kind }));
  }
  const rack = find(anywhere({ r: 3.6, walk: 3 }), s => offWay(s) && beside(s) < 4 && offPaving(s));
  if (trades.length < 2 || !rack) return 'trades';

  // What still stands of the colonnades along the paving's edges.
  const columns: (Column & Spot)[] = [], lintels: [number, number][] = [];
  for (const f of fronts) {
    const n = Math.floor(far(f.a, f.b) / 4), lean = chance(0.5) ? 0.9 : 0.75;
    let last = -1;
    for (let k = 0; k <= n; k++) {
      const t = n ? k / n : 0.5, at = { x: f.a.x + (f.b.x - f.a.x) * t - f.out.x * 0.9, z: f.a.z + (f.b.z - f.a.z) * t - f.out.z * 0.9 };
      if (!chance(lean) || !paved({ paving }, at)) { last = -1; continue; }
      const whole = chance(0.3), s = { ...spot(at, some(0, 6.28), COLUMN), h: whole ? WHOLE : pick([0, 0.9, 1.5, 2.4, 3.4]), whole };
      if (!fits(s) || fromPath(s.x, s.z, [{ x: 0, z: 0 }, { x: 0, z: 300 }]) < 2.2) { last = -1; continue; }
      keep(s);
      if (last >= 0 && whole && columns[last].whole) lintels.push([last, columns.length]);
      last = columns.length;
      columns.push(s);
    }
  }

  // The middle of it all goes to the origin, and the whole is turned so that the way in isn't always from the same side.
  const before = { fire, table, lamp, blanket, rack, houses, trades, columns, posts }, things = everything(before);
  const corners = [-1, 1].flatMap(sx => [-1, 1].map(sz => within(podium, sx * podium.w / 2, sz * podium.d / 2)));
  const all = [...things, gate, podium, chief, ...paving];
  const lo = (key: 'x' | 'z') => Math.min(...things.map(s => s[key] - s.r), ...corners.map(c => c[key])), hi = (key: 'x' | 'z') => Math.max(...things.map(s => s[key] + s.r), ...corners.map(c => c[key]));
  const [mx, mz] = [(lo('x') + hi('x')) / 2, (lo('z') + hi('z')) / 2];
  for (const s of all) { s.x -= mx; s.z -= mz; }
  for (const c of corners) { c.x -= mx; c.z -= mz; }
  if ([...things.map(s => Math.hypot(s.x, s.z) + s.r), ...corners.map(c => Math.hypot(c.x, c.z))].some(d => d > WIDEST)) return 'too wide';
  const aim = some(-0.5, 0.5);
  for (const s of all) { [s.x, s.z] = turn(s.x, s.z, aim); s.facing += aim; }
  for (const c of corners) [c.x, c.z] = turn(c.x, c.z, aim);

  // How far out anyone goes, a little beyond everything.
  const N = 72, support = Array.from({ length: N }, (_, k) => {
    const sa = Math.sin(k / N * Math.PI * 2), ca = Math.cos(k / N * Math.PI * 2);
    return Math.max(...things.map(s => s.x * sa + s.z * ca + s.walk + RIM), ...corners.map(c => c.x * sa + c.z * ca + RIM + 1));
  });
  const edge = (a: number) => { const t = (a / (Math.PI * 2) % 1 + 1) % 1 * N, i = Math.floor(t), f = t - i; return support[i % N] * (1 - f) + support[(i + 1) % N] * f; };

  // Ways trodden from everything to the fire, the way in first, and between some of the rest.
  const ways = new Ways(things, edge, rand() * 100, RIM, p => fromPodium(podium, p) > 1.4), start = within(gate, 0, -3);
  const hub = (from: At) => ways.find(from, p => Math.abs(far(p, fire) - FIRE_RING - 0.3) < 0.5);
  const paths: At[][] = [];
  for (const from of [start, stepsFoot(podium), ...houses.map(front), ...trades.map(front), front(lamp), front(rack), front(blanket), front(table)]) {
    const path = hub(from);
    if (!path) return `path ${paths.length}`;
    paths.push(path);
  }
  paths[0].unshift(within(gate, some(-14, 14), 46), within(gate, some(-3, 3), 22), within(gate, 0, 6), within(gate, 0, 0));
  const rounds: At[][] = [], doors = shuffled(houses), calls = shuffled([...trades, rack, blanket, lamp, table, ...houses]);
  for (let i = 0; i < 4; i++) {
    const home = doors[i % doors.length], to = calls.find(c => c !== home && !rounds.some(r => far(r[r.length - 1], front(c)) < 1) && far(c, home) > 12);
    const path = to && ways.find(front(home), p => far(p, front(to)) < 0.7 && far(p, to) > to.walk + 0.2);
    if (path) { rounds.push(path); paths.push(path); }
  }
  if (rounds.length < 2) return 'rounds';

  // Outside: tombs along the road for the way lined with them, perhaps a milestone, ruins, and trees.
  const road = paths[0].slice(0, 4), byRoad = (p: At, room: number) => fromPath(p.x, p.z, road) > room;
  const tombs: Spot[] = [];
  if (way === 'tombs') for (let d = some(7, 9); d < 34 && tombs.length < 6; d += some(6, 8)) for (const s of [1, -1]) {
    const at = within(gate, s * some(4.2, 5.6), d), t = { ...spot(at, gate.facing + (s > 0 ? -Math.PI / 2 : Math.PI / 2) + some(-0.15, 0.15), TOMB), mirror: false };
    if (byRoad(t, 2.6) && chance(0.8)) tombs.push(t);
  }
  let milestone: Spot | null = null;
  if (chance(0.6)) for (let i = 0; i < 20 && !milestone; i++) { const at = within(gate, (chance(0.5) ? 1 : -1) * some(4, 6), some(14, 30)); if (byRoad(at, 3.4) && tombs.every(t => far(t, at) > 4)) milestone = spot(at, some(0, 6.28), { r: 1.7, walk: 1.4 }); }
  const outer = [...tombs, ...(milestone ? [milestone] : [])];
  const ruins: AurenniPlan['ruins'] = [], kinds = shuffled(Object.keys(RUINS) as Ruin[]).slice(0, 1 + Math.floor(rand() * 3));
  for (const kind of kinds) for (let i = 0; i < 30; i++) {
    const a = some(0, 6.28), { r, long: l } = RUINS[kind];
    if (Math.abs(wrap(a - aim)) < 0.8) continue; // not in the way in
    const out = edge(a) + r + some(1, 8), r0 = { x: Math.sin(a) * out, z: Math.cos(a) * out, facing: l ? a + Math.PI / 2 + some(-0.25, 0.25) : some(0, 6.28), mirror: false, r, walk: r, kind };
    const line = ruinLine(r0), clear = (p: At, room: number) => fromPath(p.x, p.z, line) - r > room;
    const on = (o: Spot & { kind: Ruin }) => { const [p, q] = ruinLine(o); return Array.from({ length: 9 }, (_, k) => ({ x: p.x + (q.x - p.x) * k / 8, z: p.z + (q.z - p.z) * k / 8 })); };
    if (things.every(s => clear(s, s.walk + 2)) && corners.every(c => clear(c, 2)) && paths.every(w => w.every(p => clear(p, 2)))
      && on(r0).every(p => byRoad(p, r + 3)) && outer.every(o => clear(o, 2)) && ruins.every(o => on(o).every(p => clear(p, o.r + 2)))) {
      ruins.push(r0); break;
    }
  }
  const trees: AurenniPlan['trees'] = [], grove = 5 + Math.floor(rand() * 6);
  for (let i = 0; i < 160 && trees.length < grove; i++) {
    const a = some(0, 6.28), p = { x: Math.sin(a) * (edge(a) + some(1, 14)), z: Math.cos(a) * (edge(a) + some(1, 14)) };
    if (byRoad(p, 3.5) && ruins.every(r => fromRuin(r, p) > 1.5) && outer.every(o => far(o, p) > 3.5) && trees.every(t => far(t, p) > 4.5)) trees.push({ ...p, size: some(1, 1.5), oak: chance(0.7) });
  }

  return { layout, way, holder, podium, chief, ...before, lintels, paving, gate, tombs, milestone, paths, rounds, edge, ruins, trees };
}
