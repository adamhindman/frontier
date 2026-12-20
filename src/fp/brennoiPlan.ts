// How one Brennoi village is laid out, worked out from its seed, with nothing
// drawn. Every village has a great oak, a common fire, a great bell, a chief's
// house, turf houses, a trader, a hunter and one way in. What changes is how
// they're arranged, how many houses there are, which way in it is, what the bell
// hangs from and which trades are followed. Paths are trodden last, between
// everything, and run together where it's easier to. Metres, the way in from +z.

import type { Variation } from './humbleHomes';
import { randomFrom } from './landmarks';
import { turn } from './solids';
import { fromPath } from './village';

export interface At { x: number; z: number }
// Something with a place of its own: `r` is how much room it needs, and nobody
// walking by comes within `walk`. Its front, on +z before it's turned, is where you'd go to.
export interface Spot extends At { facing: number; mirror: boolean; r: number; walk: number }

const LAYOUTS =['ring', 'lane', 'hollows'] as const, WAYS = ['trunk', 'hazels', 'boulders'] as const, FRAMES = ['engine', 'ram', 'tower', 'trees'] as const;
export type Trade = keyof typeof TRADES;
// `alone` is how far the smoke or bees keep them from any house.
export const TRADES = {
  foundry: { r: 5.3, walk: 4.6 }, carver: { r: 4.8, walk: 4.2 }, bees: { r: 6.6, walk: 6 }, charcoal: { r: 6.8, walk: 6.2, alone: 5 },
  dyer: { r: 5.8, walk: 5.2 }, mushrooms: { r: 5.4, walk: 4.8 }, hinds: { r: 5.4, walk: 4.8 },
} satisfies Record<string, { r: number; walk: number; alone?: number }>;

export interface House extends Spot { plan: Variation; sitter: boolean }
export interface BrennoiPlan {
  layout: typeof LAYOUTS[number]; way: typeof WAYS[number]; frame: typeof FRAMES[number];
  oak: Spot & { loft: boolean; leaves: number };
  swing: Spot | null; // under one of the oak's boughs
  fire: Spot; bell: Spot; chief: Spot; blanket: Spot; rack: Spot; table: Spot | null;
  houses: House[]; yards: Spot[]; trades: (Spot & { kind: Trade })[];
  gate: Spot;               // the middle of the way in, facing out, GATE_LONG from end to end
  paths: At[][];            // the first is the way in from outside
  rounds: At[][];           // where people going about go, from end to end
  lamps: (At & { facing: number })[]; strings: [At, At][]; deer: At[];
  edge: (angle: number) => number; // how far out the thicket round it is, at an angle from +z
}

export const GATE_LONG = 10, FIRE_RING = 4.6; // the ring is where the paths end, clear of the seats
export const OAK_SWING: At = { x: -7.2, z: 0 }, OAK_FOOT = 0.75; // from the oak: where the swing is, and the angle of the stair's foot
const FRAME_ROOM = { engine: { r: 6, walk: 5.4 }, ram: { r: 6.3, walk: 5.7 }, tower: { r: 4.4, walk: 3.8 }, trees: { r: 5.6, walk: 5 } };
const HOUSE = { r: 6.4, walk: 5.7 }, CHIEF = { r: 8.2, walk: 7.3 };
const WIDEST = 49, HEDGE = 3.4, VIEW = 20; // metres: how far anything may be from the middle, the thicket from anything, and any house from straight inside the way in
const TURFS = [undefined, ['#6f7f3c', '#7d8a45', '#647538', '#8a8f4c'], ['#5b7540', '#527040', '#688048', '#4b6638'], ['#6f7f3c', '#5f7a38', '#7a8a48']], BLOOMS = ['#d9c9ea', '#e8b14a', '#e8e4d6', '#d98a94', '#e6d9a0'];

const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (from: At, to: At) => Math.atan2(to.x - from.x, to.z - from.z);

// A point given from a spot's own middle, in the village.
export function within(s: Spot, x: number, z: number): At {
  const [dx, dz] = turn(s.mirror ? -x : x, z, s.facing);
  return { x: s.x + dx, z: s.z + dz };
}
export const front = (s: Spot) => within(s, 0, s.walk + 0.3);
export const everything = (p: Pick<BrennoiPlan, 'oak' | 'swing' | 'fire' | 'bell' | 'chief' | 'blanket' | 'rack' | 'table' | 'houses' | 'yards' | 'trades'>): Spot[] =>
  [p.oak, p.fire, p.bell, p.chief, p.blanket, p.rack, ...p.houses, ...p.yards, ...p.trades, ...[p.swing, p.table].filter(s => s !== null)];

export function planBrennoi(seed: string): BrennoiPlan {
  const rand = randomFrom(`brennoi plan ${seed}`), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)];
  // What sort of village it is, settled first, so that the sorts harder to fit aren't rarer.
  const sort: Sort = { layout: pick(LAYOUTS), way: pick(WAYS), frame: pick(FRAMES), count: 4 + Math.floor(rand() * 6) };
  const snags: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    const plan = attempt(rand, sort);
    if (typeof plan !== 'string') return plan;
    snags[plan] = (snags[plan] ?? 0) + 1;
  }
  throw new Error(`No Brennoi village fits for seed ${seed}: ${JSON.stringify({ ...sort, snags })}`);
}

interface Sort extends Pick<BrennoiPlan, 'layout' | 'way' | 'frame'> { count: number } // count is of houses

// One go at it, or what wouldn't fit.
function attempt(rand: () => number, { layout, way, frame, count }: Sort): BrennoiPlan | string {
  const some =(a: number, b: number) => a + rand() * (b - a), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)], chance = (p: number) => rand() < p;
  const shuffled = <T>(from: readonly T[]) => from.map(v => [rand(), v] as const).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const spot = (at: At, facing: number, { r, walk }: { r: number; walk: number }): Spot => ({ ...at, facing, mirror: chance(0.5), r, walk });
  const placed: Spot[] = [];
  const fits = (s: Spot) => placed.every(o => far(s, o) >= s.r + o.r);
  const keep = <T extends Spot>(s: T): T => { placed.push(s); return s; };
  // Tries places until one fits.
  const find = (propose: () => Spot, good: (s: Spot) => boolean = () => true, goes = 120) => {
    for (let i = 0; i < goes; i++) { const s = propose(); if (fits(s) && good(s)) return keep(s); }
    return null;
  };

  const bend = some(3, 6), phase = some(0, 6.28), lane = (z: number): At => ({ x: bend * Math.sin(z / 13 + phase), z });

  // The oak and the common fire, close to each other, and the bell not far off.
  const side = chance(0.5) ? 1 : -1, oz = some(-9, -2);
  const oak = { ...spot(layout === 'lane' ? { x: lane(oz).x + side * 9.5, z: oz } : { x: side * some(2, 8), z: oz }, some(0, 6.28), { r: 8.2, walk: 6.2 }), loft: chance(0.6), leaves: Math.floor(rand() * 3) };
  keep(oak);
  const fire = find(() => {
    if (layout === 'lane') { const z = oz + some(-4, 14); return spot({ x: lane(z).x - side * 8, z }, 0, { r: 5.6, walk: 4.2 }); }
    const a = some(-1.3, 1.3), out = some(14, 17);
    return spot({ x: oak.x + Math.sin(a) * out, z: oak.z + Math.cos(a) * out }, 0, { r: 5.6, walk: 4.2 });
  });
  if (!fire) return 'fire';
  fire.mirror = false;
  let swing: Spot | null = null;
  for (let i = 0; i < 12 && !swing; i++) {
    oak.facing = some(0, 6.28);
    const s = { ...spot(within(oak, OAK_SWING.x, OAK_SWING.z), oak.facing, { r: 3.6, walk: 3.3 }), mirror: oak.mirror };
    if (far(s, fire) > s.r + fire.r && (layout !== 'lane' || Math.abs(s.x - lane(s.z).x) > 5)) swing = keep(s);
  }
  const bell = find(() => { const a = some(0, 6.28), out = some(11.5, 17), s = spot({ x: fire.x + Math.sin(a) * out, z: fire.z + Math.cos(a) * out }, 0, FRAME_ROOM[frame]); s.facing = towards(s, fire) + some(-0.5, 0.5); return s; },
    s => far(s, oak) > 16.5 && (layout !== 'lane' || Math.abs(s.x - lane(s.z).x) > s.walk)); // out from under the oak's crown
  if (!bell) return 'bell';

  // Where houses go depends on the kind of village: round a glade, along a lane, or in hollows of their own.
  const houses: House[] = [], yards: Spot[] = [], middle: At = { x: (oak.x + fire.x) / 2, z: (oak.z + fire.z) / 2 };
  const settle = (propose: () => Spot, goes = 40, good?: (s: Spot) => boolean) => {
    if (houses.length >= count) return;
    const s = find(propose, good, goes);
    if (s) houses.push(Object.assign(s, { plan: { seed: String(Math.floor(rand() * 1e6)), army: pick(['empire', 'riders'] as const), bloom: pick(BLOOMS), hives: chance(0.4), turf: pick(TURFS) }, sitter: chance(0.45) }));
  };
  let chief: Spot | null = null;
  if (layout === 'ring') {
    chief = find(() => { const a = Math.PI + some(-1, 1), out = some(20, 29), at = { x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out }; return spot(at, towards(at, middle) + some(-0.25, 0.25), CHIEF); });
    const from = some(0, 6.28);
    for (let i = 0; i < count * 2; i++) settle(() => { const a = i < count ? from + (i + some(-0.3, 0.3)) / (count + 1) * Math.PI * 2 : some(0, 6.28), out = some(19, 24 + count), at = { x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out }; return spot(at, towards(at, middle) + some(-0.35, 0.35), HOUSE); },
      40, s => Math.abs(towards(middle, s)) > 0.35); // not across the way in
  } else if (layout === 'lane') {
    const ends = Math.ceil(count / 2) * 7 + 8, back = oz - Math.min(34, ends * 0.8);
    chief = find(() => { const z = back + some(-4, 4), at = lane(z); return spot(at, towards(at, lane(z + 9)), CHIEF); });
    // From the middle out, so that it's no longer than it need be.
    for (let i = 0; i < 24; i++) settle(() => { const s = i % 2 ? 1 : -1, z = oz + 6 + (i % 4 < 2 ? 1 : -1) * Math.floor(i / 4) * 6, at = { x: lane(z).x + s * some(8.2, 10.5), z: z + some(-3, 3) }; return spot(at, towards(at, lane(at.z)) + some(-0.2, 0.2), HOUSE); },
      30, s =>Math.abs(s.x - lane(s.z).x) > 7.6);
  } else {
    const groups = count > 5 ? 3 : 2, from = some(1.1, 1.8) * side;
    for (let i = 0; i < groups; i++) {
      const s = find(() => { const a = from + side * (i + some(-0.2, 0.2)) * (groups > 2 ? 1.6 : 2.4), out = some(26, 33); return spot({ x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out }, some(0, 6.28), { r: 3, walk: 2.5 }); });
      if (!s) return 'yard';
      yards.push(s);
    }
    chief = find(() => { const a = some(0, 6.28), out = some(20, 30), at = { x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out }; return spot(at, towards(at, middle), CHIEF); }, s => yards.every(y => far(s, y) > 19) && Math.abs(towards(middle, s)) > 0.5);
    for (let i = 0; i < count; i++) { const yard = yards[i % groups]; settle(() => { const a = some(0, 6.28), out = some(9.5, 11), at = { x: yard.x + Math.sin(a) * out, z: yard.z + Math.cos(a) * out }; return spot(at, towards(at, yard) + some(-0.2, 0.2), HOUSE); }, 80); }
  }
  if (!chief) return 'chief';
  if (houses.length < Math.max(4, count - 1)) return 'houses';

  // Then the trades, wherever there's room near the houses.
  const homes = [chief, ...houses], trades: BrennoiPlan['trades'] = [];
  const beside = (s: Spot) => Math.min(...homes.map(h => far(s, h) - s.r - h.r)), anywhere = (room: { r: number; walk: number }, reach = 36) => () => {
    const a = some(0, 6.28), out = Math.sqrt(rand()) * reach, at = { x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out };
    return spot(at, towards(at, fire) + some(-0.4, 0.4), room);
  };
  const wanted = Math.min(4, 2 + Math.floor(rand() * (count - 2) / 2.2));
  for (const kind of shuffled(Object.keys(TRADES) as Trade[])) {
    if (trades.length >= wanted) break;
    const room: { r: number; walk: number; alone?: number } = TRADES[kind], s = find(anywhere(room), s => { const gap = beside(s); return gap > (room.alone ?? 0) && gap < 9; });
    if (s) trades.push(Object.assign(s, { kind }));
  }
  const rack = find(anywhere({ r: 3.6, walk: 3 }), s => beside(s) < 4), table = chance(0.5) ? find(anywhere({ r: 4.2, walk: 3.6 }, 24), s => far(s, fire) < 17) : null;
  if (trades.length < 2 || !rack) return 'trades';

  // The middle of it all goes to the origin, and the way in is found on the near side.
  const before = { oak, swing, fire, bell, chief, blanket: rack, rack, table, houses, yards, trades }, all = [...new Set(everything(before))];
  const mid = (key: 'x' | 'z') => (Math.max(...all.map(s => s[key] + s.r)) + Math.min(...all.map(s => s[key] - s.r))) / 2, [mx, mz] = [mid('x'), mid('z')];
  for (const s of all) { s.x -= mx; s.z -= mz; }
  if (all.some(s => Math.hypot(s.x, s.z) + s.r > WIDEST)) return 'too wide';
  const waves = some(0, 6.28);
  const snug = (a: number) => Math.max(...all.map(s => s.x * Math.sin(a) + s.z * Math.cos(a) + s.r)) + HEDGE + 1.2 * Math.sin(a * 5 + waves);
  const wayIn = (aim: number) => {
    const edge = (a: number) => { const off = Math.atan2(Math.sin(a - aim), Math.cos(a - aim)); return snug(a) + 4 * Math.exp(-((off / 0.3) ** 2)); };
    const out = edge(aim), gate: Spot = { x: Math.sin(aim) * out, z: Math.cos(aim) * out, facing: aim + some(-0.12, 0.12), mirror: chance(0.5), r: 5, walk: 2 };
    return { edge, gate, inside: within(gate, 0, -GATE_LONG / 2 - 1.2) };
  };
  // Coming out of it, you should see into the village, not the back of a house.
  const opens = ({ gate, inside }: ReturnType<typeof wayIn>) => homes.every(h => fromPath(h.x, h.z, [inside, within(gate, 0, -GATE_LONG / 2 - VIEW)]) > h.walk - 0.5);
  const entrance = Array.from({ length: 12 }, () => wayIn(some(-0.45, 0.45))).find(opens);
  if (!entrance) return 'view';
  const { edge, gate, inside } = entrance;

  // The trader sits where you'd pass coming in.
  const blanket = find(() => { const t = some(0.1, 0.75), n = (chance(0.5) ? 1 : -1) * some(3.5, 5.5), a = towards(inside, fire), at = { x: inside.x + (fire.x - inside.x) * t + Math.cos(a) * n, z: inside.z + (fire.z - inside.z) * t - Math.sin(a) * n }; return spot(at, towards(at, gate) + some(-0.3, 0.3), { r: 3, walk: 2.4 }); },
    s => far(s, inside) > 5 && Math.hypot(s.x, s.z) + s.r < edge(Math.atan2(s.x, s.z)) - 1);
  if (!blanket) return 'blanket';

  // Ways trodden from everything to the fire, and between some of the rest.
  const plan = { layout, way, frame, ...before, blanket }, things = everything(plan), ways = new Ways(things, edge, rand() * 100);
  if (layout === 'lane') ways.tread(Array.from({ length: 60 }, (_, i) => lane(oz - 30 + i)).map(p => ({ x: p.x - mx, z: p.z - mz })));
  const foot = oak.loft ? within(oak, Math.sin(OAK_FOOT) * (oak.walk + 0.3), Math.cos(OAK_FOOT) * (oak.walk + 0.3)) : front(oak);
  const paths: At[][] = [], hub = (from: At) => ways.find(from, p => Math.abs(far(p, fire) - FIRE_RING - 0.3) < 0.5);
  for (const from of [inside, front(chief), ...houses.map(front), ...trades.map(front), front(bell), foot, front(rack), front(blanket), ...(table ? [front(table)] : []), ...yards.map(front)]) {
    const path = hub(from);
    if (!path) return `path ${paths.length}`;
    paths.push(path);
  }
  const beyond = [within(gate, some(-14, 14), 42), within(gate, some(-3, 3), 20), within(gate, 0, GATE_LONG / 2 + 2), within(gate, 0, -GATE_LONG / 2)];
  paths[0].unshift(...beyond);
  const rounds: At[][] = [], doors = shuffled(houses), calls = shuffled([...trades, rack, blanket, ...houses]);
  for (let i = 0; i < 4; i++) {
    const home = doors[i % doors.length], to = calls.find(c => c !== home && !rounds.some(r => far(r[r.length - 1], front(c)) < 1) && far(c, home) > 14);
    const path = to && ways.find(front(home), p => far(p, front(to)) < 0.7 && far(p, to) > to.walk + 0.2);
    if (path) { rounds.push(path); paths.push(path); }
  }
  if (rounds.length < 2) return 'rounds';

  // Lamps and strings of bells along the ways, and hinds grazing where nobody walks.
  const clear = (p: At, room: number, off: number) => things.every(s => far(p, s) > s.walk + room) && paths.every(w => fromPath(p.x, p.z, w) > off) && Math.hypot(p.x, p.z) < edge(Math.atan2(p.x, p.z)) - 3;
  const along = shuffled(paths.flatMap((w, i) => (i ? w : w.slice(beyond.length)).slice(1).map((p, k, rest) => { const q = k ? rest[k - 1] : p; return { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a: towards(q, p) }; }).filter((_, k) => k)));
  const strings: [At, At][] = [], lamps: BrennoiPlan['lamps'] = [], mean = (s: [At, At]): At => ({ x: (s[0].x + s[1].x) / 2, z: (s[0].z + s[1].z) / 2 });
  for (const { x, z, a } of along) {
    const half = some(3.4, 5), ends = [1, -1].map(s => ({ x: x + Math.cos(a) * half * s, z: z - Math.sin(a) * half * s })) as [At, At];
    if (strings.length < 3 && ends.every(e => clear(e, 0.6, 1.2) && far(e, fire) > 6.5) && strings.every(s => far(mean(s), { x, z }) > 15) && far({ x, z }, oak) > 12) strings.push(ends);
  }
  for (const { x, z, a } of along) {
    const s = chance(0.5) ? 1 : -1, p = { x: x + Math.cos(a) * 1.6 * s, z: z - Math.sin(a) * 1.6 * s };
    if (lamps.length < 9 && clear(p, 0.5, 1.2) && far(p, fire) > 7 && [...lamps, ...strings.flat()].every(l => far(l, p) > (strings.flat().includes(l) ? 2 : 9))) lamps.push({ ...p, facing: a + (s > 0 ? Math.PI : 0) }); // hung over the way
  }
  const deer: At[] = [];
  for (let i = 0; i < 200 && deer.length < 3; i++) { const c = pick([fire, oak]), a = some(0, 6.28), d = some(6, 13), p = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d }; if (clear(p, 1, 1.8) && [...deer, ...lamps, ...strings.flat()].every(o => far(o, p) > 2.2)) deer.push(p); }

  return { ...plan, gate, paths, rounds, lamps, strings, deer, edge };
}

// ── Finding the way ───────────────────────────────────────────────────────────

// The grid, what ground already trodden costs to cross, and how much more room than `walk` the grid leaves, as smoothing cuts corners.
const STEP = 0.8, SIZE = 140, BEATEN = 0.4, SLACK = 0.35;

class Ways {
  private open = new Uint8Array(SIZE * SIZE);
  private cost = new Float32Array(SIZE * SIZE);

  constructor(things: Spot[], edge: (angle: number) => number, wander: number) {
    for (let i = 0; i < SIZE * SIZE; i++) {
      const p = this.at(i);
      this.open[i] = Math.hypot(p.x, p.z) < edge(Math.atan2(p.x, p.z)) - 2.6 && things.every(s => far(p, s) >= s.walk + SLACK) ? 1 : 0;
      this.cost[i] = 1.4 + Math.sin(p.x * 0.37 + wander) * Math.sin(p.z * 0.31 - wander * 2) * 0.4; // so that ways wander a little
    }
  }

  private at = (i: number): At => ({ x: (i % SIZE - SIZE / 2) * STEP, z: (Math.floor(i / SIZE) - SIZE / 2) * STEP });
  private cell = ({ x, z }: At) => Math.round(z / STEP + SIZE / 2) * SIZE + Math.round(x / STEP + SIZE / 2);

  tread(path: At[]) {
    for (let i = 0; i + 1 < path.length; i++) for (let t = 0; t < 1; t += 0.1) {
      const c = this.cell({ x: path[i].x + (path[i + 1].x - path[i].x) * t, z: path[i].z + (path[i + 1].z - path[i].z) * t });
      this.cost[c] = BEATEN;
    }
  }

  // The easiest way from a point to anywhere that will do, which is then easier for the next.
  find(from: At, there: (p: At) => boolean): At[] | null {
    const total = new Float64Array(SIZE * SIZE).fill(Infinity), back = new Int32Array(SIZE * SIZE).fill(-1), heap = new Heap(), start = this.cell(from);
    total[start] = 0; heap.push(start, 0);
    for (let c = heap.pop(); c !== undefined; c = heap.pop()) {
      const p = this.at(c.cell);
      if (c.cost > total[c.cell]) continue;
      if (c.cell !== start && there(p)) {
        const cells: At[] = [];
        for (let i = c.cell; i !== start; i = back[i]) cells.push(this.at(i));
        const path = smooth([from, ...cells.reverse()]);
        this.tread([from, ...cells]);
        return path;
      }
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const n = c.cell + dz * SIZE + dx;
        if (!this.open[n] || n === c.cell || (dx && dz && !(this.open[c.cell + dx] && this.open[c.cell + dz * SIZE]))) continue;
        const cost = c.cost + this.cost[n] * Math.hypot(dx, dz);
        if (cost < total[n]) { total[n] = cost; back[n] = c.cell; heap.push(n, cost); }
      }
    }
    return null;
  }
}

// Straightens the grid's little steps, then rounds off the corners.
function smooth(path: At[]): At[] {
  const thin = (p: At[]): At[] => {
    let worst = 0, at = 0;
    for (let i = 1; i < p.length - 1; i++) { const d = fromPath(p[i].x, p[i].z, [p[0], p[p.length - 1]]); if (d > worst) { worst = d; at = i; } }
    return worst < 0.45 ? [p[0], p[p.length - 1]] : [...thin(p.slice(0, at + 1)), ...thin(p.slice(at)).slice(1)];
  };
  const kept = thin(path), mix = (a: At, b: At, t: number): At => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  return [kept[0], ...kept.slice(1, -1).flatMap((p, i) => [mix(p, kept[i], 0.22), mix(p, kept[i + 2], 0.22)]), kept[kept.length - 1]];
}

class Heap {
  private all: { cell: number; cost: number }[] = [];
  push(cell: number, cost: number) {
    const { all } = this;
    let i = all.push({ cell, cost }) - 1;
    for (let up = (i - 1) >> 1; i > 0 && all[up].cost > all[i].cost; i = up, up = (i - 1) >> 1) [all[up], all[i]] = [all[i], all[up]];
  }
  pop() {
    const { all } = this, top = all[0], last = all.pop();
    if (!all.length || !last) return top;
    all[0] = last;
    for (let i = 0; ;) {
      let least = i;
      for (const k of [i * 2 + 1, i * 2 + 2]) if (k < all.length && all[k].cost < all[least].cost) least = k;
      if (least === i) return top;
      [all[least], all[i]] = [all[i], all[least]]; i = least;
    }
  }
}
